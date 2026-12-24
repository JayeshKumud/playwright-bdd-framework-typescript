import { Page } from '@playwright/test';
import { HomePage } from './fe-module/HomePage';
import { LoginPage } from './fe-module/LoginPage';
import { RolePage } from './fe-module/RolePage';
import { GsnPage } from './gsn/GsnPage';
import { KlmPage } from './klm/KlmPage';
import { Module01Page } from './module01/Module01Page';
import { Module02Page } from './module02/Module02Page';
import { PageComponent } from './PageComponent';
import { CustomersPage } from './sample/CustomersPage';
import { WINDOW_PAGES } from './window/Window';

/** A page object class, built from its window. */
export type PageType<T extends PageComponent> = new (page: Page) => T;

/**
 * The pages shown in the scenario's first window, reached without switchToWindow. Add a page here when the first window
 * shows it; a page of another window goes in `Window` and `WINDOW_PAGES` instead.
 */
export const FIRST_WINDOW_PAGES: ReadonlySet<PageType<PageComponent>> = new Set<PageType<PageComponent>>([
    LoginPage,
    RolePage,
    HomePage,
    CustomersPage,
    KlmPage,
    GsnPage,
    Module01Page,
    Module02Page,
]);

/** Whether this is the page of a window ({@link FIRST_WINDOW_PAGES} or `WINDOW_PAGES`); if not, it is a component. */
export function isWindowPage(type: PageType<PageComponent>): boolean {
    return FIRST_WINDOW_PAGES.has(type) || Object.values(WINDOW_PAGES).includes(type);
}

/**
 * Creates the scenario's page objects, one instance per type, on first use. WindowNavigator keeps the page objects of
 * the windows it opens ({@link keep}).
 *
 * @example
 * factory.get(HomePage);
 */
export class PageComponentFactory {
    /** The scenario's page objects, one per type. */
    private readonly created = new Map<PageType<PageComponent>, PageComponent>();

    /** @param first - the scenario's first window */
    constructor(readonly first: Page) {}

    /**
     * The page object of a type, created on first use on the first window.
     *
     * @throws Error if it can't be used, or it is a component, which has no window of its own
     */
    get<T extends PageComponent>(type: PageType<T>): T {
        const known = this.created.get(type) as T | undefined;
        if (!known && !isWindowPage(type))
            throw new Error(
                `${type.name} is a component, not the page of a window: create it from the page that shows it with ` +
                    `component(${type.name}), or in a step with pages.onCurrentWindow(${type.name}). If it is the page ` +
                    'of a window, add it to FIRST_WINDOW_PAGES (PageComponentFactory.ts) or WINDOW_PAGES (Window.ts)',
            );
        return known ?? this.keep(type, this.create(type, this.first));
    }

    /** The page object of a type, if created. */
    known<T extends PageComponent>(type: PageType<T>): T | undefined {
        return this.created.get(type) as T | undefined;
    }

    /**
     * A new page object on a window, not kept.
     *
     * @throws Error if it can't be used
     */
    create<T extends PageComponent>(type: PageType<T>, window: Page): T {
        return checked(new type(window));
    }

    /** Makes a page object the instance of its type. */
    keep<T extends PageComponent>(type: PageType<T>, page: T): T {
        this.created.set(type, page);
        return page;
    }
}

/** Fails early when a new page object has no window. */
function checked<T extends PageComponent>(page: T): T {
    const name = page.constructor.name;
    if (!page.window()) throw new Error(`${name} has no window: pass the constructor's Page to super(page)`);
    return page;
}
