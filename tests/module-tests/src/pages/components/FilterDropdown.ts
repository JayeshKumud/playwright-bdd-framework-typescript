import { Locator, Page } from '@playwright/test';
import { healingPage } from '../../library/healing/HealingPage';

/**
 * A filter dropdown, found by its label.
 *
 * @example
 * await windows.current().shared().filterDropdown('TEST1').open();
 * const value = await windows.current().shared().filterDropdown('TEST1').value();
 */
export class FilterDropdown {
    /** The window; its locators heal. */
    private readonly page: Page;

    /**
     * @param page - the window to search
     * @param label - the dropdown's label, exactly as shown
     */
    constructor(
        page: Page,
        private readonly label: string,
    ) {
        this.page = healingPage(page, 'FilterDropdown');
    }

    /** The dropdown's input. */
    input(): Locator {
        return this.page
            .locator('.dropdownV2-container', { has: this.page.getByText(this.label, { exact: true }) })
            .getByTestId('dropdown-v2-input');
    }

    /** Clicks the dropdown's input, which opens it. */
    async open(): Promise<void> {
        await this.input().click();
    }

    /** The value the dropdown shows. */
    async value(): Promise<string> {
        return this.input().inputValue();
    }
}
