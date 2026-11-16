<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from './Logo.svelte';
</script>

<header class="header">
	<a href={resolve('/')} aria-label="WheelFindAWay home"><Logo height={22} /></a>
</header>

<style>
	.header {
		flex: none;
		display: flex;
		align-items: center;
		height: calc(var(--header-h) + var(--safe-top));
		padding: var(--safe-top) var(--sp-4) 0;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		z-index: 20;
	}
	a {
		display: flex;
		text-decoration: none;
	}
</style>
