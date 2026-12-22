import { expect, test } from '@playwright/test';
import { env } from '../../config/env';
import { FingerprintStore } from '../../library/healing/FingerprintStore';
import { Healer } from '../../library/healing/Healer';
import { plainLocator } from '../../library/healing/HealingLocator';
import { expectSameElement } from '../expectSameElement';
import { HomePage } from './HomePage';

/** Each HomePage locator finds the element its old selector found. */
const HOME = `
  <title>Open Platform</title>
  <div class="add-tool-button-wrapper">+</div>
  <button>Save Layout</button><button>Load Layout</button>
  <h2 data-testid="change-role">Change role</h2>
  <button class="button-small button-kkk role_login_Ada">Select</button>
  <button class="button-small role_login_Admin">Select</button>
  <span>Log out</span>
  <div row-index="0"><div col-id="title">Maintenance</div><div col-id="severity">high</div></div>
  <div row-index="1"><div col-id="title">Release</div></div>`;

test.describe('HomePage locators', () => {
    test.beforeEach(async ({ page }) => {
        new Healer(FingerprintStore.inMemory(), { ...env.healing, enabled: true }).attachTo(page.context());
        await page.setContent(HOME);
    });

    test('find the same elements as the selectors of locators/home.json', async ({ page }) => {
        const home = new HomePage(page);
        await expectSameElement(page, home.addToolButton, '.add-tool-button-wrapper');
        await expectSameElement(page, home.saveLayoutButton, 'text=Save Layout');
        await expectSameElement(page, home.loadLayoutButton, 'text=Load Layout');
        await expectSameElement(page, home.roleTitle, "[data-testid='change-role']");
        await expectSameElement(page, home.logOutButton, "//*[contains(text(),'Log out')]");
        await expectSameElement(page, home.selectButtonByName('Ada'), 'button.button-small.button-kkk.role_login_Ada');
        await expectSameElement(page, home.notificationTitle(0), "[row-index='0'] div[col-id='title']");
        await expectSameElement(page, home.notificationCell('severity'), "[row-index='0'] div[col-id='severity']");
        await expectSameElement(page, home.firstNotification, "[row-index='0']");
    });

    test('elements that may be missing are plain locators', async ({ page }) => {
        const home = new HomePage(page);
        const title = home.notificationTitle(0);
        for (const element of [home.layoutSavedBanner, home.modalBox, home.tableRows, home.firstNotification, title]) {
            expect(plainLocator(element), `${element} is a plain locator`).toBe(element);
        }
        // and the others heal
        expect(plainLocator(home.roleTitle)).not.toBe(home.roleTitle);
    });

    test('verifyDisplayed checks the title on the healing page', async ({ page }) => {
        const home = new HomePage(page);
        await page.setContent(`${HOME}<button data-testid="dropdown-menu-button">Tools</button>`);
        await home.verifyDisplayed();
    });
});

/** A grid with values in its first column and, in a pinned part of each row, what `action` makes of the value. */
const gridOf = (header: string, values: string[], action: (value: string) => string) => {
    const part = (cell: (value: string) => string, column: string) =>
        values
            .map(
                (value, i) =>
                    `<div class="ag-row" row-index="${i}"><div class="ag-cell" col-id="${column}">${cell(value)}</div></div>`,
            )
            .join('');
    return `<div class="ag-root-wrapper">
      <div class="ag-header"><div class="ag-header-cell" col-id="c1"><span class="ag-header-cell-text">${header}</span></div></div>
      <div class="ag-center-cols-container">${part((value) => value, 'c1')}</div>
      <div class="ag-pinned-right-cols-container">${part(action, 'c2')}</div></div>`;
};

/** A role grid next to a notifications grid; Select shows the role's button, like the app. */
const ROLES = `
  <title>Open Platform</title><div id="selected"></div>
  ${gridOf('Severity', ['High', 'Low'], () => '')}
  ${gridOf('Role', ['COE', 'COE2', 'NBE'], (role) => `<button onclick="select('${role}')">Select</button>`)}
  <script>
    function select(role) { document.getElementById('selected').innerHTML += '<button>' + role + '</button>'; }
  </script>`;

/** 200 roles, of which only those near the visible part are in the page, redrawn on scroll as AG Grid does. */
const MANY_ROLES = `
  <div id="selected"></div>
  <div class="ag-root-wrapper">
    <div class="ag-header"><div class="ag-header-cell" col-id="c1"><span class="ag-header-cell-text">Role</span></div></div>
    <div class="ag-body-viewport" style="height: 200px; overflow-y: auto">
      <div class="ag-center-cols-container" style="height: 8000px; position: relative"></div>
    </div>
  </div>
  <script>
    const viewport = document.querySelector('.ag-body-viewport');
    function select(role) { document.getElementById('selected').innerHTML = '<button>' + role + '</button>'; }
    function draw() {
      const first = Math.max(0, Math.floor(viewport.scrollTop / 40) - 2);
      let html = '';
      for (let i = first; i < Math.min(200, first + 9); i++) {
        html += '<div class="ag-row" row-index="' + i + '" style="position: absolute; height: 40px; top: ' + i * 40 + 'px">' +
          '<div class="ag-cell" col-id="c1">ROLE' + i + '</div>' +
          '<div class="ag-cell" col-id="c2"><button onclick="select(\\'ROLE' + i + '\\')">Select</button></div></div>';
      }
      document.querySelector('.ag-center-cols-container').innerHTML = html;
    }
    viewport.addEventListener('scroll', () => requestAnimationFrame(draw));
    draw();
  </script>`;

test.describe('HomePage.selectRole', () => {
    test('scrolls down to a role that is not drawn yet', async ({ page }) => {
        await page.setContent(MANY_ROLES);
        await expect(page.getByText('ROLE150', { exact: true })).toHaveCount(0);
        for (const role of ['ROLE150', 'ROLE199', 'ROLE3']) {
            await new HomePage(page).selectRole(role);
            await expect(page.locator('#selected')).toHaveText(role);
        }
    });

    test('fails clearly when a long grid has no such role', async ({ page }) => {
        await page.setContent(MANY_ROLES);
        await expect(new HomePage(page).selectRole('ABC')).rejects.toThrow(/a grid row where "Role" is "ABC" is shown/);
    });

    test("clicks Select in exactly this role's row", async ({ page }) => {
        await page.setContent(ROLES);
        await new HomePage(page).selectRole('COE');
        await expect(page.locator('#selected')).toHaveText('COE');
    });

    test('fails clearly when the grid has no such role', async ({ page }) => {
        await page.setContent(ROLES);
        await expect(new HomePage(page).selectRole('ABC')).rejects.toThrow(/a grid row where "Role" is "ABC" is shown/);
    });
});
