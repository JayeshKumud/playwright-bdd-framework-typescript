import { expect, test } from '@playwright/test';
import { Page } from '@playwright/test';
import { HomePage } from '../fe-module/HomePage';
import { PricePage } from '../fe-module/PricePage';
import { Pages } from '../Pages';
import { CustomersPage } from '../sample/CustomersPage';
import { UniquePage } from '../fe-module/UniquePage';
import { Window } from './Window';
import { GenericPage } from '../GenericPage';
import { UiState, WindowNavigator } from './WindowNavigator';
import { Dropdowns } from '../components/shared/Dropdowns';
import { OptionUnit } from '../components/shared/OptionUnit';

/** WindowNavigator on real pages: open() waits for the window to load, and current() follows it. */

/** A WindowNavigator whose first window is `page`. */
const navigatorOn = (page: Page) => new WindowNavigator(page, new Pages(page), new UiState());

/** Script that fills `doc` and shows a spinner for 500 ms. */
const LOAD = (doc: string, html = '<h1>Next</h1>') =>
    `${doc}.body.innerHTML = '${html}<div class="spinner" style="width: 20px; height: 20px"></div>';` +
    `setTimeout(() => ${doc}.querySelector('.spinner').remove(), 500);`;

test.describe('WindowNavigator.open waits until the next page has loaded', () => {
    test('a new window', async ({ page }) => {
        await page.setContent(
            `<button onclick="next()">open</button><script>function next() { const w = window.open('', '_blank'); w.document.title = 'Next'; ${LOAD('w.document')} }</script>`,
        );
        const windows = navigatorOn(page);
        const next = await windows.open(() => page.locator('button').click(), 'Next');
        expect(next).not.toBe(page);
        expect(await next.locator('.spinner').count(), 'spinners left when open() returned').toBe(0);
        expect(windows.current().window(), 'the current window').toBe(next);
        expect(windows.current(), 'a window with no page object of its own').toBeInstanceOf(GenericPage);
    });

    test('a page replaced in the same window', async ({ page }) => {
        await page.setContent(
            `<title>First</title><button onclick="next()">replace</button><script>function next() { document.title = 'Next'; ${LOAD('document')} }</script>`,
        );
        const windows = navigatorOn(page);
        const next = await windows.open(() => page.locator('button').click(), 'Next');
        expect(next).toBe(page);
        expect(await next.locator('.spinner').count(), 'spinners left when open() returned').toBe(0);
    });
});

/** The home page with the app's dropdown, whose option opens the Price window. */
const SEARCH_DATA = `<button type="button" data-testid="search"><div>Search Data</div></button>`;
const HOME_WITH_DROPDOWN =
    `<title>${HomePage.TITLE}</title><h1>Home</h1>` +
    `<button data-testid="dropdown-menu-button" onclick="document.getElementById('menu').hidden = false">Add tool</button>` +
    `<ul aria-label="Dropdown Menu" id="menu" hidden><li role="option" onclick="openPrice()"><span>Price Booking</span></li></ul>` +
    `<script>window.opened = 0; function openPrice() { window.opened++; const w = window.open('', '_blank'); ` +
    `w.document.title = 'Price Booking'; ${LOAD('w.document', SEARCH_DATA)} }</script>`;

test.describe('WindowNavigator.switchToWindow', () => {
    test('opens a window from the dropdown, waits until it has loaded, and switches back without a click', async ({
        page,
    }) => {
        await page.setContent(HOME_WITH_DROPDOWN);
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        expect(windows.current(), 'before any switch').toBe(pages.home());

        const price = await windows.switchToWindow<PricePage>(Window.PRICE_BOOKING);
        expect(price, "the Price window's page object").toBeInstanceOf(PricePage);
        expect(price.window()).not.toBe(page);
        await expect(price.window()).toHaveTitle('Price Booking');
        expect(await price.window().locator('.spinner').count(), 'spinners left when switchToWindow returned').toBe(0);
        expect(windows.current(), 'the current page').toBe(price);
        expect(pages.price(), 'pages.price() after the switch').toBe(price);

        expect(await windows.switchToWindow(Window.HOME)).toBe(pages.home());
        expect(windows.current().window()).toBe(page);
        expect(await windows.switchToWindow(Window.PRICE_BOOKING)).toBe(price);
        expect(await page.evaluate(() => (window as unknown as { opened: number }).opened), 'times opened').toBe(1);
    });
});

test.describe('WindowNavigator.closeWindow', () => {
    /** A new tab with this title, opened by other code. */
    const tabTitled = async (page: Page, title: string) => {
        const tab = await page.context().newPage();
        await tab.setContent(`<title>${title}</title><h1>${title}</h1>`);
        return tab;
    };

    test('the current window: Home is current again, and the window can be opened again', async ({ page }) => {
        await page.setContent(HOME_WITH_DROPDOWN);
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        const price = await windows.switchToWindow<PricePage>(Window.PRICE_BOOKING);

        expect(await windows.closeWindow(Window.PRICE_BOOKING)).toBe(pages.home());
        expect(price.window().isClosed()).toBe(true);
        expect(windows.current()).toBe(pages.home());

        await page.evaluate(() => (document.getElementById('menu')!.hidden = true));
        const again = await windows.switchToWindow<PricePage>(Window.PRICE_BOOKING);
        expect(again.window(), 'a new window').not.toBe(price.window());
        expect(pages.price()).toBe(again);
        await windows.closeWindow(); // the current one
        expect(again.window().isClosed()).toBe(true);
        expect(windows.current().window()).toBe(page);
    });

    test('another window, by title: the current one stays', async ({ page }) => {
        await page.setContent(`<title>${HomePage.TITLE}</title><h1>Home</h1>`);
        const windows = navigatorOn(page);
        const report = await tabTitled(page, 'Report');
        const summary = await tabTitled(page, 'Summary');
        await windows.switchTo('Summary');

        const current = await windows.closeWindow('Report');
        expect(report.isClosed()).toBe(true);
        expect(current.window()).toBe(summary);
        expect(windows.current()).toBe(current);
    });

    test('never the first window, nor one that is not open', async ({ page }) => {
        await page.setContent(`<title>${HomePage.TITLE}</title><h1>Home</h1>`);
        const windows = navigatorOn(page);
        await expect(windows.closeWindow(Window.HOME)).rejects.toThrow(/first window and cannot be closed/);
        await expect(windows.closeWindow()).rejects.toThrow(/first window and cannot be closed/);
        expect(page.isClosed()).toBe(false);
        await expect(windows.closeWindow(Window.PRICE_BOOKING)).rejects.toThrow(/No open window has the title/);
    });
});

test.describe('WindowNavigator.isOpen and isLoaded', () => {
    test('tell whether a window is there, without moving or failing', async ({ page, context }) => {
        await page.setContent(`<title>${HomePage.TITLE}</title><h1>Home</h1>`);
        const windows = navigatorOn(page);
        expect(await windows.isOpen(Window.HOME)).toBe(true);
        expect(await windows.isLoaded(Window.HOME)).toBe(true);
        expect(await windows.isOpen(Window.PRICE_BOOKING), 'not open yet').toBe(false);
        expect(await windows.isLoaded(Window.PRICE_BOOKING), 'not open yet').toBe(false);

        const price = await context.newPage();
        await price.setContent('<title>Price Booking</title><p>Price</p><div class="spinner">Loading</div>');
        expect(await windows.isOpen(Window.PRICE_BOOKING)).toBe(true);
        expect(await windows.isLoaded(Window.PRICE_BOOKING), 'its loading indicator is visible').toBe(false);
        await price.evaluate(() => document.querySelector('.spinner')!.remove());
        expect(await windows.isLoaded('Price Booking')).toBe(true);
        expect(windows.current().window(), 'the scenario did not move').toBe(page);

        await price.close();
        expect(await windows.isOpen('Price Booking'), 'closed').toBe(false);
        expect(await windows.isLoaded('Price Booking'), 'closed').toBe(false);
    });
});

test.describe('WindowNavigator.makeCurrent', () => {
    test('a page opened by its URL becomes the current page, and the grid steps read its own table', async ({
        page,
    }) => {
        await page.setContent(
            `<title>${CustomersPage.TITLE}</title><input id="search-input">` +
                `<table id="customers-table"><thead><tr><th>Name</th><th>Status</th></tr></thead><tbody>` +
                `<tr class="customer-row"><td>Ada Lovelace 3f9c2a1b</td><td>active</td></tr></tbody></table>`,
        );
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());

        await windows.makeCurrent(pages.customers());
        const current = windows.current();
        expect(current, 'the current page').toBe(pages.customers());
        expect(current.uniqueColumns, 'columns with unique names').toEqual(['Name']);
        const grid = await current.agGrid().waitUntilLoaded(); // the plain table, not AG Grid
        expect(await grid.columnValues('Status')).toEqual(['active']);
    });

    test('a page opened from the dropdown or by a click is the one pages gives', async ({ page }) => {
        await page.setContent(
            HOME_WITH_DROPDOWN +
                `<button id="item" onclick="const w = window.open('', '_blank'); ` +
                `w.document.title = 'Price Booking - Item A'; w.document.body.innerHTML = '<p>Item A</p>'">Item A</button>`,
        );
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        const fromDropdown = await windows.switchToWindow<PricePage>(Window.PRICE_BOOKING);
        expect(pages.price()).toBe(fromDropdown);

        await windows.switchToWindow(Window.HOME);
        const opened = await windows.open(() => page.locator('#item').click()); // its title has a suffix
        const fromClick = await windows.makeCurrent(opened, PricePage);
        await expect(opened).toHaveTitle('Price Booking - Item A');
        expect(pages.price()).toBe(fromClick);
        expect(pages.price().window()).toBe(opened);

        await windows.switchToWindow(Window.HOME);
        expect(pages.price(), 'still that window after leaving it').toBe(fromClick);
        expect(await windows.switchToWindow(Window.PRICE_BOOKING)).toBe(fromDropdown);
        expect(pages.price(), 'the one made current last').toBe(fromDropdown);
    });

    test('a window you have gets a page object of your class, also from a page object', async ({ page, context }) => {
        await page.setContent(`<title>${HomePage.TITLE}</title><h1>Home</h1>`);
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        const opened = await context.newPage();
        await opened.setContent('<title>Item A</title><h1>Item A</h1>');

        expect(pages.home().windows(), 'the scenario navigator, from a page object').toBe(windows);
        const unique = await pages.home().windows().makeCurrent(opened, UniquePage);
        expect(unique).toBeInstanceOf(UniquePage);
        expect(unique.window()).toBe(opened);
        expect(windows.current()).toBe(unique);
        expect(unique.windows(), 'the same navigator from the new window').toBe(windows);

        await opened.close();
        await expect(windows.makeCurrent(opened, UniquePage)).rejects.toThrow(
            'Cannot make UniquePage current: its window is closed',
        );
    });
});

/** The Price window as opened by its URL, with a dropdown that opens another window. */
const PRICE_BY_URL =
    `<title>${PricePage.TITLE}</title>${SEARCH_DATA}` +
    `<button data-testid="dropdown-menu-button" onclick="document.getElementById('menu').hidden = false">Price Booking</button>` +
    `<ul aria-label="Dropdown Menu" id="menu" hidden><li role="option" onclick="openCustomer()"><span>Customer Window</span></li></ul>` +
    `<script>window.opened = 0; function openCustomer() { window.opened++; const w = window.open('', '_blank'); ` +
    `w.document.title = 'Customer Window'; ${LOAD('w.document')} }</script>`;

test.describe('WindowNavigator with a window opened without it (page.goto)', () => {
    test('in the first window: switchTo gives its page object, and its dropdown opens the next window', async ({
        page,
    }) => {
        await page.setContent(PRICE_BY_URL); // as page.goto(priceUrl) would show it
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());

        await windows.switchTo(PricePage.TITLE);
        const price = windows.current();
        expect(price, 'the current page after switchTo').toBeInstanceOf(PricePage);
        expect(price.window()).toBe(page);
        expect(pages.price(), 'pages.price() is the same object').toBe(price);
        expect(await windows.switchToWindow(Window.PRICE_BOOKING), 'switchToWindow, without a click').toBe(price);

        const customer = await windows.switchToWindow(Window.CUSTOMER_WINDOW); // from the Price window's dropdown
        await expect(customer.window()).toHaveTitle('Customer Window');
        expect(customer.window()).not.toBe(page);
        expect(await page.evaluate(() => (window as unknown as { opened: number }).opened), 'times opened').toBe(1);

        expect(await windows.switchToWindow(Window.PRICE_BOOKING), 'back to Price').toBe(price);
    });

    test('in a new tab: switchTo gives its page object, and switchToWindow finds it', async ({ page, context }) => {
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        const tab = await context.newPage();
        await tab.setContent(PRICE_BY_URL);

        await windows.switchTo(PricePage.TITLE);
        const price = windows.current();
        expect(price, 'the current page after switchTo').toBeInstanceOf(PricePage);
        expect(price.window()).toBe(tab);
        expect(await windows.switchToWindow(Window.HOME)).toBe(pages.home());
        expect(await windows.switchToWindow(Window.PRICE_BOOKING), 'switchToWindow, without a click').toBe(price);
    });

    test('switchToWindow reuses a window other code opened, even after the current window closed', async ({
        page,
        context,
    }) => {
        await page.setContent(`<title>${HomePage.TITLE}</title><h1>Home</h1>`); // no dropdown: a click would fail
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        const report = await context.newPage();
        await report.setContent('<title>Report</title><p>Report</p>');
        await windows.switchTo('Report');
        const unique = await context.newPage(); // opened by other code: the navigator was not told
        await unique.setContent(`<title>${UniquePage.TITLE}</title><p>Unique</p>`);
        await report.close();
        expect(windows.current(), 'the closed window is no longer current').toBe(pages.home());

        const uniquePage = await windows.switchToWindow(Window.UNIQUE_WINDOW);
        expect(uniquePage).toBeInstanceOf(UniquePage);
        expect(uniquePage.window()).toBe(unique);
        expect(windows.current()).toBe(uniquePage);
        expect(context.pages().length, 'no window opened').toBe(2);
    });
});

test.describe('Dropdowns.selectUnitAndOpen', () => {
    test('a unit option that opens a window makes it current', async ({ page }) => {
        await page.setContent(
            `<title>Home</title><button>Value A</button>` +
                `<div id="menu" class="ag-menu" style="display:none"><div class="ag-menu-option" onclick="details()">View</div></div>` +
                `<script>document.querySelector('button').addEventListener('contextmenu', (e) => { e.preventDefault(); ` +
                `document.getElementById('menu').style.display = 'block'; }); ` +
                `function details() { const w = window.open('', '_blank'); w.document.title = 'Details'; ${LOAD('w.document')} }</script>`,
        );
        const windows = navigatorOn(page);
        const details = await new Dropdowns(page).selectUnitAndOpen(windows, 'Value A', OptionUnit.VIEW, 'Details');
        expect(await details.title()).toBe('Details');
        expect(windows.current().window(), 'the current window').toBe(details);
    });
});
