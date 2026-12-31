import { expect, test } from '@playwright/test';
import { User } from './User';

test.describe('User', () => {
    test('is loaded from testdata/users.json as class objects', () => {
        const users = User.load();
        expect(users.map((user) => user.name)).toEqual(['User A', 'User B']);
        expect(users[0]).toBeInstanceOf(User);
    });

    test('has its methods', () => {
        const [user] = User.load();
        expect(user.hasRole('Role A')).toBe(true);
        expect(user.hasRole('Role B')).toBe(false);
    });
});
