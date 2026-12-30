import { expect, Locator, Page } from '@playwright/test';
import { Logger } from '../../../core/log';
import { plainPage } from '../../../library/healing/HealingPage';

const log = Logger.of(__filename);

/**
 * On/off switches (React Aria Switch), found by their data-testid. React Aria marks a switch that is on with
 * `data-selected="true"` and drops the attribute when it is off; its own input is hidden, so the visible label is
 * clicked. The data-testid may be on the switch or on an element around it. A switch without one is found by the text
 * beside it. Never healed: a similar switch must not replace another.
 *
 * @example
 * await this.shared().switches().turnOff('switch-test-id');
 * await this.shared().switches().turnOnByLabel('Item A');
 */
export class Switches {
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
    }

    /**
     * The switch, or the element around it that has the data-testid.
     *
     * @param testId - its data-testid
     */
    byTestId(testId: string): Locator {
        return this.plainPage.getByTestId(testId);
    }

    /**
     * The switch (`data-v2="switch"`) with this text beside it.
     *
     * @param label - its text, exactly as shown
     */
    byLabel(label: string): Locator {
        return this.plainPage.locator(`[data-v2="switch"]:has([data-slot="label"]:text-is(${JSON.stringify(label)}))`);
    }

    /**
     * Whether the switch is on now; waits only for the switch to be there.
     *
     * @throws Error if there is no such switch
     */
    async isOn(testId: string): Promise<boolean> {
        return this.showsOn(this.byTestId(testId));
    }

    /**
     * Waits until the switch is shown and enabled.
     *
     * @param testId - its data-testid
     * @param timeout - its own wait in ms, for each of the two; without it, the usual wait of `expect`
     */
    async waitUntilReady(testId: string, timeout?: number): Promise<void> {
        await expectReady(this.byTestId(testId), testId, timeout);
    }

    /**
     * Turns the switch on and checks it is; nothing is clicked if it is on already.
     *
     * @param testId - its data-testid
     * @param timeout - for a slow switch: how long to wait until it is ready, in ms ({@link waitUntilReady})
     * @throws Error if there is no such switch, or it stays off
     */
    async turnOn(testId: string, timeout?: number): Promise<void> {
        if (timeout !== undefined) await this.waitUntilReady(testId, timeout);
        await this.turn(testId, true);
    }

    /**
     * Turns the switch off and checks it is; nothing is clicked if it is off already.
     *
     * @param testId - its data-testid
     * @param timeout - for a slow switch: how long to wait until it is ready, in ms ({@link waitUntilReady})
     * @throws Error if there is no such switch, or it stays on
     */
    async turnOff(testId: string, timeout?: number): Promise<void> {
        if (timeout !== undefined) await this.waitUntilReady(testId, timeout);
        await this.turn(testId, false);
    }

    /**
     * {@link isOn} for the switch with this text beside it.
     *
     * @param label - its text, exactly as shown
     */
    async isOnByLabel(label: string): Promise<boolean> {
        return this.showsOn(this.byLabel(label));
    }

    /**
     * Turns the switch with this text beside it on; nothing is clicked if it is on already. A click the app ignored,
     * because it was not ready yet, is repeated (up to 3 clicks, 3 seconds each). A click that opens a dialog counts
     * as done, as the switch may change only once the dialog is confirmed: check the dialog next.
     *
     * @param label - its text, exactly as shown
     * @throws Error if there is no such switch, or the clicks neither turn it on nor open a dialog
     *
     * @example
     * await this.shared().switches().turnOnByLabel('Item A');
     * await this.shared().dialog().waitUntilOpen();
     */
    async turnOnByLabel(label: string): Promise<void> {
        await this.turnByLabel(label, true);
    }

    /**
     * {@link turnOnByLabel} the other way: turns the switch off.
     *
     * @param label - its text, exactly as shown
     * @throws Error if there is no such switch, or the clicks neither turn it off nor open a dialog
     */
    async turnOffByLabel(label: string): Promise<void> {
        await this.turnByLabel(label, false);
    }

    /** Clicks until the switch is in the wanted state or a dialog has opened, never when it is so already. */
    private async turnByLabel(label: string, on: boolean): Promise<void> {
        const toggle = this.byLabel(label);
        const state = on ? 'on' : 'off';
        await expectReady(toggle, label);
        if ((await this.showsOn(toggle)) === on) {
            log.info('The switch "{}" is {} already: not clicked', label, state);
            return;
        }
        const dialogs = await this.openDialogs();
        const reacted = async () => (await this.showsOn(toggle)) === on || (await this.openDialogs()) > dialogs;
        for (let click = 1; click <= CLICKS; click++) {
            await (await clickTarget(toggle)).click();
            const done = await expect
                .poll(reacted, { timeout: REACTION_MS })
                .toBe(true)
                .then(() => true)
                .catch(() => false);
            if (done) return;
            log.info('The switch "{}" did not react to click {} of {}', label, click, CLICKS);
        }
        throw new Error(
            `Expected the switch "${label}" to be ${state} or to open a dialog, but ${CLICKS} clicks did neither`,
        );
    }

    /** How many dialogs show now: the switch may itself be in one. */
    private async openDialogs(): Promise<number> {
        return this.plainPage.locator(DIALOGS).locator('visible=true').count();
    }

    /** Whether the switch is on now; waits only for it to be there. */
    private async showsOn(toggle: Locator): Promise<boolean> {
        await toggle.waitFor({ state: 'attached' });
        return (await this.whenOn(toggle).count()) > 0;
    }

    /** Clicks the switch if it is not in the wanted state, then waits until it is. */
    private async turn(testId: string, on: boolean): Promise<void> {
        const toggle = this.byTestId(testId);
        if ((await this.showsOn(toggle)) !== on) await (await clickTarget(toggle)).click();
        await expect(this.whenOn(toggle), `the switch "${testId}" is ${on ? 'on' : 'off'}`).toHaveCount(on ? 1 : 0);
    }

    /** The switch only while it is on: the element itself, or one inside it, says so. */
    private whenOn(toggle: Locator): Locator {
        return toggle.and(this.plainPage.locator(`:is(${ON}), :has(${ON})`));
    }
}

/** What a switch that is on shows: a ticked input, or React Aria's or ARIA's mark for on. */
const ON = 'input:checked, [data-selected="true"], [aria-checked="true"], [aria-pressed="true"]';

/** Both kinds of open dialog, as in `Dialog.root()`; written here so this file needs no `Dialog`. */
const DIALOGS = '[role="dialog"][data-slot="dialog"], [data-testid="modal-box"].show';

/** How often a switch found by its label is clicked at most, when the app ignores a click. */
const CLICKS = 3;

/** How long such a click may take to change the switch or open a dialog before the switch is clicked again. */
const REACTION_MS = 3_000;

/** Waits until the switch is shown and enabled. */
async function expectReady(toggle: Locator, name: string, timeout?: number): Promise<void> {
    await expect(toggle, `the switch "${name}" is shown`).toBeVisible({ timeout });
    await expect(await clickTarget(toggle), `the switch "${name}" is enabled`).toBeEnabled({ timeout });
}

/** The label around the hidden input, or the button; else any label inside; else the switch itself. */
async function clickTarget(toggle: Locator): Promise<Locator> {
    for (const inside of ['label:has(input), button', 'label']) {
        const target = toggle.locator(inside).first();
        if ((await target.count()) > 0) return target;
    }
    return toggle;
}
