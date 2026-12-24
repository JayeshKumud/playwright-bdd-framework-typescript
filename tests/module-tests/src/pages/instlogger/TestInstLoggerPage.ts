import { expect } from '@playwright/test';
import { PageComponent } from '../PageComponent';
import { TestEditor } from './TestEditor';

/**
 * The Inst Logger window, a window page whose parts are components on the same window.
 *
 * @example
 * await windows.switchToWindow(Window.INST_LOGGER);
 * await pages.instLogger().editor().rightPanel().enterStartTime('00:25');
 */
export class TestInstLoggerPage extends PageComponent {
    /** The window's title, which is also its dropdown option. */
    static readonly TITLE = 'Inst Logger';

    /**
     * Checks the window's title.
     *
     * @throws Error if it is another
     */
    async verifyDisplayed(): Promise<this> {
        await expect(this.page).toHaveTitle(TestInstLoggerPage.TITLE);
        await this.shared().pageLoad().waitUntilReady();
        return this;
    }

    /** The editor part of this window. */
    editor(): TestEditor {
        return this.component(TestEditor);
    }
}
