import { Locator, Page } from '@playwright/test';
import { Logger } from '../../../core/log';
import { healingPage, plainPage } from '../../../library/healing/HealingPage';
import { PageLoad } from './PageLoad';

const log = Logger.of(__filename);

/** How long the open list is given to show the option before the menu is reopened or the step fails. */
const OPTION_TIMEOUT_MS = 5_000;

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
    /** The same window, never healing: the menu's list and options are there or not, healing would pick another. */
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.page = healingPage(page, 'Dropdowns');
        this.plainPage = plainPage(page);
    }

    // The dropdown menu

    /** The window's dropdown menu button, by its test id "dropdown-menu-button", whatever its text. */
    menuButton(): Locator {
        return this.page.getByTestId('dropdown-menu-button');
    }

    /** The open dropdown menu's list (never healed). */
    menuList(): Locator {
        return this.plainPage.getByRole('list', { name: 'Dropdown Menu' });
    }

    /**
     * An option of the open dropdown menu, by its role and exact name (never healed).
     *
     * @param option - its text, exactly as shown
     */
    option(option: string): Locator {
        return this.menuList().getByRole('option', { name: option, exact: true });
    }

    /**
     * Opens the dropdown menu and clicks an option. The menu is reopened once only when its list closed by itself
     * (it sometimes does right after opening). When the list is open but has no such option, the menu is closed and
     * the step fails at once, listing the options it shows.
     *
     * @param option - its text, exactly as shown
     * @throws Error if the open list has no such option
     */
    async select(option: string): Promise<void> {
        let reopened = false;
        await this.menuButton().click();
        if (!(await this.showsOption(option))) {
            await this.failIfListOpenWithout(option);
            await this.reopen(option);
            reopened = true;
        }
        try {
            await this.option(option).click({ timeout: OPTION_TIMEOUT_MS });
        } catch (notClicked) {
            if (reopened || (await this.menuList().isVisible())) throw notClicked; // open list: reopening would not help
            await this.reopen(option);
            await this.option(option).click();
        }
    }

    /** Whether the option shows within OPTION_TIMEOUT_MS. */
    private async showsOption(option: string): Promise<boolean> {
        return this.option(option)
            .waitFor({ timeout: OPTION_TIMEOUT_MS })
            .then(() => true)
            .catch(() => false);
    }

    /** Opens the menu again after its list closed by itself. */
    private async reopen(option: string): Promise<void> {
        log.info('The dropdown menu closed before "{}" was clicked: opening it again', option);
        await this.menuButton().click();
    }

    /** When the list is open without the option: closes the menu, else its wrapper blocks every later click, and fails. */
    private async failIfListOpenWithout(option: string): Promise<void> {
        if (!(await this.menuList().isVisible())) return;
        const shown = (await this.menuList().getByRole('option').allInnerTexts()).map((text) => text.trim());
        await this.plainPage.keyboard.press('Escape');
        throw new Error(`The dropdown menu has no option "${option}". Options: ${JSON.stringify(shown)}`);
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
