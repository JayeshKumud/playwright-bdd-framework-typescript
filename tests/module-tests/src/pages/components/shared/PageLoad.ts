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
     * finished loading, as {@link waitUntilReady}. Not for a click that closes the window: use
     * {@link clickAndWaitForClose}.
     *
     * @param element - what to click
     */
    async clickAndWait(element: Locator): Promise<void> {
        await element.click();
        await this.waitUntilReady();
    }

    /**
     * Clicks an element that closes this window (a Send in a popup) and waits until it has closed.
     *
     * @param element - what to click
     * @throws Error if the window stays open
     */
    async clickAndWaitForClose(element: Locator): Promise<void> {
        await Promise.all([this.plainPage.waitForEvent('close'), element.click()]);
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
     * @throws Error if the window stays blank, keeps loading (naming the loading indicators still visible) or is closed
     */
    async waitUntilReady(timeout = env.guiOpenTimeoutMs): Promise<void> {
        try {
            await this.waitUntilLoaded(timeout);
        } catch (error) {
            if (!this.plainPage.isClosed() && !String(error).includes('has been closed')) throw error;
            throw new Error(
                `The window "${this.plainPage.url()}" was closed while waiting for it to finish loading. If the click ` +
                    'before it closes the window, use clickAndWaitForClose instead of clickAndWait',
                { cause: error },
            );
        }
    }

    /** The three waits of {@link waitUntilReady}. */
    private async waitUntilLoaded(timeout: number): Promise<void> {
        await this.plainPage.waitForLoadState('load', { timeout });
        await expect(
            this.plainPage.locator('body *').filter({ visible: true }).first(),
            `the window "${this.plainPage.url()}" shows something`,
        ).toBeVisible({ timeout });
        try {
            await expect(this.indicators(), `the window "${this.plainPage.url()}" has finished loading`).toHaveCount(
                0,
                { timeout },
            );
        } catch (error) {
            if (this.plainPage.isClosed()) throw error;
            const found = await this.visibleIndicators();
            throw new Error(
                `${(error as Error).message}\nLoading indicators still visible (PageLoad.INDICATORS):\n${found}`,
                { cause: error },
            );
        }
    }

    /** The loading indicators visible now, one per line, for the failure message; never fails itself. */
    private async visibleIndicators(): Promise<string> {
        try {
            const found = await this.indicators().evaluateAll((elements) =>
                elements.map((element) => {
                    const { visibility, opacity } = getComputedStyle(element);
                    const { width, height } = element.getBoundingClientRect();
                    const tag = (element.cloneNode(false) as Element).outerHTML.slice(0, 200);
                    const size = `${Math.round(width)}x${Math.round(height)}`;
                    return `${tag} [visibility=${visibility} opacity=${opacity} size=${size}]`;
                }),
            );
            return found.join('\n') || 'none any more: it went away just after the wait ended';
        } catch {
            return 'not known: the window is loading another page';
        }
    }
}
