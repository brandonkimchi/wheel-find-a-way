<script lang="ts">
	import {
		ArrowUp,
		ArrowUpLeft,
		ArrowUpRight,
		CornerUpLeft,
		CornerUpRight,
		Flag,
		Navigation
	} from '@lucide/svelte';
	import { formatDistance } from '#lib/geo.ts';
	import type { Maneuver, RouteStep } from '#lib/types.ts';

	let { steps }: { steps: RouteStep[] } = $props();

	const ICONS = {
		depart: Navigation,
		straight: ArrowUp,
		left: CornerUpLeft,
		right: CornerUpRight,
		'slight-left': ArrowUpLeft,
		'slight-right': ArrowUpRight,
		arrive: Flag
	} satisfies Record<Maneuver, unknown>;
</script>

<!-- Turn-by-turn list: icon · instruction · distance -->
<ol class="steps">
	{#each steps as s, i (i)}
		{@const Icon = ICONS[s.maneuver]}
		<li>
			<Icon size={20} />
			<span class="instruction">{s.instruction}</span>
			{#if s.distance > 0}<span class="dist">{formatDistance(s.distance)}</span>{/if}
		</li>
	{/each}
</ol>

<style>
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		min-height: 44px;
		padding: var(--sp-1) 0;
		border-bottom: 1px solid var(--border);
		font-size: var(--fs-sm);
	}
	li > :global(svg) {
		flex: none;
		color: var(--accent);
	}
	.instruction {
		flex: 1;
	}
	.dist {
		color: var(--text-muted);
		white-space: nowrap;
	}
</style>
