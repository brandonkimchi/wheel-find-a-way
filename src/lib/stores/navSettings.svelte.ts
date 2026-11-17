/**
 * Navigation Settings (gear icon on the Navigate screen).
 * Remembered on this device only; storage can be unavailable (private mode), so
 * every read/write is guarded and the defaults always work.
 */
const KEY = 'wfaw.navSettings';

interface Settings {
	/** show bike parking around the destination after planning */
	showParking: boolean;
	/** rank route choices by least riding on roads (prefer park connectors) */
	avoidRoads: boolean;
	/** start a ride recording automatically when navigation starts */
	autoRecord: boolean;
	/**
	 * Development only: the rider starts at the demo origin and every ride is
	 * replayed as fake GPS, so navigation can be demoed and recorded from a chair.
	 */
	simulate: boolean;
	/** the hidden Developer section in Settings has been unlocked (5 taps on the profile photo) */
	devUnlocked: boolean;
}

const DEFAULTS: Settings = {
	showParking: true,
	avoidRoads: false,
	autoRecord: false,
	simulate: false,
	devUnlocked: false
};

function load(): Settings {
	try {
		return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
	} catch {
		return DEFAULTS;
	}
}

class NavSettings {
	#initial = load();
	showParking = $state(this.#initial.showParking);
	avoidRoads = $state(this.#initial.avoidRoads);
	autoRecord = $state(this.#initial.autoRecord);
	/** only ever true in dev builds; a production build ignores the stored value */
	simulate = $state(import.meta.env.DEV && this.#initial.simulate);
	devUnlocked = $state(import.meta.env.DEV && this.#initial.devUnlocked);

	save() {
		try {
			localStorage.setItem(
				KEY,
				JSON.stringify({
					showParking: this.showParking,
					avoidRoads: this.avoidRoads,
					autoRecord: this.autoRecord,
					simulate: this.simulate,
					devUnlocked: this.devUnlocked
				})
			);
		} catch {
			// not remembered, but still applies for this visit
		}
	}
}

export const navSettings = new NavSettings();
