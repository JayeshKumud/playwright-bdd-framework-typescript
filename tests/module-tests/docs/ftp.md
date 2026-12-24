# FTP load test

[`FtpUploader`](../src/library/ftp/FtpUploader.ts) sends every file of a folder to an FTP (or FTPS) server folder, in
parallel sets, to put load on whatever picks the files up. It uses the npm package `basic-ftp`.

## How it sends

1. It takes the files of `FTP_LOCAL_DIR`: not those in its subfolders, nor hidden ones such as `.gitkeep`.
2. With `FTP_REPEAT` above 1, every file is sent that many times, each copy under its own name: `file_r1.xml`,
   `file_r2.xml`, and so on. A small folder then gives a large load.
3. It deals the files out into `FTP_SETS` sets, in turn. There are never more sets than files.
4. Each set opens **its own connection**, logs in and goes to `FTP_REMOTE_DIR`, creating any missing part of it.
5. When every set has connected, **all start at the same time**. The times in the summary start there.
6. Each set sends its files one after the other. A file that fails is recorded and the others go on. A connection that
   drops is opened again; a set that cannot log in does not try again for every file, so a wrong password cannot lock
   the account.

## Settings

In `env/common.env`. An environment file, `env/local.env` or a real environment variable wins over it.

| Key | Default | Meaning |
|---|---|---|
| `FTP_ENABLED` | `false` | when false, `@ftp` scenarios are **skipped** |
| `FTP_HOST`, `FTP_PORT` | (empty), `21` | the server |
| `FTP_USERNAME` | (empty) | the user |
| `FTP_PASSWORD` | (empty) | the password: in `env/local.env` or a CI secret, never in a committed file. It is never logged |
| `FTP_REMOTE_DIR` | `/` | the server folder the files go to |
| `FTP_LOCAL_DIR` | `testdata/ftp-load` | the folder whose files are sent, relative to `tests/module-tests` |
| `FTP_SETS` | `4` | the number of sets, and so of parallel connections |
| `FTP_REPEAT` | `1` | how many times every file is sent |
| `FTP_SECURE` | `false` | `true` for FTPS (FTP over TLS, explicit) |
| `FTP_TIMEOUT_MS` | `30000` | connect, reply and data timeout |

Transfers use passive mode; `basic-ftp` has no active mode. `testdata/ftp-load` holds two sample files: replace them with
your own.

## Run it

```bash
FTP_ENABLED=true FTP_HOST=ftp.example.test FTP_USERNAME=user FTP_PASSWORD=... FTP_REMOTE_DIR=/in npm run bdd:test:ftp
```

On Windows, Git Bash changes a value like `/in` to `C:/Program Files/Git/in`: put the settings in `env/local.env` there.

In PowerShell too, put the settings in `env/local.env` and run `npm.cmd run bdd:test:ftp`. It runs both scenarios of
[`ftp.feature`](../features/api/ftp.feature); add `-- --grep @PRGBATR-1021` to `npm run bdd:test` for the first one only.

| Step | Does |
|---|---|
| `When I upload the FTP load test files` | sends `FTP_LOCAL_DIR` as the settings say |
| `When I upload all files from "<folder>" to FTP in <n> parallel sets` | sends another folder, in `n` sets |
| `Then all FTP uploads succeeded` | fails, with the summary, if any file was not sent |

These scenarios have no time limit (`TEST_TIMEOUT_MS` does not apply), since a load can take long.

## In code

```ts
const result = await new FtpUploader(ftpSettings({ localDir: 'testdata/items', sets: 16, repeat: 5 })).uploadAll();
result.assertAllSucceeded();
const p95 = result.percentileMs(95);
```

| `FtpUploadResult` | Gives |
|---|---|
| `summary()` | the run in a few lines (below) |
| `allSucceeded()`, `assertAllSucceeded()` | whether every file was sent; the second fails with the summary |
| `succeeded()`, `failed()` | the files, each with its set, bytes, time and error |
| `bytesSent()`, `filesPerSecond()`, `megabytesPerSecond()` | the totals over the whole run |
| `percentileMs(p)` | the time per file that `p` percent of the sent files took at most |

## The summary

It is logged and attached to the scenario in the reports:

```
FTP upload to ftp://ftp.example.test:21/in: 398 of 400 files sent, 2 failed, in 41.3 s with 8 parallel sets
  195.31 MB, 9.6 files/s, 4.73 MB/s
  time per file: p50 610 ms, p90 1240 ms, p95 1530 ms, max 4020 ms
  slowest: file-17_r3.xml (4020 ms), file-2_r9.xml (3310 ms), ...
  failed:
    file-40_r2.xml (set 3): the server refused it: 452 Insufficient storage space
```

## Load test tips

- **Raise the load step by step**, for example 1, 4, 8 and 16 sets, and watch where the time per file or the failures
  go up.
- **The server's own limits** often decide the result: logins per user, or connections per IP address. More sets than
  it allows fail with "cannot connect".
- **Repeat sends copies under new names**, so nothing is overwritten. Clear the server folder between runs if the
  application does not pick the files up.
- **Measure from the same machine every time**: the network is part of the times.
