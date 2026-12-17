import { DataTable } from 'playwright-bdd';
import { Window, windowOf } from '../../pages/window/Window';
import { Logger } from '../../core/log';
import { When, Then } from '../../core/test';

const log = Logger.of(__filename);

// Steps that switch between the app's windows; later steps act on the window switched to.
//
//   When I open the Unique window
//   And I go back to the "Home" window

When('I switch to the {string} window', async ({ windows }, window: string) => {
    await windows.switchToWindow(windowOf(window));
});

When('I go back to the {string} window', async ({ windows }, window: string) => {
    await windows.switchToWindow(windowOf(window));
});

// If the scenario was on that window, the home page is current again.
When('I close the {string} window', async ({ windows }, title: string) => {
    await windows.closeWindow(title);
});

When('I close the current window', async ({ windows }) => {
    await windows.closeWindow();
});

When('I open the Price Booking window', async ({ windows }) => {
    await windows.switchToWindow(Window.PRICE_BOOKING);
});

// Its option is in the Price window's dropdown, so open that first.
When('I open the Customer window', async ({ windows }) => {
    await windows.switchToWindow(Window.CUSTOMER_WINDOW);
});

// The same from any window: goes to the Price window first, then opens this one from its dropdown.
When('I open the Customer window from the Price window', async ({ windows }) => {
    await windows.switchToWindow(Window.PRICE_BOOKING);
    await windows.switchToWindow(Window.CUSTOMER_WINDOW);
});

// Its option is in the Price window's dropdown; the app shows it in that same window.
When('I open the Unique window', async ({ windows }) => {
    await windows.switchToWindow(Window.UNIQUE_WINDOW);
});

// Only reports, in the log and as an annotation in the report; never waits or fails. To fail, use a Then step.
When('I check whether the {string} window is open', async ({ windows, $testInfo }, title: string) => {
    const result = `"${title}": open = ${await windows.isOpen(title)}, loaded = ${await windows.isLoaded(title)}`;
    log.info('Window {}', result);
    $testInfo.annotations.push({ type: 'window', description: result });
});

// Opening checks its title and load; this also checks its own elements.
Then('the Price window is displayed', async ({ pages }) => {
    await pages.price().verifyDisplayed();
});

When('I open the filter on the Price window', async ({ pages }) => {
    await pages.price().openFilter();
});

// One row per field with its values across; empty cells are skipped and a missing row selects nothing.
When('I apply the search on the Price window', async ({ pages }, table: DataTable) => {
    const rows = new Map(table.raw().map(([field, ...values]) => [field, values.filter((v) => v.trim() !== '')]));
    await pages.price().applySearchs(rows.get('bookings') ?? [], rows.get('days') ?? []);
});
