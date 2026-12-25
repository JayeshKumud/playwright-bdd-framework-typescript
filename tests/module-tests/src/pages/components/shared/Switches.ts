import { expect, Locator, Page } from '@playwright/test';
import { plainPage } from '../../../library/healing/HealingPage';

/**
 * On/off switches (React Aria Switch), found by their data-testid. React Aria marks a switch that is on with
 * `data-selected="true"` and drops the attribute when it is off; its own input is hidden, so the visible label is
 * clicked. The data-testid may be on the switch or on an element around it. Never healed: a similar switch must not
 * replace another.
 *
 * @example
 * await this.shared().switches().turnOff('switch-test-id');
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
     * Whether the switch is on now; waits only for the switch to be there.
     *
     * @throws Error if there is no such switch
     */
    async isOn(testId: string): Promise<boolean> {
        await this.byTestId(testId).waitFor({ state: 'attached' });
        return (await this.whenOn(testId).count()) > 0;
    }

    /**
     * Waits until the switch is shown and enabled.
     *
     * @param testId - its data-testid
     * @param timeout - its own wait in ms, for each of the two; without it, the usual wait of `expect`
     */
    async waitUntilReady(testId: string, timeout?: number): Promise<void> {
        const toggle = this.byTestId(testId);
        await expect(toggle, `the switch "${testId}" is shown`).toBeVisible({ timeout });
        await expect(await clickTarget(toggle), `the switch "${testId}" is enabled`).toBeEnabled({ timeout });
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

    /** Clicks the switch if it is not in the wanted state, then waits until it is. */
    private async turn(testId: string, on: boolean): Promise<void> {
        if ((await this.isOn(testId)) !== on) await (await clickTarget(this.byTestId(testId))).click();
        await expect(this.whenOn(testId), `the switch "${testId}" is ${on ? 'on' : 'off'}`).toHaveCount(on ? 1 : 0);
    }

    /** The switch only while it is on: the element with the data-testid, or one inside it, says so. */
    private whenOn(testId: string): Locator {
        return this.byTestId(testId).and(this.plainPage.locator(`:is(${ON}), :has(${ON})`));
    }
}

/** What a switch that is on shows: a ticked input, or React Aria's or ARIA's mark for on. */
const ON = 'input:checked, [data-selected="true"], [aria-checked="true"], [aria-pressed="true"]';

/** The label around the hidden input, or the button; else any label inside; else the switch itself. */
async function clickTarget(toggle: Locator): Promise<Locator> {
    for (const inside of ['label:has(input), button', 'label']) {
        const target = toggle.locator(inside).first();
        if ((await target.count()) > 0) return target;
    }
    return toggle;
}
