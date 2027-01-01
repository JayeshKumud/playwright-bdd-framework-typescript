import { errors, expect, Locator, Page } from '@playwright/test';
import type { AgGrid } from './AgGrid';
import { sameValue } from './AgGrid';
import { COLUMN_TIMEOUT, part } from './AgGridHelpers';
import { quoted } from './SortOrder';
import { Logger } from '../../../core/log';

const log = Logger.of(__filename);

/**
 * A grid's column filters: filter a column by a value and check it then shows only that value.
 *
 * A grid with a "Filters" button in its side bar is filtered in that side panel: the panel is opened, the column
 * expanded in it, and the panel closed again before the grid is read. Any other grid is filtered by the filter buttons
 * in its column headers. Both kinds of filter work in either: a list of values to tick, and a text filter (an operator
 * such as Contains or Equals, and a "Filter..." box to type in). The functions are the same for all of them.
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
     * What opens a column's filter when clicked: in a grid with a Filters side panel, the arrow next to the column's
     * name in that panel (the panel is opened first); else the filter button in the column's header, the header
     * scrolled into view and hovered (some themes show the button only then).
     *
     * @throws Error if the grid is still loading, has neither button, or does not show the column
     */
    async button(header: string): Promise<Locator> {
        if (await this.filteredInPanel(header)) {
            await this.setPanelOpen(true);
            const column = this.panelColumn(header);
            await expect(
                column,
                `the column "${header}" in the Filters side panel of ${this.grid.name()} is shown`,
            ).toBeAttached({ timeout: COLUMN_TIMEOUT });
            return column.locator(this.part('filterPanelArrow', 'its side panel cannot expand a column'));
        }
        const button = this.part('headerFilterButton', 'its columns have no filter button');
        const cell = this.grid.headerCell(header);
        await expect(cell, `the column "${header}" of ${this.grid.name()} is shown`).toBeAttached();
        await cell.scrollIntoViewIfNeeded();
        await cell.hover();
        if (!(await cell.locator(button).count())) {
            const sideButtons = await this.grid.root().locator('.ag-side-buttons button').allInnerTexts();
            throw new Error(
                `The column "${header}" of ${this.grid.name()} has no filter button, on ${this.page().url()}: its header ` +
                    `has no "${button}" (headerFilterButton), and the grid's side bar has no Filters button ` +
                    `(filterPanelButton; ` +
                    (sideButtons.length
                        ? `its buttons: ${sideButtons.map((text) => text.trim()).join(', ')})`
                        : 'it has no side bar)'),
            );
        }
        return cell.locator(button);
    }

    // Filtering

    /**
     * Filters a column by one of its values and checks the column then shows only that value: opens the column's
     * filter, clicks its Clear button if it has one, unticks every value ("(Select All)" if the filter has it), looks for
     * the value with the filter's search box or by scrolling its list, ticks only that value, and closes the filter (and
     * the side panel it is in). The filter stays on, also when the check fails: take it off with {@link reset}. A filter
     * already on this column is replaced; those of other columns stay.
     *
     * A text filter is cleared, set to "Equals" and given the value. If it does not offer "Equals", its operator stays as
     * it is (such as Contains) and the cells need only contain the value.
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
        let matches: CellMatch;
        try {
            if (await this.isTextFilter(popup)) {
                matches = (await this.typeValue(popup, value, what)) ? sameValue : containsText;
            } else {
                matches = await this.tickOnly(popup, value, what);
            }
        } finally {
            await this.closeFilter(header, popup);
        }
        await this.verifyOnly(header, value, matches);
        return this;
    }

    /**
     * Ticks only this value in an open filter's list: clicks Clear if the filter has it, unticks every value, searches
     * for the value and ticks it. Returns how a cell is compared with it.
     */
    private async tickOnly(popup: Locator | Page, value: string, what: string): Promise<CellMatch> {
        const search = await this.emptiedSearch(popup);
        const cleared = await this.clickClear(popup);
        const selectAll = await selectAllOf(popup);
        if (selectAll) {
            // Clear ticks every value, perhaps a moment later: wait for it, as a click before it would be undone
            if (cleared) await tickedWithin(selectAll, SETTLE_MS);
            // all ticked, then none; before the search, as after it (Select All) is only the values found
            await setTicked(selectAll, true, SELECT_ALL_TEXT);
            await setTicked(selectAll, false, SELECT_ALL_TEXT);
        } else if (!isWholeWindow(popup)) {
            await untickAll(popup);
        }
        const item = await filterItem(popup, value);
        // a long list shows only the values that fit: the search box, or scrolling, shows the wanted one
        if (search && ((await this.hasPanel()) || !(await item.isVisible()))) {
            await search.fill(value);
            await untickFound(popup);
        }
        if (!(await shownWithin(item, SETTLE_MS))) await scrollTo(popup, item);
        await this.waitForItem(popup, item, `the filter of ${what}`, value, search !== null);
        await setTicked(item, true, value);
        // a tree list groups the column's values (the year 2024 holds 22/03/2024): a cell need only hold the value
        const tree = await item.evaluate((element) => element.getAttribute('role') === 'treeitem');
        return tree ? holdsWord : sameValue;
    }

    /** Whether an open filter is a text filter: it has an operator, and no list of values. */
    private async isTextFilter(popup: Locator | Page): Promise<boolean> {
        return (await this.operator(popup).isVisible()) && !(await filterItems(popup).first().isVisible());
    }

    /** An open text filter's operator dropdown (the first: a second condition has its own). */
    private operator(popup: Locator | Page): Locator {
        return popup.locator(this.grid.partSelector('filterOperator') ?? ':not(*)').first();
    }

    /** What an open filter shows once it is ready: a value to tick, or a text filter's operator. */
    private filterContent(popup: Locator | Page): Locator {
        const parts = [CHECKBOXES, ROWS, this.grid.partSelector('filterOperator')].filter(Boolean);
        return popup.locator(parts.join(', ')).filter({ visible: true }).first();
    }

    /**
     * Clears an open text filter, chooses "Equals" and types the value; the grid filters a moment later.
     *
     * @returns true if the filter is on "Equals", false if it does not offer it and kept its operator
     */
    private async typeValue(popup: Locator | Page, value: string, what: string): Promise<boolean> {
        // Clear first: an operator such as Blank hides the box to type in
        if (await this.clickClear(popup)) await this.page().waitForTimeout(DRAWN_MS);
        const equals = await this.chooseEquals(popup);
        const box = this.textBox(popup);
        if (!(await shownWithin(box, COLUMN_TIMEOUT))) {
            throw new Error(`the filter of ${what} shows no box to type "${value}" in`);
        }
        // a number box takes no thousands separators
        await box.fill((await box.getAttribute('type')) === 'number' ? value.replace(/,/g, '') : value);
        return equals;
    }

    /** Sets an open text filter's operator to "Equals"; false, the operator unchanged, if it is not offered. */
    private async chooseEquals(popup: Locator | Page): Promise<boolean> {
        const operator = this.operator(popup);
        if ((await operator.innerText()).trim() === 'Equals') return true;
        await operator.click();
        const options = this.page()
            .locator(this.part('filterOperatorOption', 'its text filters have no operators'))
            .filter({ visible: true });
        await shownWithin(options.first(), COLUMN_TIMEOUT);
        const equals = options.filter({ hasText: /^\s*Equals\s*$/ }).first();
        if (!(await equals.count())) {
            await this.page().keyboard.press('Escape');
            return false;
        }
        await equals.click();
        return true;
    }

    private textBox(popup: Locator | Page): Locator {
        return popup.locator(this.part('filterText', 'its text filters have no box to type in')).first();
    }

    /** Empties an open text filter, waits until the grid has taken that in, and puts its operator back with Clear. */
    private async emptyText(popup: Locator | Page): Promise<void> {
        const box = this.textBox(popup);
        if ((await box.isVisible()) && (await box.inputValue())) {
            // emptied by typing: in some versions Clear empties the box but leaves the grid filtered
            await box.fill('');
            await this.page().waitForTimeout(SETTLE_MS);
        }
        await this.clickClear(popup);
    }

    /** Clicks an open filter's Clear button; false if it has none. */
    private async clickClear(popup: Locator | Page): Promise<boolean> {
        const selector = this.grid.partSelector('filterClear');
        if (!selector || isWholeWindow(popup)) return false;
        const clear = popup.locator(selector).first();
        if (!(await clear.isVisible())) return false;
        await clear.click();
        return true;
    }

    /**
     * Takes a column's filter off, so it hides no rows: empties its search box and ticks "(Select All)", or unticks
     * every value if the filter has no "(Select All)"; a text filter is emptied. The filters of other columns stay.
     *
     * A list's Clear button is not used: in some grids (a plain AG Grid 34) it ticks every value but leaves the grid
     * filtered.
     *
     * @throws Error if the filter does not open, or its values cannot be told from the window's other checkboxes
     */
    async reset(header: string): Promise<this> {
        const what = `the column "${header}" of ${this.grid.name()}`;
        const popup = await this.openFilter(header, what);
        try {
            if (await this.isTextFilter(popup)) {
                await this.emptyText(popup);
                return this;
            }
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
    private async verifyOnly(header: string, value: string, matches: CellMatch): Promise<void> {
        const what = `the column "${header}" of ${this.grid.name()}`;
        const cell = this.grid.headerCell(header);
        await expect(cell, `${what} is shown`).toBeAttached();
        await cell.scrollIntoViewIfNeeded();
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

    /**
     * Whether the column is filtered in the side panel, and not by a button in its header. Waits up to the expect
     * timeout until the grid's loading overlay is gone and one of the two buttons is drawn, so a grid that is still
     * loading can be filtered without waiting for it first.
     *
     * @throws Error if the grid is still loading after that time
     */
    private async filteredInPanel(header: string): Promise<boolean> {
        const button = this.grid.partSelector('headerFilterButton');
        if (!button && !this.grid.partSelector('filterPanelButton')) return false;
        const started = Date.now();
        const ready = await expect
            .poll(
                async () =>
                    !(await this.isLoading()) &&
                    ((await this.hasPanel()) ||
                        (!!button && (await this.grid.headerCell(header).locator(button).count()) > 0)),
            )
            .toBe(true)
            .then(
                () => true,
                () => false,
            );
        if (!ready && (await this.isLoading())) {
            throw new Error(
                `Cannot filter the column "${header}": ${this.grid.name()} was still loading after ` +
                    `${Date.now() - started} ms, on ${this.page().url()}`,
            );
        }
        return this.hasPanel();
    }

    private async isLoading(): Promise<boolean> {
        const overlay = this.grid.partSelector('loadingOverlay');
        return !!overlay && (await this.grid.root().locator(overlay).filter({ visible: true }).count()) > 0;
    }

    /** Whether the grid is filtered in a side panel: its side bar has a "Filters" button. */
    private async hasPanel(): Promise<boolean> {
        const selector = this.grid.partSelector('filterPanelButton');
        return !!selector && (await this.grid.root().locator(selector).count()) > 0;
    }

    /** Opens or closes the Filters side panel with its button in the side bar, if it is not that way yet. */
    private async setPanelOpen(open: boolean): Promise<void> {
        const selector = this.part('filterPanelButton', 'it has no Filters side panel');
        const button = this.grid.root().locator(selector).first();
        if ((await isExpanded(button)) === open) return;
        await button.click();
        await expect
            .poll(() => isExpanded(button), {
                message: `the Filters side panel of ${this.grid.name()} is ${open ? 'open' : 'closed'} after a click`,
                timeout: COLUMN_TIMEOUT,
            })
            .toBe(open);
    }

    /** A column's part of the Filters side panel: its name, and its filter once expanded. */
    private panelColumn(header: string): Locator {
        const selector = this.part('filterPanelColumn', 'its side panel lists no columns');
        return this.grid.root().locator(selector.replace('HEADER', header)).first();
    }

    private panelTitle(column: Locator): Locator {
        return column.locator(this.part('filterPanelTitle', 'its side panel cannot expand a column'));
    }

    /** Opens the side panel, expands the column in it and returns the column's part, once it shows values. */
    private async openPanelFilter(header: string, what: string): Promise<Locator> {
        try {
            const arrow = await this.button(header);
            const column = this.panelColumn(header);
            if (!(await isExpanded(this.panelTitle(column)))) await arrow.click();
            let shown = await shownWithin(this.filterContent(column), SETTLE_MS);
            if (!shown) {
                // the panel keeps an earlier search, which may have found nothing
                await this.emptiedSearch(column);
                shown = await shownWithin(this.filterContent(column), COLUMN_TIMEOUT);
            }
            if (shown) return column;
            throw new Error(
                `the filter of ${what} shows no values in the Filters side panel within ${COLUMN_TIMEOUT} ms ` +
                    `(no checkbox, tree item, option or text filter)`,
            );
        } catch (error) {
            await this.closePanel(header).catch((e: Error) => warnNotClosed(header, e));
            throw error;
        }
    }

    /** Collapses the column in the side panel and closes the panel, so the whole grid shows again. */
    private async closePanel(header: string): Promise<void> {
        const column = this.panelColumn(header);
        if ((await column.isVisible()) && (await isExpanded(this.panelTitle(column)))) {
            await (await this.button(header)).click();
        }
        await this.setPanelOpen(false);
    }

    /**
     * Closes an open filter, and the side panel it is in, so the next one opened is the only one; what it filters by
     * stays. Only logs a failure: this runs after the filtering, whose own error must not be hidden.
     */
    private async closeFilter(header: string, popup: Locator | Page): Promise<void> {
        await this.closeOpenFilter(header, popup).catch((error: Error) => warnNotClosed(header, error));
    }

    private async closeOpenFilter(header: string, popup: Locator | Page): Promise<void> {
        if (await this.hasPanel()) return this.closePanel(header);
        if (!(await this.filterContent(popup).isVisible()) && !(await this.filterSearch(popup))) return;
        const page = this.page();
        await page.keyboard.press('Escape');
        const selector = this.grid.partSelector('filterPopup');
        if (selector) {
            await expect(page.locator(selector).filter({ visible: true }))
                .toHaveCount(0, { timeout: 2_000 })
                .catch(() => log.warn('The filter of the column "{}" is still open after Escape', header));
        }
    }

    /**
     * Opens a column's filter and returns where its values are: the column's part of the side panel, or for a header
     * filter the open "filterPopup" (the newest, if several are on screen), else, when that shows none, the whole window.
     *
     * @throws Error if no checkbox shows on screen, naming how many "filterPopup" elements are on screen
     */
    private async openFilter(header: string, what: string): Promise<Locator | Page> {
        if (await this.filteredInPanel(header)) return this.openPanelFilter(header, what);
        await (await this.button(header)).click();
        const page = this.page();
        const anyCheckbox = (where: Locator | Page) => filterItems(where).first();
        const popup = this.filterPopup();
        if (await shownWithin(this.filterContent(popup), COLUMN_TIMEOUT)) return popup;
        const selector = this.grid.partSelector('filterPopup');
        const onScreen = selector ? await page.locator(selector).filter({ visible: true }).count() : 0;
        // the checkboxes may sit outside the "filterPopup" element: look on the whole window
        const onPage = await shownWithin(anyCheckbox(page), 2_000);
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
        const page = this.page();
        const popup = this.grid.partSelector('filterPopup');
        return popup ? page.locator(popup).filter({ visible: true }).last() : page;
    }

    private page(): Page {
        return this.grid.root().page();
    }

    /** A selector from the grid's locator file, or an error saying what the grid cannot do without it. */
    private part(name: string, without: string): string {
        return part(this.grid, name, without);
    }
}

/** Compares a cell's text with the value filtered by. */
type CellMatch = (cell: string, value: string) => boolean;

/** CSS: a filter's checkboxes. */
const CHECKBOXES = "input[type='checkbox'], [role='checkbox']";

/** CSS: a filter's values that are not plain checkboxes: a tree list's items and a list's options. */
const ROWS = "[role='treeitem'], [role='option']";

/** A filter's checkbox that ticks or unticks every value: AG Grid's "(Select All)". */
const SELECT_ALL = /select all/i;

/** How {@link SELECT_ALL} is named in failures. */
const SELECT_ALL_TEXT = '(Select All)';

/** How long an open filter gets to react to a search, or the grid to a typed value. */
const SETTLE_MS = 700;

/** How long a filter's list gets to draw its values after each scroll. */
const DRAWN_MS = 150;

/** Whether an element shows within the time; a closed window or browser is an error, not false. */
async function shownWithin(item: Locator, timeout: number): Promise<boolean> {
    try {
        await item.waitFor({ timeout });
        return true;
    } catch (error) {
        if (error instanceof errors.TimeoutError) return false;
        throw error;
    }
}

/** Whether a filter value is there and ticked within the time, without failing. */
async function tickedWithin(item: Locator, timeout: number): Promise<boolean> {
    return expect
        .poll(async () => (await item.count()) > 0 && (await isTicked(item)), { timeout })
        .toBe(true)
        .then(
            () => true,
            () => false,
        );
}

async function isExpanded(element: Locator): Promise<boolean> {
    return (await element.getAttribute('aria-expanded')) === 'true';
}

function warnNotClosed(header: string, error: Error): void {
    log.warn('Could not close the filter of the column "{}": {}', header, error.message.split('\n')[0]);
}

/**
 * Unticks the values a search found, when typing ticked them: some grids filter while you type, by every value that
 * holds the text (Item, ItemX and Item-2 for "Item").
 */
async function untickFound(popup: Locator | Page): Promise<void> {
    const selectAll = await selectAllOf(popup);
    const first = selectAll ?? filterItems(popup).first();
    if (!(await tickedWithin(first, SETTLE_MS))) return;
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
    return where.locator(`${CHECKBOXES}, ${ROWS}`).filter({ visible: true });
}

/** The "(Select All)" of an open filter, or null if it has none. */
async function selectAllOf(popup: Locator | Page): Promise<Locator | null> {
    const selectAll = await filterItem(popup, SELECT_ALL);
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
 *   await filterItem(popup, '2024') returns the tree item 2024
 *
 * Do not write this with nested `or` or `filter({ has })`: each repeats the whole path to the filter, which for a grid
 * picked by column or container can take all of Playwright's memory. On the whole window the path is short, so there
 * it is fine.
 */
async function filterItem(where: Locator | Page, name: string | RegExp): Promise<Locator> {
    const shows =
        typeof name === 'string'
            ? `normalize-space(.) = ${xpathString(name.trim().replace(/\s+/g, ' '))}`
            : "contains(translate(normalize-space(.), 'SELECTA', 'selecta'), 'select all')";
    const row = where.locator(`xpath=.//*[@role='treeitem' or @role='option'][${shows} or .//*[${shows}]]`);
    const checkbox = where.getByRole('checkbox', { name, exact: true });
    let item: Locator;
    if (isWholeWindow(where)) item = row.or(checkbox);
    else item = (await where.locator(ROWS).filter({ visible: true }).count()) ? row : checkbox;
    return item.filter({ visible: true }).first();
}

/** Returns the text as an XPath string; one with both kinds of quotes has to be put together by concat. */
function xpathString(text: string): string {
    if (!text.includes("'")) return `'${text}'`;
    if (!text.includes('"')) return `"${text}"`;
    return `concat('${text.replace(/'/g, `', "'", '`)}')`;
}

function containsText(cell: string, value: string): boolean {
    return cell.toLowerCase().includes(value.trim().toLowerCase());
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
