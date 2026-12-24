import type { Page } from '@playwright/test';
import { Logger } from '../../../core/log';

const log = Logger.of(__filename);

type Size = { width: number; height: number };

/** Each window's frame (its borders and toolbars), measured before its size first changes. */
const frames = new WeakMap<Page, Size>();

/** Maximizes a window, like its maximize button. A headless run has no real window. Chromium and Edge only. */
export async function maximizeWindow(page: Page): Promise<void> {
    await frameOf(page);
    await setBounds(page, { windowState: 'maximized' });
}

/**
 * Makes a page with a fixed viewport fill its window (it keeps its size when the window grows). A page without a fixed
 * viewport already follows its window.
 */
export async function fillWindow(page: Page): Promise<void> {
    if (!page.viewportSize()) return;
    const frame = await frameOf(page);
    const outer = await page.evaluate(() => ({ width: outerWidth, height: outerHeight }));
    const maximized = (await windowState(page)) === 'maximized';
    await page.setViewportSize({ width: outer.width - frame.width, height: outer.height - frame.height });
    if (maximized) await setBounds(page, { windowState: 'maximized' });
}

/**
 * Gives a window a size and makes the page fill it. The window is restored to normal first: Chrome refuses to resize a
 * maximized one. A headless run has no real window, so the page itself gets the size.
 */
export async function resizeWindow(page: Page, width: number, height: number): Promise<void> {
    const frame = await frameOf(page);
    await setBounds(page, { windowState: 'normal' });
    await setBounds(page, { width, height });
    if (page.viewportSize()) await page.setViewportSize({ width: width - frame.width, height: height - frame.height });
}

async function frameOf(page: Page): Promise<Size> {
    const known = frames.get(page);
    if (known) return known;
    const frame = await page.evaluate(() => ({ width: outerWidth - innerWidth, height: outerHeight - innerHeight }));
    frames.set(page, frame);
    return frame;
}

/** "normal", "maximized", ...; undefined if it cannot be read (not Chromium). */
async function windowState(page: Page): Promise<string | undefined> {
    try {
        const cdp = await page.context().newCDPSession(page);
        const { bounds } = await cdp.send('Browser.getWindowForTarget');
        await cdp.detach();
        return bounds.windowState;
    } catch {
        return undefined;
    }
}

/** One change of the window: Chrome takes a state or a size per call, not both. Failures are only logged. */
async function setBounds(
    page: Page,
    bounds: { windowState: 'normal' | 'maximized' } | { width: number; height: number },
): Promise<void> {
    try {
        const cdp = await page.context().newCDPSession(page);
        const { windowId } = await cdp.send('Browser.getWindowForTarget');
        await cdp.send('Browser.setWindowBounds', { windowId, bounds });
        await cdp.detach();
    } catch (e) {
        log.warn('Could not set the window to {} (Chromium only): {}', JSON.stringify(bounds), (e as Error).message);
    }
}
