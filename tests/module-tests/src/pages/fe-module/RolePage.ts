import { Locator } from '@playwright/test';
import { plainLocator } from '../../library/healing/HealingLocator';
import { PageComponent } from '../PageComponent';
import { LoginPage } from './LoginPage';

/**
 * The role page, where a role is picked in the role grid: shown after sign in, or at once while the login server still
 * has a session. A page of the first window.
 *
 * @example
 * await pages.role().selectRole('Admin');
 * await pages.home().verifyDisplayed();
 */
export class RolePage extends PageComponent {
    /** The role grid's column that shows the role; it also tells that grid from the page's other grids. */
    static readonly ROLE_HEADER = 'Role';

    /** The role grid. Never healed. */
    roleGrid(): Locator {
        return this.agGrid(RolePage.ROLE_HEADER).root();
    }

    /**
     * The Select button in the role's row of the role grid, scrolling the grid down to it if needed. Never healed:
     * another row's button would select another role.
     *
     * @param role - what the Role column shows
     * @throws Error if no row shows the role
     */
    async selectRoleButton(role: string): Promise<Locator> {
        const grid = await this.agGrid(RolePage.ROLE_HEADER).waitUntilLoaded();
        await grid.scrollToRow(RolePage.ROLE_HEADER, role);
        const row = await grid.rows({ [RolePage.ROLE_HEADER]: role });
        return row.getByRole('button', { name: 'Select', exact: true });
    }

    /**
     * Checks the role grid has loaded.
     *
     * @throws Error if it has not, saying so if the login page is shown instead
     */
    async verifyDisplayed(): Promise<this> {
        try {
            await this.agGrid(RolePage.ROLE_HEADER).waitUntilLoaded();
        } catch (cause) {
            if (await plainLocator(new LoginPage(this.plainPage).signInButton).isVisible())
                throw new Error(
                    'The login page is shown, not the role page: sign in first, with pages.login().signIn(...)',
                    { cause },
                );
            throw cause;
        }
        await this.shared().pageLoad().waitUntilReady();
        return this;
    }

    /**
     * Clicks Select in the role's row and waits for the next page to load; the caller checks that page.
     *
     * @throws Error if no row shows the role
     */
    async selectRole(role: string): Promise<void> {
        await this.shared()
            .pageLoad()
            .clickAndWait(await this.selectRoleButton(role));
    }
}
