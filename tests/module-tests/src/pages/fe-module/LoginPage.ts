import { expect, Locator } from '@playwright/test';
import { Logger } from '../../core/log';
import { plainLocator } from '../../library/healing/HealingLocator';
import { PageComponent } from '../PageComponent';
import { RolePage } from './RolePage';

const log = Logger.of(__filename);

/**
 * The login page, shown before sign in and after log out: a page of the first window.
 *
 * @example
 * await pages.login().signIn(env.appUsername, env.appPassword);
 * await pages.role().verifyDisplayed();
 */
export class LoginPage extends PageComponent {
    /** The tab title. Example: replace with the real one. */
    static readonly TITLE = 'Sign in to Open Platform';

    readonly loginForm = this.page.locator('#kc-form-login');
    readonly usernameInput = this.page.locator('#username');
    readonly passwordInput = this.page.locator('#password');
    readonly signInButton = this.page.locator('#kc-login');

    /** May rightly be missing, so never healed. */
    readonly invalidLoginError = this.plainPage.getByText('Invalid username or password');

    /** The login option of a role: `roleLogin('admin')` finds the class "role_lgin_admin". */
    roleLogin(role: string): Locator {
        return this.page.locator(`[class*='role_lgin_${role}']`);
    }

    /** The login option of a type. Example class prefix: replace with the real one. */
    typeLogin(type: string): Locator {
        return this.page.locator(`[class*='type_lgin_${type}']`);
    }

    /** The login option of an office. Example class prefix: replace with the real one. */
    officeLogin(office: string): Locator {
        return this.page.locator(`[class*='office_lgin_${office}']`);
    }

    /**
     * Checks the title and the sign in button.
     *
     * @throws Error if either is wrong
     */
    async verifyDisplayed(): Promise<this> {
        await expect(this.page).toHaveTitle(LoginPage.TITLE);
        await expect(this.signInButton, 'the sign in button of the login page').toBeVisible();
        await this.shared().pageLoad().waitUntilReady();
        return this;
    }

    /**
     * Waits until the login page or the {@link RolePage} is shown and tells which: true for the login page. The app
     * skips the login page while the login server still has a session. Never heals: one of the two is always missing.
     *
     * @throws Error if neither appears within ACTION_TIMEOUT_MS
     */
    async waitForLoginOrRolePage(): Promise<boolean> {
        const signIn = plainLocator(this.signInButton);
        await signIn.or(new RolePage(this.plainPage).roleGrid()).first().waitFor();
        return signIn.isVisible();
    }

    /**
     * Signs in if the login page is shown; does nothing if the app shows the {@link RolePage} instead. The caller
     * checks the next page.
     *
     * @throws Error if neither page appears
     */
    async signIn(username: string, password: string): Promise<void> {
        if (!(await this.waitForLoginOrRolePage())) {
            log.info('The role page is shown, not the login page: already signed in, so signing in is skipped');
            return;
        }
        await this.verifyDisplayed();
        await this.usernameInput.fill(username);
        await this.passwordInput.fill(password);
        await this.signInButton.click();
        await this.page.waitForLoadState();
    }
}
