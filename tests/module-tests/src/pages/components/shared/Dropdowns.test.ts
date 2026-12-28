import { expect, Page, test } from '@playwright/test';
import { Dropdowns } from './Dropdowns';
import { OptionUnit } from './OptionUnit';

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

/** Two unit buttons in grid cells; a right click on either opens one list, and a click on an option writes it to #picked. */
const UNIT_LIST = `
  <div class="ag-row">
    <div class="ag-cell"><button>Value A</button></div>
    <div class="ag-cell"><button>Value B</button></div>
  </div>
  <div id="menu" class="ag-menu" style="display:none">
    <div class="ag-menu-option"><span class="ag-menu-option-text">Edit</span></div>
    <div class="ag-menu-option"><span class="ag-menu-option-text">Edit all</span></div>
    <div class="ag-menu-option"><span class="ag-menu-option-text">Delete</span></div>
  </div>
  <div id="picked"></div>
  <script>
    const menu = document.getElementById('menu');
    let target = '';
    document.querySelectorAll('button').forEach((b) => b.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      target = b.innerText;
      menu.style.display = 'block';
    }));
    document.querySelectorAll('.ag-menu-option').forEach((o) => o.addEventListener('click', () => {
      document.getElementById('picked').innerText = target + ': ' + o.innerText.trim();
      menu.style.display = 'none';
    }));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.style.display = 'none'; });
  </script>`;

test.describe('Dropdowns.selectUnit', () => {
    test.beforeEach(async ({ page }) => {
        await page.setContent(UNIT_LIST);
    });

    test('picks the option with exactly that text', async ({ page }) => {
        await new Dropdowns(page).selectUnit('Value B', OptionUnit.EDIT);
        await expect(page.locator('#picked')).toHaveText('Value B: Edit');
    });

    test('picks the option of the button right-clicked', async ({ page }) => {
        await new Dropdowns(page).selectUnit('Value A', OptionUnit.DELETE);
        await expect(page.locator('#picked')).toHaveText('Value A: Delete');
    });

    test('finds a button whose icon adds its title to the name of the button', async ({ page }) => {
        const withIcon = (text: string) =>
            '<button><div title="Status: unknown" style="width: 9px; height: 9px"></div>' +
            `<span>${text}</span></button>`;
        await page.goto('about:blank'); // the script of the page loaded before cannot run twice
        await page.setContent(
            UNIT_LIST.replace('<button>Value A</button>', withIcon('Value B2')).replace(
                '<button>Value B</button>',
                withIcon('Value B'),
            ),
        );
        await new Dropdowns(page).selectUnit('Value B', OptionUnit.EDIT);
        await expect(page.locator('#picked')).toHaveText('Value B: Edit');
    });

    test('works on a "Unit Menu" list, whose options underline a letter', async ({ page }) => {
        const unitMenu = UNIT_LIST.replace('class="ag-menu"', 'role="listbox" aria-label="Unit Menu"')
            .replaceAll('class="ag-menu-option"', 'role="option"')
            .replace("'.ag-menu-option'", "'[role=option]'")
            .replace('>Edit<', '><u>E</u>dit<');
        await page.goto('about:blank'); // the script of the page loaded before cannot run twice
        await page.setContent(unitMenu);
        await new Dropdowns(page).selectUnit('Value B', OptionUnit.EDIT);
        await expect(page.locator('#picked')).toHaveText('Value B: Edit');
        await expect(new Dropdowns(page).selectUnit('Value A', OptionUnit.COPY)).rejects.toThrow(
            'It shows: ["Edit","Edit all","Delete"]',
        );
    });

    test('fails at once naming the options and closes the list', async ({ page }) => {
        await expect(new Dropdowns(page).selectUnit('Value A', OptionUnit.COPY)).rejects.toThrow(
            'the list has no option "Copy". It shows: ["Edit","Edit all","Delete"]',
        );
        await expect(page.locator('#menu')).toBeHidden();
    });
});

/** A field whose list items take the clicks: the text inside them ignores the pointer. */
const LIST_ITEMS = `
  <div data-testid="items"><div class="dropdownV2-container">
    <p class="dropdownV2-label">Header 3</p>
    <div class="dropdownV2-input-container"><input readonly data-testid="dropdown-v2-input" value="Value A"></div>
    <ul class="list" hidden>
      <li data-testid="dropdown-v2-list-item-0"><p class="dropdownV2-list-item-text">Value A</p></li>
      <li data-testid="dropdown-v2-list-item-1"><p class="dropdownV2-list-item-text">Value B</p></li>
    </ul></div></div>
  <style>.dropdownV2-list-item-text { pointer-events: none; }</style>
  <script>
    const list = document.querySelector('.list');
    const field = document.querySelector('input');
    field.onclick = () => { list.hidden = !list.hidden; };
    for (const item of list.children) item.onclick = () => { field.value = item.innerText; list.hidden = true; };
  </script>`;

test('Dropdowns clicks the list item when it takes the clicks instead of its text', async ({ page }) => {
    await page.setContent(LIST_ITEMS);
    await new Dropdowns(page).selectByTestId('items', 'Value B');
    await expect(input(page, 'items')).toHaveValue('Value B');
    await expect(page.locator('.list')).toBeHidden();
});
