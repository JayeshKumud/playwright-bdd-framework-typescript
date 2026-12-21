import { expect, Page, test } from '@playwright/test';
import { Dropdowns } from './Dropdowns';

/**
 * Two dropdown fields (dropdownV2): "first" shows its list inside the field, "second" elsewhere on the page, as
 * options. A click on the input opens or closes the list; `window.clicks` counts those clicks.
 */
const FIELDS = `
  <div data-testid="first"><div class="dropdownV2-container">
    <p class="dropdownV2-label">Value A</p>
    <div class="dropdownV2-input-container"><input readonly data-testid="dropdown-v2-input" value="Value B"></div>
    <div class="list"></div></div></div>
  <div data-testid="second"><div class="dropdownV2-container">
    <p class="dropdownV2-label">Header 2</p>
    <div class="dropdownV2-input-container"><input readonly data-testid="dropdown-v2-input" value=""></div></div></div>
  <div id="elsewhere"></div>
  <script>
    window.clicks = 0;
    const values = ['Value A', 'Value A (new)', 'Value B'];
    for (const field of document.querySelectorAll('.dropdownV2-container')) {
      const input = field.querySelector('input');
      const box = field.querySelector('.dropdownV2-input-container');
      const inside = field.querySelector('.list');
      const list = inside ?? document.getElementById('elsewhere');
      const close = () => { list.innerHTML = ''; box.classList.remove('dropdownV2-input-container-open'); };
      input.onclick = () => {
        window.clicks++;
        if (list.innerHTML) return close();
        box.classList.add('dropdownV2-input-container-open');
        list.innerHTML = values.map((v) => inside ? '<div class="item"><span>' + v + '</span></div>'
          : '<div role="option">' + v + '</div>').join('');
        for (const item of list.children) item.onclick = () => { input.value = item.innerText; close(); };
      };
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    }
  </script>`;

const input = (page: Page, testId: string) => page.getByTestId(testId).getByTestId('dropdown-v2-input');
const clicks = (page: Page) => page.evaluate(() => (window as unknown as { clicks: number }).clicks);

test.describe('Dropdowns: dropdown fields', () => {
    test.beforeEach(async ({ page }) => {
        await page.setContent(FIELDS);
    });

    test('selects a value by test id or label', async ({ page }) => {
        const dropdowns = new Dropdowns(page);
        await dropdowns.selectByTestId('first', 'Value A');
        await dropdowns.selectByTestId('second', 'Value A (new)');
        await expect(input(page, 'first')).toHaveValue('Value A');
        await expect(input(page, 'second')).toHaveValue('Value A (new)');
        await dropdowns.selectByLabel('Header 2', 'Value B');
        await dropdowns.selectByLabel('Value A', 'Value A (new)');
        await expect(input(page, 'second')).toHaveValue('Value B');
        await expect(input(page, 'first')).toHaveValue('Value A (new)');
    });

    test('clicks the field only when needed', async ({ page }) => {
        const dropdowns = new Dropdowns(page);
        await dropdowns.selectByTestId('first', 'Value B'); // shown already
        expect(await clicks(page)).toBe(0);
        await input(page, 'first').click(); // open already
        await dropdowns.selectByTestId('first', 'Value A');
        expect(await clicks(page)).toBe(1);
    });

    test('fails when there is no such value, and closes the list', async ({ page }) => {
        await expect(new Dropdowns(page).selectByTestId('first', 'Value')).rejects.toThrow(
            'The dropdown "first" has no value "Value". It shows: ["Value A","Value A","Value A (new)","Value B"]',
        );
        await expect(page.locator('.dropdownV2-input-container-open')).toHaveCount(0);
        await expect(input(page, 'first')).toHaveValue('Value B');
    });
});
