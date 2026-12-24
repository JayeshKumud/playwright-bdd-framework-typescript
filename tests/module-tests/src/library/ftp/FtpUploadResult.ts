/** One file sent, or not. */
export interface FileUpload {
    remoteName: string;
    /** Which set sent it, from 1. */
    set: number;
    bytes: number;
    millis: number;
    /** Why it was not sent; undefined if it was. */
    error?: string;
}

const LISTED_FAILURES = 10;
const LISTED_SLOWEST = 5;
const MEGABYTE = 1024 * 1024;

/**
 * What {@link FtpUploader} did: every file and the totals of the run. Times start once every set has connected, so
 * connecting is not part of them.
 */
export class FtpUploadResult {
    constructor(
        readonly target: string,
        readonly sets: number,
        readonly elapsedMs: number,
        readonly uploads: readonly FileUpload[],
    ) {}

    succeeded(): FileUpload[] {
        return this.uploads.filter((upload) => upload.error === undefined);
    }

    failed(): FileUpload[] {
        return this.uploads.filter((upload) => upload.error !== undefined);
    }

    allSucceeded(): boolean {
        return this.failed().length === 0;
    }

    /** Bytes of the files sent. */
    bytesSent(): number {
        return this.succeeded().reduce((sum, upload) => sum + upload.bytes, 0);
    }

    /** Files sent per second, over the whole run. */
    filesPerSecond(): number {
        return this.elapsedMs === 0 ? 0 : (this.succeeded().length * 1000) / this.elapsedMs;
    }

    /** Megabytes (1024 x 1024 bytes) sent per second, over the whole run. */
    megabytesPerSecond(): number {
        return this.elapsedMs === 0 ? 0 : ((this.bytesSent() / MEGABYTE) * 1000) / this.elapsedMs;
    }

    /**
     * The time that this percent of the sent files took at most (nearest rank); 0 if no file was sent.
     *
     * @param percent - above 0, up to 100
     */
    percentileMs(percent: number): number {
        if (!(percent > 0 && percent <= 100)) throw new Error('percent must be above 0 and up to 100');
        const times = this.succeeded()
            .map((upload) => upload.millis)
            .sort((a, b) => a - b);
        return times.length === 0 ? 0 : times[Math.ceil((percent / 100) * times.length) - 1];
    }

    /** The run in a few lines: totals, throughput, time per file, the slowest files and the first failures. */
    summary(): string {
        const sent = this.succeeded();
        const failed = this.failed();
        const ms = (percent: number) => `${Math.round(this.percentileMs(percent))} ms`;
        const lines = [
            `FTP upload to ${this.target}: ${sent.length} of ${this.uploads.length} files sent, ${failed.length} failed, ` +
                `in ${(this.elapsedMs / 1000).toFixed(1)} s with ${this.sets} parallel sets`,
            `  ${(this.bytesSent() / MEGABYTE).toFixed(2)} MB, ${this.filesPerSecond().toFixed(1)} files/s, ` +
                `${this.megabytesPerSecond().toFixed(2)} MB/s`,
            `  time per file: p50 ${ms(50)}, p90 ${ms(90)}, p95 ${ms(95)}, max ${ms(100)}`,
        ];
        if (sent.length) {
            const slowest = [...sent].sort((a, b) => b.millis - a.millis).slice(0, LISTED_SLOWEST);
            lines.push(`  slowest: ${slowest.map((u) => `${u.remoteName} (${Math.round(u.millis)} ms)`).join(', ')}`);
        }
        if (failed.length) {
            const more = failed.length > LISTED_FAILURES ? ` (first ${LISTED_FAILURES} of ${failed.length})` : '';
            lines.push(`  failed${more}:`);
            for (const u of failed.slice(0, LISTED_FAILURES))
                lines.push(`    ${u.remoteName} (set ${u.set}): ${u.error}`);
        }
        return lines.join('\n');
    }

    /** @throws Error with the {@link summary} if any file was not sent */
    assertAllSucceeded(): this {
        if (!this.allSucceeded()) throw new Error(this.summary());
        return this;
    }
}
