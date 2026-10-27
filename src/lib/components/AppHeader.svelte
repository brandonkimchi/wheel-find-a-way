<script lang="ts">
	let { section }: { section: string } = $props();
</script>

<header class="header">
	<span class="brand">WheelFindAWay</span>
	<span class="sep" aria-hidden="true">–</span>
	<span class="section">{section}</span>
</header>

<style>
	.header {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		height: calc(var(--header-h) + var(--safe-top));
		padding: var(--safe-top) var(--sp-4) 0;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		font-size: var(--fs-lg);
		z-index: 20;
	}
	.brand {
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--accent);
	}
	.sep {
		color: var(--text-muted);
	}
	.section {
		font-weight: 600;
	}
</style>
