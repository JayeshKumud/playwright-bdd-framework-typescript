import { Client, FTPError } from 'basic-ftp';
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '../../core/log';
import { FtpSettings, ftpSettings, ftpTarget } from './FtpSettings';
import { FileUpload, FtpUploadResult } from './FtpUploadResult';

const log = Logger.of(__filename);

type Job = { file: string; remoteName: string };

/** A set's connection, or why it has none. */
type Connection = { client: Client } | { error: string };

const LOGIN_REFUSED = 530;

/**
 * Sends every file of a folder to an FTP (or FTPS) folder, for load tests: the files are split into sets, each sent
 * over its own connection, all at the same time. The sets connect first and then start together.
 *
 * A file that fails is recorded and the others go on. A connection that drops is opened again; a set that cannot log in
 * does not try again for each file, so a wrong password cannot lock the account.
 *
 * @example
 * const result = await new FtpUploader().uploadAll();
 * result.assertAllSucceeded();
 */
export class FtpUploader {
    /** @param settings - the FTP_* settings by default */
    constructor(private readonly settings: FtpSettings = ftpSettings()) {}

    /** Sends every file of the local folder: see {@link localFiles}. */
    async uploadAll(): Promise<FtpUploadResult> {
        return this.upload(this.localFiles());
    }

    /**
     * The files of the local folder, by name: not those in its subfolders, nor hidden ones (.gitkeep).
     *
     * @throws Error if the folder is missing or has none
     */
    localFiles(): string[] {
        const folder = this.settings.localDir;
        if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory())
            throw new Error(`FTP_LOCAL_DIR ${folder} is not a folder`);
        const files = fs
            .readdirSync(folder, { withFileTypes: true })
            .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
            .map((entry) => path.join(folder, entry.name))
            .sort();
        if (files.length === 0) throw new Error(`FTP_LOCAL_DIR ${folder} has no files to send`);
        return files;
    }

    /** Sends these files, each `repeat` times, in parallel sets. */
    async upload(files: string[]): Promise<FtpUploadResult> {
        const target = ftpTarget(this.settings);
        const sets = this.setsOf(this.jobsOf(files));
        log.info('Sending {} files to {} in {} parallel sets', sets.flat().length, target, sets.length);
        const connections = await Promise.all(sets.map((_, i) => this.connect(i + 1)));
        const start = performance.now();
        const uploads = await Promise.all(sets.map((jobs, i) => this.sendSet(i + 1, jobs, connections[i])));
        const result = new FtpUploadResult(target, sets.length, performance.now() - start, uploads.flat());
        log.info('{}', result.summary());
        return result;
    }

    /** Every file once per repeat; with repeat above 1 each copy gets its own name: file_r2.xml. */
    private jobsOf(files: string[]): Job[] {
        const rounds = Array.from({ length: this.settings.repeat }, (_, i) =>
            this.settings.repeat === 1 ? '' : `_r${i + 1}`,
        );
        return rounds.flatMap((suffix) =>
            files.map((file) => {
                const { name, ext } = path.parse(file);
                return { file, remoteName: `${name}${suffix}${ext}` };
            }),
        );
    }

    /** The jobs dealt out in turn, so every set gets nearly as many; never more sets than jobs. */
    private setsOf(jobs: Job[]): Job[][] {
        const count = Math.min(this.settings.sets, jobs.length);
        return Array.from({ length: count }, (_, set) => jobs.filter((_job, i) => i % count === set));
    }

    /** Sends a set's files one after the other over its connection. */
    private async sendSet(set: number, jobs: Job[], first: Connection): Promise<FileUpload[]> {
        let connection = first;
        const uploads: FileUpload[] = [];
        for (const job of jobs) {
            if ('client' in connection && connection.client.closed) {
                log.info('Set {} lost its connection: connecting again', set);
                connection = await this.connect(set);
            }
            uploads.push(
                'client' in connection
                    ? await send(connection.client, set, job)
                    : { remoteName: job.remoteName, set, bytes: 0, millis: 0, error: connection.error },
            );
        }
        if ('client' in connection) connection.client.close();
        return uploads;
    }

    /** A logged-in connection in the remote folder, created if missing. */
    private async connect(set: number): Promise<Connection> {
        const { host, port, username, password, secure, remoteDir, timeoutMs } = this.settings;
        const client = new Client(timeoutMs);
        try {
            await client.access({ host, port, user: username, password, secure });
            await client.cd(remoteDir).catch((e) => {
                if (!(e instanceof FTPError)) throw e;
                return client.ensureDir(remoteDir);
            });
            return { client };
        } catch (e) {
            client.close();
            const refused = e instanceof FTPError && e.code === LOGIN_REFUSED;
            const error = `cannot connect: ${refused ? `login refused for user ${username}: ` : ''}${messageOf(e)}`;
            log.warn('Set {} {}', set, error);
            return { error };
        }
    }
}

/** Sends one file; a failure is returned, never thrown. */
async function send(client: Client, set: number, { file, remoteName }: Job): Promise<FileUpload> {
    const start = performance.now();
    try {
        await client.uploadFrom(file, remoteName);
        const millis = performance.now() - start;
        log.debug('Set {} sent {} in {} ms', set, remoteName, Math.round(millis));
        return { remoteName, set, bytes: fs.statSync(file).size, millis };
    } catch (e) {
        const refused = e instanceof FTPError;
        if (!refused) client.close(); // the connection's state is unknown: the next file opens a new one
        const error = `${refused ? 'the server refused it: ' : ''}${messageOf(e)}`;
        log.warn('Set {} could not send {}: {}', set, remoteName, error);
        return { remoteName, set, bytes: 0, millis: performance.now() - start, error };
    }
}

function messageOf(e: unknown): string {
    return e instanceof Error ? e.message || e.name : String(e);
}
