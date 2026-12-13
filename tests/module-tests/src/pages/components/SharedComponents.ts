import { Page } from '@playwright/test';
import { Buttons } from './Buttons';
import { Dropdown } from './Dropdown';
import { FilterDropdown } from './FilterDropdown';
import { Help } from './Help';
import { Loading } from './Loading';

/**
 * The pieces every window has, one class each, bound to the window of the page object that asked. A new shared piece
 * is a new class in this folder plus one method below. Locators heal themselves (docs/healing.md).
 *
 * @example
 * await windows.current().shared().dropdown().select('Item A');
 * const help = await windows.current().shared().help().open();
 * await pages.home().shared().buttons().logout();
 */
export class SharedComponents {
    /**
     * @param page - the window
     */
    constructor(private readonly page: Page) {}

    /** The help button and the help window it opens. */
    help(): Help {
        return new Help(this.page);
    }

    /** The window's dropdown menu and its options. */
    dropdown(): Dropdown {
        return new Dropdown(this.page);
    }

    /**
     * The filter dropdown with this label.
     *
     * @param label - the dropdown's label, exactly as shown
     */
    filterDropdown(label: string): FilterDropdown {
        return new FilterDropdown(this.page, label);
    }

    /** The buttons: any button by its text, keyboard shortcuts, log out. */
    buttons(): Buttons {
        return new Buttons(this.page);
    }

    /** The window's load state and loading indicators. */
    loading(): Loading {
        return new Loading(this.page);
    }
}
