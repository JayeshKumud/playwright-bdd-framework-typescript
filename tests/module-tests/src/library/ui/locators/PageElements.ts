import * as fs from 'fs';
import * as path from 'path';
import { Locator, Page } from '@playwright/test';
import { plainPage } from '../../healing/HealingPage';

/** The locator files' folder. */
export const LOCATORS_DIR = path.resolve(__dirname, '..', '..', '..', 'pages', 'locators');

/** Locator files read so far, once per worker. */
const loaded = new Map<string, LocatorFile>();

/** A locator file entry: a selector, or one with a description. */
export type LocatorDefinition = string | { selector: string; description?: string };

/** A locator file: name to entry. Keys starting with "_" are ignored. */
export type LocatorFile = Record<string, LocatorDefinition>;

/**
 * Elements looked up by name in a grid locator file (src/pages/locators/<name>.json). Upper-case placeholders are
 * replaced by `get()`'s values. They never heal: grids keep working because their selectors are shared by every grid
 * of that kind.
 *
 * @example
 * For an entry "headerCell" with the placeholder HEADER, get('headerCell', { HEADER: 'Header1' })
 * returns the locator of the header cell "Header1".
 */
export class PageElements {
    /** The file, for messages. */
    private readonly fileName: string;
    /** The file's entries. */
    private readonly locators: LocatorFile;
    /** The window (always the plain page). */
    readonly page: Page;

    /**
     * @param page - the window
     * @param locators - the file's name without .json, or the entries (tests)
     * @param options - `name`: the file's name in messages, for given entries
     * @throws Error if there is no such file
     */
    constructor(page: Page, locators: string | LocatorFile, options: { name?: string } = {}) {
        this.page = plainPage(page);
        const name = typeof locators === 'string' ? locators : (options.name ?? 'locator file');
        this.fileName = `locators/${name}.json`;
        this.locators = typeof locators === 'string' ? locatorFile(locators) : locators;
    }

    /** Returns whether the file has an element. */
    has(name: string): boolean {
        return !name.startsWith('_') && this.locators[name] !== undefined;
    }

    /**
     * Returns an element's locator.
     *
     * @param name - its name in the file
     * @param params - placeholder values, like `{ HEADER: 'Header1' }`
     * @throws Error if the file has no such element
     */
    get(name: string, params: Record<string, string> = {}): Locator {
        return this.page.locator(this.selector(name, params));
    }

    /**
     * Returns an element's selector, to build other selectors.
     *
     * @param name - its name in the file
     * @param params - placeholder values
     * @throws Error if the file has no such element
     */
    selector(name: string, params: Record<string, string> = {}): string {
        let selector = this.entry(name).selector;
        for (const [placeholder, value] of Object.entries(params)) {
            selector = selector.split(placeholder).join(value.replace(/'/g, "\\'"));
        }
        return selector;
    }

    /** Returns an element's description, or its name. */
    describe(name: string): string {
        return this.entry(name).description ?? name;
    }

    /** Returns an element's entry, as `{ selector, ... }`. */
    private entry(name: string): { selector: string; description?: string } {
        const definition = this.locators[name];
        if (definition === undefined || name.startsWith('_')) {
            throw new Error(`"${name}" is not in the ${this.fileName}; add it there`);
        }
        return typeof definition === 'string' ? { selector: definition } : definition;
    }
}

/**
 * Reads a locator file, once per worker.
 *
 * @throws Error if it is missing or not valid JSON
 */
function locatorFile(name: string): LocatorFile {
    let file = loaded.get(name);
    if (file) return file;
    const at = path.join(LOCATORS_DIR, `${name}.json`);
    if (!fs.existsSync(at)) {
        const known = fs
            .readdirSync(LOCATORS_DIR)
            .filter((f) => f.endsWith('.json'))
            .map((f) => f.slice(0, -'.json'.length));
        throw new Error(`No locator file "${name}": src/pages/locators/ has ${known.join(', ')}`);
    }
    try {
        file = JSON.parse(fs.readFileSync(at, 'utf8')) as LocatorFile;
    } catch (e) {
        throw new Error(`src/pages/locators/${name}.json is not valid JSON: ${(e as Error).message}`);
    }
    loaded.set(name, file);
    return file;
}
