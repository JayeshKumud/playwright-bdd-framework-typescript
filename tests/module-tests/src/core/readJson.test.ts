import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import { readJson } from './readJson';

test.describe('readJson', () => {
    test('reads a file of the test data folder', () => {
        const customer = readJson<{ name: string; status: string }>('requests/create-customer.json');
        expect(customer.name).toContain('{unique}');
    });

    test('reads a list, from a full path too', () => {
        const file = test.info().outputPath('users.json');
        fs.writeFileSync(file, '[{ "name": "User A" }, { "name": "User B" }]');
        expect(readJson<{ name: string }[]>(file).map((user) => user.name)).toEqual(['User A', 'User B']);
    });

    test('names a missing file', () => {
        expect(() => readJson('no-such-file.json')).toThrow('No JSON file "no-such-file.json"');
    });

    test('names a file that is not valid JSON', () => {
        const file = test.info().outputPath('broken.json');
        fs.writeFileSync(file, '{ cut off');
        expect(() => readJson(file)).toThrow(/Cannot read the JSON file ".*broken\.json"/);
    });
});
