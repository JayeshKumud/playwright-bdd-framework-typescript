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

    test('fails for a checkbox that is disabled or not there', async ({ page }) => {
        page.setDefaultTimeout(1_000);
        await expect(checkboxOf(page).check("Item's B")).rejects.toThrow(/Timeout/);
        await expect(checkboxOf(page).check('item a')).rejects.toThrow(/Timeout/);
    });
});
