import { PageComponent } from '../PageComponent';
import { TestGMComponent } from './TestGMComponent';
import { TestRightPanel } from './TestRightPanel';

/** The data of the second chart's line, read from the chart's React props. */
const LINE_CHART_SCRIPT =
    `document.getElementsByClassName('VictoryContainer')[1].getElementsByTagName('svg')[0]` +
    `[Object.keys(document.getElementsByClassName('VictoryContainer')[0]).find((k) => k.startsWith('__reactFiber$'))]` +
    `.child.memoizedProps[3].props.data`;

/** The editor of the Inst Logger window, a component with two components of its own: `pages.instLogger().editor()`. */
export class TestEditor extends PageComponent {
    graph(): TestGMComponent {
        return this.component(TestGMComponent);
    }

    /** The panel on the right of the editor. */
    rightPanel(): TestRightPanel {
        return this.component(TestRightPanel);
    }

    /** The value of each point of the line chart, by its time (HH:mm). */
    async lineChartData(): Promise<Map<string, number>> {
        return this.graph().getGMDataByJavascriptWithTimeFormat(LINE_CHART_SCRIPT);
    }
}
