# Windows: which function to use

A scenario often has several browser windows (tabs) open: Home, <Price>, <Items> Window, a report popup. The
`windows` fixture, a [`WindowNavigator`](../src/pages/window/WindowNavigator.ts), knows which one the scenario is
**on**: the **current window**. Every grid step and `windows.current()` use that window.

## In one line each

| Function | In one line | Opens a window? | Changes the current window? | Returns |
|---|---|---|---|---|
| `current()` | **Which window am I on** | no | no | the page object |
| `switchToWindow(Window.X)` | **Go to an app window by name, opening it if needed** | if it is not open | yes | the page object |
| `open(action, title)` | **Open a window with your own action and go to it** | your action does | yes | the browser page |
| `switchTo(title)` | **Go to a window that is already open, by title** | never | yes | the browser page |
| `window(title)` | **Find an open window by title, without going to it** | never | no | the browser page |
| `isOpen(title)` | **Is this window open right now** (`Window.X` or a title): never waits or fails | never | no | true or false |
| `isLoaded(title)` | **Is it open and finished loading right now**: never waits or fails | never | no | true or false |
| `closeWindow(title)` | **Close a window**: an app window (`Window.X`), one by title, or the current one (no title) | never | only if it was the closed one: then Home | the page object that is current now |
| `makeCurrent(window, PageClass)` | **Work on a window you have, with your own page object** | never | yes | the page object |

From a page object, `this.windows()` is the same navigator. A step of the scenario must use the `windows` fixture,
which creates it.

**A window's size**, from any page object: `await page.maximize()` maximizes its window (headed runs only),
`await page.resize()` makes the page fill it, and `await page.resize(1600, 900)` gives it that size.

Helpers inside the navigator, which you don't call yourself:

| Function | In one line |
|---|---|
| `makeCurrent(page)` | **Make this page object's window current** (used by all the "go to" functions above) |
| `windowWithTitle(title)` | **Is this title an app window?** `'<Price>'` → `Window.<PRICE_WINDOW>`; `'Report'` → none |
| `findByTitle(tabs, title)` | **Find a tab by title**, or fail with `No open window has the title "..."` |
| `pageObjectOf(window)` | **Which page object belongs to this window** (a `PricePage`, the home page, or a `GenericPage`) |
| `findOpened(...)` | **Which window did the action open**: a new tab, an open one reused, or the same tab with a new page |
| `titleOf(page)` | **A window's title, safely**: `""` while it loads or closes, instead of an error |

**Page object or browser page?** A page object (`PricePage`) has the page's locators and methods, and `agGrid()`. A
browser page (Playwright's `Page`) is the raw tab: `page.getByRole(...)`, `expect(page).toHaveTitle(...)`.

## Which one do I need?

```
Is the window one of the app's (in Window.ts)?
├── yes ─────────────────────────────────────────────► switchToWindow(Window.X)     (opens it if needed)
└── no
    ├── I open it myself (a click, a goto) ─────────► open(() => ..., 'Title')
    └── it is already open (the app opened it)
        ├── and I want to work in it ───────────────► switchTo('Title')
        └── I only want to look at it ──────────────► window('Title')
```

In a feature you need none of them: `When I open the <Price> window` and `When I switch to the "<Price>"
window` call `switchToWindow`. They are for your own steps and page objects.

## Working with several windows: questions and answers

**In short:** open each window once through `windows`, then call `pages.xxx()` whenever you like. Every page object
remembers its own window, so its actions go there, whichever window is current or in front.

```ts
await windows.switchToWindow(Window.<PRICE_WINDOW>);   // window A: opened, registered and current
await pages.price().openItemsWindow();                 // window B: your own method, opens it by a click (below)

await pages.price().openFilter();                      // runs in window A
await pages.items().search('Item A');                  // runs in window B
await pages.price().openFilter();                      // window A again: no switching
```

### How do I open a window?

| The window opens | Use |
|---|---|
| from the dropdown | `windows.switchToWindow(Window.<PRICE_WINDOW>)` |
| by a click | `windows.open(...)`, see [the same page, opened from the dropdown or by a click](#the-same-page-opened-from-the-dropdown-or-by-a-click) |
| on its own, the app opened it | `windows.switchTo('Window Title')`, once it is open |

### When do I make a window current?

**Once, when it opens.** `switchToWindow`, `open` and `switchTo` do it for you. Only a window whose title is not exactly
the one in `Window` (a suffix, for example) needs `makeCurrent(opened, PricePage)` as well. This also registers the page
object, so `pages.price()` finds it from then on. The scenario's first window needs nothing.

**Again, only for what names no page:**

| You use | Which window | Make it current first? |
|---|---|---|
| `pages.price().openFilter()`, any method of a page object | that page's own | no |
| `pages.price().window().screenshot()` | that page's own | no |
| `windows.current()` | the current one | yes |
| `pages.onCurrentWindow(ChartComponent)` | the current one | yes |
| the shared grid steps in a feature | the current one | yes |
| the screenshots taken for the report | the current one | yes |

To go back to a window that is open: `await windows.makeCurrent(pages.price())`, whatever its title.

### When do I call `makeCurrent`, and when not?

Calling a page's method **uses** its window. `makeCurrent` **moves** the scenario to it, for the steps that come after.

| Situation | Call `makeCurrent`? |
|---|---|
| a click opened a window whose title has a suffix | **yes**, once: `windows.makeCurrent(opened, PricePage)` |
| the next step is a shared one (`onCurrentWindow`, `windows.current()`, a grid step) and the scenario is on another window | **yes**: `windows.makeCurrent(pages.price())` |
| you went to another window for a check, and shared steps go on with the first one | **yes**, back to the first one |
| you call a page's own method: `pages.price().openFilter()` | no |
| you just called `switchToWindow`, `switchTo` or `open` with the exact title | no, they did it |

In a step use the `windows` fixture; in a page object, `this.windows()` is the same navigator.

```ts
// a step followed by shared steps: from here the scenario is on <Price>
const price = await windows.makeCurrent(pages.price());
await price.openFilter();

// a shared step, for a component that several pages use: it runs on the window the scenario is on
await pages.onCurrentWindow(ChartComponent).verifyDisplayed();

// a step for one page: it names the page, so the current window does not matter
await pages.price().component(ChartComponent).verifyDisplayed();
```

A typical mistake: the scenario works on <Price>, goes to <Items>, and then runs the shared step for <Price> again. The
current window is still <Items>, so the shared step looks there and finds nothing. Go back first: `When I switch to the
"<Price>" window`, or `makeCurrent` in the step before.

**Do not put `makeCurrent` in the getters of `Pages`** (`price()`, `items()`). Any look at another page, even a short
check, would then move the scenario, and the next shared step would run on the wrong window. Keep the getters plain and
move in the step, where it can be seen.

### What if more windows are open?

- **Windows of different pages:** nothing to do. `pages.price()` and `pages.items()` each use their own.
- **Two windows of the same page:** `pages.price()` is only the one made current **last**. Keep each page object in a
  variable to use both in one step:

```ts
const first = await windows.makeCurrent(openedA, PricePage);
const second = await windows.makeCurrent(openedB, PricePage);
await first.openFilter();    // window A
await second.openFilter();   // window B
```

- **The current window was closed:** Home is current again. Do not use the closed window's page object: open the window
  again first.

### How do I reach a page's methods?

| Call | Use it |
|---|---|
| `pages.price().openFilter()` | **normally**, in any step |
| `windows.current().shared()...`, `windows.current().agGrid()...` | in a step that works on any window |
| `pages.onCurrentWindow(ChartComponent)` | for a part of a page shown in several windows |
| the page object that `switchToWindow` or `makeCurrent` returned | in the same step, or with two windows of one page |

`pages.price()` needs two things: `PricePage` in `Window` and `WINDOW_PAGES` (or in `FIRST_WINDOW_PAGES` for a page of the
first window), and a method in `Pages` that returns `this.get(PricePage)`.

### What not to do

| Do not | Why | Do instead |
|---|---|---|
| use `pages.price()` before its window is open | it is built on the **first** window and finds nothing | open the window first |
| `new PricePage(page)` in a step | `page` is the first window, and the page object is not registered | `pages.price()` |
| `makeCurrent(this.window(), PricePage)` in the page that opens it | `this.window()` is the window you are **leaving** | pass the `Page` that `open(...)` returned |
| click the button, then call `makeCurrent` with no `open(...)` | nothing waits for the new window | `windows.open(() => button.click())` |
| `open(action, '<Price>')` or `switchTo('<Price>')` when the title has a suffix | titles must match exactly | `open(action)`, then `makeCurrent` |
| `makeCurrent` before every action | not needed: page objects know their window | call the page's method |
| forget `await` on `open`, `makeCurrent` or `switchToWindow` | the next line runs before the window is there | `await` each of them |
| keep a page object in a variable outside the step | it stays on the old window after the window is opened again | call `pages.price()` each time |

### It still does not find the element

Print these right before the line that fails:

```ts
const used = pages.price().window();
console.log('used by the page object:', await used.title());
console.log('all open windows:', await Promise.all(used.context().pages().map((p) => p.title())));
console.log('found:', await used.locator('YOUR_SELECTOR').count(), 'frames:', used.frames().length);
```

| Output | Cause |
|---|---|
| `used by the page object` is another window | the window was not registered: see "When do I make a window current?" |
| the right window, `found: 0`, `frames` above 1 | the element may be in an iframe: use `frameLocator(...)` |
| the right window, `found: 0`, `frames: 1` | the selector is wrong, or the page is still loading: call `verifyDisplayed()` first |
| the right window, `found: 1` | the locator in the page object differs from the selector you tried |

### `Target page, context or browser has been closed`

The window closed while Playwright was still working in it. The call log shows how far it got: only `waiting for
locator(...)` means the element had not been found yet. Print this right before the line that fails, and do not touch
the browser during the run:

```ts
const now = windows.current().window();
now.on('close', () => console.log('CLOSED: the current window'));
now.on('crash', () => console.log('CRASHED: the current window'));
now.context().browser()?.on('disconnected', () => console.log('BROWSER CLOSED'));
for (const p of now.context().pages())
    console.log(p === now ? 'CURRENT' : 'other', p.url(), 'found:', await p.locator('YOUR_SELECTOR').count());
```

| Output | Cause |
|---|---|
| `CURRENT` finds 0, another window finds 1 | the scenario is on the wrong window: `switchToWindow` first |
| `CLOSED` only | the application or a step closed it: see [a click that closes the window](page-objects.md#a-click-that-closes-the-window) |
| `CRASHED` or `BROWSER CLOSED` | the browser crashed, or it was closed by hand or by the run being stopped |

## The same page, opened from the dropdown or by a click

Opening differs; using the page is the same, `pages.price()`.

| The window opens | Open it with |
|---|---|
| from the dropdown | `windows.switchToWindow(Window.<PRICE_WINDOW>)` |
| by a click, its title exactly the one in `Window` | `windows.open(() => button.click(), '<Price>')` |
| by a click, its title with a suffix or changing | `windows.open(() => button.click())`, then `makeCurrent(opened, PricePage)` |

```ts
// a page object method that opens <Price> for one item: "<Price> - Item A"
async openPrice(): Promise<PricePage> {
    const opened = await this.windows().open(() => this.priceButton.click());   // no title: any new window
    return this.windows().makeCurrent(opened, PricePage);
}

// a later step, whichever way the window was opened
await pages.price().openFilter();
```

- `pages.price()` is the `PricePage` made current **last**, also after switching to another window.
- To go back to a window whose title has a suffix: `windows.makeCurrent(pages.price())`. `switchTo` needs the exact title.
- The page class must be in `Window` and `WINDOW_PAGES`, also if only a click opens it; otherwise `pages.get(...)` refuses it.
- Without a title only a **new** window is found. For a page that replaces another in the same tab, give the exact title.
- `makeCurrent` checks nothing: call `verifyDisplayed()` to wait for the page. If that checks the exact title, it fails for
  a title with a suffix.

## `current()`: which window am I on

The page object of the window the scenario last opened or switched to. At the start, that is Home. It never opens
or switches anything.

```ts
windows.current();                        // a HomePage at the start
await windows.switchToWindow(Window.<PRICE_WINDOW>);
windows.current();                        // now a PricePage
await windows.current().agGrid().waitUntilLoaded();   // the Price grid
```

## `switchToWindow(Window.X)`: go to an app window by name, opening it if needed

What the steps use, for the windows listed in [`Window.ts`](../src/pages/window/Window.ts).

1. **Already open?** It just switches: no click. That includes a window opened by other code or the app: any open
   window showing the title is reused. If the current window was closed, `current()` is the home page again.
2. **Not open?** It opens it from the **current window's** dropdown, waits for it and checks it (its title, then
   its page object's `verifyDisplayed()`).
3. Either way the window becomes current, and you get its page object.

```ts
const price = await windows.switchToWindow<PricePage>(Window.<PRICE_WINDOW>);   // opens Price from Home's dropdown
await windows.switchToWindow(Window.<ITEMS_WINDOW>);                           // opens it from Price's dropdown
await windows.switchToWindow(Window.<PRICE_WINDOW>);                            // already open: only switches back
await windows.switchToWindow(Window.HOME);                                  // back to the first window
```

Opening from the current window matters: a window whose option is only in Price's dropdown must be opened while
Price is current.

## `open(action, title)`: open a window with your own action and go to it

For a window the dropdown does not open: a link, a tile, a URL. You pass what opens it; the navigator waits for
the window that appears, checks its title and makes it current.

```ts
await windows.open(() => pages.home().page.getByRole('link', { name: 'Report' }).click(), 'Report');
await windows.open(() => page.goto(priceUrl), '<Price>');   // an app window: windows.current() is a PricePage
```

It finds the window in any of three ways, and logs which:

| What happened | Log |
|---|---|
| a new tab opened | `[WINDOW] "Report" opened a new window from "Home"` |
| a tab already open has that title | `[WINDOW] "Report" is an already open window (reused), not a new one` |
| the same tab now shows that title | `[WINDOW] "Report" replaced "Home" in the same window` |

If none happens within `NAVIGATION_TIMEOUT_MS`, it fails and lists the titles of the open windows. More:
[Windows opened by URL or by your own click](page-objects.md#windows-opened-by-url-or-by-your-own-click).

## `switchTo(title)`: go to a window that is already open, by title

For a window that is open but that the navigator did not open: a popup the app opened by itself, a redirect.

1. It finds the window with `window(title)` (below).
2. It gives it the right page object. If the title is an app window, it gets that window's page object (a
   `PricePage` for `<Price>`); the first tab is Home; anything else is a `GenericPage`.
3. It makes it current.

It **never opens** a window: if none has the title, it fails with `No open window has the title "..."`.

```ts
// after a login, the app itself opened Price in a new tab
await windows.switchTo('<Price>');          // windows.current() is now a PricePage
await windows.switchToWindow(Window.<PRICE_WINDOW>);   // it is known now: switches, does not open a second one
```

`switchTo` and `switchToWindow` compared:

| | `switchToWindow(Window.<PRICE_WINDOW>)` | `switchTo('<Price>')` |
|---|---|---|
| Takes | a name from `Window.ts` | any window title |
| Window not open | opens it from the dropdown | fails |
| Checks | title and `verifyDisplayed()` | only that it exists |
| Returns | the page object | the browser page |

## `window(title)`: find an open window by title, without going to it

Returns the browser page of an open window, and **leaves the current window as it is**. It looks first in the
windows the navigator opened, then in every open tab.

```ts
// on Price, check the report popup, and stay on Price
const report = await windows.window('Report');
await expect(report.getByRole('heading', { name: 'Summary' })).toBeVisible();
windows.current();   // still the PricePage: grid steps still use the Price grid
```

Use it to read or check something in another window. To act there for several steps, use `switchTo` instead.

## `isOpen(title)` and `isLoaded(title)`: just look

```ts
if (await windows.isOpen(Window.<PRICE_WINDOW>)) await windows.closeWindow(Window.<PRICE_WINDOW>);
```

They answer for this moment only: right after a click that opens a window the answer can still be false.
`switchToWindow` and `open` wait for the window and for its loading, and fail if it does not come. In a feature,
`When I check whether the "<Price>" window is open` writes both answers to the log and the report and never fails.

## `closeWindow(title)`: close a window

```ts
await windows.closeWindow(Window.<PRICE_WINDOW>);   // an app window
await windows.closeWindow('Report');                // any open window, by its title
await windows.closeWindow();                        // the current window
```

In a feature: `When I close the "<Price>" window` or `When I close the current window`.

- **Closing the window the scenario is on goes to Home**, also when it was opened from another window: use
  `switchToWindow` to go back to that one. Closing another window changes nothing else.
- **The scenario's first window cannot be closed**, and a title no open window has fails.
- **Data not saved in the window is lost** without a question.
- **Not needed to clean up**: all windows close when the scenario ends.

## The helpers, by example

```ts
windowWithTitle('<Price>');   // Window.<PRICE_WINDOW>: an app window, so switchTo gives it a PricePage
windowWithTitle('Home');         // undefined: Home is always the scenario's first tab, never found by title
windowWithTitle('Report');       // undefined: not an app window, so switchTo gives it a GenericPage

await findByTitle(tabs, 'Report');   // the first tab titled "Report", or: No open window has the title "Report"
await titleOf(closingTab);           // "" instead of an error
```

## Things to know

- **A window's name in `Window.ts` is also its title.** `switchToWindow` checks it; `switchTo` and `window` find it.
- **One window, one page object.** Coming back to a window gives the same page object, so a grid picked there
  (`I use the grid with column ...`) is still picked.
- **A window replaced in the same tab** (opening Unique Window from <Price> loads it into the Price tab) is a new
  page: going back to Price opens it again.
- **Each scenario has its own windows.** Nothing is shared between scenarios or workers.

See also: [multiple-grids.md](multiple-grids.md) (grids on several windows) and
[page-objects.md](page-objects.md#windows-popups-windows).
