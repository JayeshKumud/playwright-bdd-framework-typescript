import { Locator, Page } from '@playwright/test';
import { healingPage } from '../../../library/healing/HealingPage';
import { PageLoad } from './PageLoad';

/**
 * The window's dropdowns: the dropdown menu and its options, and the filter dropdowns, found by their label.
 *
 * @example
 * await windows.current().shared().dropdowns().select('Unique Window');
 * await windows.current().shared().dropdowns().openFilter('TEST1');
 * const value = await windows.current().shared().dropdowns().filterValue('TEST1');
 */
export class Dropdowns {
    /** The window; its locators heal. */
    private readonly page: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.page = healingPage(page, 'Dropdowns');
    }

    // The dropdown menu

    /** The window's dropdown menu button (its test id starts with "dropdown-menu"). */
    menuButton(): Locator {
        return this.page.locator("button[data-testid^='dropdown-menu']");
    }

    /**
     * An option of the open dropdown menu.
     *
     * @param option - its text, exactly as shown
     */
    option(option: string): Locator {
        return this.page.getByRole('list', { name: 'Dropdown Menu' }).getByText(option, { exact: true });
    }

    /**
     * Opens the dropdown menu and clicks an option; tries once more if the list closed first.
     *
     * @param option - its text, exactly as shown
     */
    async select(option: string): Promise<void> {
        try {
            await this.menuButton().click();
            await this.option(option).click({ timeout: 5_000 });
        } catch {
            await this.menuButton().click();
            await this.option(option).click();
        }
    }

    /**
     * {@link select}, then waits until the window has finished loading ({@link PageLoad}).
     *
     * @param option - its text, exactly as shown
     */
    async selectAndWait(option: string): Promise<void> {
        await this.select(option);
        await new PageLoad(this.page).waitUntilReady();
    }

    // The filter dropdowns

    /**
     * The input of the filter dropdown with this label.
     *
     * @param label - the dropdown's label, exactly as shown
     */
    filterInput(label: string): Locator {
        return this.page
            .locator('.dropdownV2-container', { has: this.page.getByText(label, { exact: true }) })
            .getByTestId('dropdown-v2-input');
    }

    /**
     * Clicks the filter dropdown's input, which opens it.
     *
     * @param label - the dropdown's label, exactly as shown
     */
    async openFilter(label: string): Promise<void> {
        await this.filterInput(label).click();
    }

    /**
     * The value the filter dropdown shows.
     *
     * @param label - the dropdown's label, exactly as shown
     */
    async filterValue(label: string): Promise<string> {
        return this.filterInput(label).inputValue();
    }
}
