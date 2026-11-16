<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { House, MapPin, User } from '@lucide/svelte';

	const path = $derived(page.url.pathname);
</script>

<nav class="tabbar" aria-label="Main">
	<a
		href={resolve('/')}
		class:active={path === '/'}
		aria-current={path === '/' ? 'page' : undefined}
	>
		<House size={26} strokeWidth={2.2} />
		<span class="label">Home</span>
	</a>
	<a
		href={resolve('/map')}
		class:active={path.startsWith('/map')}
		aria-current={path.startsWith('/map') ? 'page' : undefined}
	>
		<MapPin size={26} strokeWidth={2.2} />
		<span class="label">Map</span>
	</a>
	<a
		href={resolve('/profile')}
		class:active={path.startsWith('/profile') || path.startsWith('/people')}
		aria-current={path.startsWith('/profile') || path.startsWith('/people') ? 'page' : undefined}
	>
		<User size={26} strokeWidth={2.2} />
		<span class="label">Profile</span>
	</a>
</nav>

<style>
	.tabbar {
		flex: none;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		height: calc(var(--tabbar-h) + var(--safe-bottom));
		padding-bottom: var(--safe-bottom);
		background: var(--surface);
		border-top: 1px solid var(--border);
		z-index: 20;
	}
	a {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		color: var(--text-muted);
		text-decoration: none;
		position: relative;
		isolation: isolate;
	}
	.label {
		font-size: var(--fs-xs);
		font-weight: 600;
	}
	/* active tab: tinted pill behind the icon (the hatched cell in the sketches) */
	a.active {
		color: var(--accent);
	}
	a.active::before {
		content: '';
		position: absolute;
		inset: 6px 18%;
		border-radius: var(--radius);
		background: var(--accent-soft);
		z-index: -1;
	}
</style>
