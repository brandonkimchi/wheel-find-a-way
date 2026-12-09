import { supabase } from '#lib/supabase.ts';

/**
 * A study participant: someone who opened the app through a study link,
 *   /map?study          (they get the next participant number: 1, 2, 3, …)
 *   /map?study=P07      (you choose their ID)
 * It's kept in the browser so it survives moving between screens. The study card
 * (StudyCard.svelte) shows their number and the task, then how long it took; the
 * time is also saved to task_timings (src/lib/usability.ts) with the participant ID
 * in its participant_id column, so it can be matched to their form answers.
 */
interface Participant {
	pid: string;
	/** numbered here ("" until the number arrives); "Start again" gets the next one */
	auto: boolean;
	/** Report tapped → report removed, once the task is done */
	ms: number | null;
}

const KEY = 'wfaw.study';

/** if the next number can't be fetched (no signal): a made-up ID, still unique */
function fallbackId(): string {
	return 'P-' + crypto.randomUUID().slice(0, 4);
}

function fromLink(): Participant | null {
	const q = new URLSearchParams(window.location.search);
	const given = q.get('study');
	if (given === null) return null;
	const pid = given.trim();
	return pid ? { pid, auto: false, ms: null } : { pid: '', auto: true, ms: null };
}

function saved(): Participant | null {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? 'null');
	} catch {
		return null;
	}
}

class StudyState {
	participant = $state<Participant | null>(null);

	constructor() {
		if (typeof window === 'undefined') return;
		const linked = fromLink();
		const kept = saved();
		// a reload (or a bare ?study again) keeps where they were; another ID starts fresh
		const same = linked && kept && (linked.auto || linked.pid === kept.pid);
		this.participant = linked && !same ? linked : kept;
		this.#save();
		if (this.participant?.auto && !this.participant.pid) this.#number();
	}

	/** give a new participant the next number (supabase/21_participant_numbers.sql) */
	async #number() {
		let pid = fallbackId();
		if (supabase) {
			const { data, error } = await supabase.rpc('next_participant');
			if (error) console.error('No participant number:', error.message);
			else pid = String(data);
		}
		if (this.participant?.auto && !this.participant.pid) {
			this.participant = { ...this.participant, pid };
			this.#save();
		}
	}

	/** columns for task_timings (empty for anyone not in the study) */
	get ids() {
		return this.participant ? { participant_id: this.participant.pid } : {};
	}

	/** the task is done: show how long it took */
	finished(ms: number) {
		if (!this.participant) return;
		this.participant = { ...this.participant, ms };
		this.#save();
	}

	/** do the task again, e.g. the next person on this phone */
	again() {
		const p = this.participant;
		if (!p) return;
		this.participant = { pid: p.auto ? '' : p.pid, auto: p.auto, ms: null };
		this.#save();
		if (p.auto) this.#number();
	}

	#save() {
		if (this.participant) localStorage.setItem(KEY, JSON.stringify(this.participant));
	}
}

export const study = new StudyState();
