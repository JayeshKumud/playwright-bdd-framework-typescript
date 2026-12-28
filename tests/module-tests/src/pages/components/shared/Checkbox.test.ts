import { expect, Page, test } from '@playwright/test';
import { SharedComponents } from './SharedComponents';

/**
 * Checkboxes built like React Aria's: a hidden input, a visible indicator and label. "Item A" is not ticked,
 * "Item A plus" is ticked, "Item's B" is disabled. Each counts its changes.
 */
const HIDDEN = 'clip: rect(0 0 0 0); position: absolute; width: 1px; height: 1px; overflow: hidden';
const field = (label: string, state: string) => `
  <div data-v2="checkbox" data-field data-size="large" data-full-width="true" data-rac>
    <label data-slot="control" data-react-aria-pressable="true" data-rac>
      <span style="${HIDDEN}"><input type="checkbox" ${state}></span>
      <span data-slot="indicator" aria-hidden="true"><svg width="24" height="24"></svg></span>
      <span data-slot="label">${label}</span>
    </label>
  </div>`;
const PAGE = `
  <div class="footer-checkbox-group">
    ${field('Item A', '')}${field('Item A plus', 'checked')}${field("Item's B", 'disabled')}
  </div>
  <script>
    window.changes = {};
    for (const box of document.querySelectorAll('[data-v2="checkbox"]')) {
      const label = box.querySelector('[data-slot="label"]').textContent;
      window.changes[label] = 0;
      box.querySelector('input').addEventListener('change', () => window.changes[label]++);
    }
  </script>`;

/** The other kind: a container with role checkbox around a label. The input is hidden, or lies over the text. */
const NOT_SHOWN = 'display: none';
const OVER_THE_TEXT = 'position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; z-index: 1';
const container = (id: string, label: string, inputStyle: string) => `
  <div class="checkbox-container false" tabindex="0" data-testid="checkbox" role="checkbox" aria-checked="false"><div>
    <label for="${id}" style="position: relative; display: flex">
      <input class="checkbox-input" type="checkbox" name="checkbox" id="${id}" value="value" style="${inputStyle}">
      <span class="checkbox_icon"><svg width="16" height="16"></svg></span>
      <span class="checkbox_text">${label}</span>
    </label>
  </div></div>`;
const containers = (inputStyle: string) =>
    container('first', 'Item A', inputStyle) + container('second', 'Item A plus', inputStyle);

const checkboxOf = (page: Page) => new SharedComponents(page).checkbox();
const changes = (page: Page) => page.evaluate(() => (window as unknown as { changes: Record<string, number> }).changes);

test.describe('Checkbox', () => {
    test.beforeEach(({ page }) => page.setContent(PAGE));

    test('ticks a checkbox by its whole label', async ({ page }) => {
        const checkbox = checkboxOf(page);
        expect(await checkbox.isChecked('Item A')).toBe(false);
        await checkbox.check('Item A');
        expect(await checkbox.isChecked('Item A')).toBe(true);
        expect(await changes(page)).toEqual({ 'Item A': 1, 'Item A plus': 0, "Item's B": 0 });
    });

    test('unticks a checkbox, and ticks it again', async ({ page }) => {
        const checkbox = checkboxOf(page);
        await checkbox.uncheck('Item A plus');
        expect(await checkbox.isChecked('Item A plus')).toBe(false);
        await checkbox.check('Item A plus');
        expect(await checkbox.isChecked('Item A plus')).toBe(true);
        expect(await changes(page)).toEqual({ 'Item A': 0, 'Item A plus': 2, "Item's B": 0 });
    });

    test('clicks nothing when the checkbox is already in that state', async ({ page }) => {
        const checkbox = checkboxOf(page);
        await checkbox.check('Item A plus');
        await checkbox.uncheck('Item A');
        expect(await changes(page)).toEqual({ 'Item A': 0, 'Item A plus': 0, "Item's B": 0 });
    });

    test('finds a label with an apostrophe', async ({ page }) => {
        expect(await checkboxOf(page).isChecked("Item's B")).toBe(false);
    });

    for (const [kind, inputStyle] of [
        ['is not shown', NOT_SHOWN],
        ['lies over the text', OVER_THE_TEXT],
    ])
        test(`ticks, unticks and verifies the container kind, whose input ${kind}`, async ({ page }) => {
            await page.setContent(containers(inputStyle));
            const checkbox = checkboxOf(page);
            await checkbox.verifyUnchecked('Item A');
            await checkbox.check('Item A');
            await checkbox.check('Item A');
            await checkbox.verifyChecked('Item A');
            await checkbox.verifyUnchecked('Item A plus');
            await checkbox.uncheck('Item A');
            await checkbox.verifyUnchecked('Item A');
        });

    test('byLabel is the input itself, and can be ticked when it lies over the text', async ({ page }) => {
        await page.setContent(containers(OVER_THE_TEXT));
        await expect(checkboxOf(page).byLabel('Item A')).toHaveAttribute('id', 'first');
        await checkboxOf(page).byLabel('Item A').check();
        await checkboxOf(page).verifyChecked('Item A');
    });

    test('verify fails on the other state and for a missing checkbox, without clicking', async ({ page }) => {
        const checkbox = checkboxOf(page);
        await Promise.all([
            expect(checkbox.verifyChecked('Item A')).rejects.toThrow(/is ticked/),
            expect(checkbox.verifyUnchecked('Item A plus')).rejects.toThrow(/is not ticked/),
            expect(checkbox.verifyChecked('Item')).rejects.toThrow(/is ticked/),
            expect(checkbox.verifyUnchecked('Item')).rejects.toThrow(/is not ticked/),
        ]);
        expect(await changes(page)).toEqual({ 'Item A': 0, 'Item A plus': 0, "Item's B": 0 });
    });

    test('fails for a checkbox that is disabled or not there', async ({ page }) => {
        page.setDefaultTimeout(1_000);
        await expect(checkboxOf(page).check("Item's B")).rejects.toThrow(/Timeout/);
        await expect(checkboxOf(page).check('item a')).rejects.toThrow(/Timeout/);
    });
});
