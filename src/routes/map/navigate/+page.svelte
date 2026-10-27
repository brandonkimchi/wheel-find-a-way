<script lang="ts">
	// 2A. Map View (Navigating) — pick a destination
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Bike, Flame } from '@lucide/svelte';
	import MapView from '#lib/map/MapView.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import RecentItem from '#lib/components/RecentItem.svelte';
	import { RECENT_PLACES } from '#lib/mocks/data.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';

	let query = $state('');
	const recent = $derived(
		RECENT_PLACES.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
	);

	// The screen after choosing a destination isn't sketched yet
	function choose(name: string) {
		toast.show(`Route to ${name} — next screen not designed yet`);
	}
</script>

<MapView />

<Panel>
	<SearchBar
		placeholder="Where to?"
		bind:value={query}
		onback={() => goto(resolve('/map'))}
		onsubmit={(v) => v.trim() && choose(v.trim())}
	/>

	<div class="chips">
		<Chip
			label="Bike-Sharing"
			icon={Bike}
			onclick={() => toast.show('Bike-sharing nearby coming soon')}
		/>
		<Chip
			label="Popular Spots"
			icon={Flame}
			onclick={() => toast.show('Popular spots coming soon')}
		/>
	</div>

	<h3>Recent</h3>
	<ul class="list">
		{#each recent as p (p.name)}
			<RecentItem title={p.name} minutes={p.minutes} km={p.km} onclick={() => choose(p.name)} />
		{:else}
			<li class="empty">No recent places match “{query}”</li>
		{/each}
	</ul>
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
</style>
