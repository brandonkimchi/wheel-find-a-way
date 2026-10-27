<script lang="ts">
	import { Construction, CircleAlert, Car, Ellipsis, X } from '@lucide/svelte';
	import { toast } from '#lib/stores/toast.svelte.ts';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	// Not in the sketches yet — a minimal version so the Report button does something testable.
	const TYPES = [
		{ label: 'Obstruction', icon: Car },
		{ label: 'Road works', icon: Construction },
		{ label: 'Hazard', icon: CircleAlert },
		{ label: 'Other', icon: Ellipsis }
	];

	function report(label: string) {
		open = false;
		toast.show(`${label} reported — thanks!`);
	}
</script>

{#if open}
	<div class="backdrop" role="presentation" onclick={() => (open = false)}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="report-title">
		<div class="head">
			<h2 id="report-title">Report an issue here</h2>
			<button class="close" type="button" aria-label="Close" onclick={() => (open = false)}>
				<X size={22} />
			</button>
		</div>
		<div class="grid">
			{#each TYPES as t (t.label)}
				<button type="button" class="type" onclick={() => report(t.label)}>
					<t.icon size={26} />
					{t.label}
				</button>
			{/each}
		</div>
	</div>
{/if}

<style>
	.backdrop {
		position: absolute;
		inset: 0;
		background: rgb(18 26 22 / 0.35);
		z-index: 30;
	}
	.sheet {
		position: absolute;
		left: var(--sp-3);
		right: var(--sp-3);
		bottom: var(--sp-3);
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
		margin-bottom: var(--sp-3);
	}
	h2 {
		margin: 0;
		font-size: var(--fs-md);
	}
	.close {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		border: none;
		background: none;
		cursor: pointer;
	}
	.grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--sp-2);
	}
	.type {
		min-height: 72px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--sp-1);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--fs-sm);
		font-weight: 600;
		cursor: pointer;
	}
</style>
