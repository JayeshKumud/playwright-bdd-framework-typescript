import { PageComponent } from './PageComponent';

/**
 * The page object of a window without one of its own. It has what every page has.
 *
 * @example
 * await windows.current().agGrid().waitUntilLoaded();
 */
export class GenericPage extends PageComponent {}
