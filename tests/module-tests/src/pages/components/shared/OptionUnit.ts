/**
 * The options of the list a right click on a unit's button opens, by the text they show.
 *
 * @example
 * await shared().dropdowns().selectUnit('Value A', OptionUnit.EDIT);
 */
export enum OptionUnit {
    EDIT = 'Edit',
    DELETE = 'Delete',
    VIEW = 'View',
    COPY = 'Copy',
}
