<script lang="ts">
	// Saved Routes — Community (bookmarked), Recorded (your rides), Planned (your plans)
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ChevronLeft, Plus } from '@lucide/svelte';
	import RouteListItem from '#lib/components/RouteListItem.svelte';
	import { listBookmarked, listMine, type SavedRoute } from '#lib/services/routes.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { supabase } from '#lib/supabase.ts';

	type Tab = 'community' | 'recorded' | 'planned';
	const TABS: { id: Tab; label: string }[] = [
		{ id: 'community', label: 'Community' },
		{ id: 'recorded', label: 'Recorded' },
		{ id: 'planned', label: 'Planned' }
	];
	const EMPTY: Record<Tab, string> = {
		community: 'Bookmark routes in the Home Feed to see them here.',
		recorded: 'Rides you record with Ride & Record show up here.',
		planned: 'Routes you plan show up here.'
	};

	let tab = $state<Tab>('community');
	let routes = $state<SavedRoute[] | null>(null);
	let failed = $state(false);

	$effect(() => {
		if (supabase && auth.ready && !auth.user) goto(resolve('/login'), { replaceState: true });
	});

	$effect(() => {
		if (!auth.user) return;
		const current = tab;
		routes = null;
		failed = false;
		(current === 'community' ? listBookmarked() : listMine(current))
			.then((r) => {
				if (tab === current) routes = r;
			})
			.catch((e) => {
				console.error('Saved routes failed to load:', e);
				failed = true;
			});
	});
</script>

<div class="page">
	<div class="tabs">
		<button type="button" class="back" aria-label="Back" onclick={() => goto(resolve('/profile'))}>
			<ChevronLeft size={26} />
		</button>
		{#each TABS as t (t.id)}
			<button
				type="button"
				class="tab"
				class:active={tab === t.id}
				aria-pressed={tab === t.id}
				onclick={() => (tab = t.id)}
			>
				{t.label}
			</button>
		{/each}
	</div>

	<div class="list">
		{#if tab === 'planned'}
			<a class="new" href={resolve('/map/plan')}><Plus size={18} /> Plan a new route</a>
		{/if}

		{#if failed}
			<p class="empty">Couldn't load your routes. Try again.</p>
		{:else if routes && routes.length === 0}
			<p class="empty">{EMPTY[tab]}</p>
		{:else if routes}
			{#each routes as route (route.id)}
				<RouteListItem {route} />
			{/each}
		{/if}
	</div>
</div>

<style>
	.page {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.tabs {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-3) var(--sp-3) var(--sp-3) var(--sp-1);
		background: var(--surface);
		border-bottom: 1px solid var(--border);
	}
	.back {
		display: flex;
		padding: var(--sp-1);
		border: none;
		background: none;
		cursor: pointer;
	}
	.tab {
		flex: 1;
		height: 36px;
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		font-size: var(--fs-sm);
		font-weight: 700;
		cursor: pointer;
	}
	.tab.active {
		background: var(--border-strong);
		color: var(--surface);
	}
	.list {
		flex: 1;
		overflow-y: auto;
	}
	.new {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-3) var(--sp-4);
		border-bottom: 1px solid var(--border);
		background: var(--surface);
		color: var(--accent);
		font-weight: 700;
		text-decoration: none;
	}
	.empty {
		margin: var(--sp-6) auto;
		max-width: 260px;
		text-align: center;
		color: var(--text-muted);
	}
</style>
