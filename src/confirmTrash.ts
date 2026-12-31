import { App, Modal, Setting } from "obsidian";

/**
 * Asks before a drag-and-drop onto the Trash button moves items to the
 * trash (#16, 1.0.80). Nothing is trashed unless the user confirms.
 */
export class ConfirmTrashModal extends Modal {
	private confirmed = false;

	constructor(
		app: App,
		private readonly count: number,
		private readonly onConfirm: () => void
	) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle(this.count === 1 ? "Move this item to trash?" : `Move ${this.count} items to trash?`);
		new Setting(contentEl)
			.addButton((btn) =>
				btn.setButtonText("Cancel").onClick(() => this.close())
			)
			.addButton((btn) =>
				btn
					.setButtonText("Move to trash")
					.setWarning()
					.onClick(() => {
						this.confirmed = true;
						this.close();
					})
			);
	}

	onClose() {
		this.contentEl.empty();
		if (this.confirmed) this.onConfirm();
	}
}
