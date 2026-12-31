import * as fs from 'fs';
import * as path from 'path';
import { env } from '../config/env';

/**
 * Reads a JSON file of the test data folder (TEST_DATA_DIR, `testdata/` by default). The type is not checked against
 * the file. For a request body changed by later steps use RequestTemplate, which also fills in `{unique}` and
 * `${variables}`.
 *
 * @example
 * const users = readJson<User[]>('users.json');   // testdata/users.json
 * @throws Error naming the file if it is missing or not valid JSON
 */
export function readJson<T>(file: string): T {
    const full = path.resolve(__dirname, '..', '..', env.testDataDir, file);
    if (!fs.existsSync(full)) throw new Error(`No JSON file "${file}" (${full})`);
    try {
        return JSON.parse(fs.readFileSync(full, 'utf8')) as T;
    } catch (error) {
        throw new Error(`Cannot read the JSON file "${file}" (${full}): ${(error as Error).message}`, { cause: error });
    }
}
