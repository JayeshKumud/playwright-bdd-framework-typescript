import { expect, Locator, Page } from '@playwright/test';
import type { AgGrid } from './AgGrid';
import { sameValue } from './AgGrid';
import { COLUMN_TIMEOUT, part } from './AgGridHelpers';
import { quoted } from './SortOrder';
import { Logger } from '../../../core/log';

const log = Logger.of(__filename);

/**
 * A grid's header filters: filter a column by a value and check it then shows only that value.
 *
 * @example
 * const grid = await pages.price().agGrid().waitUntilLoaded();
 * await grid.filters().verify('Header1', 'Header1Value'); // the filter stays on
 * await grid.filters().reset('Header1');
 * await grid.filters().verifyAll({ Header1: 'Header1Value', Header2: 'Header2Value' });
 */
export class AgGridFilters {
    /** @param grid - the grid whose filters these are */
    constructor(private readonly grid: AgGrid) {}

    /**
     * A column's header filter button, with its header scrolled into view and hovered (some themes show it only
     * then).
     *
     * @throws Error if the grid locator file has no "headerFilterButton", or the column is not shown
     */
    async button(header: string): Promise<Locator> {
        const button = this.part('headerFilterButton', 'its columns have no filter button');
        const cell = this.grid.headerCell(header);
        await expect(cell, `the column "${header}" of ${this.grid.name()} is shown`).toBeAttached();
        await cell.scrollIntoViewIfNeeded();
        await cell.hover();
        return cell.locator(button);
    }

    // Filtering

    /**
     * Filters a column by one of its values and checks the column then shows only that value: opens the column's
     * filter, unticks every value ("(Select All)" if the filter has it), looks for a value not in view with the filter's
     * search box or by scrolling its list, ticks only that value, and closes the filter. The filter stays on,
     * also when the check fails: take it off with {@link reset}. A filter already on this column is replaced; those of
     * other columns stay.
     *
     * The checkboxes are found on the window's plain page (never healed: a value missing from the filter must fail,
     * not find another checkbox), inside the locator file's "filterPopup" if it has one.
     *
     * @throws Error if the filter has no checkbox named the value (naming what it shows), or the column then shows
     * another value or none
     *
     * @example
     * For the column Header1 and the value Header1Value
     *   await filters.verify('Header1', 'Header1Value') passes when the grid then shows only Header1Value in Header1
     */
    async verify(header: string, value: string): Promise<this> {
        const what = `the column "${header}" of ${this.grid.name()}`;
        const popup = await this.openFilter(header, what);
        try {
            const search = await this.emptiedSearch(popup);
            const selectAll = await selectAllOf(popup);
            if (selectAll) {
                // from all or part ticked: tick them all, then untick them all
                await setTicked(selectAll, true, SELECT_ALL_TEXT);
                await setTicked(selectAll, false, SELECT_ALL_TEXT);
            } else if (!isWholeWindow(popup)) {
                await untickAll(popup);
            }
            const item = filterItem(popup, value);
            // a long list shows only the values that fit: the search box, or scrolling, shows the wanted one
            if (search && !(await item.isVisible())) {
                await search.fill(value);
                await untickFound(popup);
            }
            if (!(await shownWithin(item, SETTLE_MS))) await scrollTo(popup, item);
            await this.waitForItem(popup, item, `the filter of ${what}`, value, search !== null);
            await setTicked(item, true, value);
            // a tree list groups the column's values (the year 2024 holds 22/03/2024): a cell need only hold the value
            const tree = await item.evaluate((element) => element.getAttribute('role') === 'treeitem');
            await this.verifyOnly(header, value, tree ? holdsWord : sameValue);
        } finally {
            await this.closeFilter(header, popup);
        }
        return this;
    }

    /**
     * Takes a column's filter off, so it hides no rows: empties its search box and ticks "(Select All)", or unticks
     * every value if the filter has no "(Select All)". The filters of other columns stay.
     *
     * @throws Error if the filter does not open, or its values cannot be told from the window's other checkboxes
     */
    async reset(header: string): Promise<this> {
        const what = `the column "${header}" of ${this.grid.name()}`;
        const popup = await this.openFilter(header, what);
        try {
            await this.emptiedSearch(popup);
            const selectAll = await selectAllOf(popup);
            if (selectAll) {
                await setTicked(selectAll, true, SELECT_ALL_TEXT);
            } else if (!isWholeWindow(popup)) {
                await untickAll(popup);
            } else {
                throw new Error(
                    `Cannot reset the filter of ${what}: it has no ${SELECT_ALL_TEXT} and is not inside the locator ` +
                        `file's "filterPopup", so its values cannot be told from the window's other checkboxes`,
                );
            }
        } finally {
            await this.closeFilter(header, popup);
        }
        return this;
    }

    /**
     * Checks each column's filter on its own: {@link verify}, then {@link reset}, so no filter is left on. Checks all
     * the columns, then fails once, naming every failure.
     *
     * @param columns - each header with the value to filter it by
     * @throws Error naming each column that failed
     *
     * @example
     * For the columns Header1 and Header2
     *   await filters.verifyAll({ Header1: 'Header1Value', Header2: 'Header2Value' })
     */
    async verifyAll(columns: Readonly<Record<string, string>>): Promise<this> {
        const entries = Object.entries(columns);
        if (entries.length === 0) throw new Error('verifyFilters needs at least one column and value');
        const failures: string[] = [];
        for (const [header, value] of entries) {
            try {
                await this.verify(header, value);
            } catch (error) {
                failures.push(`- ${header} = ${quoted(value)}: ${(error as Error).message.split('\n')[0]}`);
            }
            // a failure here must not hide the check's own
            await this.reset(header).catch((error: Error) =>
                log.warn('Could not reset the filter of the column "{}": {}', header, error.message.split('\n')[0]),
            );
        }
        if (failures.length) {
            throw new Error(
                `Filtering failed in ${failures.length} of ${entries.length} columns of ${this.grid.name()}:\n` +
                    failures.join('\n'),
            );
        }
        return this;
    }

    /**
     * Waits until every row's cell in the column matches the value (by `matches`), and the column shows at least one
     * row; fails naming what it shows.
     */
    private async verifyOnly(
        header: string,
        value: string,
        matches: (cell: string, value: string) => boolean,
    ): Promise<void> {
        const what = `the column "${header}" of ${this.grid.name()}`;
        let last = '';
        try {
            await expect
                .poll(
                    async () => {
                        const values = (await this.grid.columnValues(header)).filter((v) => v.trim());
                        const others = values.filter((v) => !matches(v, value));
                        if (values.length === 0) last = `${what} shows no rows after filtering by ${quoted(value)}`;
                        else if (others.length) {
                            const listed = [...new Set(others)].slice(0, 5).map(quoted).join(', ');
                            last =
                                `${what} shows other values after filtering by ${quoted(value)}: ${listed} ` +
                                `(${others.length} of ${values.length} rows)`;
                        } else last = '';
                        return last === '';
                    },
                    { timeout: COLUMN_TIMEOUT },
                )
                .toBe(true);
        } catch (error) {
            if (!last) throw error;
            throw new Error(last);
        }
    }

    /**
     * Waits for the value in an open filter; fails naming what the filter shows instead.
     *
     * @throws Error naming the filter's values, when the value does not show in time
     */
    private async waitForItem(
        popup: Locator | Page,
        item: Locator,
        filter: string,
        value: string,
        searched: boolean,
    ): Promise<void> {
        try {
            await expect(item).toBeVisible({ timeout: COLUMN_TIMEOUT });
        } catch {
            // each value's text as shown: a checkbox's label, else the tree item's or option's own text
            const texts = await filterItems(popup).evaluateAll((items) =>
                items.map((item) => ((item as HTMLInputElement).labels?.[0] ?? (item as HTMLElement)).innerText),
            );
            const shown = [...new Set(texts.map((text) => text.trim()).filter(Boolean))];
            throw new Error(
                `${filter} has no value "${value}"${searched ? ' after searching for it' : ''}` +
                    (shown.length ? `; it shows: ${shown.slice(0, 15).map(quoted).join(', ')}` : ''),
            );
        }
    }

    /** An open filter's search box, emptied so that the filter lists every value, or null if it has none. */
    private async emptiedSearch(popup: Locator | Page): Promise<Locator | null> {
        const search = await this.filterSearch(popup);
        if (search && (await search.inputValue())) await search.fill('');
        return search;
    }

    /** Closes an open filter, so the next one opened is the only one; what it filters by stays. */
    private async closeFilter(header: string, popup: Locator | Page): Promise<void> {
        if (!(await filterItems(popup).first().isVisible()) && !(await this.filterSearch(popup))) return;
        const page = this.grid.root().page();
        await page.keyboard.press('Escape');
        const selector = this.grid.partSelector('filterPopup');
        if (selector) {
            await expect(page.locator(selector).filter({ visible: true }))
                .toHaveCount(0, { timeout: 2_000 })
                .catch(() => log.warn('The filter of the column "{}" is still open after Escape', header));
        }
    }

    /**
     * Opens a column's filter and returns where its checkboxes are: the open "filterPopup" (the newest, if several
     * are on screen), else, when that shows no checkbox, the whole window.
     *
     * @throws Error if no checkbox shows on screen, naming how many "filterPopup" elements are on screen
     */
    private async openFilter(header: string, what: string): Promise<Locator | Page> {
        await (await this.button(header)).click();
        const page = this.grid.root().page();
        const anyCheckbox = (where: Locator | Page) => filterItems(where).first();
        const popup = this.filterPopup();
        const shown = await expect(anyCheckbox(popup))
            .toBeVisible({ timeout: COLUMN_TIMEOUT })
            .then(() => true)
            .catch(() => false);
        if (shown) return popup;
        const selector = this.grid.partSelector('filterPopup');
        const onScreen = selector ? await page.locator(selector).filter({ visible: true }).count() : 0;
        // the checkboxes may sit outside the "filterPopup" element: look on the whole window
        const onPage = await expect(anyCheckbox(page))
            .toBeVisible({ timeout: 2_000 })
            .then(() => true)
            .catch(() => false);
        if (selector && onPage) {
            log.warn(
                'The filter of {} shows no checkbox inside "{}" ({} on screen): looking on the whole window',
                what,
                selector,
                onScreen,
            );
            return page;
        }
        throw new Error(
            `the filter of ${what} opens, showing its values: none on screen (no checkbox, tree item or option)` +
                (selector ? `; "${selector}" (filterPopup) matches ${onScreen} element(s) on screen` : ''),
        );
    }

    /** Returns an open filter's search box, from the locator file's "filterSearch", or null if it has none shown. */
    private async filterSearch(popup: Locator | Page): Promise<Locator | null> {
        const selector = this.grid.partSelector('filterSearch');
        if (!selector) return null;
        const search = popup.locator(selector).first();
        return (await search.isVisible()) ? search : null;
    }

    /**
     * Returns where a filter's checkboxes are: the locator file's "filterPopup" on screen (the newest, if an earlier
     * one is still open) if it has one, else the whole window. On the window's plain page, as the grid is: never
     * healed.
     */
    private filterPopup(): Locator | Page {
        const page = this.grid.root().page();
        const popup = this.grid.partSelector('filterPopup');
        return popup ? page.locator(popup).filter({ visible: true }).last() : page;
    }

    // Sorting

    /** A selector from the grid's locator file, or an error saying what the grid cannot do without it. */
    private part(name: string, without: string): string {
        return part(this.grid, name, without);
    }
}

/** A filter's checkbox that ticks or unticks every value: AG Grid's "(Select All)". */
const SELECT_ALL = /select all/i;

/** How {@link SELECT_ALL} is named in failures. */
const SELECT_ALL_TEXT = '(Select All)';

/** How long an open filter gets to react to a search. */
const SETTLE_MS = 700;

/** How long a filter's list gets to draw its values after each scroll. */
const DRAWN_MS = 150;

/** Whether an element shows within the time, without failing. */
async function shownWithin(item: Locator, timeout: number): Promise<boolean> {
    return item.waitFor({ timeout }).then(
        () => true,
        () => false,
    );
}

/**
 * Unticks the values a search found, when typing ticked them: some grids filter while you type, by every value that
 * holds the text (Item, ItemX and Item-2 for "Item").
 */
async function untickFound(popup: Locator | Page): Promise<void> {
    const selectAll = await selectAllOf(popup);
    const first = selectAll ?? filterItems(popup).first();
    const tickedByTyping = await expect
        .poll(async () => (await first.count()) > 0 && (await isTicked(first)), { timeout: SETTLE_MS })
        .toBe(true)
        .then(
            () => true,
            () => false,
        );
    if (!tickedByTyping) return;
    if (selectAll) await setTicked(selectAll, false, SELECT_ALL_TEXT);
    else if (!isWholeWindow(popup)) await untickAll(popup);
}

/** Scrolls an open filter's list down from its top until the value is drawn, or to its end if it never is. */
async function scrollTo(popup: Locator | Page, item: Locator): Promise<void> {
    if (!('page' in popup)) return;
    let fromTop = true;
    while (!(await item.isVisible()) && (await popup.evaluate(scrollList, fromTop))) {
        fromTop = false;
        await popup.page().waitForTimeout(DRAWN_MS);
    }
}

/**
 * In the browser: scrolls the filter's list to its top, or down by most of its height. False if there is no list to
 * scroll, or it was at its end already.
 */
function scrollList(popup: Element, fromTop: boolean): boolean {
    const list = [popup, ...popup.querySelectorAll('*')].find(
        (e) =>
            e.clientHeight > 0 &&
            e.scrollHeight > e.clientHeight + 1 &&
            /auto|scroll/.test(getComputedStyle(e).overflowY),
    );
    if (!list) return false;
    const before = list.scrollTop;
    list.scrollTop = fromTop ? 0 : before + Math.max(list.clientHeight * 0.8, 1);
    return fromTop || list.scrollTop > before;
}

/**
 * Returns a filter's values on screen: checkboxes, tree items (a tree list filter) and options (a list), in the order
 * they show.
 */
function filterItems(where: Locator | Page): Locator {
    return where
        .getByRole('checkbox')
        .or(where.getByRole('treeitem'))
        .or(where.getByRole('option'))
        .filter({ visible: true });
}

/** The "(Select All)" of an open filter, or null if it has none. */
async function selectAllOf(popup: Locator | Page): Promise<Locator | null> {
    const selectAll = filterItem(popup, SELECT_ALL);
    return (await selectAll.count()) ? selectAll : null;
}

/** Unticks every ticked value of an open filter. */
async function untickAll(popup: Locator | Page): Promise<void> {
    for (const item of await filterItems(popup).all()) await setTicked(item, false, 'a value');
}

/** Whether the filter's values are looked for on the whole window, which has other checkboxes too. */
function isWholeWindow(popup: Locator | Page): boolean {
    return !('page' in popup);
}

/**
 * Returns the first filter value on screen whose text is `name` (the whole text, spaces at the ends aside): the tree
 * item or option showing that text, or the checkbox labelled with it. Found by the text people see, not by the
 * accessible name: AG Grid adds "Filter Value" to that name (its tree item 2024 is named "2024 Filter Value").
 *
 * @example
 * For a tree list filter showing 2023 and 2024
 *   filterItem(popup, '2024') returns the tree item 2024
 */
function filterItem(where: Locator | Page, name: string | RegExp): Locator {
    const page = 'page' in where ? where.page() : where;
    const wholeText = typeof name === 'string' ? new RegExp(`^\\s*${escapeRegExp(name)}\\s*$`) : name;
    const rows = where.getByRole('treeitem').or(where.getByRole('option'));
    return rows
        .filter({ hasText: wholeText })
        .or(rows.filter({ has: page.getByText(name, { exact: true }) }))
        .or(where.getByRole('checkbox', { name, exact: true }))
        .filter({ visible: true })
        .first();
}

/**
 * Returns whether a cell holds the value as a whole word: not inside a longer number or word.
 *
 * @example
 * For the value 2024
 *   holdsWord('22/03/2024', '2024') returns true
 *   holdsWord('12024', '2024') returns false
 */
function holdsWord(cell: string, value: string): boolean {
    const word = escapeRegExp(value.trim());
    return new RegExp(`(^|[^\\p{L}\\p{N}])${word}($|[^\\p{L}\\p{N}])`, 'iu').test(cell);
}

/** Returns the text with every regular expression character escaped, so a RegExp matches it as it is. */
function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Ticks a filter value (on true) or unticks it (on false), clicking it only if it is not that way yet, and waits
 * until it is.
 *
 * @throws Error naming the value, if the click does not tick or untick it
 *
 * @example
 * For the tree item (Select All), all its values ticked
 *   await setTicked(selectAll, false, '(Select All)') clicks the checkbox inside it, then waits until it is unticked
 */
async function setTicked(item: Locator, on: boolean, name: string): Promise<void> {
    if ((await isTicked(item)) !== on) await toggle(item);
    await expect
        .poll(() => isTicked(item), {
            message: `${quoted(name)} is ${on ? 'ticked' : 'unticked'} in the filter after a click`,
            timeout: COLUMN_TIMEOUT,
        })
        .toBe(on);
}

/**
 * Ticks or unticks a filter value with one click: on the checkbox inside it if it has one (AG Grid's tree item holds
 * a checkbox labelled "Press SPACE to toggle", and only that ticks it), else on the value itself. A checkbox AG Grid
 * hides behind its own tick mark gets the click event directly.
 */
async function toggle(item: Locator): Promise<void> {
    const inner = item.getByRole('checkbox').first();
    if (!(await inner.count())) await item.click();
    else if (await inner.isVisible()) await inner.click();
    else await inner.dispatchEvent('click');
}

/**
 * Returns whether a filter value is ticked: its checkbox (or the one inside it) checked, or its aria-checked or
 * aria-selected true. False when part ticked (some values only).
 */
async function isTicked(item: Locator): Promise<boolean> {
    return item.evaluate((element) => {
        const box = element.matches("input[type='checkbox'], [role='checkbox']")
            ? element
            : (element.querySelector("input[type='checkbox'], [role='checkbox']") ?? element);
        if (box instanceof HTMLInputElement && box.type === 'checkbox') return box.checked && !box.indeterminate;
        const state = box.getAttribute('aria-checked') ?? element.getAttribute('aria-selected');
        return state === 'true';
    });
}
