import { expect, Page, test } from '@playwright/test';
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

test.describe('Buttons.clickAndWaitForClose', () => {
    /** A popup whose Send button runs `onClick`. */
    async function popupWithSend(page: Page, onClick: string): Promise<Page> {
        const [popup] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => void window.open(''))]);
        await popup.setContent(`<button onclick="${onClick}">Send</button>`);
        return popup;
    }

    for (const [when, onClick] of [
        ['at once', 'window.close()'],
        ['a moment later', 'setTimeout(() => window.close(), 500)'],
    ])
        test(`waits until the click has closed the window ${when}`, async ({ page }) => {
            const popup = await popupWithSend(page, onClick);
            await new SharedComponents(popup).buttons().clickAndWaitForClose('Send');
            expect(popup.isClosed()).toBe(true);
        });

    test('fails when the window stays open after the click', async ({ page }) => {
        const popup = await popupWithSend(page, "document.title = 'Clicked'");
        popup.setDefaultTimeout(1_000);
        await expect(new SharedComponents(popup).buttons().clickAndWaitForClose('Send')).rejects.toThrow(/Timeout/);
        expect(await popup.title()).toBe('Clicked');
    });
});
