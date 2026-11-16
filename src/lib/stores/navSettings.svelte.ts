/**
 * Navigation Settings (gear icon on the Navigate screen).
 * Remembered on this device only; storage can be unavailable (private mode), so
 * every read/write is guarded and the defaults always work.
 */
const KEY = 'wfaw.navSettings';

interface Settings {
	/** show bike parking around the destination after planning */
	showParking: boolean;
	/** rank route choices by least riding on roads */
	avoidRoads: boolean;
}

const DEFAULTS: Settings = { showParking: true, avoidRoads: false };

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

	save() {
		try {
			localStorage.setItem(
				KEY,
				JSON.stringify({ showParking: this.showParking, avoidRoads: this.avoidRoads })
			);
		} catch {
			// not remembered, but still applies for this visit
		}
	}
}

export const navSettings = new NavSettings();
