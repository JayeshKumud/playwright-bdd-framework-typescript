import { expect, Page, test } from '@playwright/test';
import { env } from '../../../config/env';
import { healingPage } from '../../../library/healing/HealingPage';
import { SharedComponents } from './SharedComponents';

/** Fields that take typed digits like the app's: "1" shows 01, then "7" shows 17 and the next part gets the focus. */
const PAGE = `
  <div id="start_time" role="group"></div>
  <div id="end_time" role="group"></div>
  <div id="twelve_hour" role="group"></div>
  <div id="midnight_reset" role="group"></div>
  <div id="focus_back" role="group"></div>
  <div id="digits_ignored" role="group"></div>
  <div id="late_set" role="group"></div>
  <div id="slow_app" role="group"></div>
  <div id="start_date" role="group"></div>
  <div id="start-time-input"><div>Start time</div><div id="react-aria1-:r0:" role="group"></div></div>
  <div class="start-time-field"><div data-slot="control"><div id="react-aria2-:r4p:" role="group"></div></div></div>
  <script>
    // parts: [type, highest value, value shown at first]
    // digits false: the parts ignore typed digits and change only with the arrow keys
    function field(id, parts, digits = true) {
      const group = document.getElementById(id);
      for (const [type, max, value] of parts) {
        const part = document.createElement('span');
        part.tabIndex = 0;
        part.dataset.type = type;
        part.textContent = value;
        const length = String(max).length;
        const highest = () => {
          if (type !== 'day') return max;
          const of = t => Number(group.querySelector('[data-type=' + t + '], [data-cy=' + t + ']').textContent);
          return new Date(of('year'), of('month'), 0).getDate();
        };
        let typed = '';
        part.addEventListener('focus', () => (typed = ''));
        part.addEventListener('keydown', e => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { // wraps around, like React Aria
            const shown = Number(part.textContent);
            const next = Number.isNaN(shown) ? 0 : (shown + (e.key === 'ArrowUp' ? 1 : max)) % (max + 1);
            part.textContent = String(next).padStart(length, '0');
            typed = '';
            return;
          }
          if (!digits || !/^[0-9]$/.test(e.key)) return;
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
    // the other kind: a date and time in one field, a generated group id, and data-cy instead of data-type
    field('react-aria1-:r0:', [['hour', 23, '11'], ['minute', 59, '28'], ['day', 31, '28'], ['month', 12, '12'],
      ['year', 9999, '2026']]);
    for (const part of document.getElementById('react-aria1-:r0:').children) {
      part.dataset.cy = part.dataset.type;
      part.removeAttribute('data-type');
      part.setAttribute('role', 'spinbutton');
    }
    field('react-aria2-:r4p:', [['hour', 23, '08'], ['minute', 59, '18'], ['day', 31, '29'], ['month', 12, '12'],
      ['year', 9999, '2026']]);
    // like an app that takes 00:00 as no time: a moment after the field shows 00:00, it draws it again as 00:00,
    // so minutes typed in between are lost
    field('midnight_reset', [['hour', 23, '09'], ['minute', 59, '00']]);
    // like an app that moves the focus back to the minutes whenever the time changes, so a digit typed after the
    // hour's first one goes to the minutes
    field('focus_back', [['hour', 23, '--'], ['minute', 59, '--']]);
    field('digits_ignored', [['hour', 23, '--'], ['minute', 59, '48']], false);
    field('late_set', [['hour', 23, '09'], ['minute', 59, '17']]);
    // like an app that redraws the field after every key: a key less than 100 ms after the last one is lost
    field('slow_app', [['hour', 23, '09'], ['minute', 59, '17']]);
    let lastKey = 0;
    document.getElementById('slow_app').addEventListener('keydown', e => {
      if (performance.now() - lastKey < 100) {
        e.stopImmediatePropagation();
        e.preventDefault();
        return;
      }
      lastKey = performance.now();
    }, true);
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

    test('uses the arrow keys when the parts ignore typed digits', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterTime('digits_ignored', '17:02'); // the hour starts empty, the minutes at 48
        await expect(fields.group('digits_ignored')).toHaveText('17 02');
    });

    test('waits until the app has set the field before typing', async ({ page }) => {
        await page.evaluate(() => {
            // like an app that sets the field twice, a little after a switch changed
            const [hour, minute] = document.querySelectorAll('#late_set [data-type]');
            setTimeout(() => {
                hour.textContent = '01';
                minute.textContent = '17';
            }, 300);
            setTimeout(() => (minute.textContent = '18'), 700);
        });
        const fields = fieldsOf(page);
        await fields.waitUntilSettled('late_set');
        await expect(fields.group('late_set')).toHaveText('01 18', { timeout: 1 }); // it waited for both
        await fields.enterTime('late_set', '12:48');
        await expect(fields.group('late_set')).toHaveText('12 48');
    });

    test('fails when the field keeps changing', async ({ page }) => {
        await page.evaluate(() => {
            const minute = document.querySelector('#late_set [data-type=minute]')!;
            let n = 0;
            setInterval(() => (minute.textContent = String(n++ % 60).padStart(2, '0')), 200);
        });
        await expect(fieldsOf(page).waitUntilSettled('late_set', 1_500)).rejects.toThrow(/kept changing/);
    });

    test('pauses between keys for a field that loses fast keys', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterTime('slow_app', '13:06');
        await expect(fields.group('slow_app')).toHaveText('13 06');
    });

    test('loses keys without the pause', async ({ page }) => {
        const settings = env as { keyDelayMs: number };
        const before = settings.keyDelayMs;
        settings.keyDelayMs = 0;
        try {
            await expect(fieldsOf(page).enterTime('slow_app', '13:06')).rejects.toThrow();
        } finally {
            settings.keyDelayMs = before;
        }
    });

    test('enters the date, whatever order the field shows', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.enterDate('start_date', '16/12/2025');
        await expect(fields.group('start_date')).toHaveText('12 16 2025');
    });

    test('enters time and date in one field, by the id of an element around its group', async ({ page }) => {
        const fields = fieldsOf(page);
        await fields.waitUntilSettled('start-time-input');
        await fields.enterTime('start-time-input', '17:02');
        await fields.enterDate('start-time-input', '05/01/2027');
        await expect(fields.group('react-aria1-:r0:')).toHaveText('17 02 05 01 2027');
    });

    test('enters time and date in a field given as a locator', async ({ page }) => {
        const fields = fieldsOf(page);
        const field = page.locator('.start-time-field');
        await fields.waitUntilSettled(field);
        await fields.enterTime(field, '17:02');
        await fields.enterDate(field, '05/01/2027');
        await expect(fields.group('react-aria2-:r4p:')).toHaveText('17 02 05 01 2027');
        await expect(fields.group('react-aria1-:r0:')).toHaveText('11 28 28 12 2026');
    });

    test("takes a page object's healing locator too", async ({ page }) => {
        const fields = fieldsOf(page);
        const field = healingPage(page, 'TestPage').locator('.start-time-field');
        expect(fields.group(field)).not.toBe(field); // the plain one inside
        await fields.enterTime(field, '17:02');
        await expect(fields.group('react-aria2-:r4p:')).toHaveText('17 02 29 12 2026');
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
