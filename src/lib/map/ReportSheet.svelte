<script lang="ts">
	// Report flow from the sketches: pick a type → add a description → Report.
	// The report is pinned where the rider is (or the map centre without GPS).
	import { X } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		deleteHazard,
		HAZARD_KINDS,
		reportHazard,
		type HazardKind
	} from '#lib/services/hazards.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { hazards } from '#lib/stores/hazards.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import type { LngLat } from '#lib/types.ts';

	interface Props {
		open?: boolean;
		/** where to pin the report, read when it's sent */
		at: () => LngLat | null;
	}

	let { open = $bindable(false), at }: Props = $props();

	let kind = $state<HazardKind | null>(null);
	let description = $state('');
	let sending = $state(false);

	const chosen = $derived(HAZARD_KINDS.find((k) => k.kind === kind));

	function close() {
		open = false;
		kind = null;
		description = '';
	}

	function pick(k: HazardKind) {
		if (!auth.user) {
			close();
			toast.show('Log in to report hazards');
			goto(resolve('/login'));
			return;
		}
		kind = k;
	}

	async function send() {
		const where = at();
		if (!kind || !where) return toast.show('Waiting for your location…');
		sending = true;
		try {
			// close() clears the form, so keep what was sent before calling it
			const sentKind = kind;
			const sentDescription = description.trim();
			const id = await reportHazard(sentKind, sentDescription, where);
			const now = new Date().toISOString();
			close();
			hazards.reported({
				id,
				user_id: auth.user?.id ?? '',
				kind: sentKind,
				description: sentDescription,
				lng: where[0],
				lat: where[1],
				created_at: now,
				yes_votes: 0,
				no_votes: 0,
				last_seen_at: now,
				active: true
			});
			// Wrong type or wrong spot? One tap takes it back before anyone acts on it.
			// If Navigate picked the report up for its reroute card (it clears
			// justReported when it does), the card offers Undo instead, and the toast
			// waits until Reroute / Keep going is chosen.
			setTimeout(() => {
				if (hazards.justReported?.id !== id) return;
				hazards.justReported = null;
				toast.show('Reported. Other riders will see this.', 8000, {
					label: 'Undo',
					onclick: () => undo(id)
				});
			}, 0);
		} catch (e) {
			console.error('Report failed:', e);
			toast.show('Could not send the report');
		} finally {
			sending = false;
		}
	}

	/** Take back a report you just sent. */
	async function undo(id: string) {
		try {
			await deleteHazard(id);
			hazards.withdrawn(id);
			toast.show('Report removed');
		} catch (e) {
			console.error('Undo failed:', e);
			toast.show('Could not remove the report — delete it under Profile → Reported hazards', 4000);
		}
	}
</script>

{#if open}
	<div class="backdrop" role="presentation" onclick={close}></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="report-title">
		{#if !chosen}
			<div class="head">
				<h2 id="report-title">Report</h2>
				<button class="close" type="button" aria-label="Close" onclick={close}>
					<X size={22} />
				</button>
			</div>
			<div class="grid">
				{#each HAZARD_KINDS as t (t.kind)}
					<button type="button" class="type" onclick={() => pick(t.kind)}>
						<span class="tile"><t.icon size={28} /></span>
						{t.label}
					</button>
				{/each}
			</div>
		{:else}
			<h2 id="report-title" class="detail-title">
				<chosen.icon size={20} /> Report {chosen.label}
			</h2>
			<label class="visually-hidden" for="hazard-desc">Description</label>
			<textarea
				id="hazard-desc"
				placeholder="Add a description (optional)"
				maxlength="280"
				rows="4"
				bind:value={description}></textarea>
			<div class="buttons">
				<button type="button" class="btn primary" disabled={sending} onclick={send}>
					{sending ? 'Sending…' : 'Report'}
				</button>
				<button type="button" class="btn" onclick={close}>Cancel</button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.backdrop {
		position: absolute;
		inset: 0;
		background: rgb(18 26 22 / 0.35);
		z-index: 30;
	}
	.sheet {
		position: absolute;
		left: var(--sp-3);
		right: var(--sp-3);
		bottom: var(--sp-3);
		padding: var(--sp-4);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow);
		z-index: 31;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: var(--sp-3);
	}
	h2 {
		margin: 0;
		font-size: var(--fs-md);
	}
	.close {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		border: none;
		background: none;
		cursor: pointer;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--sp-3) var(--sp-2);
	}
	.type {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--sp-1);
		padding: 0;
		border: none;
		background: none;
		font-size: var(--fs-xs);
		font-weight: 600;
		cursor: pointer;
	}
	.tile {
		width: 60px;
		height: 60px;
		display: grid;
		place-items: center;
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.type:active .tile {
		background: var(--surface-2);
	}
	.detail-title {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin-bottom: var(--sp-3);
	}
	textarea {
		width: 100%;
		padding: var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		font: inherit;
		resize: none;
	}
	.buttons {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--sp-2);
		margin-top: var(--sp-3);
	}
	.btn {
		min-height: 44px;
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		font-weight: 700;
		cursor: pointer;
	}
	.btn.primary {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--accent-ink);
	}
	.btn:disabled {
		opacity: 0.6;
	}
</style>
