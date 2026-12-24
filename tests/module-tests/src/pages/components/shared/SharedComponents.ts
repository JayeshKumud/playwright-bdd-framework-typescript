import { Page } from '@playwright/test';
import { Buttons } from './Buttons';
import { Checkbox } from './Checkbox';
import { DateTimeFields } from './DateTimeFields';
import { Dialog } from './Dialog';
import { Dropdowns } from './Dropdowns';
import { PageLoad } from './PageLoad';
import { Switches } from './Switches';

/**
 * The pieces every window has, bound to the window of the page object that asked. A new shared piece is a new class
 * in this folder plus one method below; the application's own components (one module's, like a zone picker) go in
 * `pages/components/`. Locators heal themselves (docs/healing.md).
 *
 * @example
 * await windows.current().shared().dropdowns().select('Item A');
 * await windows.current().shared().buttons().verifyHelp('Price - Help Guide');
 * await this.shared().pageLoad().waitUntilReady();
 */
export class SharedComponents {
    /**
     * @param page - the window
     */
    constructor(private readonly page: Page) {}

    /** The buttons: help, back, keyboard shortcuts, log out, any button by its text. */
    buttons(): Buttons {
        return new Buttons(this.page);
    }

    /** The dropdowns: the window's dropdown menu, and the filter dropdowns by their label. */
    dropdowns(): Dropdowns {
        return new Dropdowns(this.page);
    }

    /** The date and time fields, by the id of the group around their parts. */
    dateTimeFields(): DateTimeFields {
        return new DateTimeFields(this.page);
    }

    /** The on/off switches, by their data-testid. */
    switches(): Switches {
        return new Switches(this.page);
    }

    /** The checkboxes, by their label. */
    checkbox(): Checkbox {
        return new Checkbox(this.page);
    }

    /** The open dialog: its title, text and buttons. */
    dialog(): Dialog {
        return new Dialog(this.page);
    }

    /** Whether the window has finished loading, and clicks that wait for it. */
    pageLoad(): PageLoad {
        return new PageLoad(this.page);
    }
}
