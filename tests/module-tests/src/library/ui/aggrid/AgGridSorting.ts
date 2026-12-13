import { expect } from '@playwright/test';
import type { AgGrid } from './AgGrid';
import { Logger } from '../../../core/log';
import {
    asDate,
    asTime,
    DateOrder,
    detectKind,
    DIRECTION_NAMES,
    firstOutOfOrder,
    OutOfOrder,
    quoted,
    readAs,
    SORT_DIRECTIONS,
    SortDirection,
    SortKind,
} from './SortOrder';

/** How a column's sorting is checked. */
export interface SortOptions {
    /** How its values compare; worked out from the values by default (see SortOrder.ts). */
    kind?: SortKind;
    /** In `03/04/2026`, whether the day (DMY, the default) or the month (MDY) comes first. */
    dateOrder?: DateOrder;
}

/** How many header clicks a sort may take: AG Grid goes none, ascending, descending, none. */
const SORT_CLICKS = 3;

const log = Logger.of(__filename);

/**
 * A grid's sorting: sort a column by its header and check its values are in that order.
 *
 * @example
 * const grid = await pages.price().agGrid().waitUntilLoaded();
 * await grid.sorting().sort('Header1', 'desc');
 * await grid.sorting().verify(['Header1', 'Header2']);
 */
export class AgGridSorting {
    /** @param grid - the grid whose sorting this is */
    constructor(private readonly grid: AgGrid) {}

    /**
     * Sorts a column by clicking its header until it is sorted that way. With `aria-sort` on the header (AG Grid),
     * that is what says how it is sorted; else its values.
     *
     * @throws Error if three clicks do not sort it that way
     *
     * @example
     * await sorting.sort('Header1', 'desc');
     */
    async sort(header: string, direction: SortDirection, options: SortOptions = {}): Promise<this> {
        const cell = this.grid.headerCell(header);
        await expect(cell, `the column "${header}" of ${this.grid.name()} is shown`).toBeVisible();
        const label = this.grid.partSelector('headerLabel');
        const target = label ? cell.locator(label).first() : cell;
        const seen: string[] = [];
        for (let click = 0; click < SORT_CLICKS; click++) {
            if (await this.isSorted(header, direction, options)) return this;
            await target.click();
            seen.push((await cell.getAttribute('aria-sort')) ?? 'no aria-sort');
            // the grid sorts after the click: wait a moment for its state
            await expect
                .poll(() => this.isSorted(header, direction, options), { timeout: 2_000 })
                .toBe(true)
                .catch(() => undefined);
        }
        if (await this.isSorted(header, direction, options)) return this;
        throw new Error(
            `Could not sort the column "${header}" of ${this.grid.name()} ${DIRECTION_NAMES[direction]}: after ` +
                `${SORT_CLICKS} clicks on its ` +
                `header it was ${JSON.stringify(seen)}. Is the column sortable?`,
        );
    }

    /**
     * Checks that a column shows its values sorted that way, top to bottom. Equal values may be in any order; empty
     * cells are skipped (grids put them first or last).
     *
     * @throws Error naming the first two values out of order, or if fewer than two values are shown
     *
     * @example
     * await sorting.verifySorted('Header1', 'asc');                        // kind worked out from the values
     * await sorting.verifySorted('Header2', 'desc', { kind: 'date', dateOrder: 'MDY' });
     */
    async verifySorted(header: string, direction: SortDirection, options: SortOptions = {}): Promise<this> {
        const what = `the column "${header}" of ${this.grid.name()}`;
        let last = '';
        let lastValues: string[] = [];
        let lastKind: SortKind | undefined;
        let lastWrong: OutOfOrder | null = null;
        try {
            await expect
                .poll(
                    async () => {
                        const values = (await this.grid.columnValues(header)).filter((v) => v.trim());
                        if (values.length < 2) {
                            last = `${what} shows ${values.length} value(s): at least two are needed to check sorting`;
                            return false;
                        }
                        const kind = options.kind ?? detectKind(values, options.dateOrder);
                        [lastValues, lastKind] = [values, kind];
                        const wrong = firstOutOfOrder(values, direction, kind, options.dateOrder);
                        lastWrong = wrong;
                        // the two values out of order, whole, and what a date or a time was read as
                        const shown = (value: string) => {
                            const read = readAs(kind, value, options.dateOrder);
                            return quoted(value) + (read ? ` (read as ${read})` : '');
                        };
                        last = wrong
                            ? `${what} is not sorted ${DIRECTION_NAMES[direction]} (as ${kind}s): value ` +
                              `${wrong.position} ${shown(wrong.first)} comes before ${shown(wrong.second)}` +
                              (options.kind ? '' : notRead(values, kind, options.dateOrder))
                            : '';
                        return !wrong;
                    },
                    { timeout: 5_000 },
                )
                .toBe(true);
        } catch (error) {
            if (!last) throw error;
            if (!lastKind) throw new Error(last);
            // the whole column as sorted, the two out of order marked: in the error and in the run log
            const list = shownList(lastValues, lastKind, options.dateOrder, lastWrong);
            log.error('{} {}, compared as {}s. {}', what, DIRECTION_NAMES[direction], lastKind, list);
            throw new Error(`${last}\n${list}`);
        }
        return this;
    }

    /**
     * Checks the sorting of each column both ways: sorts it asc and checks its values, then desc and checks them
     * again. Checks all the columns, then fails once, naming every failure. For one direction, use sort and
     * verifySorted.
     *
     * @param columns - the headers, or each header with its kind (`undefined` or `'auto'`: worked out)
     * @param options - the date order
     * @throws Error naming each column and direction that failed
     *
     * @example
     * For four columns, each kind worked out from its values
     *   await sorting.verify(['Header1', 'Header2', 'Header3', 'Header4']);
     * and with their kinds given
     *   await sorting.verify({ Header1: 'number', Header2: 'date', Header3: 'text', Header4: 'natural' });
     */
    async verify(
        columns: readonly string[] | Readonly<Record<string, SortKind | undefined>>,
        options: Omit<SortOptions, 'kind'> = {},
    ): Promise<this> {
        const entries: [string, SortKind | undefined][] = isHeaderList(columns)
            ? columns.map((header): [string, SortKind | undefined] => [header, undefined])
            : Object.entries(columns);
        const failures: string[] = [];
        for (const [header, kind] of entries) {
            for (const direction of SORT_DIRECTIONS) {
                try {
                    await this.sort(header, direction, { ...options, kind });
                    await this.verifySorted(header, direction, { ...options, kind });
                } catch (error) {
                    // a sorting check's whole message, with its list of values indented; else the first line
                    const message = (error as Error).message;
                    const shown = message.includes(SHOWN_LIST) ? message : message.split('\n')[0];
                    failures.push(`- ${header} ${DIRECTION_NAMES[direction]}: ${shown.replace(/\n/g, '\n  ')}`);
                }
            }
        }
        if (failures.length) {
            throw new Error(
                `Sorting failed in ${failures.length} of ${entries.length * SORT_DIRECTIONS.length} checks of ` +
                    `${this.grid.name()}:\n${failures.join('\n')}`,
            );
        }
        return this;
    }

    /** Whether the column is sorted that way now: its aria-sort if it has one, else its values. */
    private async isSorted(header: string, direction: SortDirection, options: SortOptions): Promise<boolean> {
        const state = await this.grid.headerCell(header).getAttribute('aria-sort');
        if (state !== null) return state === DIRECTION_NAMES[direction];
        const values = (await this.grid.columnValues(header)).filter((v) => v.trim());
        if (values.length < 2) return false;
        const kind = options.kind ?? detectKind(values, options.dateOrder);
        return firstOutOfOrder(values, direction, kind, options.dateOrder) === null;
    }
}

/** The line that starts a column's list of values in a sorting failure. */
const SHOWN_LIST = 'Every value shown, top to bottom:';

/**
 * Returns a column's values as a numbered list for a sorting failure, top to bottom: each value whole, what a date or
 * a time was read as, and the two out of order marked.
 *
 * @example
 * For the values 10:01, 14:29 and 09:15, compared as times, the second and third out of order
 *   shownList returns
 *     Every value shown, top to bottom:
 *       1. "10:01" (read as 10:01)
 *       2. "14:29" (read as 14:29)   <- out of order
 *       3. "09:15" (read as 09:15)   <- out of order
 */
function shownList(
    values: readonly string[],
    kind: SortKind,
    order: DateOrder | undefined,
    wrong: OutOfOrder | null,
): string {
    const lines = values.map((v, i) => {
        const read = readAs(kind, v, order);
        const marked = wrong && (i + 1 === wrong.position || i === wrong.position) ? '   <- out of order' : '';
        return `  ${i + 1}. ${quoted(v)}${read ? ` (read as ${read})` : ''}${marked}`;
    });
    return [SHOWN_LIST, ...lines].join('\n');
}

/**
 * Returns why a column was not compared as dates or times, when most of its values read as one but some did not:
 * the values that did not, so they can be fixed or the kind given. Else an empty string.
 *
 * @example
 * For the values 27/05/2011 x1:06, 28/05/2011 x9:15 and pending, compared as text
 *   notRead returns '. Not compared as dates: 1 of 3 values is not one: "pending"'
 */
function notRead(values: readonly string[], kind: SortKind, order?: DateOrder): string {
    if (kind === 'number' || kind === 'date' || kind === 'time') return '';
    for (const [name, read] of [
        ['date', (v: string) => asDate(v, order) !== null],
        ['time', (v: string) => asTime(v) !== null],
    ] as const) {
        const not = values.filter((v) => !read(v));
        if (not.length && not.length * 2 <= values.length) {
            const listed = not.slice(0, 5).map((v) => quoted(v));
            const more = not.length > 5 ? ` and ${not.length - 5} more` : '';
            return (
                `. Not compared as ${name}s: ${not.length} of ${values.length} values ` +
                `${not.length === 1 ? 'is' : 'are'} not one: ${listed.join(', ')}${more}`
            );
        }
    }
    return '';
}

/** Whether verify got a list of headers, not headers with kinds. */
function isHeaderList(
    columns: readonly string[] | Readonly<Record<string, SortKind | undefined>>,
): columns is readonly string[] {
    return Array.isArray(columns);
}
