import { expect, Locator, Page } from '@playwright/test';
import { env } from '../../../config/env';
import { Logger } from '../../../core/log';
import { plainLocator } from '../../../library/healing/HealingLocator';
import { plainPage } from '../../../library/healing/HealingPage';

const log = Logger.of(__filename);

/** How often a time's parts are typed at most, when the app moves the focus or redraws while they are typed. */
const TIME_ROUNDS = 3;

/** How long a part may take to show what was typed before it is typed again. */
const SETTLE_MS = 1000;

/** How long a field must show the same value to count as settled, and how often it is read meanwhile. */
const STEADY_MS = 1000;
const POLL_MS = 100;

/** The parts of a date or time field: their data-type, or data-cy. */
export type DateTimePart = 'hour' | 'minute' | 'day' | 'month' | 'year';

/**
 * Date and time fields made of separate parts (React Aria: `data-type="hour"` or `data-cy="hour"`, `"minute"`, `"day"`
 * ...), found by the id of the `role=group` element around the parts, or of any element around that one field when the
 * group's own id is generated (`react-aria...`). A field without a usable id is given as a locator of the element
 * around its parts. Never healed: a similar part, like the minutes, must not replace another.
 *
 * @example
 * await this.shared().dateTimeFields().enterTime('start_time', '17:02');
 * await this.shared().dateTimeFields().enterDate('start_date', '16/12/2025');
 * await this.shared().dateTimeFields().enterTime(this.page.locator('.item-field'), '17:02');
 */
export class DateTimeFields {
    /** The window; its locators never heal. */
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
    }

    /**
     * The element around one field's parts: the group, or an element around only that group.
     *
     * @param field - its id, or a locator of it (a healing one is used as a plain one)
     */
    group(field: string | Locator): Locator {
        if (typeof field !== 'string') return plainLocator(field);
        return this.plainPage.locator(`[id=${JSON.stringify(field)}]`);
    }

    /**
     * One part of a field.
     *
     * @param field - the id of the group around the parts, or a locator of an element around them
     * @param type - the part's data-type, or data-cy
     */
    part(field: string | Locator, type: DateTimePart): Locator {
        return this.group(field).locator(`[data-type="${type}"], [role="spinbutton"][data-cy="${type}"]`);
    }

    /**
     * Waits until the field shows the same value for a second: for a field the app is still setting, for example just
     * after a switch changed how it is filled. Typing before that would mix the typed digits with the app's value.
     *
     * @param field - the id of the group around the parts, or a locator of an element around them
     * @param timeout - the longest wait, in ms (EXPECT_TIMEOUT_MS)
     * @throws Error if the field keeps changing
     *
     * @example
     * await fields.waitUntilSettled('start_time');
     * await fields.enterTime('start_time', '12:48');
     */
    async waitUntilSettled(field: string | Locator, timeout = env.expectTimeoutMs): Promise<void> {
        const group = this.group(field);
        await group.waitFor();
        const deadline = Date.now() + timeout;
        let shown = (await group.innerText()).trim();
        let steadySince = Date.now();
        while (Date.now() - steadySince < STEADY_MS) {
            if (Date.now() > deadline)
                throw new Error(
                    `The field "${field}" kept changing for ${timeout} ms (last showed "${shown}"): ` +
                        'the app is still setting it',
                );
            await this.plainPage.waitForTimeout(POLL_MS);
            const now = (await group.innerText()).trim();
            if (now !== shown) {
                log.info('Field "{}" changed from "{}" to "{}" while settling', String(field), shown, now);
                shown = now;
                steadySince = Date.now();
            }
        }
    }

    /**
     * Enters a time and checks the field shows it. The minutes go first: typing hour 00 next to minutes 00 would make
     * 00:00 for a moment, which some apps take as no time and reset. A part that does not show its digits afterwards
     * is typed again (up to 3 rounds): some apps move the focus back to the minutes as soon as the time is complete,
     * after the hour's first digit, so its second one was lost. A part that still ignores typed digits is then stepped
     * to its number with the arrow keys.
     *
     * @param field - the id of the group around the parts, or a locator of an element around them
     * @param time - 24-hour `HH:mm`, like `17:02`
     * @throws Error if there is no such time, or the field does not show it
     */
    async enterTime(field: string | Locator, time: string): Promise<void> {
        const [hour, minute] = parseTime(time);
        const minutePart = this.part(field, 'minute');
        const hourPart = this.part(field, 'hour');
        await type(minutePart, minute);
        await type(hourPart, hour);
        for (let round = 2; round <= TIME_ROUNDS; round++) {
            const minuteShown = await shows(minutePart, minute);
            const hourShown = await shows(hourPart, hour);
            if (minuteShown && hourShown) break;
            if (!minuteShown) await type(minutePart, minute);
            if (!hourShown) await type(hourPart, hour);
        }
        if (!(await shows(minutePart, minute))) await arrowTo(minutePart, Number(minute), 60);
        if (!(await shows(hourPart, hour))) await arrowTo(hourPart, Number(hour), 24);
        await verifyShows(minutePart, minute);
        await verifyShows(hourPart, hour);
    }

    /**
     * Enters a date and checks the field shows it, whatever order its parts are in. The day goes last: the month and
     * year decide how many days there are.
     *
     * @param field - the id of the group around the parts, or a locator of an element around them
     * @param date - `dd/MM/yyyy`, like `16/12/2025`
     * @throws Error if there is no such date, or the field does not show it
     */
    async enterDate(field: string | Locator, date: string): Promise<void> {
        const [day, month, year] = parseDate(date);
        await typePart(this.part(field, 'year'), year);
        await typePart(this.part(field, 'month'), month);
        await typePart(this.part(field, 'day'), day);
        await verifyShows(this.part(field, 'month'), month); // still, after the day
        await verifyShows(this.part(field, 'year'), year);
    }
}

/** Clicks one part, types all its digits, which replace its value, and checks it shows them. */
async function typePart(part: Locator, digits: string): Promise<void> {
    await type(part, digits);
    await verifyShows(part, digits);
}

/**
 * Clicks one part and types all its digits, which replace its value; no check. No fill() (it is no input). It pauses
 * between keys (KEY_DELAY_MS): the app redraws the field after every key, and a key typed before it has finished is
 * lost (13 became 01).
 */
async function type(part: Locator, digits: string): Promise<void> {
    await part.click();
    await part.pressSequentially(digits, { delay: env.keyDelayMs });
}

/**
 * Steps a part to the number with ArrowUp or ArrowDown, the shorter way, wrapping around like React Aria (59, 00, 01):
 * for a part that ignores typed digits. An empty part gets its first value from one ArrowUp.
 */
async function arrowTo(part: Locator, number: number, range: number): Promise<void> {
    let shown = await valueOf(part);
    log.info('Time part {} shows {} after typing {}: using the arrow keys', String(part), shown ?? 'nothing', number);
    if (shown === undefined) {
        await pressAndPause(part, 'ArrowUp');
        shown = await valueOf(part);
        if (shown === undefined) return; // the check after reports what it shows
    }
    const up = (((number - shown) % range) + range) % range;
    const down = range - up;
    const key = up <= down ? 'ArrowUp' : 'ArrowDown';
    for (let step = 0; step < Math.min(up, down); step++) await pressAndPause(part, key);
}

/** Presses a key on a part, which focuses it first, then pauses as between typed digits. */
async function pressAndPause(part: Locator, key: string): Promise<void> {
    await part.press(key);
    await part.page().waitForTimeout(env.keyDelayMs);
}

/** The number a part shows: its aria-valuenow, else the digits of its text; undefined while it is empty. */
async function valueOf(part: Locator): Promise<number | undefined> {
    const now = await part.getAttribute('aria-valuenow');
    const digits = (now?.trim() ? now : await part.innerText()).replace(/\D/g, '');
    return digits ? Number(digits) : undefined;
}

/** Whether a part shows the number within a second, without failing. */
async function shows(part: Locator, digits: string): Promise<boolean> {
    return expect(part)
        .toHaveText(showing(digits), { timeout: SETTLE_MS })
        .then(() => true)
        .catch(() => false);
}

/** Waits until a part shows the number, with or without leading zeros. */
async function verifyShows(part: Locator, digits: string): Promise<void> {
    await expect(part).toHaveText(showing(digits));
}

/** The number, with or without leading zeros and text around it. */
function showing(digits: string): RegExp {
    return new RegExp(`^\\D*0*${Number(digits)}\\D*$`);
}

/** The hour and minute of `HH:mm`. */
function parseTime(time: string): [string, string] {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
    if (!match) throw new Error(`"${time}" is not a time: use 24-hour HH:mm, like 17:02`);
    return [match[1], match[2]];
}

/** The day, month and year of `dd/MM/yyyy`. */
function parseDate(date: string): [string, string, string] {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
    if (match) {
        const [, day, month, year] = match;
        // a day that does not exist, like 31/02, rolls over to another date
        const iso = `${year}-${month}-${day}`;
        const parsed = new Date(`${iso}T00:00:00Z`);
        if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso)) return [day, month, year];
    }
    throw new Error(`"${date}" is not a date: use dd/MM/yyyy, like 16/12/2025`);
}
