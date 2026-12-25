import { expect, Locator, Page } from '@playwright/test';
import { plainPage } from '../../../library/healing/HealingPage';

/**
 * On/off switches (React Aria Switch), found by their data-testid. React Aria marks a switch that is on with
 * `data-selected="true"` and drops the attribute when it is off; its own input is hidden, so the visible label is
 * clicked. Never healed: a similar switch must not replace another.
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
     * The switch: the element that carries data-selected.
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
        return (await this.byTestId(testId).getAttribute('data-selected')) === 'true';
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
        const toggle = this.byTestId(testId);
        if ((await this.isOn(testId)) !== on) await (await clickTarget(toggle)).click();
        const state = expect(toggle, `the switch "${testId}" is ${on ? 'on' : 'off'}`);
        await (on ? state : state.not).toHaveAttribute('data-selected', 'true');
    }
}

/** The label inside the switch (the input is hidden), else the switch itself when it is the label. */
async function clickTarget(toggle: Locator): Promise<Locator> {
    const label = toggle.locator('label').first();
    return (await label.count()) > 0 ? label : toggle;
}
