import type { AgGrid } from './AgGrid';

/** How long to wait for each column, in ms. */
export const COLUMN_TIMEOUT = 5_000;

/**
 * A selector from the grid's locator file, or an error saying what the grid cannot do without it.
 *
 * @throws Error naming the missing entry
 */
export function part(grid: AgGrid, name: string, without: string): string {
    const selector = grid.partSelector(name);
    if (selector === undefined) {
        throw new Error(`The grid locator file of ${grid.name()} has no "${name}": ${without}`);
    }
    return selector;
}
