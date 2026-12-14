import { expect, test } from '@playwright/test';
import { channelPaths, hasDisplay, isInstalled } from './machine';

/** The machine checks behind the Edge fallback and forced headless. No browser needed. */
test.describe('machine', () => {
    test('Edge is looked for where each platform installs it', () => {
        expect(channelPaths('msedge', 'linux')).toEqual(['/opt/microsoft/msedge/msedge']);
        expect(channelPaths('msedge', 'darwin')).toEqual([
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]);
        expect(channelPaths('msedge', 'win32', { PROGRAMFILES: 'C:\\Program Files' })).toEqual([
            'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]);
        expect(channelPaths('chrome', 'linux')).toEqual(['/opt/google/chrome/chrome']);
        expect(channelPaths('firefox', 'linux'), 'unknown channel: no places').toEqual([]);
    });

    test('a channel is installed if its browser is in one of its places', () => {
        const edgeOnly = (file: string) => file === '/opt/microsoft/msedge/msedge';
        expect(isInstalled('msedge', 'linux', {}, edgeOnly)).toBe(true);
        expect(isInstalled('chrome', 'linux', {}, edgeOnly)).toBe(false);
        expect(
            isInstalled('msedge', 'linux', {}, () => false),
            'CI agent without Edge',
        ).toBe(false);
        expect(
            isInstalled('other', 'linux', {}, () => false),
            'unknown channel: left to Playwright',
        ).toBe(true);
    });

    test('only Linux without a display has no screen', () => {
        expect(hasDisplay('win32', {})).toBe(true);
        expect(hasDisplay('darwin', {})).toBe(true);
        expect(hasDisplay('linux', { DISPLAY: ':0' })).toBe(true);
        expect(hasDisplay('linux', { WAYLAND_DISPLAY: 'wayland-0' })).toBe(true);
        expect(hasDisplay('linux', {}), 'CI agent: forced headless').toBe(false);
        expect(hasDisplay('linux', { DISPLAY: ' ', WAYLAND_DISPLAY: '' })).toBe(false);
    });
});
