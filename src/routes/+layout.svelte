<script lang="ts">
	import '#lib/styles/app.css';
	import { page } from '$app/state';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import Toast from '#lib/components/Toast.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const section = $derived.by(() => {
		const p = page.url.pathname;
		if (p === '/map/plan') return 'Route Planner';
		if (p.startsWith('/map')) return 'Map View';
		if (p === '/profile/saved') return 'Saved Routes';
		if (p === '/profile/friends') return 'Friends';
		if (p === '/profile/hazards') return 'Reported Hazards';
		if (p === '/profile/reviews') return 'My Reviews';
		if (p === '/profile/settings') return 'Settings';
		if (p.startsWith('/profile') || p.startsWith('/people')) return 'Profile';
		if (p === '/login' || p === '/signup') return 'Login';
		return 'Home Feed';
	});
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
