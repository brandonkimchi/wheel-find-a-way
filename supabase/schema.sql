-- WheelFindAWay database schema.
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.

-- One profile per account, created automatically on sign-up.
create table public.profiles (
	id uuid primary key references auth.users (id) on delete cascade,
	username text not null check (username ~ '^[A-Za-z0-9_.]{3,20}$'),
	total_km numeric not null default 0,
	created_at timestamptz not null default now()
);

-- Usernames are unique regardless of case ("Marcus" and "marcus" clash).
create unique index profiles_username_key on public.profiles (lower(username));

-- Row-level security: signed-in users can see profiles (for friends and the feed),
-- but only change their own.
alter table public.profiles enable row level security;

create policy "Profiles are visible to signed-in users"
	on public.profiles for select to authenticated using (true);

create policy "Users can update their own profile"
	on public.profiles for update to authenticated
	using (auth.uid() = id) with check (auth.uid() = id);

-- Create the profile from the username given at sign-up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
	insert into public.profiles (id, username)
	values (new.id, new.raw_user_meta_data ->> 'username');
	return new;
end;
$$;

create trigger on_auth_user_created
	after insert on auth.users
	for each row execute function public.handle_new_user();

-- ── Rides ──────────────────────────────────────────────────────────────────
-- One row per finished ride. The home feed reads these newest-first.
create table public.rides (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null references public.profiles (id) on delete cascade,
	from_name text not null,
	to_name text not null,
	-- metres and seconds, straight from the routing API
	distance_m numeric not null check (distance_m >= 0),
	duration_s numeric not null check (duration_s >= 0),
	-- the route line as [[lng, lat], ...], used to draw the feed thumbnail
	coordinates jsonb not null default '[]'::jsonb,
	created_at timestamptz not null default now()
);

create index rides_created_at_idx on public.rides (created_at desc);

alter table public.rides enable row level security;

-- Anyone can read the feed; only the rider can add or delete their rides.
create policy "Rides are visible to everyone"
	on public.rides for select to anon, authenticated using (true);

create policy "Users can add their own rides"
	on public.rides for insert to authenticated
	with check (auth.uid() = user_id);

create policy "Users can delete their own rides"
	on public.rides for delete to authenticated
	using (auth.uid() = user_id);

-- The feed joins rides to usernames, so profiles must be readable by everyone too.
create policy "Profiles are visible to visitors"
	on public.profiles for select to anon using (true);

-- Keep profiles.total_km in step with the rides table.
create function public.apply_ride_km()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
	if tg_op = 'INSERT' then
		update public.profiles set total_km = total_km + new.distance_m / 1000 where id = new.user_id;
	elsif tg_op = 'DELETE' then
		update public.profiles set total_km = greatest(0, total_km - old.distance_m / 1000) where id = old.user_id;
	end if;
	return null;
end;
$$;

create trigger on_ride_changed
	after insert or delete on public.rides
	for each row execute function public.apply_ride_km();


-- ── Ratings, comments, saved rides ─────────────────────────────────────────
-- If schema.sql was already run before this section existed, run from here down.

-- One rating per user per ride, 1–5 stars.
create table public.ride_ratings (
	ride_id uuid not null references public.rides (id) on delete cascade,
	user_id uuid not null references public.profiles (id) on delete cascade,
	value smallint not null check (value between 1 and 5),
	created_at timestamptz not null default now(),
	primary key (ride_id, user_id)
);

alter table public.ride_ratings enable row level security;

create policy "Ratings are visible to everyone"
	on public.ride_ratings for select to anon, authenticated using (true);

create policy "Users can rate as themselves"
	on public.ride_ratings for insert to authenticated
	with check (auth.uid() = user_id);

create policy "Users can change their own rating"
	on public.ride_ratings for update to authenticated
	using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users can remove their own rating"
	on public.ride_ratings for delete to authenticated
	using (auth.uid() = user_id);

-- Comments under a ride.
create table public.ride_comments (
	id uuid primary key default gen_random_uuid(),
	ride_id uuid not null references public.rides (id) on delete cascade,
	user_id uuid not null references public.profiles (id) on delete cascade,
	body text not null check (char_length(trim(body)) between 1 and 500),
	created_at timestamptz not null default now()
);

create index ride_comments_ride_idx on public.ride_comments (ride_id, created_at);

alter table public.ride_comments enable row level security;

create policy "Comments are visible to everyone"
	on public.ride_comments for select to anon, authenticated using (true);

create policy "Users can comment as themselves"
	on public.ride_comments for insert to authenticated
	with check (auth.uid() = user_id);

create policy "Users can delete their own comments"
	on public.ride_comments for delete to authenticated
	using (auth.uid() = user_id);

-- Bookmarked rides ("Saved routes" on the Profile screen). Private to each user.
create table public.saved_rides (
	ride_id uuid not null references public.rides (id) on delete cascade,
	user_id uuid not null references public.profiles (id) on delete cascade,
	created_at timestamptz not null default now(),
	primary key (ride_id, user_id)
);

alter table public.saved_rides enable row level security;

create policy "Users can see their own saved rides"
	on public.saved_rides for select to authenticated using (auth.uid() = user_id);

create policy "Users can save rides"
	on public.saved_rides for insert to authenticated
	with check (auth.uid() = user_id);

create policy "Users can unsave rides"
	on public.saved_rides for delete to authenticated
	using (auth.uid() = user_id);

-- What the home feed reads: each ride with its rider and aggregate counts.
-- security_invoker makes the tables' row-level security apply to the view.
create view public.ride_feed with (security_invoker = true) as
select
	r.id,
	r.user_id,
	p.username,
	r.from_name,
	r.to_name,
	r.distance_m,
	r.duration_s,
	r.coordinates,
	r.created_at,
	coalesce((select round(avg(value)::numeric, 1) from public.ride_ratings where ride_id = r.id), 0) as rating,
	(select count(*) from public.ride_ratings where ride_id = r.id) as rating_count,
	(select count(*) from public.ride_comments where ride_id = r.id) as comment_count
from public.rides r
join public.profiles p on p.id = r.user_id;
