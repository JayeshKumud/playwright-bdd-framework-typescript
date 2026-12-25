import { expect, Page, test } from '@playwright/test';
import { SharedComponents } from './SharedComponents';

/**
 * Switches built like React Aria's: a hidden input, and data-selected="true" only while on. "wrapped" has its
 * data-testid on a div around the label (on); "label" has it on the label itself (off). Each counts its changes.
 */
const HIDDEN = 'clip: rect(0 0 0 0); position: absolute; width: 1px; height: 1px; overflow: hidden';
const PAGE = `
  <div data-testid="wrapped" data-selected="true">
    <label data-selected="true">
      <span style="${HIDDEN}"><input type="checkbox" role="switch" checked></span><span>Option A</span>
    </label>
  </div>
  <label data-testid="label">
    <span style="${HIDDEN}"><input type="checkbox" role="switch"></span><span>Option B</span>
  </label>
  <script>
    window.changes = {};
    for (const toggle of document.querySelectorAll('[data-testid]')) {
      const id = toggle.dataset.testid;
      window.changes[id] = 0;
      toggle.querySelector('input').addEventListener('change', e => {
        window.changes[id]++;
        for (const el of new Set([toggle, toggle.querySelector('label') ?? toggle])) {
          if (e.target.checked) el.setAttribute('data-selected', 'true');
          else el.removeAttribute('data-selected');
        }
      });
    }
  </script>`;

/** The data-testid on an element around the switch, which itself never says whether the switch is on. */
const WRAPPERS = `
  <div id="instructions-toggle-wrapper" data-testid="wrapper">
    <label>Instructions</label>
    <label class="switch"><span style="position: absolute; clip: rect(0 0 0 0)">
      <input type="checkbox" role="switch"></span><span>Send</span></label>
  </div>
  <div data-testid="button-wrapper"><button aria-pressed="false"
    onclick="this.setAttribute('aria-pressed', this.getAttribute('aria-pressed') !== 'true')">Bold</button></div>
  <div data-testid="stuck"><label><input type="checkbox" onclick="event.preventDefault()">Stuck</label></div>`;

const switchesOf = (page: Page) => new SharedComponents(page).switches();
const changes = (page: Page) => page.evaluate(() => (window as unknown as { changes: Record<string, number> }).changes);

test.describe('Switches', () => {
    test.beforeEach(({ page }) => page.setContent(PAGE));

    test('turns off a switch whose label is inside, and on again', async ({ page }) => {
        const switches = switchesOf(page);
        expect(await switches.isOn('wrapped')).toBe(true);
        await switches.turnOff('wrapped');
        expect(await switches.isOn('wrapped')).toBe(false);
        await switches.turnOn('wrapped');
        expect(await switches.isOn('wrapped')).toBe(true);
        expect(await changes(page)).toEqual({ wrapped: 2, label: 0 });
    });

    test('turns on a switch that is the label', async ({ page }) => {
        const switches = switchesOf(page);
        expect(await switches.isOn('label')).toBe(false);
        await switches.turnOn('label');
        expect(await switches.isOn('label')).toBe(true);
        expect(await changes(page)).toEqual({ wrapped: 0, label: 1 });
    });

    test('clicks nothing when the switch is already in that state', async ({ page }) => {
        const switches = switchesOf(page);
        await switches.turnOn('wrapped');
        await switches.turnOff('label');
        expect(await changes(page)).toEqual({ wrapped: 0, label: 0 });
    });

    for (const testId of ['wrapper', 'button-wrapper']) {
        test(`reads the state of a switch inside a wrapper: ${testId}`, async ({ page }) => {
            await page.setContent(WRAPPERS);
            const switches = switchesOf(page);
            expect(await switches.isOn(testId)).toBe(false);
            await switches.turnOn(testId);
            await switches.turnOn(testId);
            expect(await switches.isOn(testId)).toBe(true);
            await switches.turnOff(testId);
            expect(await switches.isOn(testId)).toBe(false);
        });
    }

    test('says that the switch did not change', async ({ page }) => {
        await page.setContent(WRAPPERS);
        await expect(switchesOf(page).turnOn('stuck')).rejects.toThrow(/the switch "stuck" is on/);
    });

    test('waits for a switch that appears, and is enabled, later', async ({ page }) => {
        await page.evaluate(() => {
            const toggle = document.querySelector('[data-testid=wrapped]')!;
            const input = toggle.querySelector('input')!;
            input.disabled = true;
            toggle.remove();
            setTimeout(() => document.body.append(toggle), 400);
            setTimeout(() => (input.disabled = false), 900);
        });
        const switches = switchesOf(page);
        await switches.waitUntilReady('wrapped');
        expect(await page.locator('[data-testid=wrapped] input').isEnabled()).toBe(true);
        await switches.turnOff('wrapped');
        expect(await switches.isOn('wrapped')).toBe(false);
    });

    test('turns a slow switch on and off with its own wait', async ({ page }) => {
        page.setDefaultTimeout(500);
        await page.evaluate(() => {
            const toggle = document.querySelector('[data-testid=label]')!;
            toggle.remove();
            setTimeout(() => document.body.append(toggle), 1500);
        });
        const switches = switchesOf(page);
        await switches.turnOn('label', 10_000);
        expect(await switches.isOn('label')).toBe(true);
        await switches.turnOff('label', 10_000);
        expect(await switches.isOn('label')).toBe(false);
    });

    test('says that the switch stays disabled, or is not shown', async ({ page }) => {
        await page
            .locator('[data-testid=wrapped] input')
            .evaluate((input: HTMLInputElement) => (input.disabled = true));
        const switches = switchesOf(page);
        await expect(switches.waitUntilReady('wrapped', 500)).rejects.toThrow(/the switch "wrapped" is enabled/);
        await expect(switches.waitUntilReady('missing', 500)).rejects.toThrow(/the switch "missing" is shown/);
    });

    test('fails for a switch that is not there', async ({ page }) => {
        page.setDefaultTimeout(1_000);
        await expect(switchesOf(page).turnOff('missing')).rejects.toThrow(/missing/);
    });
});
