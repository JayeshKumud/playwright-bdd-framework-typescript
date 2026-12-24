import { expect, Page, test } from '@playwright/test';
import { SharedComponents } from './SharedComponents';

/** A dialog built like the app's, over a page that has a title, a text and a Cancel button of its own. */
const PAGE = `
  <h1>Page title</h1><p>Page text</p>
  <button onclick="window.clicked = 'page Cancel'">Cancel</button>
  <div role="dialog" data-slot="dialog" style="position: fixed; inset: 0; background: white">
    <h1>Title A</h1>
    <p>Text A
       goes on</p><p>Second text</p>
    <button>Cancel</button><button>Continue</button><button disabled>Continue later</button>
  </div>
  <script>
    const dialog = document.querySelector('[role=dialog]');
    dialog.addEventListener('click', e => {
      if (e.target.tagName !== 'BUTTON') return;
      window.clicked = 'dialog ' + e.target.textContent;
      setTimeout(() => dialog.remove(), 300);
    });
  </script>`;

/** The app's own structure: the buttons have a data-testid, and texts other than Continue and Cancel. */
const WITH_TEST_IDS = `
  <section role="dialog" data-slot="dialog" tabindex="-1">
    <header data-slot="header"><h1>Title B</h1><p>Text B</p></header>
    <footer data-slot="actions">
      <button data-testid="confirm-item-modal-cancel-button" type="button">No, go back</button>
      <button data-testid="confirm-item-modal-continue-button" type="button">Yes, send</button>
    </footer>
  </section>
  <script>
    document.querySelector('footer').addEventListener('click', e => { window.clicked = e.target.textContent; });
  </script>`;

const dialogOf = (page: Page) => new SharedComponents(page).dialog();
const clicked = (page: Page) => page.evaluate(() => (window as unknown as { clicked?: string }).clicked);

test.describe('Dialog', () => {
    test.beforeEach(({ page }) => page.setContent(PAGE));

    test('checks the title and text, and continues', async ({ page }) => {
        const dialog = dialogOf(page);
        await dialog.verifyTitle('Title A');
        await dialog.verifyText('Text A goes on');
        await dialog.clickContinue();
        await dialog.verifyClosed();
        expect(await clicked(page)).toBe('dialog Continue');
    });

    test('cancels in the dialog, not on the page behind it', async ({ page }) => {
        const dialog = dialogOf(page);
        await dialog.clickCancel();
        await dialog.verifyClosed();
        expect(await clicked(page)).toBe('dialog Cancel');
    });

    test('finds the buttons by their data-testid, whatever their text', async ({ page }) => {
        await page.setContent(WITH_TEST_IDS);
        const dialog = dialogOf(page);
        await dialog.verifyTitle('Title B');
        await dialog.verifyText('Text B');
        await dialog.clickContinue();
        expect(await clicked(page)).toBe('Yes, send');
        await dialog.clickCancel();
        expect(await clicked(page)).toBe('No, go back');
    });

    test('waits for a dialog that appears later', async ({ page }) => {
        await page.evaluate(() => {
            const dialog = document.querySelector('[role=dialog]')!;
            dialog.remove();
            setTimeout(() => document.body.append(dialog), 700);
        });
        const dialog = dialogOf(page);
        expect(await dialog.root().count()).toBe(0);
        await dialog.waitUntilOpen();
        await dialog.verifyTitle('Title A');
    });

    test('says that no dialog appeared', async ({ page }) => {
        await page.setContent('<p>No dialog</p>');
        await expect(dialogOf(page).waitUntilOpen(500)).rejects.toThrow(/the dialog is open, on about:blank/);
    });

    test('fails for another title or text', async ({ page }) => {
        const dialog = dialogOf(page);
        await Promise.all([
            expect(dialog.verifyTitle('Page title')).rejects.toThrow(/the title of the dialog/),
            expect(dialog.verifyTitle('Title')).rejects.toThrow(/the title of the dialog/),
            expect(dialog.verifyText('Second text')).rejects.toThrow(/the text of the dialog/),
        ]);
    });

    test('fails while the dialog is open, or for a button it does not have', async ({ page }) => {
        page.setDefaultTimeout(1_000);
        await expect(dialogOf(page).verifyClosed()).rejects.toThrow(/open dialogs/);
        await expect(dialogOf(page).click('Save')).rejects.toThrow(/Timeout/);
    });
});
