<script lang="ts">
	import { ParkingSquare, Umbrella } from '@lucide/svelte';
	import { formatDistance } from '#lib/geo.ts';
	import type { BikeParking } from '#lib/types.ts';

	interface Props {
		spot: BikeParking;
		/** number badge matching the pin on the map */
		index: number;
		onclick?: () => void;
	}

	let { spot, index, onclick }: Props = $props();
</script>

<!-- One bicycle-parking row: ⓵ Tampines MRT racks · 220 m · 60 racks · sheltered -->
<li>
	<button type="button" {onclick}>
		<span class="badge">{index}</span>
		<span class="text">
			<span class="title">{spot.name}</span>
			<span class="meta">
				<span>{formatDistance(spot.distance)} away</span>
				{#if spot.capacity != null}
					<span><ParkingSquare size={16} /> {spot.capacity} {spot.rackType ?? 'spaces'}</span>
				{:else if spot.rackType}
					<span><ParkingSquare size={16} /> {spot.rackType}</span>
				{/if}
				{#if spot.sheltered}
					<span class="shelter"><Umbrella size={16} /> sheltered</span>
				{/if}
			</span>
		</span>
	</button>
</li>

<style>
	li {
		border-bottom: 1.5px solid var(--border-strong);
	}
	button {
		width: 100%;
		min-height: var(--tap);
		display: flex;
		align-items: flex-start;
		gap: var(--sp-2);
		padding: var(--sp-3) 0;
		border: none;
		background: none;
		text-align: left;
		cursor: pointer;
	}
	.badge {
		flex: none;
		width: 22px;
		height: 22px;
		display: grid;
		place-items: center;
		border: 1.5px solid var(--text);
		border-radius: 50%;
		font-size: var(--fs-xs);
		font-weight: 800;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.title {
		font-weight: 700;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-1) var(--sp-3);
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.meta span {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
	}
	.shelter {
		color: var(--accent);
		font-weight: 600;
	}
</style>
