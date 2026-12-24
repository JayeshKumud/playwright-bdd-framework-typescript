import { expect, Locator, Page } from '@playwright/test';
import { plainPage } from '../../../library/healing/HealingPage';

/**
 * Checkboxes (React Aria Checkbox, `data-v2="checkbox"`), found by the whole text of their label. The real input is
 * visually hidden, so its state is read from it but the visible label is clicked. Never healed: a similar checkbox must
 * not replace another. Checkboxes in a grid's rows are found with `agGrid().elements(match, 'checkbox')` instead.
 *
 * @example
 * await this.shared().checkbox().check('Item A');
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
     * The checkbox: the element around the input and its label.
     *
     * @param label - the label's whole text, capitals included
     */
    byLabel(label: string): Locator {
        const text = this.plainPage
            .locator('[data-slot="label"]')
            .and(this.plainPage.getByText(label, { exact: true }));
        return this.plainPage.locator('[data-v2="checkbox"]').filter({ has: text });
    }

    /**
     * Whether the checkbox is ticked now; waits only for the checkbox to be there.
     *
     * @throws Error if there is no such checkbox
     */
    async isChecked(label: string): Promise<boolean> {
        return this.input(label).isChecked();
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

    /** Clicks the label if the checkbox is not in the wanted state, then waits until it is. */
    private async set(label: string, checked: boolean): Promise<void> {
        if ((await this.isChecked(label)) !== checked) {
            await this.byLabel(label).locator('[data-slot="label"]').click();
        }
        const message = `the checkbox "${label}" is ${checked ? 'ticked' : 'not ticked'}`;
        await expect(this.input(label), message).toBeChecked({ checked });
    }

    /** The hidden input that holds the state. */
    private input(label: string): Locator {
        return this.byLabel(label).locator('input[type="checkbox"]');
    }
}
