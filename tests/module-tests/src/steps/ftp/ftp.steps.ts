import { env } from '../../config/env';
import { Keys } from '../../core/keys';
import { ScenarioState } from '../../core/ScenarioState';
import { Before, Then, When } from '../../core/test';
import { FtpSettings, ftpSettings } from '../../library/ftp/FtpSettings';
import { FtpUploader } from '../../library/ftp/FtpUploader';

// FTP load test steps: send a folder's files in parallel sets, then check them (docs/ftp.md).
//
//   When I upload the FTP load test files
//   When I upload all files from "testdata/ftp-load" to FTP in 8 parallel sets
//   Then all FTP uploads succeeded

Before({ tags: '@ftp' }, async ({ $test }) => {
    $test.skip(!env.ftpEnabled, '@ftp needs an FTP server: set FTP_ENABLED=true, FTP_HOST, FTP_USERNAME, FTP_PASSWORD');
});

type Attach = { setTimeout(ms: number): void; attach(name: string, options: object): Promise<void> };

/** Sends the files and attaches the summary. A load may take long, so the scenario has no time limit of its own. */
async function upload(data: ScenarioState, testInfo: Attach, changes: Partial<FtpSettings> = {}): Promise<void> {
    testInfo.setTimeout(0);
    const result = await new FtpUploader(ftpSettings(changes)).uploadAll();
    data.put(Keys.FTP_UPLOAD, result);
    await testInfo.attach('FTP upload', { body: result.summary(), contentType: 'text/plain' });
}

When('I upload the FTP load test files', async ({ data, $testInfo }) => {
    await upload(data, $testInfo);
});

When(
    'I upload all files from {string} to FTP in {int} parallel sets',
    async ({ data, $testInfo }, localDir: string, sets: number) => {
        await upload(data, $testInfo, { localDir, sets });
    },
);

Then('all FTP uploads succeeded', async ({ data }) => {
    data.get(Keys.FTP_UPLOAD).assertAllSucceeded();
});
