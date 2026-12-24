import { expect, Page, test } from '@playwright/test';
import { Pages } from '../Pages';
import { UiState, WindowNavigator } from '../window/WindowNavigator';
import { TestInstLoggerPage } from './TestInstLoggerPage';

/** A field whose parts take typed digits, like the app's ("1" shows 01, then "7" shows 17). */
const TIME_FIELD = `
  <div id="start_time" role="group"></div>
  <script>
    const group = document.getElementById('start_time');
    for (const [type, value] of [['hour', '09'], ['minute', '17']]) {
      const part = document.createElement('span');
      part.tabIndex = 0;
      part.dataset.type = type;
      part.textContent = value;
      const max = type === 'hour' ? 23 : 59;
      let typed = '';
      part.addEventListener('focus', () => (typed = ''));
      part.addEventListener('keydown', e => {
        if (!/^[0-9]$/.test(e.key)) return;
        typed = Number(typed + e.key) > max ? e.key : typed + e.key;
        part.textContent = typed.padStart(2, '0');
        if (typed.length === 2) { typed = ''; part.nextElementSibling?.focus(); }
      });
      group.append(part, ' ');
    }
  </script>`;

const HOME = `<title>Home</title>
  <button id="logger" onclick="const w = window.open('about:blank', 'logger');
    w.document.write('<title>Inst Logger</title><p>Inst Logger</p>'); w.document.close();">Inst Logger</button>
  ${TIME_FIELD}`;

/**
 * The time field with a "Dynamic start time" switch that, while on, puts 08:41 back into it every 300 ms (the app does
 * it every minute); 400 ms after it is turned off the app sets the field once more (01:18). The chart data arrives
 * after half a second.
 */
const INST_LOGGER = `<title>Inst Logger</title>${TIME_FIELD}
  <div data-testid="start-time-toggle-btn" data-selected="true">
    <label data-selected="true">
      <span style="clip: rect(0 0 0 0); position: absolute; width: 1px; height: 1px; overflow: hidden">
        <input type="checkbox" role="switch" checked></span>
      <span>Dynamic start time</span>
    </label>
  </div>
  <script>
    const toggle = document.querySelector('[data-testid=start-time-toggle-btn]');
    function show(h, m) {
      const [hour, minute] = document.querySelectorAll('#start_time span');
      hour.textContent = h;
      minute.textContent = m;
    }
    toggle.querySelector('input').addEventListener('change', e => {
      for (const el of [toggle, toggle.querySelector('label')]) {
        if (e.target.checked) el.setAttribute('data-selected', 'true');
        else el.removeAttribute('data-selected');
      }
      if (!e.target.checked) setTimeout(() => show('01', '18'), 400);
    });
    setInterval(() => { if (toggle.getAttribute('data-selected') === 'true') show('08', '41'); }, 300);
    setTimeout(() => (window.chartData = [
      { x: '2026-12-18T10:30:00', y: 1.5 }, { x: new Date(2026, 11, 18, 11, 0), y: 2.25 }]), 500);
  </script>`;

/** The scenario's pages, with the Inst Logger window open. */
async function openInstLogger(page: Page): Promise<{ pages: Pages; logger: Page }> {
    await page.setContent(HOME);
    const pages = new Pages(page);
    const windows = new WindowNavigator(page, pages, new UiState());
    const logger = await windows.open(() => page.locator('#logger').click(), TestInstLoggerPage.TITLE);
    await logger.setContent(INST_LOGGER);
    return { pages, logger };
}

test.describe('TestInstLoggerPage and its components', () => {
    test('all use the Inst Logger window', async ({ page }) => {
        const { pages, logger } = await openInstLogger(page);
        const instLogger = pages.instLogger();
        expect(instLogger.window()).toBe(logger);
        expect(instLogger.editor().window()).toBe(logger);
        expect(instLogger.editor().graph().window(), 'a component of a component').toBe(logger);
        expect(pages.testEditor().rightPanel().window(), 'the Pages shortcut').toBe(logger);
    });

    test('the right panel enters the time in the Inst Logger window only', async ({ page }) => {
        const { pages, logger } = await openInstLogger(page);
        await pages.testEditor().rightPanel().enterStartTime('00:25');
        await logger.waitForTimeout(1_000); // the clock would have put its time back by now
        await expect(logger.locator('#start_time')).toHaveText('00 25');
        await expect(page.locator('#start_time')).toHaveText('09 17');
    });

    test('the graph waits for its data', async ({ page }) => {
        const { pages } = await openInstLogger(page);
        const data = await pages.testEditor().graph().getGMDataByJavascriptWithTimeFormat('window.chartData');
        expect([...data]).toEqual([
            ['10:30', 1.5],
            ['11:00', 2.25],
        ]);
    });
});
