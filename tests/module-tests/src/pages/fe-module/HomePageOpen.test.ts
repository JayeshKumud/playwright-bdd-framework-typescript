import { expect, Page, test } from '@playwright/test';
import { HomePage } from './HomePage';
import { LoginPage } from './LoginPage';
import { RolePage } from './RolePage';

/**
 * HomePage.open, LoginPage and RolePage on an app that shows the login page, or goes straight to the role page when the
 * login server still has a session. No application needed.
 */
test.use({ baseURL: 'http://app.test' });

const row = (index: number, column: string, cell: string) =>
    `<div class="ag-row" row-index="${index}"><div class="ag-cell" col-id="${column}">${cell}</div></div>`;
const select = (role: string) => `<button onclick="window.picked='${role}'">Select</button>`;

const ROLE_GRID = `
  <div class="ag-root-wrapper">
    <div class="ag-header"><div class="ag-header-cell" col-id="c1"><span class="ag-header-cell-text">Role</span></div></div>
    <div class="ag-center-cols-container">${row(0, 'c1', 'COE')}${row(1, 'c1', 'NBE')}</div>
    <div class="ag-pinned-right-cols-container">${row(0, 'c2', select('COE'))}${row(1, 'c2', select('NBE'))}</div>
  </div>`;

const ROLE_PAGE = `<title>Open Platform</title>${ROLE_GRID}`;

/** Signing in records the user and password and shows the role grid. */
const LOGIN_PAGE = `
  <title>${LoginPage.TITLE}</title>
  <div id="screen"><form id="kc-form-login" onsubmit="return false">
    <input id="username"><input id="password" type="password">
    <button id="kc-login" onclick="signIn()">Sign in</button>
  </form></div>
  <script>
    function signIn() {
      window.signedInAs = document.getElementById('username').value + '/' + document.getElementById('password').value;
      document.title = 'Open Platform';
      document.getElementById('screen').innerHTML = \`${ROLE_GRID}\`;
    }
  </script>`;

/** Serves `html` as the app. */
const appShowing = (page: Page, html: string) =>
    page.route('http://app.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));

const recorded = (page: Page, name: 'signedInAs' | 'picked') =>
    page.evaluate((key) => (window as unknown as Record<string, string | undefined>)[key], name);

test.describe('HomePage.open', () => {
    test('gives the login page when the app asks to sign in', async ({ page }) => {
        await appShowing(page, LOGIN_PAGE);
        expect(await new HomePage(page).open()).toBeInstanceOf(LoginPage);
    });

    test('gives the role page when the app goes straight to it', async ({ page }) => {
        await appShowing(page, ROLE_PAGE);
        expect(await new HomePage(page).open()).toBeInstanceOf(RolePage);
    });

    test('with a user: signs in when the login page appears', async ({ page }) => {
        await appShowing(page, LOGIN_PAGE);
        const role = await new HomePage(page).open('user1', 'secret');
        expect(await recorded(page, 'signedInAs')).toBe('user1/secret');
        await role.selectRole('NBE');
        expect(await recorded(page, 'picked')).toBe('NBE');
    });

    test('with a user: skips signing in when already signed in', async ({ page }) => {
        await appShowing(page, ROLE_PAGE);
        const role = await new HomePage(page).open('user1', 'secret');
        expect(await recorded(page, 'signedInAs')).toBeUndefined();
        await role.selectRole('COE');
        expect(await recorded(page, 'picked')).toBe('COE');
    });

    test('fails when neither page appears', async ({ page }) => {
        await appShowing(page, '<title>Something else</title><p>Maintenance</p>');
        page.setDefaultTimeout(1_000);
        await expect(new HomePage(page).open()).rejects.toThrow(/Timeout 1000ms/);
    });
});

test.describe('RolePage.verifyDisplayed', () => {
    test('says when the login page is shown instead', async ({ page }) => {
        await page.setContent(LOGIN_PAGE);
        await expect(new RolePage(page).verifyDisplayed()).rejects.toThrow(
            /^The login page is shown, not the role page/,
        );
    });

    test('fails without the role grid', async ({ page }) => {
        await page.setContent('<title>Open Platform</title><p>No grid here</p>');
        await expect(new RolePage(page).verifyDisplayed()).rejects.toThrow(/the grid with the column "Role" is shown/);
    });
});
