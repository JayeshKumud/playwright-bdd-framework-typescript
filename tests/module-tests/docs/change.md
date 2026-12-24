# Changes

What changed in the framework, newest first: files, functions, and whether each is new or changed.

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

### In the Java framework, not ported

- `maximize()` and `resize()` on every page
- `component()` and `onCurrentWindow()`, and the `instlogger` example pages
- `RolePage`, `LoginPage` and `HomePage.open()`
- the FTP upload load test
