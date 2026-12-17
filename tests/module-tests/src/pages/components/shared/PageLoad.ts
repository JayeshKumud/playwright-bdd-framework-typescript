import { expect, Locator, Page } from '@playwright/test';
import { env } from '../../../config/env';
import { plainPage } from '../../../library/healing/HealingPage';

/**
 * Whether a window has finished loading, and clicks that wait for it. Never healed: a loading indicator may rightly be
 * missing.
 *
 * @example
 * await this.shared().pageLoad().waitUntilReady();
 * await windows.current().shared().pageLoad().clickAndWait(link);
 */
export class PageLoad {
    /** Anything that shows a window is still loading. Add the app's own loader here. */
    static readonly INDICATORS =
        "[aria-busy='true'], mat-spinner, mat-progress-spinner, mat-progress-bar, .spinner, .loading, .loader, " +
        '.k-loading-mask, .ngx-spinner-overlay, .blockUI';

    /** The window; its locators never heal. */
    private readonly plainPage: Page;

    /**
     * @param page - the window to watch
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
    }

    /** The visible loading indicators; never healed. */
    indicators(): Locator {
        return this.plainPage.locator(PageLoad.INDICATORS).filter({ visible: true });
    }

    /**
     * Clicks an element that loads a page (a link, a menu option, a Save that reloads) and waits until the window has
     * finished loading, as {@link waitUntilReady}.
     *
     * @param element - what to click
     */
    async clickAndWait(element: Locator): Promise<void> {
        await element.click();
        await this.waitUntilReady();
    }

    /** Whether the window has finished loading right now: the checks of {@link waitUntilReady}, never waits or fails. */
    async isReady(): Promise<boolean> {
        try {
            return (
                (await this.plainPage.evaluate(() => document.readyState === 'complete')) &&
                (await this.plainPage.locator('body *').filter({ visible: true }).count()) > 0 &&
                (await this.indicators().count()) === 0
            );
        } catch {
            return false; // navigating or closed
        }
    }

    /**
     * Waits until the window has loaded, shows something, and no loading indicator is visible. Call it at the end of
     * a page's verifyDisplayed.
     *
     * @param timeout - per wait, in ms (GUI_OPEN_TIMEOUT_MS)
     * @throws Error if the window stays blank or keeps loading
     */
    async waitUntilReady(timeout = env.guiOpenTimeoutMs): Promise<void> {
        await this.plainPage.waitForLoadState('load', { timeout });
        await expect(
            this.plainPage.locator('body *').filter({ visible: true }).first(),
            `the window "${this.plainPage.url()}" shows something`,
        ).toBeVisible({ timeout });
        await expect(this.indicators(), `the window "${this.plainPage.url()}" has finished loading`).toHaveCount(0, {
            timeout,
        });
    }
}
