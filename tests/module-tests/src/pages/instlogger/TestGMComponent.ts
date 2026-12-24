import { errors } from '@playwright/test';
import { PageComponent } from '../PageComponent';

/** How long to wait for the chart to be drawn and have data. */
const CHART_WAIT_MS = 30_000;

/** Checks each step of the chart script and says where it stops; used only in the error message. */
const CHART_CHECK = `(() => {
  const charts = document.getElementsByClassName('VictoryContainer');
  const r = { '1 charts': charts.length };
  if (charts.length < 2) return r;
  const svg = charts[1].getElementsByTagName('svg')[0];
  r['2 svg'] = !!svg;
  if (!svg) return r;
  const key = Object.keys(charts[0]).find((k) => k.startsWith('__reactFiber$'));
  r['3 react keys'] = Object.keys(svg).filter((k) => k.startsWith('__react')).join(' ');
  const fiber = key && svg[key];
  if (!fiber) return r;
  r['4 child'] = !!fiber.child;
  if (!fiber.child) return r;
  const props = fiber.child.memoizedProps;
  r['5 children'] = Array.isArray(props)
    ? props.map((p, i) => i + ': ' + (p?.props ? (p.props.data ? 'data(' + p.props.data.length + ')' : 'no data') : p)).join(', ')
    : 'not a list: ' + (props ? Object.keys(props).join(' ') : props);
  return r;
})()`;

/** The graph of the editor, a component: `pages.instLogger().editor().graph()`. */
export class TestGMComponent extends PageComponent {
    /**
     * Runs a script until the chart is drawn and returns data (up to 30 s), and gives each point's value by its time
     * (HH:mm). The time is a point's first property, the value its second: `{ x: '2026-12-18T10:30:00', y: 1.5 }`.
     *
     * @param script - an expression that gives the points
     * @throws Error with what the page has if the data never appears, or if two points have the same time
     */
    async getGMDataByJavascriptWithTimeFormat(script: string): Promise<Map<string, number>> {
        const points = await this.pointsOf(script);
        const values = new Map<string, number>();
        for (const point of points) {
            const [time, value] = Object.values(point);
            const shown = hourAndMinute(time);
            if (values.has(shown)) throw new Error(`The chart has two points at ${shown}`);
            values.set(shown, Number(value));
        }
        return values;
    }

    /** The points, once the script gives any; null in the page means "not drawn yet, try again". */
    private async pointsOf(script: string): Promise<Record<string, unknown>[]> {
        const waitForData = `(() => {
          try { const data = ${script}; return Array.isArray(data) && data.length > 0 ? data : null; }
          catch { return null; }
        })()`;
        try {
            const data = await this.plainPage.waitForFunction(waitForData, undefined, { timeout: CHART_WAIT_MS });
            return (await data.jsonValue()) as unknown as Record<string, unknown>[];
        } catch (cause) {
            if (!(cause instanceof errors.TimeoutError)) throw cause;
            const found = JSON.stringify(await this.plainPage.evaluate(CHART_CHECK));
            throw new Error(
                `The chart data did not appear within ${CHART_WAIT_MS / 1000} s. What the page has: ${found}`,
                { cause },
            );
        }
    }
}

/** HH:mm of a date, or of a text like 2026-12-18T10:30:00. */
function hourAndMinute(time: unknown): string {
    if (!(time instanceof Date)) return String(time).slice(11, 16);
    return [time.getHours(), time.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
}
