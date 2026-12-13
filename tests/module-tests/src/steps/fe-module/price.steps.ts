import { DataTable } from 'playwright-bdd';
import { RowMatch } from '../../library/ui/aggrid/AgGrid';
import { expect, Then, When } from '../../fixtures/test';

// Steps for the Price window's grid, whichever window is current (the Price window must be open). Rows are found by
// a | header | value | table; every matching row is used:
//
//   Then the Price grid is loaded
//   When I check the Price grid rows matching
//     | Status | Open |
//   Then in the Price grid rows matching, "Range" contains "TESTRANGE"
//   Then the Price grid displays row details
//     | Header1 | Header2 |
//     | Item A  | 100     |
//   When I check "Unique" in the Price grid rows with a "PRICE1" Price div for the units
//     | TEST1 |
//   Then the "Price" cells of the Price grid rows matching show the "TEST1" selection
//
// For the current page's grid, use grid.steps.ts.

const CHECKBOX = 'checkbox';

Then('the Price grid is loaded', async ({ pages }) => {
    await pages.price().agGrid().waitUntilLoaded();
});

When('I check the Price grid rows matching', async ({ pages }, table: DataTable) => {
    const match = rowMatch(table);
    const grid = await pages.price().agGrid().waitUntilLoaded();
    const checkboxes = await (await grid.elements(match, CHECKBOX)).all();
    expect(checkboxes.length, `a checkbox in the Price grid rows matching ${describe(match)}`).toBeGreaterThan(0);
    for (const checkbox of checkboxes) {
        await checkbox.check();
        await expect(checkbox, `checkbox in the Price grid rows matching ${describe(match)} is checked`).toBeChecked();
    }
});

When('I uncheck the Price grid rows matching', async ({ pages }, table: DataTable) => {
    const match = rowMatch(table);
    const grid = await pages.price().agGrid().waitUntilLoaded();
    const checkboxes = await (await grid.elements(match, CHECKBOX)).all();
    expect(checkboxes.length, `a checkbox in the Price grid rows matching ${describe(match)}`).toBeGreaterThan(0);
    for (const checkbox of checkboxes) {
        await checkbox.uncheck();
        await expect(
            checkbox,
            `checkbox in the Price grid rows matching ${describe(match)} is unchecked`,
        ).not.toBeChecked();
    }
});

Then('the Price grid rows matching are checked', async ({ pages }, table: DataTable) => {
    const match = rowMatch(table);
    const grid = await pages.price().agGrid().waitUntilLoaded();
    const checkboxes = await (await grid.elements(match, CHECKBOX)).all();
    expect(checkboxes.length, `a checkbox in the Price grid rows matching ${describe(match)}`).toBeGreaterThan(0);
    for (const checkbox of checkboxes) {
        await expect(checkbox, `checkbox in the Price grid rows matching ${describe(match)} is checked`).toBeChecked();
    }
});

Then('the Price grid rows matching are not checked', async ({ pages }, table: DataTable) => {
    const match = rowMatch(table);
    const grid = await pages.price().agGrid().waitUntilLoaded();
    const checkboxes = await (await grid.elements(match, CHECKBOX)).all();
    expect(checkboxes.length, `a checkbox in the Price grid rows matching ${describe(match)}`).toBeGreaterThan(0);
    for (const checkbox of checkboxes) {
        await expect(
            checkbox,
            `checkbox in the Price grid rows matching ${describe(match)} is not checked`,
        ).not.toBeChecked();
    }
});

Then(
    'in the Price grid rows matching, {string} is {string}',
    async ({ pages }, targetHeader: string, expected: string, table: DataTable) => {
        const grid = await pages.price().agGrid().waitUntilLoaded();
        await grid.rowActions().verifyValues(rowMatch(table), targetHeader, expected);
    },
);

// Several Price grid rows, several columns: each table row is checked by rowActions().verifyRow, where its first
// column finds the grid row and every other column must show its value. Stops at the first difference.
//
//   Then the Price grid displays row details
//     | Header1 | Header2 | Header3 |
//     | Item A  | 100     | 20      |
//     | Item B  | 20      | 200     |
//
// The row whose Header1 is Item A must show 100 in Header2 and 20 in Header3; the Item B row 20 and 200.
Then('the Price grid displays row details', async ({ pages }, table: DataTable) => {
    const grid = await pages.price().agGrid().waitUntilLoaded();
    for (const row of table.hashes()) await grid.rowActions().verifyRow(row);
});

// Like "the Price grid displays row details", for a table whose top-left cell is empty: `keyHeader` is the Price grid column
// the first table column finds rows by.
//
//   Then the Price grid displays row details identified by "Item"
//     |        | Header1 | Header2 |
//     | Item A | 100     | 20      |
//     | Item B | 20      | 200     |
Then(
    'the Price grid displays row details identified by {string}',
    async ({ pages }, keyHeader: string, table: DataTable) => {
        const grid = await pages.price().agGrid().waitUntilLoaded();
        for (const line of table.hashes()) {
            const row: RowMatch = {};
            for (const [header, value] of Object.entries(line)) {
                row[header.trim() === '' ? keyHeader : header] = value; // the blank top-left cell -> keyHeader
            }
            await grid.rowActions().verifyRow(row);
        }
    },
);

// Ticks a column's checkbox in each unit's row whose Price cell has a div with that class; other units are skipped.
When(
    'I check {string} in the Price grid rows with a {string} Price div for the units',
    async ({ pages }, checkboxHeader: string, classPart: string, table: DataTable) => {
        const units = table.raw().map(([unit]) => unit);
        for (const checkbox of await pages.price().checkboxesWithPriceDiv(units, classPart, checkboxHeader)) {
            await checkbox.check();
            await expect(
                checkbox,
                `"${checkboxHeader}" checkbox of a Price grid row of the units ${JSON.stringify(units)} with a ` +
                    `"${classPart}" Price div is checked`,
            ).toBeChecked();
        }
    },
);

// Passes if a matching row's cell contains the text (case-sensitive).
Then(
    'in the Price grid rows matching, {string} contains {string}',
    async ({ pages }, header: string, text: string, table: DataTable) => {
        await pages.price().cellContaining(rowMatch(table), header, text);
    },
);

// The Splited column shows ranges like "10->20": "10" or "20" matches either side. TEST1 checks model1, TEST2 model2.
Then(
    'the {string} cells of the Price grid rows matching show the {string} selection',
    async ({ pages }, targetHeader: string, selection: string, table: DataTable) => {
        await pages.price().verifySelectionShown(rowMatch(table), selection, targetHeader);
    },
);

// A visible element a selector finds in a column of the matching rows, like "span.something:text-is('TEST')".
Then(
    'the Price grid rows matching have {string} in column {string}',
    async ({ pages }, selector: string, header: string, table: DataTable) => {
        const match = rowMatch(table);
        const found = await pages.price().elementsInCell(match, header, selector);
        await expect(
            found.first(),
            `"${selector}" in column "${header}" of the Price grid rows matching ${describe(match)}`,
        ).toBeVisible();
    },
);

When(
    'I click the {string} in column {string} of the Price grid rows matching',
    async ({ pages }, elementType: string, targetHeader: string, table: DataTable) => {
        const match = rowMatch(table);
        const grid = await pages.price().agGrid().waitUntilLoaded();
        const found = await grid.elements(match, elementType, targetHeader);
        await expect(
            found.first(),
            `a ${elementType} in column "${targetHeader}" of the Price grid rows matching ${describe(match)}`,
        ).toBeVisible();
        await found.first().click();
    },
);

/** A | header | value | table as a grid row match. */
function rowMatch(table: DataTable): RowMatch {
    return Object.fromEntries(table.raw().map(([header, value]) => [header, value]));
}

/** `"Status" is "Open"`, for messages. */
function describe(match: RowMatch): string {
    return Object.entries(match)
        .map(([header, value]) => `"${header}" is "${value}"`)
        .join(' and ');
}
