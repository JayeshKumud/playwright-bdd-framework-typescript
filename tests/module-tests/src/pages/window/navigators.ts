import type { BrowserContext, Page } from '@playwright/test';
import { plainPage } from '../../library/healing/HealingPage';
import type { WindowNavigator } from './WindowNavigator';

/**
 * Each scenario's WindowNavigator, by its browser context, for `PageComponent.windows()`. In its own file because
 * PageComponent cannot import WindowNavigator, which imports the page objects.
 */
const navigators = new WeakMap<BrowserContext, WindowNavigator>();

/** Makes a navigator the one of its first window's scenario; the WindowNavigator constructor calls it. */
export function registerNavigator(navigator: WindowNavigator): void {
    navigators.set(plainPage(navigator.first).context(), navigator);
}

/** The navigator of the scenario this window belongs to; undefined if the scenario has none. */
export function navigatorOf(window: Page): WindowNavigator | undefined {
    return navigators.get(plainPage(window).context());
}
