<script lang="ts">
	import { toast } from '#lib/stores/toast.svelte.ts';
</script>

{#if toast.message}
	<div class="toast" role="status">{toast.message}</div>
{/if}

<style>
	.toast {
		position: absolute;
		left: 50%;
		bottom: calc(var(--tabbar-h) + var(--safe-bottom) + var(--sp-4));
		transform: translateX(-50%);
		max-width: calc(100% - 32px);
		padding: var(--sp-3) var(--sp-4);
		border-radius: var(--radius);
		background: var(--text);
		color: var(--surface);
		font-size: var(--fs-sm);
		font-weight: 600;
		box-shadow: var(--shadow);
		z-index: 50;
		animation: pop 0.18s ease-out;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translate(-50%, 8px);
		}
	}
</style>
