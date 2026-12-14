import * as fs from 'fs';
import * as path from 'path';

/**
 * What this machine has: an installed Edge or Chrome, and a screen. A CI agent often has neither, so the settings
 * fall back to Playwright's own Chromium and to headless there (src/config/env.ts).
 */

/** The install folders under which Windows keeps Edge and Chrome. */
const WINDOWS_ROOTS = ['LOCALAPPDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)'];

/**
 * Where a channel's browser is installed on a platform: the places Playwright looks.
 *
 * @param channel - `msedge` or `chrome`; any other channel has no known places
 * @param platform - `process.platform`
 * @param vars - the environment variables (Windows: the install folders)
 */
export function channelPaths(
    channel: string,
    platform: NodeJS.Platform = process.platform,
    vars: NodeJS.ProcessEnv = process.env,
): string[] {
    const known: Record<string, { linux: string; darwin: string; win32: string }> = {
        msedge: {
            linux: '/opt/microsoft/msedge/msedge',
            darwin: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            win32: 'Microsoft\\Edge\\Application\\msedge.exe',
        },
        chrome: {
            linux: '/opt/google/chrome/chrome',
            darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            win32: 'Google\\Chrome\\Application\\chrome.exe',
        },
    };
    const places = known[channel];
    if (!places) return [];
    if (platform === 'win32')
        return WINDOWS_ROOTS.map((root) => vars[root])
            .filter((root): root is string => !!root)
            .map((root) => path.win32.join(root, places.win32));
    if (platform === 'darwin') return [places.darwin];
    return [places.linux];
}

/**
 * Whether a channel's browser is installed. A channel without known places counts as installed, so Playwright
 * itself reports what is wrong.
 *
 * @example
 * isInstalled('msedge')   // false on a Linux CI agent: the scenarios use Playwright's Chromium there
 */
export function isInstalled(
    channel: string,
    platform: NodeJS.Platform = process.platform,
    vars: NodeJS.ProcessEnv = process.env,
    exists: (file: string) => boolean = fs.existsSync,
): boolean {
    const places = channelPaths(channel, platform, vars);
    return places.length === 0 || places.some(exists);
}

/**
 * Whether a browser window can be shown: false on Linux without DISPLAY or WAYLAND_DISPLAY (a CI agent), where a
 * headed browser cannot start. Windows and macOS always have a screen.
 */
export function hasDisplay(
    platform: NodeJS.Platform = process.platform,
    vars: NodeJS.ProcessEnv = process.env,
): boolean {
    if (platform !== 'linux') return true;
    return !!vars.DISPLAY?.trim() || !!vars.WAYLAND_DISPLAY?.trim();
}
