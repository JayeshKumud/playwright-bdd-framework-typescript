import { expect, Locator, Page } from '@playwright/test';
import { Logger } from '../../../core/log';
import { healingPage, plainPage } from '../../../library/healing/HealingPage';
import type { WindowNavigator } from '../../window/WindowNavigator';
import { OptionUnit } from './OptionUnit';
import { PageLoad } from './PageLoad';

const log = Logger.of(__filename);

/** How long the open list is given to show the option before the menu is reopened or the step fails. */
const OPTION_TIMEOUT_MS = 5_000;

/** The options of a unit button's right-click list: AG Grid's menu, or the app's own list "Unit Menu". */
const UNIT_OPTIONS = ".ag-menu-option, [role='menuitem'], [aria-label='Unit Menu'] [role='option']";

/**
 * The window's dropdowns: the dropdown menu and its options, the filter dropdowns, found by their label, and any
 * dropdown field (dropdownV2), by its data-testid or label, a button dropdown (menu-container), by its label, and a
 * unit button's right-click list.
 *
 * @example
 * await windows.current().shared().dropdowns().select('Unique Window');
 * await windows.current().shared().dropdowns().openFilter('TEST1');
 * const value = await windows.current().shared().dropdowns().filterValue('TEST1');
 * await windows.current().shared().dropdowns().selectByTestId('type-dropdown', 'Value A');
 * await windows.current().shared().dropdowns().selectUnit('Value A', OptionUnit.EDIT);
 */
export class Dropdowns {
    /** The window; its locators heal. */
    private readonly page: Page;
    /** The same window, never healing: the menu's list and options are there or not, healing would pick another. */
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.page = healingPage(page, 'Dropdowns');
        this.plainPage = plainPage(page);
    }

    // The dropdown menu

    /** The window's dropdown menu button, by its test id "dropdown-menu-button", whatever its text. */
    menuButton(): Locator {
        return this.page.getByTestId('dropdown-menu-button');
    }

    /** The open dropdown menu's list (never healed). */
    menuList(): Locator {
        return this.plainPage.getByRole('list', { name: 'Dropdown Menu' });
    }

    /**
     * An option of the open dropdown menu, by its role and exact name (never healed).
     *
     * @param option - its text, exactly as shown
     */
    option(option: string): Locator {
        return this.menuList().getByRole('option', { name: option, exact: true });
    }

    /**
     * Opens the dropdown menu and clicks an option. The menu is reopened once only when its list closed by itself
     * (it sometimes does right after opening). When the list is open but has no such option, the menu is closed and
     * the step fails at once, listing the options it shows.
     *
     * @param option - its text, exactly as shown
     * @throws Error if the open list has no such option
     */
    async select(option: string): Promise<void> {
        let reopened = false;
        await this.menuButton().click();
        if (!(await this.showsOption(option))) {
            await this.failIfListOpenWithout(option);
            await this.reopen(option);
            reopened = true;
        }
        try {
            await this.option(option).click({ timeout: OPTION_TIMEOUT_MS });
        } catch (notClicked) {
            if (reopened || (await this.menuList().isVisible())) throw notClicked; // open list: reopening would not help
            await this.reopen(option);
            await this.option(option).click();
        }
    }

    /** Whether the option shows within OPTION_TIMEOUT_MS. */
    private async showsOption(option: string): Promise<boolean> {
        return this.option(option)
            .waitFor({ timeout: OPTION_TIMEOUT_MS })
            .then(() => true)
            .catch(() => false);
    }

    /** Opens the menu again after its list closed by itself. */
    private async reopen(option: string): Promise<void> {
        log.info('The dropdown menu closed before "{}" was clicked: opening it again', option);
        await this.menuButton().click();
    }

    /** When the list is open without the option: closes the menu, else its wrapper blocks every later click, and fails. */
    private async failIfListOpenWithout(option: string): Promise<void> {
        if (!(await this.menuList().isVisible())) return;
        const shown = (await this.menuList().getByRole('option').allInnerTexts()).map((text) => text.trim());
        await this.plainPage.keyboard.press('Escape');
        throw new Error(`The dropdown menu has no option "${option}". Options: ${JSON.stringify(shown)}`);
    }

    /**
     * {@link select}, then waits until the window has finished loading ({@link PageLoad}).
     *
     * @param option - its text, exactly as shown
     */
    async selectAndWait(option: string): Promise<void> {
        await this.select(option);
        await new PageLoad(this.page).waitUntilReady();
    }

    // The filter dropdowns

    /**
     * The input of the filter dropdown with this label.
     *
     * @param label - the dropdown's label, exactly as shown
     */
    filterInput(label: string): Locator {
        return this.page
            .locator('.dropdownV2-container', { has: this.page.getByText(label, { exact: true }) })
            .getByTestId('dropdown-v2-input');
    }

    /**
     * Clicks the filter dropdown's input, which opens it.
     *
     * @param label - the dropdown's label, exactly as shown
     */
    async openFilter(label: string): Promise<void> {
        await this.filterInput(label).click();
    }

    /**
     * The value the filter dropdown shows.
     *
     * @param label - the dropdown's label, exactly as shown
     */
    async filterValue(label: string): Promise<string> {
        return this.filterInput(label).inputValue();
    }

    // Any dropdown field (dropdownV2)

    /**
     * Selects a value in the dropdown field with this data-testid and checks the field shows it. Nothing is clicked
     * if it shows the value already. For fields that hold one value.
     *
     * @param testId - the data-testid of the field or of an element around it
     * @param value - its text, exactly as shown
     * @throws Error if the open list has no such value
     *
     * @example
     * await this.shared().dropdowns().selectByTestId('type-dropdown', 'Value A');
     */
    async selectByTestId(testId: string, value: string): Promise<void> {
        const around = `[data-testid=${JSON.stringify(testId)}]`;
        const field = this.plainPage.locator(`${around} .dropdownV2-container, ${around}.dropdownV2-container`);
        await this.selectIn(field, testId, value);
    }

    /**
     * Like {@link selectByTestId}, for the dropdown field with this label above it: a dropdownV2, or a button dropdown
     * (menu-container), by its own label or by the form label right before it.
     *
     * @param label - the dropdown's label, exactly as shown
     * @param value - its text, exactly as shown
     * @throws Error if the open list has no such value
     */
    async selectByLabel(label: string, value: string): Promise<void> {
        const text = `:text-is(${JSON.stringify(label)})`;
        const field = this.plainPage.locator(`.dropdownV2-container:has(p.dropdownV2-label${text})`);
        const menu = this.plainPage.locator(`.menu-container:has(p.label${text}), label${text} + .menu-container`);
        await field.or(menu).first().waitFor({ state: 'attached' });
        if ((await field.count()) > 0) await this.selectIn(field, label, value);
        else await this.selectInMenu(menu, label, value);
    }

    /**
     * {@link selectIn} for a button dropdown: its button shows the value, and its list is always in the page, with the
     * class "inactive" while closed. A missing value closes the list by the button: Escape could close the dialog
     * around it.
     */
    private async selectInMenu(menu: Locator, name: string, value: string): Promise<void> {
        const button = menu.locator('button.menu-trigger');
        const title = button.locator('.menu-trigger_title');
        const list = menu.locator('nav.menu');
        const shown = wholeText(value);
        if (shown.test((await title.textContent()) ?? '')) return;
        if ((await menu.locator('nav.menu.inactive').count()) > 0) await button.click();
        const option = list.getByText(value, { exact: true }).locator('visible=true').first();
        try {
            await option.waitFor({ timeout: OPTION_TIMEOUT_MS });
        } catch (cause) {
            const texts = (await list.innerText()).split('\n').map((text) => text.trim());
            await button.click();
            throw new Error(
                `The dropdown "${name}" has no value "${value}". It shows: ${JSON.stringify(texts.filter(Boolean))}`,
                { cause },
            );
        }
        await option.click();
        await expect(title).toHaveText(shown);
    }

    /** Opens the field unless it is open, clicks the value and checks the field shows it. */
    private async selectIn(field: Locator, name: string, value: string): Promise<void> {
        const input = field.getByTestId('dropdown-v2-input');
        const shown = wholeText(value);
        if (shown.test(await input.inputValue())) return;
        if ((await field.locator('.dropdownV2-input-container-open').count()) === 0) await input.click();
        const option = this.fieldOption(field, value);
        try {
            await option.waitFor({ timeout: OPTION_TIMEOUT_MS });
        } catch (cause) {
            const texts = (await field.innerText()).split('\n').map((text) => text.trim());
            await this.plainPage.keyboard.press('Escape');
            throw new Error(
                `The dropdown "${name}" has no value "${value}". It shows: ${JSON.stringify(texts.filter(Boolean))}`,
                { cause },
            );
        }
        await option.click();
        await expect(input).toHaveValue(shown);
    }

    /**
     * A value of an open field, by its exact text: the list item (li) holding it, as the item takes the clicks and not
     * the text inside it; else the element with the text inside the field, or an option of a list the app draws
     * elsewhere on the page. Never the field's own label.
     */
    private fieldOption(field: Locator, value: string): Locator {
        return field
            .locator('li')
            .filter({ has: this.plainPage.getByText(value, { exact: true }) })
            .or(field.locator(':not(.dropdownV2-label)').and(field.getByText(value, { exact: true })))
            .or(this.plainPage.getByRole('option', { name: value, exact: true }))
            .locator('visible=true')
            .first();
    }

    // A unit button's right-click list

    /**
     * Right-clicks the button whose name is exactly `buttonText` (anywhere on the page, a grid cell included) and
     * clicks the option of the list it opens. If the list has no such option it is closed and the call fails at once,
     * naming the options it shows.
     *
     * @param buttonText - the button's name, like `Value A`
     * @param option - the option, like `OptionUnit.EDIT`
     * @throws Error if the list has no such option
     */
    async selectUnit(buttonText: string, option: OptionUnit): Promise<void> {
        await (await this.unitOption(buttonText, option)).click();
    }

    /**
     * {@link selectUnit} for an option that opens a window: the right click opens only the list, and the click on
     * the option is the one waited on for the new window. That window's title is checked (no title accepts any new
     * window) and it becomes current, so the steps after it work on it.
     *
     * @example
     * await windows.current().shared().dropdowns().selectUnitAndOpen(windows, 'Value A', OptionUnit.VIEW, 'Window Title');
     *
     * @param windows - the scenario's windows (the `windows` fixture)
     * @returns the window the option opened
     * @throws Error if the list has no such option, or no window with that title opens
     */
    async selectUnitAndOpen(
        windows: WindowNavigator,
        buttonText: string,
        option: OptionUnit,
        title?: string,
    ): Promise<Page> {
        const item = await this.unitOption(buttonText, option);
        return windows.open(() => item.click(), title);
    }

    /**
     * The button with exactly this name, or with an element in it showing exactly this text: an icon beside the text
     * adds its title to the button's name ("Status: unknown Value A"). Never healed: another unit must not replace it.
     */
    private unitButton(buttonText: string): Locator {
        const text = this.plainPage.getByText(buttonText, { exact: true });
        return this.plainPage
            .getByRole('button', { name: buttonText, exact: true })
            .or(this.plainPage.getByRole('button').filter({ has: text }))
            .locator('visible=true')
            .first();
    }

    /** Right-clicks the button and waits for the option in the list it opens (never healed). */
    private async unitOption(buttonText: string, option: OptionUnit): Promise<Locator> {
        await this.unitButton(buttonText).click({ button: 'right' });
        const options = this.plainPage.locator(UNIT_OPTIONS).locator('visible=true');
        const item = options.filter({ has: this.plainPage.getByText(option, { exact: true }) }).first();
        try {
            await item.waitFor({ timeout: OPTION_TIMEOUT_MS });
        } catch (cause) {
            const shown = (await options.allInnerTexts()).map((text) => text.trim()).filter(Boolean);
            await this.plainPage.keyboard.press('Escape');
            throw new Error(
                `After a right click on the button "${buttonText}" the list has no option "${option}". ` +
                    `It shows: ${JSON.stringify(shown)}`,
                { cause },
            );
        }
        return item;
    }
}

/** The whole of a text, any spaces in it matching any spaces. */
function wholeText(text: string): RegExp {
    const escaped = text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^\\s*${escaped.replace(/\s+/g, '\\s+')}\\s*$`);
}
