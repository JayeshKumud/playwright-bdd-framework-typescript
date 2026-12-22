/**
 * The options of a button's right-click list, by the text they show.
 *
 * @example
 * await shared().buttons().rightClickAndSelect('Value A', ContextMenuOption.EDIT);
 */
export enum ContextMenuOption {
    EDIT = 'Edit',
    DELETE = 'Delete',
    VIEW = 'View',
    COPY = 'Copy',
}
