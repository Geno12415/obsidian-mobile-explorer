import { App, Modal, Setting } from "obsidian";

/**
 * The line under the question that says where a deleted item goes. It follows
 * the vault's own "Deleted files" setting (trashOption), the same choice the
 * core dialog follows. Obsidian's own trash is the default.
 */
export function trashPolicyNote(option: unknown): string {
	if (option === "system") return "It will be moved to your system trash.";
	if (option === "none") return "It will be permanently deleted.";
	return 'It will be moved to your Obsidian trash, which is located in the ".trash" hidden folder in your vault.';
}

/**
 * Asks before several selected or dragged items are deleted (1.0.90). Looks
 * like Obsidian's own "Delete file" dialog: a title, the question, a second
 * paragraph about where the items go, and Cancel (accent) and Delete (warning)
 * buttons. Cancel deletes nothing. One item is asked with Obsidian's own
 * dialog instead (see confirmDelete in view.ts).
 */
export class ConfirmTrashModal extends Modal {
	private confirmed = false;

	constructor(
		app: App,
		private readonly count: number,
		private readonly onConfirm: () => void,
		/** What the selected folders hold, shown under the question. */
		private readonly detail = "",
		/** Where deleted items go (the vault's trashOption). */
		private readonly policy: unknown = undefined
	) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		this.setTitle(`Delete ${this.count} items`);
		contentEl.createEl("p", {
			text: `Are you sure you want to delete ${this.count} items?`,
		});
		if (this.detail) contentEl.createEl("p", { text: this.detail });
		contentEl.createEl("p", { text: trashPolicyNote(this.policy) });
		new Setting(contentEl)
			.addButton((btn) =>
				btn
					.setButtonText("Cancel")
					.setCta()
					.onClick(() => this.close())
			)
			.addButton((btn) =>
				btn
					.setButtonText("Delete")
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
