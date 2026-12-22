import { expect, Locator, Page } from '@playwright/test';
import { healingPage, plainPage } from '../../../library/healing/HealingPage';
import { ContextMenuOption } from './ContextMenuOption';
import { PageLoad } from './PageLoad';

const OPTION_TIMEOUT_MS = 5_000;

/**
 * The window's buttons: help, keyboard shortcuts, log out, any button by its text.
 *
 * @example
 * await windows.current().shared().buttons().verifyHelp('Price - Help Guide');
 * await expect(pages.home().shared().buttons().text('Admin')).toBeVisible();
 * await pages.home().shared().buttons().logout();
 * await windows.current().shared().buttons().rightClickAndSelect('Value A', ContextMenuOption.EDIT);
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

    /** The help button; it opens the help page in a new window. */
    help(): Locator {
        return this.page.getByRole('button', { name: 'Help', exact: true });
    }

    /** The keyboard shortcuts button. */
    keyboardShortcutsButton(): Locator {
        return this.page.getByRole('button', { name: 'Keyboard shortcuts', exact: true });
    }

    /** The log out button of the home page: `text(Buttons.LOG_OUT)`. */
    logoutButton(): Locator {
        return this.text(Buttons.LOG_OUT);
    }

    /**
     * Clicks the button with this text, then waits until the window has finished loading ({@link PageLoad}).
     *
     * @param text - the button's text
     */
    async clickAndWait(text: string): Promise<void> {
        await new PageLoad(this.plainPage).clickAndWait(this.text(text));
    }

    /** Clicks the help button and returns the help window it opens, loaded. The current window stays current. */
    async openHelp(): Promise<Page> {
        const [helpPage] = await Promise.all([this.plainPage.waitForEvent('popup'), this.help().click()]);
        await helpPage.waitForLoadState();
        return helpPage;
    }

    /**
     * Opens help, checks the help page's h1 shows `expectedHeader` (for example "Price - Help Guide") and closes the
     * help page, pass or fail. This window is left as it was.
     *
     * @throws Error if the h1 shows another text
     */
    async verifyHelp(expectedHeader: string): Promise<void> {
        const helpPage = await this.openHelp();
        try {
            await expect(helpPage.locator('h1').first(), 'the help page heading').toHaveText(expectedHeader);
        } finally {
            await helpPage.close();
        }
    }

    /**
     * Right-clicks the button whose name is exactly `buttonText` (anywhere on the page, a grid cell included), then
     * clicks the option of the list that opens whose text is exactly `option`. If the list has no such option it is
     * closed and the call fails, naming the options it shows.
     *
     * @param buttonText - the button's name, like `Value A`
     * @param option - the option, like `ContextMenuOption.EDIT`
     * @throws Error if the list has no such option
     */
    async rightClickAndSelect(buttonText: string, option: ContextMenuOption): Promise<void> {
        await this.page
            .getByRole('button', { name: buttonText, exact: true })
            .locator('visible=true')
            .first()
            .click({ button: 'right' });
        const options = this.plainPage.locator(".ag-menu-option, [role='menuitem']").locator('visible=true');
        const item = options.filter({ has: this.plainPage.getByText(option, { exact: true }) }).first();
        try {
            await item.waitFor({ timeout: OPTION_TIMEOUT_MS });
        } catch (cause) {
            const shown = (await options.allInnerTexts()).map((text) => text.trim()).filter(Boolean);
            await this.plainPage.keyboard.press('Escape');
            throw new Error(
                `After a right click on the button "${buttonText}" the list has no option "${option}". ` +
                    `It shows: ${JSON.stringify(shown)}`,
                { cause },
            );
        }
        await item.click();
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
