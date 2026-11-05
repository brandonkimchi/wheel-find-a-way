<script lang="ts">
	// 2B. Map View (Follow Route) — browse routes, then pick a nearby one and start
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Bike, Flame, Route as RouteIcon } from '@lucide/svelte';
	import MapView from '#lib/map/MapView.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import RecentItem from '#lib/components/RecentItem.svelte';
	import Button from '#lib/components/Button.svelte';
	import { NEARBY_ROUTES, RECENT_ROUTES } from '#lib/mocks/data.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';

	/** 'browse' = first 2B sketch, 'pick' = second 2B sketch (Nearby routes + Start) */
	let step = $state<'browse' | 'pick'>('browse');
	let query = $state('');
	let selectedId = $state(NEARBY_ROUTES[0].id);
	const selected = $derived(NEARBY_ROUTES.find((r) => r.id === selectedId)!);

	const recent = $derived(
		RECENT_ROUTES.filter((r) =>
			`${r.from} ${r.to}`.toLowerCase().includes(query.trim().toLowerCase())
		)
	);

	// Loops drawn on the map; numbered and selectable once we're picking
	const mapRoutes = $derived(
		NEARBY_ROUTES.map((r, i) => ({
			id: r.id,
			coordinates: r.coordinates,
			active: step === 'pick' && r.id === selectedId,
			label: step === 'pick' ? String(i + 1) : undefined,
			onclick: () => {
				step = 'pick';
				selectedId = r.id;
			}
		}))
	);

	function showNearby() {
		query = '';
		step = 'pick';
	}

	function back() {
		if (step === 'pick') step = 'browse';
		else goto(resolve('/map'));
	}
</script>

<MapView rider={location.position} routes={mapRoutes} fit />

<Panel>
	{#if step === 'browse'}
		<SearchBar placeholder="Search Routes" bind:value={query} onback={back} onsubmit={showNearby} />

		<div class="chips">
			<Chip label="PCN Trails" icon={Bike} onclick={showNearby} />
			<Chip label="Popular Routes" icon={Flame} onclick={showNearby} />
		</div>

		<h3>Recent</h3>
		<ul class="list">
			{#each recent as r (r.from + r.to)}
				<RecentItem title="{r.from} → {r.to}" minutes={r.minutes} km={r.km} onclick={showNearby} />
			{:else}
				<li class="empty">No recent routes match “{query}”</li>
			{/each}
		</ul>
	{:else}
		<SearchBar placeholder="Nearby routes" bind:value={query} onback={back} />

		<div class="routes" role="radiogroup" aria-label="Nearby routes">
			{#each NEARBY_ROUTES as r (r.id)}
				<button
					type="button"
					role="radio"
					aria-checked={r.id === selectedId}
					class="route"
					class:selected={r.id === selectedId}
					onclick={() => (selectedId = r.id)}
				>
					<RouteIcon size={20} />
					<span class="name">{r.name}</span>
					<span class="meta">{r.km} km · {r.minutes} min</span>
				</button>
			{/each}
		</div>

		<div class="start">
			<Button
				onclick={() => toast.show(`Starting ${selected.name} — ride screen not designed yet`)}
			>
				Start
			</Button>
		</div>
	{/if}
</Panel>

<style>
	.chips {
		display: flex;
		gap: var(--sp-2);
		margin: var(--sp-3) 0;
		overflow-x: auto;
	}
	h3 {
		margin: 0;
		padding-bottom: var(--sp-2);
		border-bottom: 1.5px solid var(--border-strong);
		font-size: var(--fs-md);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.empty {
		padding: var(--sp-3) 0;
		color: var(--text-muted);
	}
	.routes {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin-top: var(--sp-3);
	}
	.route {
		min-height: var(--tap);
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: 0 var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		text-align: left;
		cursor: pointer;
	}
	/* selected = the hatched row in the sketch */
	.route.selected {
		background: repeating-linear-gradient(-55deg, var(--accent-soft) 0 6px, #c9ecd9 6px 9px);
		border-color: var(--accent);
	}
	.name {
		flex: 1;
		font-weight: 700;
	}
	.meta {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.start {
		display: flex;
		justify-content: center;
		margin-top: var(--sp-4);
	}
	.start :global(.btn) {
		min-width: 140px;
		border-radius: 999px;
	}
</style>
