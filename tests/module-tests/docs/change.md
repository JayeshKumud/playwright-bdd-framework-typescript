# Changes

What changed in the framework, newest first: files, functions, and whether each is new or changed.

The code of 2026-12-28, to copy into another project: [step by step](#how-to-make-the-changes-of-2026-12-28-in-another-project).

## 2026-12-30: switches by their label

Some switches have no `data-testid`. They are now found by the text beside them. A click made before the app is ready
does nothing, so the next step failed with "dialog not found" unless there was a hardcoded wait; these functions click
again instead. The Java framework has the same.

| Function | New or changed | File |
|---|---|---|
| `Switches.turnOnByLabel(label)`, `turnOffByLabel(label)` | new | `src/pages/components/shared/Switches.ts` |
| `Switches.isOnByLabel(label)`, `byLabel(label)` | new | same |
| `turnByLabel`, `openDialogs`, `showsOn`, `expectReady` | new, private | same |
| `Switches.isOn`, `turnOn`, `turnOff`, `waitUntilReady` | work as before; their code is now shared with the new functions | same |
| 4 tests | new | `src/pages/components/shared/Switches.test.ts` |
| `Switches` in the list of shared components | changed | `docs/page-objects.md` |

```ts
await this.shared().switches().turnOnByLabel('Item A');
await this.shared().dialog().waitUntilOpen(); // only if the switch opens a dialog
```

How it works:

- After a click it waits up to 3 seconds for the switch to change or a dialog to open. If neither happens it clicks
  again, up to 3 clicks, then fails.
- The label must be the whole text: "Item A" does not match "Item A (new)".
- A switch that is in the wanted state already is not clicked; the log says `is on already: not clicked`. If the app
  sets the switch late, wait for its first state before the call.
- An app that takes longer than 3 seconds to react may get a second click, which turns the switch back: raise
  `REACTION_MS` then.

The switch must look like this: `data-v2="switch"` around it, and its text in a `data-slot="label"` element.

**To copy it into another project**, copy the whole `Switches.ts`. It needs only `Logger` (`src/core/log`) and
`plainPage` (`src/library/healing/HealingPage`), no `Dialog`. If your project has a third kind of dialog, add it to
`DIALOGS`.

## 2026-12-29: `selectByLabel` on the button dropdowns

Some dropdowns are a button with a list (`menu-container`), not an input (`dropdownV2`). `selectByLabel` now works on
both, by the dropdown's own label or by the form label right before it. The Java framework has the same.

| Function | New or changed | File |
|---|---|---|
| `Dropdowns.selectByLabel(label, value)` | changed: also button dropdowns; a `dropdownV2` is selected as before | `src/pages/components/shared/Dropdowns.ts` |
| `Dropdowns.selectInMenu(menu, name, value)` | new, private: selects in a button dropdown | same |
| 3 tests | new | `src/pages/components/shared/Dropdowns.test.ts` |

```ts
await this.shared().dropdowns().selectByLabel('Header 1', 'Value A');
```

It expects this of the application; the options were not seen in its HTML, so check them first if a select fails:

- each option shows its text inside `<nav class="menu">`
- the `<nav>` has the class `inactive` only while the list is closed
- `.menu-trigger_title` in the button shows the chosen value

`selectByTestId` works on `dropdownV2` only.

**To copy it into another project**, in `Dropdowns.ts` replace `selectByLabel` and add `selectInMenu` below it. Both use
`selectIn`, `wholeText` and `OPTION_TIMEOUT_MS`, which are in the file already.

```ts
async selectByLabel(label: string, value: string): Promise<void> {
    const text = `:text-is(${JSON.stringify(label)})`;
    const field = this.plainPage.locator(`.dropdownV2-container:has(p.dropdownV2-label${text})`);
    const menu = this.plainPage.locator(`.menu-container:has(p.label${text}), label${text} + .menu-container`);
    await field.or(menu).first().waitFor({ state: 'attached' });
    if ((await field.count()) > 0) await this.selectIn(field, label, value);
    else await this.selectInMenu(menu, label, value);
}

/**
 * {@link selectIn} for a button dropdown: its button shows the value, and its list is always in the page, with the
 * class "inactive" while closed. A missing value closes the list by the button: Escape could close the dialog
 * around it.
 */
private async selectInMenu(menu: Locator, name: string, value: string): Promise<void> {
    const button = menu.locator('button.menu-trigger');
    const title = button.locator('.menu-trigger_title');
    const list = menu.locator('nav.menu');
    const shown = wholeText(value);
    if (shown.test((await title.textContent()) ?? '')) return;
    if ((await menu.locator('nav.menu.inactive').count()) > 0) await button.click();
    const option = list.getByText(value, { exact: true }).locator('visible=true').first();
    try {
        await option.waitFor({ timeout: OPTION_TIMEOUT_MS });
    } catch (cause) {
        const texts = (await list.innerText()).split('\n').map((text) => text.trim());
        await button.click();
        throw new Error(
            `The dropdown "${name}" has no value "${value}". It shows: ${JSON.stringify(texts.filter(Boolean))}`,
            { cause },
        );
    }
    await option.click();
    await expect(title).toHaveText(shown);
}
```

## 2026-12-29: date and time fields without a usable id

Some fields have only generated ids (`react-aria...`), which change. Every function of `DateTimeFields` now also takes
a locator of the element around the field's parts. Calls with an id work as before. The Java framework has the same, as
overloaded methods.

| Function | New or changed | File |
|---|---|---|
| `DateTimeFields.group(field)` | changed: an id or a locator | `src/pages/components/shared/DateTimeFields.ts` |
| `DateTimeFields.part(field, type)` | changed: an id or a locator | same |
| `DateTimeFields.waitUntilSettled(field, timeout?)` | changed: an id or a locator | same |
| `DateTimeFields.enterTime(field, time)` | changed: an id or a locator | same |
| `DateTimeFields.enterDate(field, date)` | changed: an id or a locator | same |
| 2 tests | new | `src/pages/components/shared/DateTimeFields.test.ts` |

```ts
const start = this.page.locator('.start-time-field');
const fields = this.shared().dateTimeFields();
await fields.waitUntilSettled(start);
await fields.enterTime(start, '08:18');
await fields.enterDate(start, '29/12/2026');
```

The locator must hold only that one field: with an end time inside too, there are two hours and Playwright fails.

**To copy it into another project**, change `DateTimeFields.ts` only:

1. Add the import:

    ```ts
    import { plainLocator } from '../../../library/healing/HealingLocator';
    ```

2. Replace `group`:

    ```ts
    group(field: string | Locator): Locator {
        if (typeof field !== 'string') return plainLocator(field);
        return this.plainPage.locator(`[id=${JSON.stringify(field)}]`);
    }
    ```

3. In `part`, `waitUntilSettled`, `enterTime` and `enterDate`, replace the parameter `groupId: string` with
   `field: string | Locator`, and `groupId` with `field` in their code. In the `log.info` of `waitUntilSettled`, write
   `String(field)`.

## 2026-12-28: second kinds of checkbox, dialog and date/time field

The application builds these in two ways. The same functions now work on both.

| What | New or changed | File |
|---|---|---|
| `Checkbox`: also finds `.checkbox-container` checkboxes, and ticks one whose invisible input lies over its text | changed | `src/pages/components/shared/Checkbox.ts` |
| `Checkbox.verifyChecked(label)`, `verifyUnchecked(label)`: wait for the state, never click | new | same |
| `Checkbox.byLabel(label)`: the input itself, no longer the element around it | changed | same |
| `Dialog.root()`: also the modal box, `data-testid="modal-box"` with the class `show` | changed | `src/pages/components/shared/Dialog.ts` |
| `DateTimeFields.part(groupId, type)`: also parts marked with `data-cy`; `groupId` may be the id of an element around the group, when the group's own is generated | changed | `src/pages/components/shared/DateTimeFields.ts` |
| 7 tests | new | `Checkbox.test.ts`, `Dialog.test.ts`, `DateTimeFields.test.ts` |
| the functions of `Checkbox` | changed | `docs/page-objects.md` |

## 2026-12-28: unit buttons with an icon, and the "Unit Menu" list

| What | New or changed | File |
|---|---|---|
| `Dropdowns.selectUnit`, `selectUnitAndOpen`: also find a button whose icon adds its title to the button's name; the button is no longer healed | changed | `src/pages/components/shared/Dropdowns.ts` |
| the same functions: also work on the application's own list, `aria-label="Unit Menu"` with `role="option"` items | changed | same |
| 2 tests | new | `src/pages/components/shared/Dropdowns.test.ts` |

## 2026-12-28: long grid filters, and values that are part of others

Filtering by "Item" failed when the filter also listed "ItemX" and the grid filters while you type: every value holding
the text stayed ticked. A value further down a long list was not found.

| What | New or changed | File |
|---|---|---|
| `AgGridFilters.verify(header, value)`: ticks only the whole value, and scrolls the filter's list to it | changed | `src/library/ui/aggrid/AgGridFilters.ts` |
| 4 tests | new | `src/library/ui/aggrid/AgGridChecks.test.ts` |

## 2026-12-28: clicks that close the window, and clearer loading failures

| What | New or changed | File |
|---|---|---|
| `PageLoad.clickAndWaitForClose(element)`: clicks and waits until the window has closed | new | `src/pages/components/shared/PageLoad.ts` |
| `PageLoad.waitUntilReady(timeout?)`: its failure names the loading indicators still visible, or says the window was closed | changed | same |
| `Buttons.clickAndWaitForClose(text)`: the same, by the button's text | new | `src/pages/components/shared/Buttons.ts` |
| 5 tests | new | `Buttons.test.ts`, `SharedComponents.test.ts` |
| failed waits, a click that closes the window, date/time cells, icons with a tooltip | new | `docs/page-objects.md` |
| `Target page, context or browser has been closed` | new | `docs/windows.md` |
| comparing the texts first | changed | `docs/dropdown-problems.md` |

## 2026-12-25: switches inside a wrapper

With the `data-testid` on an element around the switch, `Switches` always read "off": `turnOn` failed, and `turnOff` did
nothing and passed.

| What | New or changed | File |
|---|---|---|
| `Switches.isOn`, `turnOn`, `turnOff`: read the state of the switch inside (its input, `data-selected`, `aria-checked` or `aria-pressed`) and click that switch | changed | `src/pages/components/shared/Switches.ts` |
| 3 tests | new | `src/pages/components/shared/Switches.test.ts` |

## 2026-12-25: waiting for a switch

| What | New or changed | File |
|---|---|---|
| `Switches.waitUntilReady(testId, timeout?)`: waits until the switch is shown and enabled | new | `src/pages/components/shared/Switches.ts` |
| `Switches.turnOn(testId, timeout?)`, `turnOff(testId, timeout?)`: their own wait, for a slow switch | changed | same |
| 3 tests | new | `src/pages/components/shared/Switches.test.ts` |
| `waitUntilReady` in the list of shared components | changed | `docs/page-objects.md` |

## 2026-12-24: the open dialog

| What | New or changed | File |
|---|---|---|
| `Dialog.verifyTitle(title)`, `verifyText(text)`: the dialog's h1 and first paragraph | new | `src/pages/components/shared/Dialog.ts` |
| `Dialog.clickContinue()`, `clickCancel()`: by the end of the button's `data-testid`, else by its name; `click(button)`: by its name; only inside the dialog | new | same |
| `Dialog.waitUntilOpen(timeout?)`: waits for the dialog to appear | new | same |
| `Dialog.verifyClosed()`, `root()` | new | same |
| `SharedComponents.dialog()` | new | `src/pages/components/shared/SharedComponents.ts` |
| 7 tests | new | `src/pages/components/shared/Dialog.test.ts` |
| `Dialog` in the lists of shared components | changed | `README.md`, `docs/page-objects.md` |

```ts
const dialog = this.shared().dialog();
await dialog.verifyTitle('Title A');
await dialog.clickContinue();
```

## 2026-12-24: working with several windows, explained

| What | New or changed | File |
|---|---|---|
| "Working with several windows: questions and answers": opening, when to make current, several windows, what not to do | new section | `docs/windows.md` |
| "When do I call `makeCurrent`, and when not?" | new section | `docs/windows.md` |

## 2026-12-24: checkboxes by their label

| What | New or changed | File |
|---|---|---|
| `Checkbox.check(label)`, `uncheck(label)`: click only if the state differs, then check it | new | `src/pages/components/shared/Checkbox.ts` |
| `Checkbox.isChecked(label)`, `byLabel(label)` | new | same |
| `SharedComponents.checkbox()` | new | `src/pages/components/shared/SharedComponents.ts` |
| 5 tests | new | `src/pages/components/shared/Checkbox.test.ts` |
| `Checkbox` in the lists of shared components | changed | `README.md`, `docs/page-objects.md` |

```ts
await this.shared().checkbox().check('Item A');
```

## 2026-12-24: pages.xxx() after a window opened by a click

A page opened by a click, whose window title has a suffix, was current but not kept, so `pages.price()` gave an older page
object or one on the first window. The same fix is in the Java framework.

| What | New or changed | File |
|---|---|---|
| `WindowNavigator.makeCurrent`: also keeps the page object, so `pages.xxx()` is the one made current last | changed | `src/pages/window/WindowNavigator.ts` |
| A test that opens the same page both ways | new | `src/pages/window/WindowNavigator.test.ts` |
| "The same page, opened from the dropdown or by a click" | new section | `docs/windows.md` |

## 2026-12-24: login and role pages, components, window size, FTP load test

The rest of the changes of the Java framework (agentic-qa-java) from 14 to 24 December.

**Before you copy this into another project:**

- **`pages.get(X)` now refuses a page that is not listed.** Add each of your own pages to `FIRST_WINDOW_PAGES`
  (`PageComponentFactory.ts`) or `WINDOW_PAGES` (`Window.ts`), or it fails with "X is a component, not the page of a
  window".
- **A new npm package:** `npm install -D basic-ftp` (only the FTP load test uses it).
- **Example values to replace:** `LoginPage.TITLE`, the class prefixes in `typeLogin` and `officeLogin`, and
  `Window.INST_LOGGER`.

### Functions

| Function | New or changed | File | What it does |
|---|---|---|---|
| `HomePage.open()` | new | `src/pages/fe-module/HomePage.ts` | opens the app and gives the page it shows: `LoginPage` or `RolePage` |
| `HomePage.open(username, password)` | new | same | signs in only if the login page appears; gives the `RolePage` |
| `HomePage.selectRoleButton(role)` | changed | same | now calls `RolePage`; works as before |
| `LoginPage`: `signIn`, `waitForLoginOrRolePage`, `verifyDisplayed`, `roleLogin`, `typeLogin`, `officeLogin` | new | `src/pages/fe-module/LoginPage.ts` | the login page; `signIn` does nothing if already signed in |
| `RolePage`: `selectRole`, `selectRoleButton`, `roleGrid`, `verifyDisplayed` | new | `src/pages/fe-module/RolePage.ts` | the page where a role is picked |
| `PageComponent.maximize()`, `resize()`, `resize(width, height)` | new | `src/pages/PageComponent.ts` | the window's size, from any page object |
| `PageComponent.component(Class)` | new | same | a part of a page in its own class, on the same window |
| `Pages.onCurrentWindow(Class)` | new | `src/pages/Pages.ts` | a component on the window the scenario is on |
| `Pages.login()`, `role()`, `instLogger()`, `testEditor()` | new | same | the new pages |
| `PageComponentFactory.get(Class)` | changed | `src/pages/PageComponentFactory.ts` | refuses a component |
| `FIRST_WINDOW_PAGES`, `isWindowPage(Class)` | new | same | which pages `Pages` may keep |
| `Window.INST_LOGGER` | new | `src/pages/window/Window.ts` | the example window |
| `TestInstLoggerPage`, `TestEditor`, `TestGMComponent`, `TestRightPanel` | new | `src/pages/instlogger/` | an example of a window page with components |
| `maximizeWindow`, `fillWindow`, `resizeWindow` | new | `src/library/ui/browser/windowSize.ts` | behind `maximize` and `resize` |
| `FtpUploader`: `uploadAll`, `upload`, `localFiles` | new | `src/library/ftp/FtpUploader.ts` | sends a folder's files in parallel sets |
| `FtpUploadResult`: `summary`, `assertAllSucceeded`, `percentileMs`, ... | new | `src/library/ftp/FtpUploadResult.ts` | what was sent, how fast, what failed |
| `ftpSettings(changes?)`, `ftpTarget` | new | `src/library/ftp/FtpSettings.ts` | the `FTP_*` settings, checked |
| `Keys.FTP_UPLOAD` | new | `src/core/keys.ts` | the last upload, for the next step |

### Steps, settings and scripts

| Added | File |
|---|---|
| Steps `I upload the FTP load test files`, `I upload all files from {string} to FTP in {int} parallel sets`, `all FTP uploads succeeded`; `@ftp` skip hook | `src/steps/ftp/ftp.steps.ts` |
| Settings `FTP_ENABLED`, `FTP_HOST`, `FTP_PORT`, `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_REMOTE_DIR`, `FTP_LOCAL_DIR`, `FTP_SETS`, `FTP_REPEAT`, `FTP_SECURE`, `FTP_TIMEOUT_MS` | `env/common.env`, `src/config/env.ts` |
| Script `bdd:test:ftp`, package `basic-ftp` | root `package.json`, `package-lock.json` |

### Other files

| File | New or changed |
|---|---|
| `features/api/ftp.feature`, `testdata/ftp-load/` (2 sample files) | new |
| `src/pages/Components.test.ts`, `src/pages/fe-module/HomePageOpen.test.ts`, `src/pages/instlogger/TestInstLoggerPage.test.ts`, `src/library/ui/browser/windowSize.test.ts`, `src/library/ftp/FtpUploader.test.ts` | new |
| `docs/ftp.md`, `docs/pages-holder.md`, `docs/dropdown-problems.md` | new |
| `README.md`, `docs/README.md`, `docs/windows.md`, `docs/running-tests.md`, `docs/multiple-grids.md`, `docs/setup-in-existing-repo.md` | changed |

### How to use them

```ts
// open the app and sign in only if it asks to
const role = await pages.home().open(env.appUsername, env.appPassword);
await role.selectRole('Admin');
await pages.home().verifyDisplayed();

// a part of a page in its own class: a method of the page object
chart(): ChartComponent {
    return this.component(ChartComponent);
}

// the same part, on the window the scenario is on now
await pages.onCurrentWindow(ChartComponent).verifyDisplayed();

// the window's size
await (await pages.price().maximize()).resize();   // headed runs only
await pages.price().resize(1600, 900);
```

More in [pages-holder.md](pages-holder.md), [windows.md](windows.md) and [ftp.md](ftp.md).

### Different from Java

- **FTP uses passive mode only:** `basic-ftp` has no active mode.
- **No separate FTP main class:** `npm run bdd:test:ftp` runs the upload on its own and fails if a file was not sent.
- **`UiAssertions.assertVisible` with a wait time** is not needed: use `expect(locator).toBeVisible({ timeout: 30_000 })`.

## 2026-12-24: date/time fields, switches, Back button, windows from page objects

Ported from the Java framework (agentic-qa-java). Existing calls and step texts work as before.

**What you will notice:** typing a date or time is slower, because it now pauses 200 ms after each key
(`KEY_DELAY_MS`).

### Functions

| Function | New or changed | File | What it does |
|---|---|---|---|
| `DateTimeFields.waitUntilSettled(groupId, timeout?)` | new | `src/pages/components/shared/DateTimeFields.ts` | waits until the app stops changing the field: the same value for 1 second |
| `DateTimeFields.enterTime(groupId, time)` | changed | same | pauses between keys; uses the arrow keys for a part that ignores typed digits |
| `DateTimeFields.enterDate(groupId, date)` | changed | same | pauses between keys |
| `type`, `typePart` (internal) | changed | same | type with the pause; `typePart` now calls `type` |
| `arrowTo`, `pressAndPause`, `valueOf` (internal) | new | same | the arrow-key steps |
| `Switches.turnOn(testId)`, `turnOff(testId)` | new | `src/pages/components/shared/Switches.ts` | clicks only if the switch is in the other state, then checks it |
| `Switches.isOn(testId)`, `byTestId(testId)` | new | same | whether it is on; its locator |
| `SharedComponents.switches()` | new | `src/pages/components/shared/SharedComponents.ts` | gives the switches: `shared().switches()` |
| `Buttons.goBack()`, `back()` | new | `src/pages/components/shared/Buttons.ts` | clicks the app's Back button and waits until the page has loaded; its locator |
| `WindowNavigator.makeCurrent(window, PageClass)` | new form | `src/pages/window/WindowNavigator.ts` | creates your page object on a window you have and makes it current; `makeCurrent(page)` is unchanged |
| `WindowNavigator` constructor | changed | same | registers the navigator, so page objects can find it |
| `PageComponent.windows()` | new | `src/pages/PageComponent.ts` | the scenario's window navigator, from any page object |
| `registerNavigator`, `navigatorOf` (internal) | new | `src/pages/window/navigators.ts` | keep each scenario's navigator |

### Step and setting

| Added | File |
|---|---|
| Step `When I click the back button` | `src/steps/common/common.steps.ts` |
| Setting `KEY_DELAY_MS=200` (`env.keyDelayMs`) | `env/common.env`, `src/config/env.ts` |

### Files

| File | New or changed |
|---|---|
| `src/pages/components/shared/Switches.ts` | new |
| `src/pages/window/navigators.ts` | new |
| `src/pages/components/shared/Switches.test.ts` | new, 4 tests |
| `src/pages/components/shared/Buttons.test.ts` | new, 2 tests |
| `docs/change.md` | new |
| `src/pages/components/shared/DateTimeFields.ts` | changed |
| `src/pages/components/shared/SharedComponents.ts` | changed |
| `src/pages/components/shared/Buttons.ts` | changed |
| `src/pages/PageComponent.ts` | changed |
| `src/pages/window/WindowNavigator.ts` | changed |
| `src/steps/common/common.steps.ts` | changed |
| `src/config/env.ts`, `env/common.env` | changed |
| `src/pages/components/shared/DateTimeFields.test.ts` | changed, 5 tests added |
| `src/pages/window/WindowNavigator.test.ts` | changed, 1 test added |
| `src/pages/PageComponent.test.ts` | changed, 1 test added |
| `README.md`, `docs/README.md`, `docs/page-objects.md`, `docs/windows.md`, `docs/running-tests.md` | changed: describe the above |

### How to use them

In a page object:

```ts
// a switch that makes the app set the time itself: turn it off, wait, then type
await this.shared().switches().turnOff('switch-test-id');
await this.shared().dateTimeFields().waitUntilSettled('start_time');
await this.shared().dateTimeFields().enterTime('start_time', '12:48');

// the Back button
await this.shared().buttons().goBack();

// open a window and work on it with its own page object
const opened = await this.windows().open(() => this.openButton.click(), 'Window Title');
return this.windows().makeCurrent(opened, OrdersPage);
```

`windows()` in a page object works only when a step of the scenario uses the `windows` fixture, which creates the
navigator. Otherwise it fails and says so: add `windows` to that step's fixtures.

If the app still loses digits, raise `KEY_DELAY_MS`, for example `KEY_DELAY_MS=300`.

## 2026-12-24: scripts for the @regression scenarios

| Script (root `package.json`) | New or changed | What it does |
|---|---|---|
| `bdd:test:regression` | new | runs the scenarios tagged `@regression`; for your machine |
| `bdd:ci:regression` | new | installs the packages and Chromium, then runs `bdd:test:regression` with `CI=true`; for a Linux pipeline only |

The pipeline runs `npm run bdd:ci:regression`. It needs `NAMESPACE` as an environment variable (dev-z is the default
environment). Tag at least one scenario `@regression`, or the run fails with "No tests found".

## How to make the changes of 2026-12-28 in another project

The code to copy by hand, one file at a time. Each step works without the others. In every file keep your own imports
and your own extra functions: change only what is shown.

| Step | File | Fixes |
|---|---|---|
| 1 | `AgGridFilters.ts` | filtering by "Item" also ticks "ItemX"; a value further down a long list is not found |
| 2 | `Dropdowns.ts` | a unit button with an icon is not found; `the list has no option ... It shows: []` |
| 3 | `Checkbox.ts` | the second kind of checkbox; `intercepts pointer events` |
| 4 | `Dialog.ts` | the modal box is not found |
| 5 | `DateTimeFields.ts` | parts marked with `data-cy` are not found |
| 6 | `PageLoad.ts`, `Buttons.ts` | a click that closes the window; loading failures that do not say why |
| 7 | your steps | a new window with the same title as Home |

### Step 1: `src/library/ui/aggrid/AgGridFilters.ts`

In `verify(header, value)`, find these lines:

```ts
// a long list shows only the values that fit: the search box shows the wanted one
if (search) await search.fill(value);
const item = filterItem(popup, value);
```

Replace them with:

```ts
const item = filterItem(popup, value);
// a long list shows only the values that fit: the search box, or scrolling, shows the wanted one
if (search && !(await item.isVisible())) {
    await search.fill(value);
    await untickFound(popup);
}
if (!(await shownWithin(item, SETTLE_MS))) await scrollTo(popup, item);
```

Then add this below `const SELECT_ALL_TEXT = '(Select All)';`, outside the class:

```ts
/** How long an open filter gets to react to a search. */
const SETTLE_MS = 700;

/** How long a filter's list gets to draw its values after each scroll. */
const DRAWN_MS = 150;

/** Whether an element shows within the time, without failing. */
async function shownWithin(item: Locator, timeout: number): Promise<boolean> {
    return item.waitFor({ timeout }).then(
        () => true,
        () => false,
    );
}

/**
 * Unticks the values a search found, when typing ticked them: some grids filter while you type, by every value that
 * holds the text (Item, ItemX and Item-2 for "Item").
 */
async function untickFound(popup: Locator | Page): Promise<void> {
    const selectAll = await selectAllOf(popup);
    const first = selectAll ?? filterItems(popup).first();
    const tickedByTyping = await expect
        .poll(async () => (await first.count()) > 0 && (await isTicked(first)), { timeout: SETTLE_MS })
        .toBe(true)
        .then(
            () => true,
            () => false,
        );
    if (!tickedByTyping) return;
    if (selectAll) await setTicked(selectAll, false, SELECT_ALL_TEXT);
    else if (!isWholeWindow(popup)) await untickAll(popup);
}

/** Scrolls an open filter's list down from its top until the value is drawn, or to its end if it never is. */
async function scrollTo(popup: Locator | Page, item: Locator): Promise<void> {
    if (!('page' in popup)) return;
    let fromTop = true;
    while (!(await item.isVisible()) && (await popup.evaluate(scrollList, fromTop))) {
        fromTop = false;
        await popup.page().waitForTimeout(DRAWN_MS);
    }
}

/**
 * In the browser: scrolls the filter's list to its top, or down by most of its height. False if there is no list to
 * scroll, or it was at its end already.
 */
function scrollList(popup: Element, fromTop: boolean): boolean {
    const list = [popup, ...popup.querySelectorAll('*')].find(
        (e) =>
            e.clientHeight > 0 &&
            e.scrollHeight > e.clientHeight + 1 &&
            /auto|scroll/.test(getComputedStyle(e).overflowY),
    );
    if (!list) return false;
    const before = list.scrollTop;
    list.scrollTop = fromTop ? 0 : before + Math.max(list.clientHeight * 0.8, 1);
    return fromTop || list.scrollTop > before;
}
```

Check it with a value that is part of another one ("Item" and "ItemX"), and with a value at the end of a long list. The
call stays the same: `await grid.filters().verify('Header 1', 'Item')`.

### Step 2: `src/pages/components/shared/Dropdowns.ts`

Add this constant above the class:

```ts
/** The options of a unit button's right-click list: AG Grid's menu, or the app's own list "Unit Menu". */
const UNIT_OPTIONS = ".ag-menu-option, [role='menuitem'], [aria-label='Unit Menu'] [role='option']";
```

Add this function to the class, above `unitOption`:

```ts
/**
 * The button with exactly this name, or with an element in it showing exactly this text: an icon beside the text
 * adds its title to the button's name ("Status: unknown Value A"). Never healed: another unit must not replace it.
 */
private unitButton(buttonText: string): Locator {
    const text = this.plainPage.getByText(buttonText, { exact: true });
    return this.plainPage
        .getByRole('button', { name: buttonText, exact: true })
        .or(this.plainPage.getByRole('button').filter({ has: text }))
        .locator('visible=true')
        .first();
}
```

In `unitOption`, replace the right click and the `const options = ...` line with:

```ts
await this.unitButton(buttonText).click({ button: 'right' });
const options = this.plainPage.locator(UNIT_OPTIONS).locator('visible=true');
```

The rest of `unitOption` stays. The option must be in your `OptionUnit`, with exactly the text the list shows. Check it
on a page with AG Grid's own menu and on one with the "Unit Menu" list.

### Step 3: `src/pages/components/shared/Checkbox.ts`

Nearly every function changed, so replace the whole file:

```ts
import { expect, Locator, Page } from '@playwright/test';
import { plainPage } from '../../../library/healing/HealingPage';

/**
 * The app's checkboxes, of both kinds (React Aria's `data-v2="checkbox"` and `.checkbox-container`), found by the whole
 * text of their label. The real input may be hidden, so its state is read from it but the visible label is clicked.
 * Never healed: a similar checkbox must not replace another. Checkboxes in a grid's rows are found with
 * `agGrid().elements(match, 'checkbox')` instead.
 *
 * @example
 * await this.shared().checkbox().check('Item A');
 * await this.shared().checkbox().verifyChecked('Item A');
 */
export class Checkbox {
    private readonly plainPage: Page;

    /**
     * @param page - the window to search
     */
    constructor(page: Page) {
        this.plainPage = plainPage(page);
    }

    /**
     * The checkbox input itself, so Playwright's `isChecked()` and `toBeChecked()` work on it. To tick it use
     * {@link check}, which also works when the input is hidden.
     *
     * @param label - the label's whole text, capitals included
     */
    byLabel(label: string): Locator {
        return this.plainPage.getByLabel(label, { exact: true }).and(this.plainPage.locator('input[type="checkbox"]'));
    }

    /**
     * Waits until the checkbox is ticked; never clicks.
     *
     * @throws Error if there is no such checkbox, or it stays unticked
     */
    async verifyChecked(label: string): Promise<void> {
        await expect(this.byLabel(label), `the checkbox "${label}" is ticked`).toBeChecked();
    }

    /**
     * Waits until the checkbox is there and not ticked; never clicks.
     *
     * @throws Error if there is no such checkbox, or it stays ticked
     */
    async verifyUnchecked(label: string): Promise<void> {
        await expect(this.byLabel(label), `the checkbox "${label}" is not ticked`).toBeChecked({ checked: false });
    }

    /**
     * Whether the checkbox is ticked now; waits only for the checkbox to be there.
     *
     * @throws Error if there is no such checkbox
     */
    async isChecked(label: string): Promise<boolean> {
        return this.byLabel(label).isChecked();
    }

    /**
     * Ticks the checkbox and checks it is; nothing is clicked if it is ticked already.
     *
     * @throws Error if there is no such checkbox, or it stays unticked
     */
    async check(label: string): Promise<void> {
        await this.set(label, true);
    }

    /**
     * Unticks the checkbox and checks it is; nothing is clicked if it is not ticked.
     *
     * @throws Error if there is no such checkbox, or it stays ticked
     */
    async uncheck(label: string): Promise<void> {
        await this.set(label, false);
    }

    /**
     * Clicks the label around the checkbox if it is not in the wanted state, then waits until it is. The label takes the
     * click whether the input is hidden or lies, invisible, over the text.
     */
    private async set(label: string, checked: boolean): Promise<void> {
        if ((await this.isChecked(label)) !== checked) {
            await this.byLabel(label).locator('xpath=ancestor::label[1]').click();
        }
        await (checked ? this.verifyChecked(label) : this.verifyUnchecked(label));
    }
}
```

`byLabel(label)` now returns the input, no longer the element around it: check any code of yours that uses it.

### Step 4: `src/pages/components/shared/Dialog.ts`

Replace only `root()`:

```ts
root(): Locator {
    return this.plainPage.locator('[role="dialog"][data-slot="dialog"], [data-testid="modal-box"].show');
}
```

### Step 5: `src/pages/components/shared/DateTimeFields.ts`

Replace only `part(groupId, type)`:

```ts
part(groupId: string, type: DateTimePart): Locator {
    return this.group(groupId).locator(`[data-type="${type}"], [role="spinbutton"][data-cy="${type}"]`);
}
```

When the id of the group is generated (`react-aria...`), pass the id of an element around that one field.

### Step 6: `src/pages/components/shared/PageLoad.ts` and `Buttons.ts`

In `PageLoad.ts`, add:

```ts
/**
 * Clicks an element that closes this window (a Send in a popup) and waits until it has closed.
 *
 * @param element - what to click
 * @throws Error if the window stays open
 */
async clickAndWaitForClose(element: Locator): Promise<void> {
    await Promise.all([this.plainPage.waitForEvent('close'), element.click()]);
}
```

In the same file, replace `waitUntilReady` with these three functions:

```ts
async waitUntilReady(timeout = env.guiOpenTimeoutMs): Promise<void> {
    try {
        await this.waitUntilLoaded(timeout);
    } catch (error) {
        if (!this.plainPage.isClosed() && !String(error).includes('has been closed')) throw error;
        throw new Error(
            `The window "${this.plainPage.url()}" was closed while waiting for it to finish loading. If the click ` +
                'before it closes the window, use clickAndWaitForClose instead of clickAndWait',
            { cause: error },
        );
    }
}

/** The three waits of {@link waitUntilReady}. */
private async waitUntilLoaded(timeout: number): Promise<void> {
    await this.plainPage.waitForLoadState('load', { timeout });
    await expect(
        this.plainPage.locator('body *').filter({ visible: true }).first(),
        `the window "${this.plainPage.url()}" shows something`,
    ).toBeVisible({ timeout });
    try {
        await expect(this.indicators(), `the window "${this.plainPage.url()}" has finished loading`).toHaveCount(
            0,
            { timeout },
        );
    } catch (error) {
        if (this.plainPage.isClosed()) throw error;
        const found = await this.visibleIndicators();
        throw new Error(
            `${(error as Error).message}\nLoading indicators still visible (PageLoad.INDICATORS):\n${found}`,
            { cause: error },
        );
    }
}

/** The loading indicators visible now, one per line, for the failure message; never fails itself. */
private async visibleIndicators(): Promise<string> {
    try {
        const found = await this.indicators().evaluateAll((elements) =>
            elements.map((element) => {
                const { visibility, opacity } = getComputedStyle(element);
                const { width, height } = element.getBoundingClientRect();
                const tag = (element.cloneNode(false) as Element).outerHTML.slice(0, 200);
                const size = `${Math.round(width)}x${Math.round(height)}`;
                return `${tag} [visibility=${visibility} opacity=${opacity} size=${size}]`;
            }),
        );
        return found.join('\n') || 'none any more: it went away just after the wait ended';
    } catch {
        return 'not known: the window is loading another page';
    }
}
```

In `Buttons.ts`, add:

```ts
/**
 * Clicks the button with this text, which closes the window, and waits until it has closed ({@link PageLoad}).
 *
 * @param text - the button's text
 * @throws Error if the window stays open
 */
async clickAndWaitForClose(text: string): Promise<void> {
    await new PageLoad(this.plainPage).clickAndWaitForClose(this.text(text));
}
```

Use `clickAndWaitForClose` for a button that closes its window, and `clickAndWait` for one that loads a page.

### Step 7: a new window with the same title as Home

Nothing to change in the framework. Leave the title out, so that the next new window is taken whatever its title, and
register the page object once:

```ts
const opened = await windows.current().shared().dropdowns().selectUnitAndOpen(windows, 'Value A', OptionUnit.VIEW);
await windows.makeCurrent(opened, CustomersPage);
```

With the title, `WindowNavigator` can take Home for the new window, because both have it. `switchTo(title)` cannot tell
them apart either. The page class must be one of the app's windows (`Window.ts`), or `pages.xxx()` does not find it later.

### After copying

1. Run the type check: `npm run bdd:typecheck`.
2. Copy the new tests too, if your project has unit tests: `AgGridChecks.test.ts`, `Dropdowns.test.ts`,
   `Checkbox.test.ts`, `Dialog.test.ts`, `DateTimeFields.test.ts`, `Buttons.test.ts` and `SharedComponents.test.ts`.
3. Run one scenario for each step you copied.
