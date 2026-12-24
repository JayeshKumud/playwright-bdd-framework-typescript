import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as net from 'net';
import * as path from 'path';
import { FtpSettings, ftpSettings, ftpTarget } from './FtpSettings';
import { FtpUploader } from './FtpUploader';
import { FtpUploadResult } from './FtpUploadResult';

const USER = 'loadtest';
const PASSWORD = 'secret';

/**
 * A small FTP server on a free local port that stores files in `home`. It refuses files named "refused...", and drops
 * the connection the first time a file named "drop..." is sent.
 */
class FtpTestServer {
    logins = 0;
    private dropped = false;
    private readonly sockets = new Set<net.Socket>();
    private readonly server = net.createServer((socket) => this.serve(socket));

    constructor(private readonly home: string) {}

    async start(): Promise<number> {
        await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
        return (this.server.address() as net.AddressInfo).port;
    }

    stop(): void {
        for (const socket of this.sockets) socket.destroy();
        this.server.close();
    }

    private serve(socket: net.Socket): void {
        this.sockets.add(socket);
        socket.on('error', () => undefined).on('close', () => this.sockets.delete(socket));
        const reply = (text: string) => socket.write(`${text}\r\n`);
        let cwd = '/';
        let data: Promise<net.Socket> | undefined;
        const local = (name: string) => path.join(this.home, path.posix.resolve(cwd, name));

        const handle = async (command: string, argument: string) => {
            switch (command) {
                case 'USER':
                    return reply('331 Password required');
                case 'PASS':
                    this.logins++;
                    return reply(argument === PASSWORD ? '230 Logged in' : '530 Login incorrect');
                case 'PWD':
                    return reply(`257 "${cwd}"`);
                case 'CWD':
                    if (!fs.existsSync(local(argument))) return reply('550 No such folder');
                    cwd = path.posix.resolve(cwd, argument);
                    return reply('250 OK');
                case 'MKD':
                    if (fs.existsSync(local(argument))) return reply('550 Exists');
                    fs.mkdirSync(local(argument));
                    return reply('257 Created');
                case 'EPSV': {
                    const passive = net.createServer().listen(0, '127.0.0.1');
                    data = new Promise((resolve) =>
                        passive.once('connection', (transfer) => {
                            passive.close();
                            transfer.on('error', () => undefined);
                            resolve(transfer);
                        }),
                    );
                    await new Promise((resolve) => passive.once('listening', resolve));
                    return reply(`229 Entering (|||${(passive.address() as net.AddressInfo).port}|)`);
                }
                case 'STOR': {
                    const transfer = await data!;
                    if (argument.startsWith('refused')) {
                        transfer.destroy();
                        return reply('452 Insufficient storage space');
                    }
                    if (argument.startsWith('drop') && !this.dropped) {
                        this.dropped = true;
                        return socket.destroy();
                    }
                    reply('150 Go ahead');
                    const chunks: Buffer[] = [];
                    for await (const chunk of transfer) chunks.push(chunk as Buffer);
                    fs.writeFileSync(local(argument), Buffer.concat(chunks));
                    return reply('226 Stored');
                }
                default:
                    return reply('200 OK');
            }
        };

        let received = '';
        let queue = Promise.resolve<unknown>(undefined);
        socket.on('data', (chunk) => {
            const lines = (received + chunk.toString()).split('\r\n');
            received = lines.pop()!;
            for (const line of lines) {
                const [command, ...rest] = line.split(' ');
                queue = queue.then(() => handle(command.toUpperCase(), rest.join(' '))).catch(() => socket.destroy());
            }
        });
        reply('220 Ready');
    }
}

test.describe('FtpUploader', () => {
    let server: FtpTestServer;
    let home: string;
    let local: string;
    let port: number;

    test.beforeEach(async ({}, testInfo) => {
        home = testInfo.outputPath('home');
        local = testInfo.outputPath('local');
        fs.mkdirSync(home, { recursive: true });
        fs.mkdirSync(local, { recursive: true });
        server = new FtpTestServer(home);
        port = await server.start();
    });

    test.afterEach(() => server.stop());

    const settings = (changes: Partial<FtpSettings> = {}) =>
        ftpSettings({
            host: '127.0.0.1',
            port,
            username: USER,
            password: PASSWORD,
            remoteDir: '/',
            localDir: local,
            sets: 1,
            repeat: 1,
            secure: false,
            timeoutMs: 5_000,
            ...changes,
        });
    const write = (name: string, text = 'x') => fs.writeFileSync(path.join(local, name), text);
    const remoteFiles = (dir = '') => fs.readdirSync(path.join(home, dir)).sort();

    test('sends every file in parallel sets to the remote folder, creating it', async () => {
        for (let i = 1; i <= 10; i++) write(`file-${i}.txt`, `content ${i}`);
        write('.gitkeep');
        fs.mkdirSync(path.join(local, 'sub'));

        const result = await new FtpUploader(settings({ sets: 3, remoteDir: '/in/load' })).uploadAll();

        result.assertAllSucceeded();
        expect(result.uploads).toHaveLength(10);
        expect([1, 2, 3].map((set) => result.uploads.filter((u) => u.set === set).length)).toEqual([4, 3, 3]);
        expect(server.logins, 'one connection per set').toBe(3);
        expect(remoteFiles('in/load')).toHaveLength(10);
        expect(fs.readFileSync(path.join(home, 'in/load/file-7.txt'), 'utf8')).toBe('content 7');
        expect(result.bytesSent()).toBe('content 1'.length * 9 + 'content 10'.length);
        expect(result.summary()).toContain(
            `FTP upload to ftp://127.0.0.1:${port}/in/load: 10 of 10 files sent, 0 failed`,
        );
    });

    test('repeat sends each file again under its own name, with never more sets than files', async () => {
        write('data.xml');
        write('README');
        const result = await new FtpUploader(settings({ sets: 8, repeat: 3 })).uploadAll();
        result.assertAllSucceeded();
        expect(result.sets).toBe(6);
        expect(remoteFiles()).toEqual(
            ['README_r1', 'README_r2', 'README_r3', 'data_r1.xml', 'data_r2.xml', 'data_r3.xml'].sort(),
        );
    });

    test('a wrong password fails every file, with one login per set', async () => {
        for (let i = 1; i <= 6; i++) write(`file-${i}.txt`);
        const result = await new FtpUploader(settings({ sets: 2, password: 'wrong-one' })).uploadAll();
        expect(result.failed()).toHaveLength(6);
        expect(server.logins).toBe(2);
        expect(result.failed()[0].error).toContain('cannot connect: login refused for user loadtest');
        expect(() => result.assertAllSucceeded()).toThrow('0 of 6 files sent, 6 failed');
        expect(result.summary(), 'the password is never shown').not.toContain('wrong-one');
    });

    test('a refused file is recorded and the others go on over the same connection', async () => {
        for (const name of ['a.txt', 'refused.txt', 'z.txt']) write(name);
        const result = await new FtpUploader(settings()).uploadAll();
        expect(result.failed().map((u) => u.remoteName)).toEqual(['refused.txt']);
        expect(result.summary()).toContain('refused.txt (set 1): the server refused it: 452 Insufficient');
        expect(remoteFiles()).toEqual(['a.txt', 'z.txt']);
        expect(server.logins).toBe(1);
    });

    test('a dropped connection is opened again for the next file', async () => {
        for (const name of ['a.txt', 'drop.txt', 'z.txt']) write(name);
        const result = await new FtpUploader(settings()).uploadAll();
        expect(result.failed().map((u) => u.remoteName)).toEqual(['drop.txt']);
        expect(remoteFiles()).toEqual(['a.txt', 'z.txt']);
        expect(server.logins).toBe(2);
    });

    test('settings fail clearly', () => {
        expect(() => settings({ host: '' })).toThrow('FTP_HOST is empty');
        expect(() => settings({ sets: 0 })).toThrow('FTP_SETS must be a whole number above 0');
        expect(() => new FtpUploader(settings()).localFiles()).toThrow('has no files to send');
        expect(() => new FtpUploader(settings({ localDir: 'no-such-folder' })).localFiles()).toThrow('is not a folder');
        expect(ftpTarget(settings({ secure: true, remoteDir: 'in' }))).toBe(`ftps://127.0.0.1:${port}/in`);
    });
});

test('FtpUploadResult: percentiles and throughput count the sent files only', () => {
    const sent = [30, 10, 20, 40, 1000].map((millis) => ({ remoteName: 'f', set: 1, bytes: 100, millis }));
    const refused = { remoteName: 'g', set: 1, bytes: 0, millis: 99_999, error: 'refused' };
    const result = new FtpUploadResult('ftp://host:21/', 1, 2000, [...sent, refused]);
    expect([50, 80, 100].map((p) => result.percentileMs(p))).toEqual([30, 40, 1000]);
    expect(result.filesPerSecond()).toBe(2.5);
    expect(result.summary()).toContain('g (set 1): refused');
});
