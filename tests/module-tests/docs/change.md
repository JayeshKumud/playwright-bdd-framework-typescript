# Changes

What changed in the framework, newest first: files, functions, and whether each is new or changed.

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
