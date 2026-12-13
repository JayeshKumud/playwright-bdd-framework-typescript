import { Locator, Page } from '@playwright/test';
import { healingPage, plainPage } from '../../library/healing/HealingPage';

/**
 * The help button and the help window it opens.
 *
 * @example
 * const help = await windows.current().shared().help().open();
 */
export class Help {
    /** The window; its locators heal. */
    private readonly page: Page;
    /** The window; its locators never heal. */
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
        this.page = healingPage(page, 'Help');
    }

    /** The help button. */
    button(): Locator {
        return this.page.getByRole('button', { name: 'Help', exact: true });
    }

    /** Clicks the help button and returns the help window it opens, loaded. The current window stays current. */
    async open(): Promise<Page> {
        const [help] = await Promise.all([this.plainPage.waitForEvent('popup'), this.button().click()]);
        await help.waitForLoadState();
        return help;
    }
}
