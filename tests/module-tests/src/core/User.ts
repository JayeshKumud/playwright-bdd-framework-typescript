import { readJson } from './readJson';

/** A user as the JSON file holds it. */
export interface UserData {
    name: string;
    role: string;
}

/**
 * An example of JSON test data as class objects: `readJson` returns plain objects without methods, so each one is
 * given to the constructor.
 *
 * @example
 * const users = User.load();   // testdata/users.json
 * users[0].hasRole('Role A');  // true
 */
export class User {
    readonly name: string;
    readonly role: string;

    constructor(data: UserData) {
        this.name = data.name;
        this.role = data.role;
    }

    /** Every user of a JSON list in the test data folder. */
    static load(file = 'users.json'): User[] {
        return readJson<UserData[]>(file).map((data) => new User(data));
    }

    /** Whether the user has this role (capitals included). */
    hasRole(role: string): boolean {
        return this.role === role;
    }
}
