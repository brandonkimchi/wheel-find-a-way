<script lang="ts">
	// Profile — not in the iteration 2 sketches yet
	import { CircleUser } from '@lucide/svelte';
</script>

<div class="profile">
	<CircleUser size={72} strokeWidth={1.4} />
	<h2>Your profile</h2>
	<p>Saved routes, ride history and settings will live here.</p>
</div>

<style>
	.profile {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		padding: var(--sp-5);
		text-align: center;
		color: var(--text-muted);
	}
	h2 {
		margin: 0;
		color: var(--text);
	}
	p {
		margin: 0;
		max-width: 260px;
	}
</style>
