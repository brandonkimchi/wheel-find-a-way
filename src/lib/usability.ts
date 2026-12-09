import { study } from '#lib/stores/study.svelte.ts';
import { supabase } from '#lib/supabase.ts';

/**
 * Usability test timing: "you spot a hazard, report it, then realise you picked the
 * wrong type and undo it". Measures from tapping Report on the map to the undo
 * going through, and saves one row per undo to `task_timings`
 * (supabase/19_guest_reports.sql) to read in the Supabase table editor.
 *
 *   report_ms  Report tapped → report saved
 *   undo_ms    report saved → undo went through
 *   total_ms   Report tapped → undo went through (the task time)
 *
 * Only a report sent in this visit, after tapping Report, is timed. Opening the
 * sheet and closing it without sending starts the clock again next time.
 */
interface Pending {
	openedAt: number;
	sentAt?: number;
	hazardId?: string;
	kind?: string;
}

let pending: Pending | null = null;

export const reportTimer = {
	/** Report button tapped on the map. */
	opened() {
		pending = { openedAt: Date.now() };
	},

	/** The sheet closed without sending: nothing to time. */
	cancelled() {
		if (pending && !pending.hazardId) pending = null;
	},

	/** The report went through. */
	sent(hazardId: string, kind: string) {
		if (!pending || pending.hazardId) return;
		pending = { ...pending, sentAt: Date.now(), hazardId, kind };
	},

	/** The report was taken back: save how long the whole thing took. */
	async undone(hazardId: string, via: 'toast' | 'reroute card' | 'pin card') {
		const p = pending;
		if (!p?.sentAt || p.hazardId !== hazardId || !supabase) return;
		pending = null;
		const now = Date.now();
		const ids = study.ids;
		// show the participant their time straight away, before it's saved
		study.finished(now - p.openedAt);
		const { error } = await supabase.from('task_timings').insert({
			task: 'report_then_undo',
			hazard_kind: p.kind,
			undo_via: via,
			report_ms: p.sentAt - p.openedAt,
			undo_ms: now - p.sentAt,
			total_ms: now - p.openedAt,
			started_at: new Date(p.openedAt).toISOString(),
			...ids
		});
		if (error) console.error('Timing not saved:', error.message);
	}
};
