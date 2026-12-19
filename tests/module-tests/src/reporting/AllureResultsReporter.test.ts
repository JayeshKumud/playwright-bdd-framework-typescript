import { expect, test } from '@playwright/test';
import { pathsInsteadOfFiles } from './AllureResultsReporter';

/** Allure gets the paths of a failed scenario's trace and video, and every other attachment as it was. */
test.describe('pathsInsteadOfFiles', () => {
    test('replaces the trace and video files by their paths', () => {
        const attachments = pathsInsteadOfFiles([
            { name: 'trace', contentType: 'application/zip', path: '/run/test-results/a/trace.zip' },
            { name: 'video', contentType: 'video/webm', path: '/run/test-results/a/video.webm' },
        ]);
        expect(attachments.map((a) => [a.name, a.contentType, a.body?.toString(), a.path])).toEqual([
            ['trace', 'text/plain', '/run/test-results/a/trace.zip', undefined],
            ['video', 'text/plain', '/run/test-results/a/video.webm', undefined],
        ]);
    });

    test('keeps screenshots, logs and other attachments unchanged', () => {
        const screenshot = { name: 'step', contentType: 'image/png', body: Buffer.from('png') };
        const log = { name: 'log', contentType: 'text/plain', body: Buffer.from('lines') };
        const zipBody = { name: 'export', contentType: 'application/zip', body: Buffer.from('zip') };
        expect(pathsInsteadOfFiles([screenshot, log, zipBody])).toEqual([screenshot, log, zipBody]);
    });
});
