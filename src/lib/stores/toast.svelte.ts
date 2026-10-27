/** Tiny app-wide toast for "not built yet" and confirmation messages. */
class ToastState {
	message = $state<string | null>(null);
	#timer: ReturnType<typeof setTimeout> | undefined;

	show(message: string, ms = 2200) {
		this.message = message;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => (this.message = null), ms);
	}
}

export const toast = new ToastState();
