import { expect, test } from '@playwright/test';
import { GenericPage } from '../../../pages/GenericPage';

/** The maximize and resize every page object gets from PageComponent. Runs headless. */
test.use({ viewport: { width: 1280, height: 720 } });

test.describe('PageComponent.maximize and resize', () => {
    test('resize gives the page that size', async ({ page }) => {
        const component = new GenericPage(page);
        expect(await component.resize(1600, 900)).toBe(component);
        expect(page.viewportSize()).toEqual({ width: 1600, height: 900 });
        expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([1600, 900]);
    });

    test('maximize, then resize, on the same page object', async ({ page }) => {
        const component = new GenericPage(page);
        expect(await (await component.maximize()).resize()).toBe(component);
        expect(await page.evaluate(() => innerWidth)).toBeGreaterThan(0);
    });

    test('a window the app opens has the configured viewport', async ({ page }) => {
        const popup = page.waitForEvent('popup');
        await page.evaluate(() => void window.open('about:blank', '_blank'));
        expect((await popup).viewportSize()).toEqual({ width: 1280, height: 720 });
    });
});
