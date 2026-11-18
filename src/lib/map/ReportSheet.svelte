<script lang="ts">
	// Report flow: pick a type → take a photo (required) → optional description → Report.
	// The photo came out of usability testing: text alone didn't say what the hazard
	// was or how bad, and a photo lets other riders check it for themselves.
	// The report is pinned where the rider is (or the map centre without GPS).
	import { Camera, X } from '@lucide/svelte';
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
	let photo = $state<File | null>(null);
	/** local preview of `photo` (an object URL, released when replaced or closed) */
	let preview = $state<string | null>(null);

	const chosen = $derived(HAZARD_KINDS.find((k) => k.kind === kind));

	function setPhoto(file: File | null) {
		if (preview) URL.revokeObjectURL(preview);
		photo = file;
		preview = file ? URL.createObjectURL(file) : null;
	}

	function onPhoto(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0] ?? null;
		e.currentTarget.value = ''; // so picking the same photo again still fires
		if (!file) return;
		if (!file.type.startsWith('image/')) return toast.show('That isn’t a photo');
		setPhoto(file);
	}

	function close() {
		open = false;
		kind = null;
		description = '';
		setPhoto(null);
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
		if (!kind) return;
		if (!photo) return toast.show('Take a photo of it first');
		if (!where) return toast.show('Waiting for your location…');
		sending = true;
		try {
			// close() clears the form, so keep what was sent before calling it
			const sentKind = kind;
			const sentDescription = description.trim();
			const { id, photo_url } = await reportHazard(sentKind, sentDescription, where, photo);
			const now = new Date().toISOString();
			close();
			hazards.reported({
				id,
				user_id: auth.user?.id ?? '',
				kind: sentKind,
				description: sentDescription,
				photo_url,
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
			<!-- capture: phones open the back camera straight away; laptops pick a file -->
			<label class="photo" class:has={preview}>
				<input
					class="visually-hidden"
					type="file"
					accept="image/*"
					capture="environment"
					disabled={sending}
					onchange={onPhoto}
				/>
				{#if preview}
					<img src={preview} alt="Your photo of the {chosen.label.toLowerCase()}" />
					<span class="retake"><Camera size={16} /> Retake</span>
				{:else}
					<Camera size={28} />
					<span>Take a photo <small>(required)</small></span>
				{/if}
			</label>
			<label class="visually-hidden" for="hazard-desc">Description</label>
			<textarea
				id="hazard-desc"
				placeholder="Add a description (optional)"
				maxlength="280"
				rows="3"
				bind:value={description}></textarea>
			<div class="buttons">
				<button type="button" class="btn primary" disabled={sending || !photo} onclick={send}>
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
	.photo {
		position: relative;
		height: 150px;
		margin-bottom: var(--sp-3);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--sp-1);
		border: 1.5px dashed var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
		font-weight: 700;
		cursor: pointer;
		overflow: hidden;
	}
	.photo small {
		color: var(--text-muted);
		font-weight: 500;
	}
	.photo.has {
		border-style: solid;
	}
	.photo img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.retake {
		position: absolute;
		right: var(--sp-2);
		bottom: var(--sp-2);
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px var(--sp-2);
		border-radius: 999px;
		background: rgb(0 0 0 / 0.6);
		color: #fff;
		font-size: var(--fs-xs);
	}
	.photo:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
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
