import { expect, Page, test } from '@playwright/test';
import { SharedComponents } from './SharedComponents';

/** Fields that take typed digits like the app's: "1" shows 01, then "7" shows 17 and the next part gets the focus. */
const PAGE = `
  <div id="start_time" role="group"></div>
  <div id="end_time" role="group"></div>
  <div id="twelve_hour" role="group"></div>
  <div id="midnight_reset" role="group"></div>
  <div id="focus_back" role="group"></div>
  <div id="start_date" role="group"></div>
  <script>
    // parts: [type, highest value, value shown at first]
    function field(id, parts) {
      const group = document.getElementById(id);
      for (const [type, max, value] of parts) {
        const part = document.createElement('span');
        part.tabIndex = 0;
        part.dataset.type = type;
        part.textContent = value;
        const length = String(max).length;
        const highest = () => {
          if (type !== 'day') return max;
          const of = t => Number(group.querySelector('[data-type=' + t + ']').textContent);
          return new Date(of('year'), of('month'), 0).getDate();
        };
        let typed = '';
        part.addEventListener('focus', () => (typed = ''));
        part.addEventListener('keydown', e => {
          if (!/^[0-9]$/.test(e.key)) return;
          typed = Number(typed + e.key) > highest() ? e.key : typed + e.key;
          part.textContent = typed.padStart(length, '0');
          if (typed.length === length) {
            typed = ''; // complete: the next digit starts again, as in React Aria
            part.nextElementSibling?.focus();
          }
        });
        group.append(part, ' ');
      }
    }
    field('start_time', [['hour', 23, '09'], ['minute', 59, '17']]);
    field('end_time', [['hour', 23, '--'], ['minute', 59, '--']]);
    field('twelve_hour', [['hour', 12, '09'], ['minute', 59, '00']]);
    field('start_date', [['month', 12, '01'], ['day', 31, '31'], ['year', 9999, '2023']]);
    // like an app that takes 00:00 as no time: a moment after the field shows 00:00, it draws it again as 00:00,
    // so minutes typed in between are lost
    field('midnight_reset', [['hour', 23, '09'], ['minute', 59, '00']]);
    // like an app that moves the focus back to the minutes whenever the time changes, so a digit typed after the
    // hour's first one goes to the minutes
    field('focus_back', [['hour', 23, '--'], ['minute', 59, '--']]);
    const back = document.getElementById('focus_back');
    let committed = back.innerText;
    back.addEventListener('keydown', () => {
      const shown = back.innerText;
      if (!shown.includes('-') && shown !== committed) {
        committed = shown;
        back.querySelector('[data-type=minute]').focus();
      }
    });
    const reset = document.getElementById('midnight_reset');
    reset.addEventListener('keydown', () => {
      const parts = [...reset.querySelectorAll('[data-type]')];
      if (parts.every(p => p.textContent === '00')) {
        setTimeout(() => parts.forEach(p => (p.textContent = '00')), 1000);
      }
    });
  </script>`;

const fieldsOf = (page: Page) => new SharedComponents(page).dateTimeFields();

test.describe('DateTimeFields', () => {
    test.beforeEach(({ page }) => page.setContent(PAGE));

    test('enters the time in its own group only', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterTime('start_time', '17:02');
        await expect(fields.group('start_time')).toHaveText('17 02');
        await expect(fields.group('end_time')).toHaveText('-- --');
    });

    test('enters a time in an empty field', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterTime('end_time', '00:59');
        await expect(fields.group('end_time')).toHaveText('00 59');
    });

    test('enters an hour of zero in a field that resets at midnight', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterTime('midnight_reset', '00:25'); // hour first would show 00:00 for a moment
        await page.waitForTimeout(1500); // longer than the app takes to draw the field again
        await expect(fields.group('midnight_reset')).toHaveText('00 25');
    });

    test('types again what was lost when the app moves the focus back to the minutes', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterTime('focus_back', '10:35'); // the hour's 0 first went to the minutes
        await expect(fields.group('focus_back')).toHaveText('10 35');
    });

    test('enters the date, whatever order the field shows', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterDate('start_date', '16/12/2025');
        await expect(fields.group('start_date')).toHaveText('12 16 2025');
    });

    test('enters the leap day', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterDate('start_date', '29/02/2024');
        await expect(fields.group('start_date')).toHaveText('02 29 2024');
    });

    test('fails when the field does not take the hour', async ({ page }) => {
        await expect(fieldsOf(page).enterTime('twelve_hour', '17:02')).rejects.toThrow(/toHaveText/);
    });

    test('refuses a value that does not exist', async ({ page }) => {
        const fields = fieldsOf(page);
        for (const date of ['31/02/2025', '29/02/2025', '16/13/2025', '2025-12-16'])
            await expect(fields.enterDate('start_date', date), date).rejects.toThrow(/is not a date/);
        for (const time of ['9:5', '24:00', '17:60'])
            await expect(fields.enterTime('start_time', time), time).rejects.toThrow(/is not a time/);
    });
});
