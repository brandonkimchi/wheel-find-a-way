<script lang="ts">
	// The study task, floating under the header for participants only (opened through
	// a study link, see src/lib/stores/study.svelte.ts). Once the report has been
	// removed, it shows how long the task took: Report tapped → report removed.
	import { ClipboardList, ChevronDown, ChevronUp, Timer } from '@lucide/svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { study } from '#lib/stores/study.svelte.ts';

	let hidden = $state(false);
	const onMap = $derived(page.url.pathname.startsWith('/map'));
	const seconds = $derived(
		study.participant?.ms != null ? (study.participant.ms / 1000).toFixed(1) : null
	);
</script>

{#if study.participant}
	<section class="study" class:done={!!seconds} aria-label="Study task">
		{#if seconds}
			<h2>Task complete, thank you!</h2>
			<p class="small">Your time</p>
			<p class="time"><Timer size={28} /> {seconds} s</p>
			<p class="small">
				Please screenshot this or write it down. Participant
				<b class="pid">{study.participant.pid}</b>
			</p>
			<button type="button" class="secondary" onclick={() => study.again()}>Start again</button>
		{:else}
			<button type="button" class="head" onclick={() => (hidden = !hidden)}>
				<ClipboardList size={18} />
				<h2>Your task</h2>
				{#if hidden}<ChevronDown size={18} />{:else}<ChevronUp size={18} />{/if}
			</button>
			{#if !hidden}
				<p class="small">If asked for your location, allow it.</p>
				<ol>
					<li>Tap <b>Report</b> on the map and report the hazard at your current location.</li>
					<li>
						Right after, you notice you put it in the wrong place. <b>Remove your report</b>.
					</li>
				</ol>
				<p class="small">
					The timer starts when you tap Report. Please be as quick and accurate as you can.
				</p>
				{#if !onMap}
					<a class="primary" href={resolve('/map')}>Go to the map</a>
				{/if}
			{/if}
		{/if}
	</section>
{/if}

<style>
	.study {
		position: absolute;
		top: calc(var(--header-h) + var(--safe-top) + var(--sp-2));
		left: var(--sp-3);
		right: var(--sp-3);
		z-index: 25;
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		padding: var(--sp-3);
		border: 1.5px solid var(--accent);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.study.done {
		z-index: 40;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.head h2 {
		flex: 1;
		text-align: left;
	}
	h2 {
		margin: 0;
		font-size: var(--fs-md);
	}
	ol {
		margin: 0;
		padding-left: 1.3em;
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
	}
	.small {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.pid {
		white-space: nowrap;
	}
	.time {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		margin: 0;
		padding: var(--sp-2);
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text);
		font-size: var(--fs-xl);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}
	.primary,
	.secondary {
		display: block;
		padding: var(--sp-3);
		border-radius: var(--radius);
		font: inherit;
		font-weight: 700;
		text-align: center;
		text-decoration: none;
		cursor: pointer;
	}
	.primary {
		border: none;
		background: var(--accent);
		color: var(--accent-ink);
	}
	.secondary {
		border: 1.5px solid var(--border-strong);
		background: var(--surface);
		color: var(--text);
	}
</style>
