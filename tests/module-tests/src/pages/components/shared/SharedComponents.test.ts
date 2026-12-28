import { expect, test } from '@playwright/test';
import { env } from '../../../config/env';
import { FingerprintStore } from '../../../library/healing/FingerprintStore';
import { Healer } from '../../../library/healing/Healer';
import { expectSameElement } from '../../expectSameElement';
import { PageLoad } from './PageLoad';
import { SharedComponents } from './SharedComponents';

/** PageLoad.waitUntilReady: late pages, loaders, and how it fails. */

/** A page that shows its heading after `ms`. */
const drawnAfter = (ms: number) =>
    `<div id="app"></div><script>setTimeout(() => { document.getElementById('app').innerHTML = '<h1>Ready</h1>'; }, ${ms});</script>`;

/** A page with a loader removed after `ms`. */
const loaderFor = (ms: number, loader = '<div class="spinner" style="width: 20px; height: 20px"></div>') =>
    `<h1>Page</h1>${loader}<script>setTimeout(() => document.querySelector('#loader > *').remove(), ${ms});</script>`.replace(
        loader,
        `<div id="loader">${loader}</div>`,
    );

test.describe('PageLoad.waitUntilReady', () => {
    test('waits for a page that draws itself after it has loaded', async ({ page }) => {
        await page.setContent(drawnAfter(500));
        const start = Date.now();
        await new PageLoad(page).waitUntilReady(5_000);
        expect(Date.now() - start).toBeGreaterThanOrEqual(400);
        await expect(page.locator('h1')).toBeVisible();
    });

    test('waits until a visible loader has gone', async ({ page }) => {
        await page.setContent(loaderFor(500));
        const start = Date.now();
        await new PageLoad(page).waitUntilReady(5_000);
        expect(Date.now() - start).toBeGreaterThanOrEqual(400);
        await expect(page.locator('.spinner')).toHaveCount(0);
    });

    test('recognises a loader by its attribute or tag, not only its class', async ({ page }) => {
        for (const loader of [
            '<section aria-busy="true" style="display: block; height: 20px">loading</section>',
            '<mat-progress-bar style="display: block; height: 4px"></mat-progress-bar>',
        ]) {
            await page.setContent(loaderFor(400, loader));
            const start = Date.now();
            await new PageLoad(page).waitUntilReady(5_000);
            expect(Date.now() - start, loader).toBeGreaterThanOrEqual(300);
        }
    });

    test('passes at once on a ready page, and ignores a loader the page keeps hidden', async ({ page }) => {
        await page.setContent('<h1>Page</h1><div class="loading" style="display: none">Loading...</div>');
        const start = Date.now();
        await new PageLoad(page).waitUntilReady(5_000);
        expect(Date.now() - start).toBeLessThan(2_000);
    });

    test('fails when a loader stays visible', async ({ page }) => {
        await page.setContent(
            '<h1>Page</h1><mat-spinner style="display: block; width: 20px; height: 20px"></mat-spinner>',
        );
        await expect(new PageLoad(page).waitUntilReady(1_000)).rejects.toThrow(/has finished loading/);
    });

    test('names the loaders still visible, not the hidden ones', async ({ page }) => {
        await page.setContent(
            '<h1>Page</h1><div class="spinner" style="width: 40px; height: 20px"></div>' +
                '<div class="blockUI" style="display: none"></div>',
        );
        const error: Error = await new PageLoad(page).waitUntilReady(500).then(
            () => new Error('it passed'),
            (e) => e,
        );
        expect(error.message).toContain('<div class="spinner"');
        expect(error.message).toContain('[visibility=visible opacity=1 size=40x20]');
        expect(error.message).not.toContain('class="blockUI"');
    });

    test('says that the window was closed when the click closes it', async ({ page }) => {
        const [popup] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => void window.open(''))]);
        await popup.setContent(
            '<div class="spinner" style="width: 9px; height: 9px"></div>' +
                '<button onclick="setTimeout(() => window.close(), 300)">Send</button>',
        );
        await expect(new PageLoad(popup).clickAndWait(popup.locator('button'))).rejects.toThrow(
            /was closed while waiting for it to finish loading/,
        );
    });

    test('fails when the page stays blank', async ({ page }) => {
        await page.setContent('<div id="app"></div>');
        await expect(new PageLoad(page).waitUntilReady(1_000)).rejects.toThrow(/shows something/);
    });
});

/** Each locator finds the element its old CSS selector found, and not the look-alikes with similar text. */
const APP = `
  <button aria-label="Help">?</button>
  <button aria-label="Keyboard shortcuts">K</button>
  <button aria-label="Help center">?</button>
  <button type="button" data-testid="button"><div>Log Out</div></button>
  <button type="button" data-testid="button"><div>Log Out now</div></button>
  <button data-testid="dropdown-menu-button">Price Booking</button>
  <button data-testid="dropdown-menu-button-old">Price Booking</button>
  <div data-testid="dropdown-menu-list">
    <ul aria-label="Dropdown Menu">
      <li role="option"><span>Price Booking</span></li><li role="option"><span>Price Booking Copy</span></li>
    </ul>
  </div>
  <div class="main-heading_filter_item">
    <div class="dropdownV2-container"><p class="dropdownV2-label">TEST1</p><input data-testid="dropdown-v2-input"></div>
    <div class="dropdownV2-container"><p class="dropdownV2-label">TEST10</p><input data-testid="dropdown-v2-input"></div>
  </div>`;

test.describe('SharedComponents locators', () => {
    test.beforeEach(async ({ page }) => {
        // healing on, with an in-memory baseline
        new Healer(FingerprintStore.inMemory(), { ...env.healing, enabled: true }).attachTo(page.context());
        await page.setContent(APP);
    });

    test('find the same elements as the old selectors', async ({ page }) => {
        const shared = new SharedComponents(page);
        await expectSameElement(page, shared.buttons().help(), "button[aria-label='Help']");
        await expectSameElement(
            page,
            shared.buttons().keyboardShortcutsButton(),
            "button[aria-label='Keyboard shortcuts']",
        );
        await expectSameElement(
            page,
            shared.buttons().text('Log Out'),
            "button[type='button'][data-testid='button']:has(div:text-is('Log Out'))",
        );
        await expectSameElement(page, shared.dropdowns().menuButton(), "button[data-testid='dropdown-menu-button']");
        await expectSameElement(
            page,
            shared.dropdowns().option('Price Booking'),
            "ul[aria-label='Dropdown Menu'] li[role='option']:has(span:text-is('Price Booking'))",
        );
        await expectSameElement(
            page,
            shared.dropdowns().filterInput('TEST1'),
            ".main-heading_filter_item .dropdownV2-container:has(p.dropdownV2-label:text-is('TEST1')) input[data-testid='dropdown-v2-input']",
        );
    });

    test('heal, named after their component and the value they were given; dropdown options never heal', async ({
        page,
    }) => {
        const shared = new SharedComponents(page);
        await shared.buttons().text('Log Out').click();
        await shared.dropdowns().menuButton().click();
        await shared.dropdowns().option('Price Booking').click(); // plain: not looked up
        const healer = Healer.of(page);
        const code = ["getByRole('button', { name: 'Log Out', exact: true })", "getByTestId('dropdown-menu-button')"];
        expect(healer.lookups().map((l) => l.key)).toEqual([`Buttons > ${code[0]}`, `Dropdowns > ${code[1]}`]);
        // without describe(), reports name an element by its code
        expect(healer.lookups().map((l) => l.description)).toEqual(code);
    });
});

/**
 * A dropdown menu whose open list sits in a wrapper covering the page, like the app's: while it is open the menu
 * button cannot be clicked. `closeFirst` makes the list close right after its first opening.
 */
const MENU = `
  <title>Home</title>
  <style>.dropdown-menu-wrapper { position: fixed; inset: 0; }</style>
  <p id="picked"></p>
  <button data-testid="dropdown-menu-button" onclick="openMenu()">Menu</button>
  <div id="wrapper"></div>
  <script>
    window.opened = 0;
    function openMenu() {
      window.opened++;
      document.getElementById('wrapper').innerHTML = '<div class="dropdown-menu-wrapper"><ul aria-label="Dropdown Menu">' +
        '<li role="option" onclick="pick(\\'Item A\\')"><span>Item A</span></li>' +
        '<li role="option" onclick="pick(\\'Item B\\')"><span>Item B</span></li></ul></div>';
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); }, { once: true });
      if (window.closeFirst && window.opened === 1) closeMenu();
    }
    function closeMenu() { document.getElementById('wrapper').innerHTML = ''; }
    function pick(text) { document.getElementById('picked').textContent = text; closeMenu(); }
  </script>`;

test.describe('Dropdowns.select', () => {
    test.beforeEach(async ({ page }) => {
        await page.setContent(MENU);
    });

    test('selects an option', async ({ page }) => {
        await new SharedComponents(page).dropdowns().select('Item B');
        await expect(page.locator('#picked')).toHaveText('Item B');
    });

    test('reopens the menu once when the list closed by itself', async ({ page }) => {
        await page.evaluate(() => ((window as unknown as { closeFirst: boolean }).closeFirst = true));
        await new SharedComponents(page).dropdowns().select('Item A');
        await expect(page.locator('#picked')).toHaveText('Item A');
        expect(await page.evaluate(() => (window as unknown as { opened: number }).opened)).toBe(2);
    });

    test('fails at once when the option is not there, and closes the menu', async ({ page }) => {
        const dropdowns = new SharedComponents(page).dropdowns();
        const start = Date.now();
        await expect(dropdowns.select('Item C')).rejects.toThrow(
            'The dropdown menu has no option "Item C". Options: ["Item A","Item B"]',
        );
        expect(Date.now() - start, 'no long retries').toBeLessThan(15_000);
        await expect(dropdowns.menuList(), 'the menu was closed').toBeHidden();
        await dropdowns.select('Item A'); // the menu button can be clicked again
        await expect(page.locator('#picked')).toHaveText('Item A');
    });
});
