import { expect, Locator, Page } from '@playwright/test';
import { healingPage, plainPage } from '../../library/healing/HealingPage';

/**
 * The window's buttons: any button by its text, keyboard shortcuts, log out.
 *
 * @example
 * await expect(pages.home().shared().buttons().text('Admin')).toBeVisible();
 * await pages.home().shared().buttons().logout();
 */
export class Buttons {
    /** Text of the log out button (home page). */
    static readonly LOG_OUT = 'Log Out';

    /** The window; its locators heal. */
    private readonly page: Page;
    /** The window; its locators never heal. */
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
        this.page = healingPage(page, 'Buttons');
    }

    /**
     * A button by the text it shows.
     *
     * @param text - like `Log Out`, or a role's name
     */
    text(text: string): Locator {
        return this.page.getByRole('button', { name: text, exact: true });
    }

    /** The keyboard shortcuts button. */
    keyboardShortcutsButton(): Locator {
        return this.page.getByRole('button', { name: 'Keyboard shortcuts', exact: true });
    }

    /** The log out button of the home page: `text(Buttons.LOG_OUT)`. */
    logoutButton(): Locator {
        return this.text(Buttons.LOG_OUT);
    }

    /** Clicks the keyboard shortcuts button. */
    async openKeyboardShortcuts(): Promise<void> {
        await this.keyboardShortcutsButton().click();
    }

    /**
     * Logs out: clicks Log Out and waits until the window no longer shows the page it showed (the home page, where
     * log out is).
     *
     * @throws Error if the page is still shown
     */
    async logout(): Promise<void> {
        const before = await this.plainPage.title();
        await this.logoutButton().click();
        await expect(this.plainPage, `the page "${before}" is gone after log out`).not.toHaveTitle(before);
    }
}
