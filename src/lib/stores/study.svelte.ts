/** from the Prolific study (Study → Completion paths); change it here if the study changes */
const COMPLETION_CODE = 'C1QBBZ5U';

/**
 * A Prolific participant. Prolific opens the app with their IDs in the link
 * (?PROLIFIC_PID=…&STUDY_ID=…&SESSION_ID=…). They're kept in the browser so they
 * survive moving between screens, saved with the task timing (src/lib/usability.ts,
 * the Prolific ID in its participant_id column),
 * and the study card (StudyCard.svelte) sends them back to Prolific when done.
 */
interface Participant {
	pid: string;
	studyId: string | null;
	sessionId: string | null;
	done: boolean;
}

const KEY = 'wfaw.prolific';

function fromLink(): Participant | null {
	const q = new URLSearchParams(window.location.search);
	// PROLIFIPID too: a typo'd parameter name in the Prolific study settings
	const pid = q.get('PROLIFIC_PID') ?? q.get('PROLIFIPID');
	if (!pid) return null;
	return { pid, studyId: q.get('STUDY_ID'), sessionId: q.get('SESSION_ID'), done: false };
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
		// a new link (another session) starts fresh; a reload keeps where they were
		this.participant =
			linked && !(kept?.pid === linked.pid && kept.sessionId === linked.sessionId) ? linked : kept;
		this.#save();
	}

	/** columns for task_timings (empty for anyone not from Prolific) */
	get ids() {
		return this.participant ? { participant_id: this.participant.pid } : {};
	}

	/** where "Return to Prolific" goes */
	readonly returnUrl = `https://app.prolific.com/submissions/complete?cc=${COMPLETION_CODE}`;
	readonly code = COMPLETION_CODE;

	/** the task was done and its timing saved */
	finished() {
		if (!this.participant) return;
		this.participant = { ...this.participant, done: true };
		this.#save();
	}

	#save() {
		if (this.participant) localStorage.setItem(KEY, JSON.stringify(this.participant));
	}
}

export const study = new StudyState();
