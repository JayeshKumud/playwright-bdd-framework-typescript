import { Locator, Page } from '@playwright/test';
import { healingPage } from '../../library/healing/HealingPage';

/**
 * The window's dropdown menu and its options.
 *
 * @example
 * await windows.current().shared().dropdown().select('Unique Window');
 */
export class Dropdown {
    /** The window; its locators heal. */
    private readonly page: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.page = healingPage(page, 'Dropdown');
    }

    /** The window's dropdown button (its test id starts with "dropdown-menu"). */
    button(): Locator {
        return this.page.locator("button[data-testid^='dropdown-menu']");
    }

    /**
     * An option of the open dropdown.
     *
     * @param option - its text, exactly as shown
     */
    option(option: string): Locator {
        return this.page.getByRole('list', { name: 'Dropdown Menu' }).getByText(option, { exact: true });
    }

    /**
     * Opens the dropdown and clicks an option; tries once more if the list closed first.
     *
     * @param option - its text, exactly as shown
     */
    async select(option: string): Promise<void> {
        try {
            await this.button().click();
            await this.option(option).click({ timeout: 5_000 });
        } catch {
            await this.button().click();
            await this.option(option).click();
        }
    }
}
