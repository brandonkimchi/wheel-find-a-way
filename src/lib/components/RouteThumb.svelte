<script lang="ts">
	/** Small static route preview for feed cards: line + start/end pins. */
	let { path }: { path: string } = $props();

	// start and end points are read from the path itself
	const start = $derived(
		path
			.match(/M\s*(-?[\d.]+)\s+(-?[\d.]+)/)
			?.slice(1)
			.map(Number) ?? [0, 0]
	);
	const end = $derived(path.trim().split(/\s+/).slice(-2).map(Number));
</script>

<svg class="thumb" viewBox="0 0 100 50" role="img" aria-label="Route preview">
	<rect width="100" height="50" fill="var(--map-bg)" />
	<path d={path} fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" />
	{@render pin(start[0], start[1], 'var(--text)')}
	{@render pin(end[0], end[1], 'var(--danger)')}
</svg>

{#snippet pin(x: number, y: number, color: string)}
	<g transform="translate({x} {y})">
		<path
			d="M0 0 C-1 -3 -3.2 -4.5 -3.2 -7 A3.2 3.2 0 0 1 3.2 -7 C3.2 -4.5 1 -3 0 0 Z"
			fill={color}
		/>
		<circle cy="-7" r="1.2" fill="var(--surface)" />
	</g>
{/snippet}

<style>
	.thumb {
		display: block;
		width: 100%;
		aspect-ratio: 2;
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
	}
</style>
