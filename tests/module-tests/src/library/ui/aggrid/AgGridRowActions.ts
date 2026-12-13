import { expect } from '@playwright/test';
import type { AgGrid, RowMatch } from './AgGrid';
import { describeMatch, sameValue } from './AgGrid';

/**
 * What a test does to a grid's rows, found by a {@link RowMatch}: check their values, tick their checkboxes, click a
 * cell or an element in them.
 *
 * @example
 * const grid = await pages.price().agGrid().waitUntilLoaded();
 * await grid.rowActions().setChecked({ Header1: 'Header1Value' }, true);
 * await grid.rowActions().clickElement({ Header1: 'Header1Value' }, 'link', 'Header2');
 */
export class AgGridRowActions {
    /** @param grid - the grid whose rows these are */
    constructor(private readonly grid: AgGrid) {}

    /**
     * ONE CELL: checks that every row matching shows `expected` in a column (as {@link sameValue}: "70" is "70.00",
     * spaces ignored). To check several columns of a row, use {@link verifyRow}.
     *
     * @throws Error if no row matches, the rows show no such cell (a column out of view), or one shows another value
     *
     * @example
     * // the row whose Header1 is Item A must show 100 in Header2
     * await grid.rowActions().verifyValues({ Header1: 'Item A' }, 'Header2', '100');
     * // match on two columns
     * await grid.rowActions().verifyValues({ Header1: 'Item A', Header3: '20' }, 'Header2', '100');
     */
    async verifyValues(match: RowMatch, targetHeader: string, expected: string): Promise<this> {
        const values = await this.grid.values(match, targetHeader);
        const where = `"${targetHeader}" in the rows of ${this.grid.name()} matching ${describeMatch(match)}`;
        expect(values.length, `a ${where}`).toBeGreaterThan(0);
        for (const actual of values) {
            expect(sameValue(actual, expected), `${where} shows "${actual}", expected "${expected}"`).toBe(true);
        }
        return this;
    }

    /**
     * ONE ROW, SEVERAL CELLS: the first entry of `row` finds the row, and every other entry is a column it must show,
     * each checked by {@link verifyValues}. Stops at the first difference. Keys keep the order they were written in
     * (a table row from `table.hashes()` keeps the table's column order), so write the finding column first.
     *
     * @throws Error if no row matches, or a column shows another value
     *
     * @example
     * // the row whose Header1 is Item A must show 100 in Header2 and 20 in Header3
     * await grid.rowActions().verifyRow({ Header1: 'Item A', Header2: '100', Header3: '20' });
     * // the same as
     * await grid.rowActions().verifyValues({ Header1: 'Item A' }, 'Header2', '100');
     * await grid.rowActions().verifyValues({ Header1: 'Item A' }, 'Header3', '20');
     */
    async verifyRow(row: RowMatch): Promise<this> {
        const [[keyHeader, keyValue], ...checked] = Object.entries(row);
        if (keyHeader.trim() === '') return this.verifyRowWhoseKeyColumnHasNoHeader(row);
        for (const [header, expected] of checked) {
            await this.verifyValues({ [keyHeader]: keyValue }, header, expected);
        }
        return this;
    }

    /**
     * ONE ROW, WHEN THE COLUMN THAT NAMES THE ROW HAS NO HEADER TEXT. {@link verifyRow} finds a row by a column's
     * header, so it cannot use a column whose header is empty (columns are found by their header text). Here the
     * first entry has no column name (a Cucumber table whose top-left cell is empty), so the row is found the other
     * way round: the row showing every other value is found, and it must show the first value somewhere.
     * {@link verifyRow} calls this for such a row, so steps need not choose. If the first value is empty too, the row
     * showing the other values is enough.
     *
     * The other values should pick out one row: if two rows show them all, one showing the first value is enough.
     * An empty value matches an empty cell or "-" ({@link EMPTY_CELL}).
     *
     * @throws Error if no row shows the other values, or that row does not show the first value
     *
     * @example
     * // the Item column has no header: the row whose Header1 is 100 and Header2 is 20 must show Item A
     * await grid.rowActions().verifyRowWhoseKeyColumnHasNoHeader({ '': 'Item A', Header1: '100', Header2: '20' });
     * // as a Cucumber table, for "the grid displays row details"
     * //   |        | Header1 | Header2 |
     * //   | Item A | 100     | 20      |
     * //   | Item B | 20      | -       |
     */
    async verifyRowWhoseKeyColumnHasNoHeader(row: RowMatch): Promise<this> {
        const [[, key], ...rest] = Object.entries(row);
        const values: RowMatch = Object.fromEntries(rest);
        const found = await this.grid.rows(values); // fails if no row shows all of them
        if (key.trim() === '') return this; // no name to look for: the row showing the values is enough
        await expect(
            found.getByText(key, { exact: true }).first(),
            `"${key}" in the row of ${this.grid.name()} where ${describeMatch(values)}`,
        ).toBeVisible();
        return this;
    }

    /**
     * Checks or unchecks the checkbox of every row matching, and verifies it.
     *
     * @param header - the column of the checkbox; the row's checkbox by default
     * @throws Error if no matching row has a checkbox
     */
    async setChecked(match: RowMatch, checked: boolean, header?: string): Promise<this> {
        const found =
            header === undefined
                ? await this.grid.elements(match, 'checkbox')
                : await this.grid.elements(match, 'checkbox', header);
        const checkboxes = await found.all();
        const what = `${header ? `"${header}" ` : ''}checkbox in the rows of ${this.grid.name()} matching ${describeMatch(match)}`;
        expect(checkboxes.length, `a ${what}`).toBeGreaterThan(0);
        for (const checkbox of checkboxes) {
            await checkbox.setChecked(checked);
            await expect(checkbox, `${what} is ${checked ? 'checked' : 'unchecked'}`).toBeChecked({ checked });
        }
        return this;
    }

    /**
     * Checks that the checkbox of every row matching is checked, or not.
     *
     * @throws Error if no matching row has a checkbox, or one is in the other state
     */
    async verifyChecked(match: RowMatch, checked: boolean): Promise<this> {
        const checkboxes = await (await this.grid.elements(match, 'checkbox')).all();
        const what = `checkbox in the rows of ${this.grid.name()} matching ${describeMatch(match)}`;
        expect(checkboxes.length, `a ${what}`).toBeGreaterThan(0);
        for (const checkbox of checkboxes) {
            await expect(checkbox, `${what} is ${checked ? '' : 'not '}checked`).toBeChecked({ checked });
        }
        return this;
    }

    /**
     * Clicks a column's cell in the first row matching.
     *
     * @throws Error if no row matches
     */
    async clickCell(match: RowMatch, targetHeader: string): Promise<this> {
        await (await this.grid.cells(match, targetHeader)).first().click();
        return this;
    }

    /**
     * Clicks an element in the first row matching: a checkbox, radio, button, link, input, dropdown, image, or a CSS
     * selector.
     *
     * @param targetHeader - only in this column; the whole row by default
     * @throws Error if no matching row has such an element
     */
    async clickElement(match: RowMatch, elementType: string, targetHeader?: string): Promise<this> {
        const found =
            targetHeader === undefined
                ? await this.grid.elements(match, elementType)
                : await this.grid.elements(match, elementType, targetHeader);
        const where = targetHeader === undefined ? '' : ` in column "${targetHeader}"`;
        await expect(
            found.first(),
            `a ${elementType}${where} of the rows of ${this.grid.name()} matching ${describeMatch(match)}`,
        ).toBeVisible();
        await found.first().click();
        return this;
    }
}
