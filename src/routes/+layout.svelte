<script lang="ts">
	import '#lib/styles/app.css';
	import { page } from '$app/state';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import Toast from '#lib/components/Toast.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const section = $derived(
		page.url.pathname.startsWith('/map')
			? 'Map View'
			: page.url.pathname.startsWith('/profile')
				? 'Profile'
				: page.url.pathname === '/login' || page.url.pathname === '/signup'
					? 'Login'
					: 'Home Feed'
	);
</script>

<svelte:head>
	<title>WheelFindAWay · {section}</title>
</svelte:head>

<div class="app">
	<AppHeader {section} />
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
