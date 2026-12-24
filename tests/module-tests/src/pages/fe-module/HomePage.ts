import { expect, Locator } from '@playwright/test';
import { PageComponent } from '../PageComponent';
import { LoginPage } from './LoginPage';
import { RolePage } from './RolePage';

/**
 * The application's home page: the first window after sign in, where other windows are opened from.
 *
 * @example
 * await pages.home().selectRole('Admin');
 */
export class HomePage extends PageComponent {
    /** The home page's tab title. */
    static readonly TITLE = 'Open Platform';

    /** The role grid's column that shows the role; it also tells that grid from the page's other grids. */
    static readonly ROLE_HEADER = RolePage.ROLE_HEADER;

    /** The add tool button. */
    readonly addToolButton = this.page.locator('.add-tool-button-wrapper');

    /** The save layout button. */
    readonly saveLayoutButton = this.page.getByText('Save Layout');

    /** The load layout button. */
    readonly loadLayoutButton = this.page.getByText('Load Layout');

    /** Shown after a layout is saved; never healed. */
    readonly layoutSavedBanner = this.plainPage.getByText('Layout saved');

    /** The change role title. */
    readonly roleTitle = this.page.getByTestId('change-role');

    /** The log out button. */
    readonly logOutButton = this.page.getByText('Log out');

    /** The open modal dialog; never healed. */
    readonly modalBox = this.plainPage.getByTestId('modal-box');

    /** The table body rows; never healed. */
    readonly tableRows = this.plainPage.locator('tbody tr');

    /** The first notification row; never healed. */
    readonly firstNotification = this.plainPage.locator("[row-index='0']");

    /**
     * Checks the title and the dropdown button.
     *
     * @throws Error if either is wrong
     */
    async verifyDisplayed(): Promise<this> {
        await expect(this.page).toHaveTitle(HomePage.TITLE);
        await expect(this.shared().dropdowns().menuButton(), "the home page's dropdown button").toBeVisible();
        await this.shared().pageLoad().waitUntilReady();
        return this;
    }

    /**
     * Opens the app and gives the page it shows: the {@link LoginPage}, or the {@link RolePage} when the app goes
     * straight to it (the login server still has a session). With a user, signs in only if the login page appears, and
     * gives the role page once it is shown.
     *
     * @throws Error if neither page appears
     *
     * @example
     * const role = await pages.home().open(env.appUsername, env.appPassword);
     * await role.selectRole('Admin');
     */
    async open(): Promise<LoginPage | RolePage>;
    async open(username: string, password: string): Promise<RolePage>;
    async open(username?: string, password?: string): Promise<LoginPage | RolePage> {
        await this.page.goto('/');
        const login = new LoginPage(this.plainPage);
        const role = new RolePage(this.plainPage);
        if (username === undefined || password === undefined)
            return (await login.waitForLoginOrRolePage()) ? login : role;
        await login.signIn(username, password);
        return role.verifyDisplayed();
    }

    /**
     * The Select button in the role's row of the role grid, scrolling the grid down to it if needed. Never healed:
     * another row's button would select another role.
     *
     * @param role - what the Role column shows
     * @throws Error if no row shows the role
     */
    async selectRoleButton(role: string): Promise<Locator> {
        return new RolePage(this.plainPage).selectRoleButton(role);
    }

    /** The Select button of the row with this Name. */
    selectButtonByName(name: string): Locator {
        return this.page.locator(`button.button-small.role_login_${name}`);
    }

    /**
     * Clicks Select in the role's row of the role grid and checks the role's button is shown.
     *
     * @throws Error if the grid has no such role, or its button is not shown
     */
    async selectRole(role: string): Promise<this> {
        await this.clickAndWait(await this.selectRoleButton(role));
        await expect(this.shared().buttons().text(role), `the "${role}" role button`).toBeVisible();
        return this;
    }

    /** Clicks the Select button of a row. */
    async selectByName(name: string): Promise<this> {
        await this.clickAndWait(this.selectButtonByName(name));
        return this;
    }

    /**
     * A notifications table cell; never healed.
     *
     * @param column - col-id: `severity`, `time`, `title` or `description`
     * @param row - 0-based index
     */
    notificationCell(column: 'severity' | 'time' | 'title' | 'description', row = 0): Locator {
        return this.plainPage.locator(`[row-index='${row}'] div[col-id='${column}']`);
    }

    /** A notification row's title cell. */
    notificationTitle(row = 0): Locator {
        return this.notificationCell('title', row);
    }

    /** Clicks an element and waits for the page to load. */
    private async clickAndWait(element: Locator): Promise<void> {
        await element.click();
        await this.page.waitForLoadState();
    }
}
