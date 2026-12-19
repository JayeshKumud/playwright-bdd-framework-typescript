import AllureReporter from 'allure-playwright';
import type { TestCase, TestResult } from '@playwright/test/reporter';

/** A Playwright test result's attachment. */
type Attachment = TestResult['attachments'][number];

/**
 * allure-playwright, but a failed scenario's trace zip and video are attached as their paths instead of being
 * copied into allure-results: a trace is often 50-150 MB, too big to publish. The files stay in
 * reports/test-results/, and the HTML report still shows them.
 */
export default class AllureResultsReporter extends AllureReporter {
    override async onTestEnd(test: TestCase, result: TestResult): Promise<void> {
        // a copy: the other reporters still get the files
        await super.onTestEnd(test, { ...result, attachments: pathsInsteadOfFiles(result.attachments) });
    }
}

/** The attachments with each trace and video file replaced by a text attachment holding its path. */
export function pathsInsteadOfFiles(attachments: Attachment[]): Attachment[] {
    return attachments.map((attachment) =>
        isTraceOrVideo(attachment)
            ? { name: attachment.name, contentType: 'text/plain', body: Buffer.from(attachment.path!) }
            : attachment,
    );
}

/** Playwright's own trace and video attachments: files, not bodies. */
function isTraceOrVideo(attachment: Attachment): boolean {
    return (
        !!attachment.path &&
        !attachment.body &&
        (attachment.contentType === 'application/zip' || attachment.contentType.startsWith('video/'))
    );
}
