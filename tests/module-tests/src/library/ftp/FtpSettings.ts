import * as path from 'path';
import { env } from '../../config/env';

/** Relative folders start here: tests/module-tests. */
const ROOT = path.resolve(__dirname, '..', '..', '..');

/** Where and how {@link FtpUploader} sends files. */
export interface FtpSettings {
    host: string;
    port: number;
    username: string;
    password: string;
    /** The server folder the files go to; missing parts are created. */
    remoteDir: string;
    /** The folder whose files are sent, relative to tests/module-tests. */
    localDir: string;
    /** The number of file sets, each sent over its own connection at the same time. */
    sets: number;
    /** How many times every file is sent, each copy under its own name. */
    repeat: number;
    /** FTPS (FTP over TLS, explicit). */
    secure: boolean;
    /** Connect, reply and data timeout. */
    timeoutMs: number;
}

/**
 * The FTP_* settings of env/*.env and the environment.
 *
 * @param changes - values to use instead
 * @throws Error naming the setting that is missing or wrong
 *
 * @example
 * const settings = ftpSettings({ localDir: 'testdata/items', sets: 16 });
 */
export function ftpSettings(changes: Partial<FtpSettings> = {}): FtpSettings {
    const settings: FtpSettings = { ...env.ftp, ...changes };
    for (const [key, value] of [
        ['FTP_HOST', settings.host],
        ['FTP_USERNAME', settings.username],
        ['FTP_LOCAL_DIR', settings.localDir],
    ])
        if (!value.trim()) throw new Error(`${key} is empty: set it in env/local.env or as an environment variable`);
    atLeastOne('FTP_PORT', settings.port);
    atLeastOne('FTP_SETS', settings.sets);
    atLeastOne('FTP_REPEAT', settings.repeat);
    atLeastOne('FTP_TIMEOUT_MS', settings.timeoutMs);
    return {
        ...settings,
        remoteDir: settings.remoteDir.trim() || '/',
        localDir: path.resolve(ROOT, settings.localDir),
    };
}

/** "ftp://host:21/remote/dir", for messages; without the user and password. */
export function ftpTarget(settings: FtpSettings): string {
    const folder = settings.remoteDir.replace(/^\/*/, '/');
    return `${settings.secure ? 'ftps' : 'ftp'}://${settings.host}:${settings.port}${folder}`;
}

function atLeastOne(key: string, value: number): void {
    if (!Number.isInteger(value) || value < 1) throw new Error(`${key} must be a whole number above 0, not ${value}`);
}
