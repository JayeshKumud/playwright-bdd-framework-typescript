import { expect, Locator, Page } from '@playwright/test';
import { plainPage } from '../../../library/healing/HealingPage';

/**
 * The dialog that is open in the window, of either kind (`role="dialog" data-slot="dialog"`, or the modal box
 * `data-testid="modal-box"` while it has the class `show`), with a title (h1), a text (p) and buttons.
 * Everything is looked for inside the dialog, so a Cancel button of the page behind it is never clicked. Never healed:
 * Continue must not replace Cancel.
 *
 * @example
 * const dialog = this.shared().dialog();
 * await dialog.verifyTitle('Title A');
 * await dialog.verifyText('Text A');
 * await dialog.clickContinue();
 * await dialog.verifyClosed();
 */
export class Dialog {
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
    }

    /** The open dialog, for anything this class does not offer. */
    root(): Locator {
        return this.plainPage.locator('[role="dialog"][data-slot="dialog"], [data-testid="modal-box"].show');
    }

    /**
     * Waits until the dialog appears.
     *
     * @param timeout - its own wait in ms, for a dialog that takes longer; without it, the usual wait of `expect`
     */
    async waitUntilOpen(timeout?: number): Promise<void> {
        await expect(this.root(), `the dialog is open, on ${this.plainPage.url()}`).toBeVisible({ timeout });
    }

    /** Waits until the dialog's title, its h1, is exactly this text. */
    async verifyTitle(title: string): Promise<void> {
        await expect(this.root().locator('h1'), 'the title of the dialog').toHaveText(title);
    }

    /** Waits until the dialog's first paragraph is exactly this text (line breaks and extra spaces aside). */
    async verifyText(text: string): Promise<void> {
        await expect(this.root().locator('p').first(), 'the text of the dialog').toHaveText(text);
    }

    /** Clicks the button whose data-testid ends in "continue-button", else the one named exactly "Continue". */
    async clickContinue(): Promise<void> {
        await this.clickAction('continue-button', 'Continue');
    }

    /** Clicks the button whose data-testid ends in "cancel-button", else the one named exactly "Cancel". */
    async clickCancel(): Promise<void> {
        await this.clickAction('cancel-button', 'Cancel');
    }

    /**
     * Clicks any button of the dialog.
     *
     * @param button - its exact name
     */
    async click(button: string): Promise<void> {
        await this.named(button).click();
    }

    /** Clicks a button by the end of its data-testid (it stays the same when the text differs), or by its name. */
    private async clickAction(testIdEnd: string, name: string): Promise<void> {
        await this.root().locator(`button[data-testid$="${testIdEnd}"]`).or(this.named(name)).click();
    }

    /** The dialog's button with exactly this name. */
    private named(button: string): Locator {
        return this.root().getByRole('button', { name: button, exact: true });
    }

    /** Waits until no dialog is open: after {@link clickContinue} or {@link clickCancel}. */
    async verifyClosed(): Promise<void> {
        await expect(this.root(), 'open dialogs').toHaveCount(0);
    }
}
