# When a dropdown does not select

Checks to run, in order, when `shared().dropdowns().selectByTestId(...)` or `selectByLabel(...)` does not select a value. Put
them in the step, right before the select that fails, and read the output. Remove them once the cause is found.

The examples use the field `data-testid="type-dropdown"` and the value `Value A`: put in your own.

## 1. The error

| Message | Means |
|---|---|
| none, but the value did not change | the field showed that value already, so nothing was clicked |
| `The dropdown "type-dropdown" has no value "Value A". It shows: [...]` | the list opened (or not) without that option; the list shows what it had. **Compare the two texts letter by letter first**: `Item a` is not `Item A` |
| `strict mode violation` | more than one field or input matches |
| a failed `toHaveValue` | the option was clicked, but the field shows another text afterwards |

## 2. The window

`shared()` searches the window of the page object it is called on, not the current window.

```ts
const win = windows.current().window();
console.log('current window:', await win.title(), windows.current().constructor.name);
console.log('all windows:', await Promise.all(win.context().pages().map((p) => p.title())));
```

If `current window` is the one it was opened from, the new window was not made current: open it with
`windows.open(() => ..., 'Title')` or `selectUnitAndOpen(...)`. `GenericPage` is fine: the window has no page object.

## 3. The field

```ts
console.log('data-testid:', await win.locator('[data-testid="type-dropdown"]').count());
console.log('dropdowns:', await win.locator('.dropdownV2-container').count());
console.log('frames:', win.frames().length);
```

| Output | Fix |
|---|---|
| `data-testid: 0` | the field has no such `data-testid`: use `selectByLabel` with the label's whole text |
| `dropdowns: 0` and `frames` above 1 | the field is inside an iframe |
| `dropdowns: 0` and `frames: 1` | the window has not finished loading: call `verifyDisplayed()` first |

## 4. The list and the value

```ts
const field = win.locator('[data-testid="type-dropdown"]');
await field.getByTestId('dropdown-v2-input').click();
await win.waitForTimeout(1000);
for (const line of (await field.innerText()).split('\n')) console.log(`[${line}]`, line.trim() === 'Value A');
console.log('options:', await win.getByRole('option').allInnerTexts());
await win.keyboard.press('Escape');
```

The value must be the option's whole text: capitals, spaces and dashes count. The square brackets show spaces at the
ends.

| Output | Fix |
|---|---|
| no list at all | the click does not open it (maybe only the arrow does) |
| no line is `true`, nor is the value in `options` | the text differs: copy it from the bracketed line |
| a line is `true` | the value is right: go on with step 5 |

## 5. One step at a time

```ts
const input = field.getByTestId('dropdown-v2-input');
console.log('1 inputs:', await input.count(), 'value now:', await input.inputValue());
await input.click();
const option = field.locator('li').filter({ has: win.getByText('Value A', { exact: true }) });
console.log('2 list items:', await option.count());
await option.first().click();
console.log('3 value after:', await input.inputValue());
```

| Output | Means |
|---|---|
| `1` above 1 | more than one input matches |
| `2 list items: 0` | the value is not in an `li`, or not in the field: compare with `fieldOption` |
| `3 value after` differs from the value | the field shows the option in another way than the list, so the last check fails |

The code these steps follow is `selectIn` and `fieldOption` in
[`Dropdowns`](../src/pages/components/shared/Dropdowns.ts).
