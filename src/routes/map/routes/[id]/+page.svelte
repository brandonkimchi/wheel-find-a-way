<script lang="ts">
	// Route details — the route on the map, who made it, and what you can do with it.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onDestroy } from 'svelte';
	import {
		Bike,
		Bookmark,
		ChevronLeft,
		Globe,
		Lock,
		MapPin,
		MessageSquare,
		Pencil,
		Share,
		Star,
		Trash2,
		Users
	} from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Button from '#lib/components/Button.svelte';
	import LoadError from '#lib/components/LoadError.svelte';
	import RouteReviews from '#lib/components/RouteReviews.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { formatDistance, formatDuration } from '#lib/geo.ts';
	import {
		deleteRoute,
		DESCRIPTION_MAX,
		getRoute,
		NAME_MAX,
		setVisibility,
		toMapRoute,
		updateRouteDetails,
		ROUTE_TAGS,
		tagLabel,
		TAGS_MAX,
		VISIBILITY,
		type RouteTag,
		type SavedRoute,
		type Visibility
	} from '#lib/services/routes.ts';
	import { shareRoute } from '#lib/services/share.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { bookmarks } from '#lib/stores/bookmarks.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';

	let route = $state<SavedRoute | null>(null);
	let missing = $state(false);
	/** couldn't load it (network etc.), as opposed to it not existing */
	let failed = $state(false);
	let attempt = $state(0);
	let busy = $state(false);
	/** the rename / description form is open */
	let editing = $state(false);
	let draftName = $state('');
	let draftDescription = $state('');
	let draftTags = $state<RouteTag[]>([]);

	const mine = $derived(route?.user_id === auth.user?.id);

	$effect(() => {
		const id = page.params.id;
		if (!auth.user || !id) return;
		void attempt; // reload on "Try again"
		failed = false;
		missing = false;
		bookmarks.load();
		getRoute(id)
			.then((r) => {
				route = r;
				// someone's route, being looked over: mark where it starts and ends
				mapView.showEnds = true;
				mapView.setRoute(toMapRoute(r), true);
			})
			.catch((e) => {
				console.error('Route failed to load:', e);
				// no row (deleted / not shared) or a malformed id in the link
				if (e?.code === 'PGRST116' || e?.code === '22P02') missing = true;
				else failed = true;
			});
	});

	$effect(() => {
		if (auth.ready && !auth.user) goto(resolve('/login'), { replaceState: true });
	});

	onDestroy(() => mapView.clear());

	/** a review changed: reload the route for its new average */
	async function refreshRating() {
		if (!route) return;
		try {
			const fresh = await getRoute(route.id);
			route.rating_avg = fresh.rating_avg;
			route.rating_count = fresh.rating_count;
			route.comment_count = fresh.comment_count;
		} catch (e) {
			console.error('Route refresh failed:', e);
		}
	}

	function back() {
		if (history.length > 1) history.back();
		else goto(resolve('/profile/saved'));
	}

	async function run(action: () => Promise<void>, failMessage: string) {
		busy = true;
		try {
			await action();
		} catch (e) {
			console.error(e);
			toast.show(failMessage);
		} finally {
			busy = false;
		}
	}

	const saved = $derived(route ? bookmarks.has(route.id) : false);

	const SHARED_MESSAGE: Record<Visibility, string> = {
		private: 'Only you can see this route now',
		followers: 'Shared with your followers',
		public: 'Shared to the community feed'
	};

	const changeVisibility = (visibility: Visibility) => {
		if (!route || route.visibility === visibility) return;
		run(async () => {
			await setVisibility(route!.id, visibility);
			route!.visibility = visibility;
			route!.is_public = visibility === 'public';
			toast.show(SHARED_MESSAGE[visibility]);
		}, 'Could not update sharing');
	};

	/** Hand the route to the Navigate screen, which can start turn-by-turn. */
	function openInMap() {
		// the path is resolved; the rule just can't see through the added ?route= query
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		goto(`${resolve('/map/navigate')}?route=${route!.id}`);
	}

	function startEdit() {
		draftName = route!.name;
		draftDescription = route!.description ?? '';
		draftTags = [...(route!.tags ?? [])];
		editing = true;
	}

	function toggleTag(id: RouteTag) {
		if (draftTags.includes(id)) draftTags = draftTags.filter((t) => t !== id);
		else if (draftTags.length >= TAGS_MAX) toast.show(`Up to ${TAGS_MAX} tags`);
		else draftTags = [...draftTags, id];
	}

	const saveEdit = (e: SubmitEvent) => {
		e.preventDefault();
		const name = draftName.trim();
		const description = draftDescription.trim();
		if (!name) return toast.show('Give the route a name');
		run(async () => {
			const tags = [...draftTags];
			await updateRouteDetails(route!.id, name, description, tags);
			route!.name = name;
			route!.description = description;
			route!.tags = tags;
			editing = false;
			toast.show('Route updated');
		}, 'Could not save changes');
	};

	const remove = () => {
		if (!confirm(`Delete “${route!.name}”?`)) return;
		run(async () => {
			await deleteRoute(route!.id);
			toast.show('Route deleted');
			await goto(resolve('/profile/saved'), { replaceState: true });
		}, 'Could not delete route');
	};
</script>

<Panel>
	<header class="head">
		<button type="button" class="icon" aria-label="Back" onclick={back}>
			<ChevronLeft size={26} />
		</button>
		{#if route}
			<Avatar url={route.author?.avatar_url} size={34} />
			<div class="titles">
				<a class="author" href={resolve('/people/[id]', { id: route.user_id })}>
					{route.author?.username ?? 'Unknown'}
				</a>
				<span class="name">{route.name}</span>
			</div>
		{/if}
	</header>

	{#if missing}
		<p class="note">This route doesn't exist or isn't shared.</p>
	{:else if failed}
		<LoadError message="Couldn't load this route." onretry={() => attempt++} />
	{:else if !route}
		<p class="note">Loading…</p>
	{:else}
		<div class="actions">
			<a class="pill" href="#reviews" aria-label="Rating, {route.rating_count ?? 0} ratings">
				<Star size={18} />
				{route.rating_count
					? `${Number(route.rating_avg).toFixed(1)} (${route.rating_count})`
					: 'No ratings'}
			</a>
			<a class="pill" href="#reviews" aria-label="{route.comment_count ?? 0} comments">
				<MessageSquare size={18} />
				{route.comment_count ?? 0}
			</a>
			<span class="spacer"></span>
			{#if mine}
				<fieldset class="audience" disabled={busy}>
					<legend>Who can see this route</legend>
					<div class="audience-options">
						{#each VISIBILITY as v (v.value)}
							<label class:on={route.visibility === v.value}>
								<input
									type="radio"
									name="visibility"
									value={v.value}
									checked={route.visibility === v.value}
									onchange={() => changeVisibility(v.value)}
								/>
								{#if v.value === 'private'}<Lock size={15} />{:else if v.value === 'followers'}<Users
										size={15}
									/>{:else}<Globe size={15} />{/if}
								{v.label}
							</label>
						{/each}
					</div>
					<p class="audience-hint">
						{VISIBILITY.find((v) => v.value === route!.visibility)?.hint}
					</p>
				</fieldset>
			{:else if route.visibility === 'followers'}
				<span class="audience-badge"><Users size={14} /> Shared with followers</span>
			{/if}
			<button
				type="button"
				class="round"
				class:on={saved}
				aria-label={saved ? 'Remove from saved' : 'Save route'}
				aria-pressed={saved}
				onclick={() => bookmarks.toggle(route!.id)}
			>
				<Bookmark size={20} fill={saved ? 'currentColor' : 'none'} />
			</button>
			<button
				type="button"
				class="round"
				aria-label="Share route"
				onclick={() => shareRoute(route!)}
			>
				<Share size={20} />
			</button>
			{#if mine}
				<button
					type="button"
					class="round"
					class:on={editing}
					aria-label="Edit name and description"
					aria-pressed={editing}
					onclick={() => (editing ? (editing = false) : startEdit())}
				>
					<Pencil size={20} />
				</button>
				<button
					type="button"
					class="round danger"
					aria-label="Delete route"
					disabled={busy}
					onclick={remove}
				>
					<Trash2 size={20} />
				</button>
			{/if}
		</div>

		{#if editing}
			<form class="edit" onsubmit={saveEdit}>
				<label>
					<span>Name</span>
					<input bind:value={draftName} maxlength={NAME_MAX} required autocomplete="off" />
				</label>
				<label>
					<span>Description <small>(optional)</small></span>
					<textarea
						bind:value={draftDescription}
						maxlength={DESCRIPTION_MAX}
						rows="3"
						placeholder="What's it like? Shade, slopes, good stops…"></textarea>
					<small class="count">{draftDescription.length}/{DESCRIPTION_MAX}</small>
				</label>
				<fieldset class="tag-pick">
					<legend>Tags <small>(up to {TAGS_MAX}, so riders can find it)</small></legend>
					<div class="tag-options">
						{#each ROUTE_TAGS as t (t.id)}
							<button
								type="button"
								class:on={draftTags.includes(t.id)}
								aria-pressed={draftTags.includes(t.id)}
								onclick={() => toggleTag(t.id)}
							>
								{t.label}
							</button>
						{/each}
					</div>
				</fieldset>
				<div class="edit-actions">
					<Button variant="secondary" onclick={() => (editing = false)} disabled={busy}>
						Cancel
					</Button>
					<Button type="submit" disabled={busy}>Save</Button>
				</div>
			</form>
		{:else}
			{#if route.description}<p class="description">{route.description}</p>{/if}
			{#if route.tags?.length}
				<ul class="tags" aria-label="Tags">
					{#each route.tags as t (t)}<li>{tagLabel(t)}</li>{/each}
				</ul>
			{/if}
		{/if}

		<div class="stats">
			<span><Bike size={22} /> {formatDuration(route.duration_s)}</span>
			<span><MapPin size={22} /> {formatDistance(route.distance_m)}</span>
		</div>

		<Button block variant="secondary" onclick={openInMap}>Open route in map</Button>

		<RouteReviews routeId={route.id} {mine} onchange={refreshRating} />
	{/if}
</Panel>

<style>
	.head {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin-bottom: var(--sp-3);
	}
	.icon {
		display: flex;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
	}
	.titles {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	a.author {
		color: inherit;
		text-decoration: none;
	}
	.author {
		font-size: var(--fs-lg);
		font-weight: 800;
	}
	.name {
		font-size: var(--fs-sm);
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.note {
		color: var(--text-muted);
		text-align: center;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
	}
	.spacer {
		flex: 1;
	}
	/* own lines under the buttons, so the row doesn't get crowded */
	.audience,
	.audience-badge {
		order: 10;
		flex-basis: 100%;
	}
	.audience {
		margin: var(--sp-1) 0 0;
		padding: 0;
		border: none;
		min-width: 0;
	}
	.audience legend {
		margin-bottom: var(--sp-2);
		padding: 0;
		font-size: var(--fs-sm);
		font-weight: 700;
	}
	/* segmented control: Only me | Followers | Community */
	.audience-options {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		overflow: hidden;
	}
	.audience-options label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		min-height: 40px;
		padding: 0 var(--sp-1);
		font-size: var(--fs-sm);
		font-weight: 700;
		cursor: pointer;
		white-space: nowrap;
	}
	.audience-options label + label {
		border-left: 1.5px solid var(--border-strong);
	}
	.audience-options label.on {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.audience-options input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.audience-options label:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: -4px;
	}
	.audience:disabled .audience-options {
		opacity: 0.6;
	}
	.audience-hint {
		margin: var(--sp-1) 0 0;
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
	.audience-badge {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.pill {
		height: 40px;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		padding: 0 var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: inherit;
		font-size: var(--fs-sm);
		font-weight: 700;
		white-space: nowrap;
		text-decoration: none;
	}
	.round {
		width: 40px;
		height: 40px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1.5px solid var(--border-strong);
		border-radius: 50%;
		background: var(--surface);
		cursor: pointer;
	}
	.round.on {
		color: var(--accent);
		border-color: var(--accent);
	}
	.round.danger {
		color: var(--danger);
	}
	.edit {
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
		margin-top: var(--sp-4);
	}
	.edit label {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		font-weight: 600;
		font-size: var(--fs-sm);
	}
	.edit small {
		color: var(--text-muted);
		font-weight: 500;
	}
	.edit .count {
		align-self: flex-end;
	}
	.edit input,
	.edit textarea {
		padding: var(--sp-2) var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-weight: 400;
		/* 16px stops iOS zooming in on focus */
		font-size: 16px;
		resize: vertical;
	}
	.edit-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--sp-2);
	}
	.description {
		margin: var(--sp-4) 0 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		margin: var(--sp-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.tags li {
		padding: 2px var(--sp-2);
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		font-size: var(--fs-xs);
		font-weight: 600;
	}
	.tag-pick {
		margin: 0;
		padding: 0;
		border: none;
		min-width: 0;
	}
	.tag-pick legend {
		margin-bottom: var(--sp-1);
		padding: 0;
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.tag-options {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-1);
	}
	.tag-options button {
		min-height: 34px;
		padding: 0 var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: 600;
		cursor: pointer;
	}
	.tag-options button.on {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
	}
	.stats {
		display: flex;
		justify-content: center;
		gap: var(--sp-6);
		margin: var(--sp-4) 0;
		font-size: var(--fs-lg);
		font-weight: 800;
	}
	.stats span {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
	}
</style>
