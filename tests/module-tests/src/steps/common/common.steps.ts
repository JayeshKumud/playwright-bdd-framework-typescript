import { Page } from '@playwright/test';
import { env } from '../../config/env';
import { hasUrl } from '../../config/urls';
import { Pages } from '../../pages/Pages';
import { Window } from '../../pages/window/Window';
import { Before, Given, Then, When } from '../../core/test';

// Steps every window of the application has, and log out. They act on the current window.
//
//   When I open help
//   When I click the back button
//   When I log out

// The application's scenarios run only where it is; elsewhere they are skipped with the reason.
Before({ tags: '@windows' }, async ({ $test }) => {
    $test.skip(!env.realApp, '@windows needs the real application: set REAL_APP=true and NAMESPACE (or BASE_URL)');
});

// Every @windows scenario starts on the home page. A separate hook, so skipped scenarios open no browser.
Before({ tags: '@windows' }, async ({ page, pages }) => {
    await openHomePage(page, pages);
});

Before({ tags: '@klm' }, async ({ $test }) => {
    $test.skip(
        !hasUrl('FE_KLM'),
        `@klm needs the KLM GUI: no URL in ${env.name} (NAMESPACE in dev-z, FE_KLM and BASE_DOMAIN)`,
    );
});

Before({ tags: '@gsn' }, async ({ $test }) => {
    $test.skip(
        !hasUrl('FE_GSN'),
        `@gsn needs the GSN GUI: no URL in ${env.name} (NAMESPACE in dev-z, FE_GSN and BASE_DOMAIN)`,
    );
});

When('I open help', async ({ windows }) => {
    await windows.current().shared().buttons().openHelp();
});

When('I click the back button', async ({ windows }) => {
    await windows.current().shared().buttons().goBack();
});

When('I open the keyboard shortcuts', async ({ windows }) => {
    await windows.current().shared().buttons().openKeyboardShortcuts();
});

// Logging out is on the home page, so go back to the first window first.
When('I log out', async ({ windows, pages }) => {
    await windows.switchToWindow(Window.HOME);
    await pages.home().shared().buttons().logout();
});

Given('I am on the home page', async ({ page, pages }) => {
    await openHomePage(page, pages);
});

Then('the home page is displayed', async ({ pages }) => {
    await pages.home().verifyDisplayed();
});

/** Opens the app and checks the home page. */
async function openHomePage(page: Page, pages: Pages): Promise<void> {
    await page.goto('/');
    await pages.home().verifyDisplayed();
}
