import { expect, Locator, Page } from '@playwright/test';
import { plainPage } from '../../../library/healing/HealingPage';

/** How often a time's parts are typed at most, when the app moves the focus or redraws while they are typed. */
const TIME_ROUNDS = 3;

/** How long a part may take to show what was typed before it is typed again. */
const SETTLE_MS = 1000;

/** The parts of a date or time field: their data-type. */
export type DateTimePart = 'hour' | 'minute' | 'day' | 'month' | 'year';

/**
 * Date and time fields made of separate parts (React Aria: `data-type="hour"`, `"minute"`, `"day"` ...), found by the
 * id of the `role=group` element around the parts. Never healed: a similar part, like the minutes, must not replace
 * another.
 *
 * @example
 * await this.shared().dateTimeFields().enterTime('start_time', '17:02');
 * await this.shared().dateTimeFields().enterDate('start_date', '16/12/2025');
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
     * The element around one field's parts.
     *
     * @param groupId - its id
     */
    group(groupId: string): Locator {
        return this.plainPage.locator(`[id=${JSON.stringify(groupId)}]`);
    }

    /**
     * One part of a field.
     *
     * @param groupId - the id of the group around the parts
     * @param type - the part's data-type
     */
    part(groupId: string, type: DateTimePart): Locator {
        return this.group(groupId).locator(`[data-type="${type}"]`);
    }

    /**
     * Enters a time and checks the field shows it. The minutes go first: typing hour 00 next to minutes 00 would make
     * 00:00 for a moment, which some apps take as no time and reset. A part that does not show its digits afterwards
     * is typed again (up to 3 rounds): some apps move the focus back to the minutes as soon as the time is complete,
     * after the hour's first digit, so its second one was lost.
     *
     * @param groupId - the id of the group around the parts
     * @param time - 24-hour `HH:mm`, like `17:02`
     * @throws Error if there is no such time, or the field does not show it
     */
    async enterTime(groupId: string, time: string): Promise<void> {
        const [hour, minute] = parseTime(time);
        const minutePart = this.part(groupId, 'minute');
        const hourPart = this.part(groupId, 'hour');
        await type(minutePart, minute);
        await type(hourPart, hour);
        for (let round = 2; round <= TIME_ROUNDS; round++) {
            const minuteShown = await shows(minutePart, minute);
            const hourShown = await shows(hourPart, hour);
            if (minuteShown && hourShown) break;
            if (!minuteShown) await type(minutePart, minute);
            if (!hourShown) await type(hourPart, hour);
        }
        await verifyShows(minutePart, minute);
        await verifyShows(hourPart, hour);
    }

    /**
     * Enters a date and checks the field shows it, whatever order its parts are in. The day goes last: the month and
     * year decide how many days there are.
     *
     * @param groupId - the id of the group around the parts
     * @param date - `dd/MM/yyyy`, like `16/12/2025`
     * @throws Error if there is no such date, or the field does not show it
     */
    async enterDate(groupId: string, date: string): Promise<void> {
        const [day, month, year] = parseDate(date);
        await typePart(this.part(groupId, 'year'), year);
        await typePart(this.part(groupId, 'month'), month);
        await typePart(this.part(groupId, 'day'), day);
        await verifyShows(this.part(groupId, 'month'), month); // still, after the day
        await verifyShows(this.part(groupId, 'year'), year);
    }
}

/**
 * Clicks one part and types all its digits, which replace its value. No fill() (it is no input) and no delay between
 * the digits (the field then lost the second one).
 */
async function typePart(part: Locator, digits: string): Promise<void> {
    await part.click();
    await part.pressSequentially(digits);
    await verifyShows(part, digits);
}

/** Clicks one part and types all its digits, which replace its value; no check. */
async function type(part: Locator, digits: string): Promise<void> {
    await part.click();
    await part.pressSequentially(digits);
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
