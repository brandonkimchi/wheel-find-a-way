/**
 * A study participant: someone who opened the app through a study link,
 *   /map?study          (an ID is made up for them, e.g. P-4k2x)
 *   /map?study=P07      (you choose their ID)
 * or a Prolific link (?PROLIFIC_PID=…). It's kept in the browser so it survives
 * moving between screens. The study card (StudyCard.svelte) shows the task, then
 * how long it took; the time is also saved to task_timings (src/lib/usability.ts),
 * with the participant ID in its prolific_pid column.
 */
interface Participant {
	pid: string;
	/** the ID was made up here (so "Start again" makes a new one for the next person) */
	auto: boolean;
	/** Report tapped → report removed, once the task is done */
	ms: number | null;
}

const KEY = 'wfaw.study';

function newId(): string {
	return 'P-' + crypto.randomUUID().slice(0, 4);
}

function fromLink(): Participant | null {
	const q = new URLSearchParams(window.location.search);
	// PROLIFIPID too: a typo'd parameter name in the Prolific study settings
	const given = q.get('PROLIFIC_PID') ?? q.get('PROLIFIPID') ?? q.get('study');
	if (given === null) return null;
	const pid = given.trim();
	return pid ? { pid, auto: false, ms: null } : { pid: newId(), auto: true, ms: null };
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
	}

	/** columns for task_timings (empty for anyone not in the study) */
	get ids() {
		return this.participant ? { prolific_pid: this.participant.pid } : {};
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
		this.participant = { pid: p.auto ? newId() : p.pid, auto: p.auto, ms: null };
		this.#save();
	}

	#save() {
		if (this.participant) localStorage.setItem(KEY, JSON.stringify(this.participant));
	}
}

export const study = new StudyState();
