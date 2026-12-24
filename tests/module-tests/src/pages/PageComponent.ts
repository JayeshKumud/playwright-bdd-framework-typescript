import { Locator, Page } from '@playwright/test';
import { plainLocator } from '../library/healing/HealingLocator';
import { healingPage, plainPage } from '../library/healing/HealingPage';
import { AgGrid } from '../library/ui/aggrid/AgGrid';
import { fillWindow, maximizeWindow, resizeWindow } from '../library/ui/browser/windowSize';
import { SharedComponents } from './components/shared/SharedComponents';
import type { PageType } from './PageComponentFactory';
import { navigatorOf } from './window/navigators';
import type { WindowNavigator } from './window/WindowNavigator';

/**
 * A page object. Elements are found on `this.page` (self-healing) or `this.plainPage` (never heals). Override
 * {@link verifyDisplayed}.
 *
 * @example
 * export class OrdersPage extends PageComponent {
 *     readonly search = this.page.getByPlaceholder('Search by name');
 *     readonly noOrders = this.plainPage.getByText('No orders found');
 * }
 */
export abstract class PageComponent {
    /** Columns where grid steps add the scenario's unique suffix. None by default. */
    readonly uniqueColumns: readonly string[] = [];

    /** The window; its `locator()` and `getBy*()` heal. */
    readonly page: Page;

    /** The same window; its locators never heal. */
    readonly plainPage: Page;

    /** @param page - the window */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
        this.page = healingPage(page, this.constructor.name);
    }

    /**
     * A locator property of this page by its name, for steps that name an element in the feature.
     *
     * @throws Error listing the page's locator properties if there is none with that name
     */
    locatorNamed(name: string): Locator {
        const value = (this as unknown as Record<string, unknown>)[name];
        if (isLocator(value)) return value;
        const names = Object.keys(this).filter((key) => isLocator((this as unknown as Record<string, unknown>)[key]));
        throw new Error(
            `${this.constructor.name} has no locator "${name}": add \`readonly ${name} = this.page.locator(...)\`, ` +
                `or use one of: ${names.join(', ') || 'none'}`,
        );
    }

    /** The browser tab's title. */
    async getTitle(): Promise<string> {
        return this.page.title();
    }

    /** The window, for anything this page object does not offer. */
    window(): Page {
        return this.plainPage;
    }

    /**
     * Waits until the page is shown and ready. Page objects add their own checks and end with this.
     *
     * @throws Error if the page does not load within GUI_OPEN_TIMEOUT_MS
     */
    async verifyDisplayed(): Promise<this> {
        await this.shared().pageLoad().waitUntilReady();
        return this;
    }

    /** The shared elements of this window. */
    shared(): SharedComponents {
        return new SharedComponents(this.plainPage);
    }

    /**
     * Maximizes this page's window, like its maximize button; follow with {@link resize} so the page fills it. Headless
     * runs have no real window. Chromium and Edge only.
     */
    async maximize(): Promise<this> {
        await maximizeWindow(this.plainPage);
        return this;
    }

    /**
     * Makes this page fill its window, or gives the window a size and makes the page fill that. Headless, the page
     * itself gets the size.
     *
     * @example
     * await (await price.maximize()).resize();
     * await price.resize(1600, 900);
     */
    async resize(): Promise<this>;
    async resize(width: number, height: number): Promise<this>;
    async resize(width?: number, height?: number): Promise<this> {
        if (width === undefined || height === undefined) await fillWindow(this.plainPage);
        else await resizeWindow(this.plainPage, width, height);
        return this;
    }

    /**
     * A part of this page in its own class, on this page's window. A component creates its own parts the same way, so
     * all of them use the window of the page that opened it. A new object each time: a component keeps no state.
     *
     * @example
     * chart(): ChartComponent {
     *     return this.component(ChartComponent);
     * }
     */
    component<T extends PageComponent>(type: PageType<T>): T {
        return new type(this.plainPage);
    }

    /**
     * The scenario's window navigator (the `windows` fixture), to open, switch or close windows from a page object.
     *
     * @throws Error if no step or hook of the scenario uses the `windows` fixture, which creates it
     *
     * @example
     * const opened = await this.windows().open(() => this.openButton.click(), 'Window Title');
     * return this.windows().makeCurrent(opened, OrdersPage);
     */
    windows(): WindowNavigator {
        const navigator = navigatorOf(this.plainPage);
        if (!navigator)
            throw new Error(
                `${this.constructor.name}.windows(): this scenario has no WindowNavigator. A step that uses the ` +
                    '`windows` fixture creates it: add `windows` to the fixtures of the step that calls this',
            );
        return navigator;
    }

    /**
     * The window's data grid: its only grid, the one picked for it, or the one with `column`.
     *
     * @param column - a header only that grid has
     */
    agGrid(column?: string): AgGrid {
        return column === undefined ? new AgGrid(this.plainPage) : new AgGrid(this.plainPage, undefined, column);
    }

    /**
     * The grid in an element of this page. Never healed.
     *
     * @param container - the element, like `this.ordersGrid`
     * @param name - the grid's name in messages
     */
    agGridIn(container: Locator, name?: string): AgGrid {
        const element = plainLocator(container);
        return new AgGrid(this.plainPage, undefined, { container: element, name: name ?? String(element) });
    }

    /**
     * Picks an option from this window's dropdown.
     *
     * @param option - the option's text
     * @throws Error if the option can't be clicked on the second try
     */
    async selectDropdownOption(option: string): Promise<void> {
        await this.shared().dropdowns().select(option);
    }

    /** Clicks the input of a filter dropdown, found by its label. */
    async clickFilterDropdown(label: string): Promise<void> {
        await this.shared().dropdowns().openFilter(label);
    }

    /** The text a filter dropdown's input shows. */
    async filterDropdownValue(label: string): Promise<string> {
        return this.shared().dropdowns().filterValue(label);
    }
}

/** Whether a value is a Playwright locator (a Page has no `waitFor`). */
function isLocator(value: unknown): value is Locator {
    const v = value as Partial<Locator> | undefined;
    return typeof v?.waitFor === 'function' && typeof v.filter === 'function';
}
