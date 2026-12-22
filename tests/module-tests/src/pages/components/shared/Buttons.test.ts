import { expect, test } from '@playwright/test';
import { Buttons } from './Buttons';
import { ContextMenuOption } from './ContextMenuOption';

/** Two buttons in grid cells; a right click on either opens one list, and a click on an option writes it to #picked. */
const RIGHT_CLICK_PAGE = `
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

test.describe('Buttons.rightClickAndSelect', () => {
    test.beforeEach(async ({ page }) => {
        await page.setContent(RIGHT_CLICK_PAGE);
    });

    test('picks the option with exactly that text', async ({ page }) => {
        await new Buttons(page).rightClickAndSelect('Value B', ContextMenuOption.EDIT);
        await expect(page.locator('#picked')).toHaveText('Value B: Edit');
    });

    test('picks the option of the button right-clicked', async ({ page }) => {
        await new Buttons(page).rightClickAndSelect('Value A', ContextMenuOption.DELETE);
        await expect(page.locator('#picked')).toHaveText('Value A: Delete');
    });

    test('fails naming the options and closes the list', async ({ page }) => {
        await expect(new Buttons(page).rightClickAndSelect('Value A', ContextMenuOption.COPY)).rejects.toThrow(
            'the list has no option "Copy". It shows: ["Edit","Edit all","Delete"]',
        );
        await expect(page.locator('#menu')).toBeHidden();
    });
});
