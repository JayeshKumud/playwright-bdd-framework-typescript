import { expect, test } from '@playwright/test';
import { HomePage } from './fe-module/HomePage';
import { LoginPage } from './fe-module/LoginPage';
import { PricePage } from './fe-module/PricePage';
import { PageComponent } from './PageComponent';
import { isWindowPage } from './PageComponentFactory';
import { Pages } from './Pages';
import { UiState, WindowNavigator } from './window/WindowNavigator';

/** Window pages come from Pages; a component gets the window of the page or component that creates it. */
class TimeRange extends PageComponent {}

class Graph extends PageComponent {
    timeRange(): TimeRange {
        return this.component(TimeRange);
    }
}

const HOME = `<title>Home</title>
  <button id="report" onclick="const w = window.open('about:blank', 'report');
    w.document.write('<title>Report</title><p>Report</p>'); w.document.close();">Report</button>`;

test.describe('Components', () => {
    test.beforeEach(({ page }) => page.setContent(HOME));

    test('use the window of the page that creates them, however deep', async ({ page }) => {
        const pages = new Pages(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        const report = await windows.open(() => page.locator('#report').click(), 'Report');

        const graph = windows.current().component(Graph);
        expect(graph.window()).toBe(report);
        expect(graph.timeRange().window()).toBe(report);
        expect(pages.home().component(Graph).window(), 'the same class on another window').toBe(page);
    });

    test('onCurrentWindow uses the window the scenario is on', async ({ page }) => {
        const pages = new Pages(page);
        expect(pages.onCurrentWindow(Graph).window(), 'without a navigator').toBe(page);
        const windows = new WindowNavigator(page, pages, new UiState());
        const report = await windows.open(() => page.locator('#report').click(), 'Report');
        expect(pages.onCurrentWindow(Graph).window()).toBe(report);
        await windows.switchTo('Home');
        expect(pages.onCurrentWindow(Graph).window()).toBe(page);
    });

    test('Pages keeps window pages and refuses components', async ({ page }) => {
        const pages = new Pages(page);
        expect(pages.get(HomePage)).toBe(pages.home());
        expect(pages.get(LoginPage)).toBe(pages.login());
        for (const page of [pages.klm(), pages.gsn(), pages.module01(), pages.module02(), pages.customers()])
            expect(page).toBeInstanceOf(PageComponent);
        expect(isWindowPage(PricePage), 'a page of the Window enum').toBe(true);
        expect(isWindowPage(Graph)).toBe(false);
        for (const hint of ['component(Graph)', 'pages.onCurrentWindow(Graph)', 'FIRST_WINDOW_PAGES'])
            expect(() => pages.get(Graph)).toThrow(hint);
    });
});
