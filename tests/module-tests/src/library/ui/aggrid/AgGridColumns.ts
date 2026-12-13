import { expect } from '@playwright/test';
import type { AgGrid } from './AgGrid';
import { COLUMN_TIMEOUT, part } from './AgGridHelpers';

/** Allowed width difference after a resize, in px. */
export const WIDTH_TOLERANCE = 1;

/** The width limits of a column, in px, as the grid sets them (AG Grid's column minWidth and maxWidth). */
export interface ColumnLimits {
    /** It cannot be narrower than this. */
    minWidth?: number;
    /** It cannot be wider than this. */
    maxWidth?: number;
}

/** How far past a limit {@link AgGridColumns.verifyMaxWidth} and verifyMinWidth drag, in px. */
const PAST_LIMIT = 50;

/** "minWidth 50 px and maxWidth 250 px", for messages. */
function describeLimits({ minWidth, maxWidth }: ColumnLimits): string {
    return [
        minWidth === undefined ? '' : `minWidth ${minWidth} px`,
        maxWidth === undefined ? '' : `maxWidth ${maxWidth} px`,
    ]
        .filter(Boolean)
        .join(' and ');
}

/**
 * A grid's columns: shown, width, resize and min/max width; each failure names the column.
 *
 * @example
 * const grid = await pages.price().agGrid().waitUntilLoaded();
 * await grid.columns().verifyVisible(['Header1', 'Header2']);
 * await grid.columns().resize('Header1', 20);
 */
export class AgGridColumns {
    /** @param grid - the grid whose columns these are */
    constructor(private readonly grid: AgGrid) {}

    /**
     * Checks that every column is shown (scrolling each into view); fails once, naming all missing ones.
     *
     * @param headers - the header texts
     * @throws Error naming the missing columns
     */
    async verifyVisible(headers: readonly string[]): Promise<this> {
        const missing: string[] = [];
        for (const header of headers) {
            const cell = this.grid.headerCell(header);
            try {
                await cell.scrollIntoViewIfNeeded({ timeout: COLUMN_TIMEOUT });
                await expect(cell).toBeVisible({ timeout: COLUMN_TIMEOUT });
            } catch {
                missing.push(header);
            }
        }
        if (missing.length > 0) {
            throw new Error(
                `${missing.length} of the ${headers.length} columns are not shown in ${this.grid.name()}: ` +
                    `${JSON.stringify(missing)} (expected ${JSON.stringify(headers)})`,
            );
        }
        return this;
    }

    /**
     * A column's width in px, from its header.
     *
     * @throws Error if the column is not shown
     */
    async width(header: string): Promise<number> {
        const cell = this.grid.headerCell(header);
        await expect(cell, `the column "${header}" of ${this.grid.name()} is shown`).toBeAttached();
        await cell.scrollIntoViewIfNeeded();
        const box = await cell.boundingBox();
        if (!box) throw new Error(`The column "${header}" of ${this.grid.name()} is not shown`);
        return box.width;
    }

    /**
     * Drags a column's resize handle by `by` px and checks the new width.
     *
     * Without limits, only the direction is checked: a positive `by` must leave the column wider than it was, a
     * negative one narrower, by any amount. The grid may stop it short (a maxWidth, a minWidth, flex), so the width
     * it ends at is not checked.
     *
     * With limits, the width must be exactly `before + by`, kept within them (a drag past `maxWidth` must stop at
     * `maxWidth`).
     *
     * @param header - the column
     * @param by - px to drag; positive widens it, negative narrows it, never 0
     * @param limits - the column's minWidth and maxWidth, to check the width exactly
     * @returns the width before and after
     * @throws Error if `by` is 0, there is no handle, or the width did not change as expected
     *
     * @example
     * For Header1 90 px wide with a maxWidth of 150,
     * resizeColumn('Header1', 100) returns { before: 90, after: 150 }, as 150 is wider than 90;
     * resizeColumn('Header1', 100, { maxWidth: 150 }) returns the same, as 90 + 100 kept within 150 is 150.
     * For Header1 already 150 px wide, resizeColumn('Header1', 100) fails: it cannot get any wider.
     */
    async resize(header: string, by: number, limits: ColumnLimits = {}): Promise<{ before: number; after: number }> {
        const exact = limits.minWidth !== undefined || limits.maxWidth !== undefined;
        if (!exact && by === 0) {
            throw new Error(`Resize the column "${header}" by more or less than 0 px: 0 leaves it as it is`);
        }
        const resize = this.part('headerResize', 'its columns cannot be resized');
        const before = await this.width(header);
        const { minWidth = 0, maxWidth = Infinity } = limits;
        if (minWidth > maxWidth) throw new Error(`minWidth ${minWidth} is more than maxWidth ${maxWidth}`);
        const expected = Math.min(maxWidth, Math.max(minWidth, before + by));
        const limited = expected !== before + by ? `, kept within ${describeLimits(limits)}` : '';
        const cell = this.grid.headerCell(header);
        const handle = cell.locator(resize);
        await cell.hover(); // some themes show the handle only on hover
        // boundingBox() waits for a missing handle until the test times out: look first
        const box = (await handle.count()) > 0 ? await handle.first().boundingBox() : null;
        if (!box) {
            throw new Error(`The column "${header}" of ${this.grid.name()} has no resize handle: is it resizable?`);
        }

        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const page = this.grid.root().page();
        const screen = page.viewportSize() ?? (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })));
        if (x + by < 0 || x + by > screen.width) {
            // the browser sends no mouse moves outside its window, so the drag would stop at its edge
            throw new Error(
                `Cannot resize the column "${header}" of ${this.grid.name()} by ${by} px: its handle is at x ` +
                    `${Math.round(x)}, so the drag would leave the ${screen.width} px wide window`,
            );
        }
        // a drag that starts on selected text drags the text instead, and the grid gets no more mouse moves
        await page.evaluate(() => window.getSelection()?.removeAllRanges());
        const mouse = page.mouse;
        await mouse.move(x, y);
        await mouse.down();
        await mouse.move(x + by, y, { steps: 10 }); // AG Grid resizes on mousemove, so move in steps
        await mouse.up();

        if (!exact) {
            const wider = by > 0;
            const changed = (width: number) =>
                wider ? width > before + WIDTH_TOLERANCE : width < before - WIDTH_TOLERANCE;
            try {
                await expect.poll(async () => changed(await this.width(header))).toBe(true);
            } catch {
                throw new Error(
                    `The column "${header}" of ${this.grid.name()} should be ${wider ? 'wider' : 'narrower'} than ` +
                        `${before} px after resizing it by ${by} px, but is ${await this.width(header)} px: ` +
                        `is it already at its ${wider ? 'maxWidth' : 'minWidth'}, or held by flex?`,
                );
            }
            return { before, after: await this.width(header) };
        }

        try {
            await expect
                .poll(async () => Math.abs((await this.width(header)) - expected) <= WIDTH_TOLERANCE)
                .toBe(true);
        } catch {
            throw new Error(
                `The column "${header}" of ${this.grid.name()} should be ${expected} px wide (${before} px resized by ` +
                    `${by}${limited}), but is ${await this.width(header)} px: ` +
                    `is the limit right? (${describeLimits(limits)})`,
            );
        }
        return { before, after: await this.width(header) };
    }

    /**
     * Resizes several columns in turn, each by its own px (negative narrows), and checks each new width as
     * {@link resize} does. Resizes all, then fails once, naming every column that went wrong.
     *
     * @param byHeader - px to add to each column, by header
     * @returns each column's width before and after, by header
     * @throws Error naming every column that could not be resized or has the wrong width
     *
     * @example
     * For Header1 100 px wide and Header2 120 px wide,
     * resizeColumns({ Header1: 40, Header2: -20 }) returns
     * { Header1: { before: 100, after: 140 }, Header2: { before: 120, after: 100 } }
     */
    async resizeAll(
        byHeader: Readonly<Record<string, number>>,
    ): Promise<Record<string, { before: number; after: number }>> {
        const widths: Record<string, { before: number; after: number }> = {};
        const failures: string[] = [];
        for (const [header, by] of Object.entries(byHeader)) {
            try {
                widths[header] = await this.resize(header, by);
            } catch (error) {
                failures.push((error as Error).message);
            }
        }
        if (failures.length > 0) {
            throw new Error(
                `${failures.length} of the ${Object.keys(byHeader).length} columns of ${this.grid.name()} ` +
                    `were not resized:\n- ${failures.join('\n- ')}`,
            );
        }
        return widths;
    }

    /**
     * Checks that a column cannot be made wider than `maxWidth`: drags it 50 px past it, and checks it stops at
     * `maxWidth`. A column already wider fails.
     *
     * @returns the width before and after
     * @throws Error if it is already wider, or the drag leaves it at another width
     *
     * @example
     * await columns.verifyMaxWidth('Header1', 250);
     */
    async verifyMaxWidth(header: string, maxWidth: number): Promise<{ before: number; after: number }> {
        const before = await this.width(header);
        if (before > maxWidth + WIDTH_TOLERANCE) {
            throw new Error(
                `The column "${header}" of ${this.grid.name()} is ${before} px wide, already more than its maxWidth ` +
                    `of ${maxWidth} px`,
            );
        }
        return this.resize(header, Math.ceil(maxWidth - before) + PAST_LIMIT, { maxWidth });
    }

    /**
     * Checks that a column cannot be made narrower than `minWidth`: drags it 50 px past it, and checks it stops at
     * `minWidth`. A column already narrower fails.
     *
     * @returns the width before and after
     * @throws Error if it is already narrower, or the drag leaves it at another width
     */
    async verifyMinWidth(header: string, minWidth: number): Promise<{ before: number; after: number }> {
        const before = await this.width(header);
        if (before < minWidth - WIDTH_TOLERANCE) {
            throw new Error(
                `The column "${header}" of ${this.grid.name()} is ${before} px wide, already less than its minWidth ` +
                    `of ${minWidth} px`,
            );
        }
        return this.resize(header, -(Math.ceil(before - minWidth) + PAST_LIMIT), { minWidth });
    }

    /** A selector from the grid's locator file, or an error saying what the grid cannot do without it. */
    private part(name: string, without: string): string {
        return part(this.grid, name, without);
    }
}
