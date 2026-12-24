import { PageComponent } from '../PageComponent';

/** The id of the group around the start time's hour and minute. */
const START_TIME = 'start_time';

/**
 * The data-testid of the "Dynamic start time" switch, on by default: while it is on, the app sets the start time to the
 * current time every minute, over whatever was typed.
 */
const DYNAMIC_START_TIME = 'start-time-toggle-btn';

/** The panel on the right of the editor, a component: `pages.instLogger().editor().rightPanel()`. */
export class TestRightPanel extends PageComponent {
    /**
     * Enters the start time and checks the field shows it. The clock is stopped first, or the app would put the current
     * time back; then the field must settle, because the app sets it once more just after the switch goes off.
     *
     * @param time - 24-hour `HH:mm`
     */
    async enterStartTime(time: string): Promise<this> {
        await this.stopClock();
        const fields = this.shared().dateTimeFields();
        await fields.waitUntilSettled(START_TIME);
        await fields.enterTime(START_TIME, time);
        return this;
    }

    /** Turns "Dynamic start time" off, so the start time keeps what is entered. */
    async stopClock(): Promise<this> {
        await this.shared().switches().turnOff(DYNAMIC_START_TIME);
        return this;
    }
}
