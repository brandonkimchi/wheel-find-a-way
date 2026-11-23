<script lang="ts">
	// What you see when you tap a hazard pin: the reporter's photo, the type,
	// their description, and how fresh the report is.
	import { X } from '@lucide/svelte';
	import HazardBadge from '#lib/components/HazardBadge.svelte';
	import HazardPhoto from '#lib/components/HazardPhoto.svelte';
	import { kindInfo, type Hazard } from '#lib/services/hazards.ts';

	let { hazard, onclose }: { hazard: Hazard; onclose: () => void } = $props();

	const info = $derived(kindInfo(hazard.kind));

	function ago(iso: string) {
		const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins} min ago`;
		const hours = Math.round(mins / 60);
		if (hours < 24) return `${hours} h ago`;
		const days = Math.round(hours / 24);
		return days === 1 ? 'yesterday' : `${days} days ago`;
	}
</script>

<div class="backdrop" role="presentation" onclick={onclose}></div>
<div class="card" role="dialog" aria-modal="true" aria-labelledby="hazard-card-title">
	<div class="head">
		<h2 id="hazard-card-title"><HazardBadge kind={hazard.kind} /> {info.label}</h2>
		<button type="button" class="close" aria-label="Close" onclick={onclose}>
			<X size={22} />
		</button>
	</div>
	{#if hazard.photo_url}
		<HazardPhoto url={hazard.photo_url} label={info.label} height={200} />
	{/if}
	{#if hazard.description}<p class="desc">{hazard.description}</p>{/if}
	<p class="meta">
		Reported {ago(hazard.created_at)}
		{#if hazard.yes_votes}· confirmed by {hazard.yes_votes}
			{hazard.yes_votes === 1 ? 'rider' : 'riders'}{/if}
	</p>
</div>

<style>
	.backdrop {
		position: absolute;
		inset: 0;
		background: rgb(18 26 22 / 0.35);
		z-index: 30;
	}
	.card {
		position: absolute;
		left: var(--sp-3);
		right: var(--sp-3);
		bottom: var(--sp-3);
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		padding: var(--sp-4);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow);
		z-index: 31;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin: 0;
		font-size: var(--fs-md);
	}
	.close {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		margin: calc(-1 * var(--sp-2));
		border: none;
		background: none;
		cursor: pointer;
	}
	.desc {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.meta {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
</style>
