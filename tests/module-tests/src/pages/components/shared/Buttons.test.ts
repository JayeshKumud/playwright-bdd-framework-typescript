import { expect, test } from '@playwright/test';
import { SharedComponents } from './SharedComponents';

/** The Back button shows the list again after a loading indicator; the other button's name only starts with Back. */
const pageWith = (backButton: string) => `
  <h1>Details</h1>
  <button>Back to top</button>
  ${backButton}
  <script>
    function list() {
      document.body.innerHTML = '<h1>List</h1><div class="spinner">Loading</div>';
      setTimeout(() => document.querySelector('.spinner').remove(), 300);
    }
  </script>`;

test.describe('Buttons.goBack', () => {
    for (const [kind, button] of [
        ['with text', '<button onclick="list()">Back</button>'],
        ['with only an icon', '<button onclick="list()" aria-label="Back"><svg width="9" height="9"></svg></button>'],
    ]) {
        test(`clicks a button ${kind} and waits until the page has loaded`, async ({ page }) => {
            await page.setContent(pageWith(button));
            await new SharedComponents(page).buttons().goBack();
            expect(await page.locator('h1').textContent()).toBe('List');
            expect(await page.locator('.spinner').count(), 'loading indicators left').toBe(0);
        });
    }
});
