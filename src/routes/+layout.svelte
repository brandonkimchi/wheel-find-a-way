<script lang="ts">
	import '#lib/styles/app.css';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import OfflineBanner from '#lib/components/OfflineBanner.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import Toast from '#lib/components/Toast.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<title>WheelFindAWay</title>
</svelte:head>

<div class="app">
	<AppHeader />
	<OfflineBanner />
	<main class="screen">
		{@render children()}
	</main>
	<TabBar />
	<Toast />
</div>

<style>
	.screen {
		position: relative;
		flex: 1;
		min-height: 0; /* lets children scroll / fill instead of overflowing */
		display: flex;
		flex-direction: column;
	}
</style>
