<script lang="ts">
	import type { Snippet } from 'svelte';

	/** The bottom panel under the map in every Map View sketch (with the grab handle on top). */
	let { children, handle = true }: { children: Snippet; handle?: boolean } = $props();
</script>

<section class="panel">
	{#if handle}<span class="handle" aria-hidden="true"></span>{/if}
	<div class="body">
		{@render children()}
	</div>
</section>

<style>
	.panel {
		flex: none;
		max-height: 55%;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border-top: 1.5px solid var(--border-strong);
		border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		margin-top: calc(-1 * var(--radius-lg)); /* overlap the map slightly */
		position: relative;
		z-index: 10;
	}
	.handle {
		align-self: center;
		width: 72px;
		height: 4px;
		margin: var(--sp-2) 0 var(--sp-1);
		border-radius: 2px;
		background: var(--border-strong);
		flex: none;
	}
	.body {
		overflow-y: auto;
		padding: var(--sp-2) var(--sp-4) var(--sp-4);
	}
</style>
