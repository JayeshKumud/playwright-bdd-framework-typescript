import { expect, Locator, Page } from '@playwright/test';
import { plainPage } from '../../../library/healing/HealingPage';

/**
 * The app's checkboxes, of both kinds (React Aria's `data-v2="checkbox"` and `.checkbox-container`), found by the whole
 * text of their label. The real input may be hidden, so its state is read from it but the visible label is clicked.
 * Never healed: a similar checkbox must not replace another. Checkboxes in a grid's rows are found with
 * `agGrid().elements(match, 'checkbox')` instead.
 *
 * @example
 * await this.shared().checkbox().check('Item A');
 * await this.shared().checkbox().verifyChecked('Item A');
 */
export class Checkbox {
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
    }

    /**
     * The checkbox input itself, so Playwright's `isChecked()` and `toBeChecked()` work on it. To tick it use
     * {@link check}, which also works when the input is hidden.
     *
     * @param label - the label's whole text, capitals included
     */
    byLabel(label: string): Locator {
        return this.plainPage.getByLabel(label, { exact: true }).and(this.plainPage.locator('input[type="checkbox"]'));
    }

    /**
     * Waits until the checkbox is ticked; never clicks.
     *
     * @throws Error if there is no such checkbox, or it stays unticked
     */
    async verifyChecked(label: string): Promise<void> {
        await expect(this.byLabel(label), `the checkbox "${label}" is ticked`).toBeChecked();
    }

    /**
     * Waits until the checkbox is there and not ticked; never clicks.
     *
     * @throws Error if there is no such checkbox, or it stays ticked
     */
    async verifyUnchecked(label: string): Promise<void> {
        await expect(this.byLabel(label), `the checkbox "${label}" is not ticked`).toBeChecked({ checked: false });
    }

    /**
     * Whether the checkbox is ticked now; waits only for the checkbox to be there.
     *
     * @throws Error if there is no such checkbox
     */
    async isChecked(label: string): Promise<boolean> {
        return this.byLabel(label).isChecked();
    }

    /**
     * Ticks the checkbox and checks it is; nothing is clicked if it is ticked already.
     *
     * @throws Error if there is no such checkbox, or it stays unticked
     */
    async check(label: string): Promise<void> {
        await this.set(label, true);
    }

    /**
     * Unticks the checkbox and checks it is; nothing is clicked if it is not ticked.
     *
     * @throws Error if there is no such checkbox, or it stays ticked
     */
    async uncheck(label: string): Promise<void> {
        await this.set(label, false);
    }

    /**
     * Clicks the label around the checkbox if it is not in the wanted state, then waits until it is. The label takes the
     * click whether the input is hidden or lies, invisible, over the text.
     */
    private async set(label: string, checked: boolean): Promise<void> {
        if ((await this.isChecked(label)) !== checked) {
            await this.byLabel(label).locator('xpath=ancestor::label[1]').click();
        }
        await (checked ? this.verifyChecked(label) : this.verifyUnchecked(label));
    }
}
