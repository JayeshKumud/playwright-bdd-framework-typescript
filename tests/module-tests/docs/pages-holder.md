# Why steps get page objects from `pages`

[`Pages`](../src/pages/Pages.ts), the `pages` fixture, is the one place where steps get their page objects from. You never
write `new PricePage(...)` in a step: you ask `pages.price()`.

```ts
When('I open the filter', async ({ pages }) => {
    await pages.price().openFilter();
});
```

## What you gain

| Advantage | In one line |
|---|---|
| One object per page | every step of a scenario gets the same page object |
| The right window | the page object searches the window it was built on |
| No `new` in steps | how page objects are built is written once, in `PageComponentFactory` |
| Created only when used | pages a scenario never uses are never built |
| Safe in parallel | each scenario has its own page objects |
| Nothing to clean up | page objects end with their scenario |
| Easy to find | type `pages.` and the editor lists every page |

**The right window** matters most. Every locator belongs to one browser window. When the app opens a new window,
`WindowNavigator` builds the page object on **that** window and `pages` returns it from then on:

```ts
await windows.switchToWindow(Window.PRICE_BOOKING);   // builds PricePage on the new window
await pages.price().openFilter();                     // searches the new window: found

await new PricePage(page).openFilter();               // `page` is the FIRST window: not found
```

So **open a window before you use its page**: `pages.price()` before that builds `PricePage` on the first window, where its
locators find nothing.

## Window pages and components

Only the page of a window comes from `pages`. A part of a page in its own class, a **component**, is created by the page
that shows it, so it always searches that page's window.

| Kind | Example | Created by |
|---|---|---|
| **Window page** | a page of the first window (`FIRST_WINDOW_PAGES` in [`PageComponentFactory.ts`](../src/pages/PageComponentFactory.ts)) or of another window (`WINDOW_PAGES` in [`Window.ts`](../src/pages/window/Window.ts)) | `pages`, or `WindowNavigator` for a window it opened |
| **Component** | `ChartComponent`, a panel or dialog of a page | its page: `this.component(ChartComponent)` |
| **Component of a component** | `DateRangePanel` inside `ChartComponent` | its component: `this.component(DateRangePanel)` |

```ts
// ItemsPage, a window page: its parts are methods
chart(): ChartComponent {
    return this.component(ChartComponent);        // on ItemsPage's window
}

// ChartComponent, a component: its own parts the same way
dateRange(): DateRangePanel {
    return this.component(DateRangePanel);        // still ItemsPage's window
}

// a step, through the window page
await pages.items().chart().dateRange().enterStart('00:25');

// a step used on several windows: the window the scenario is on now
await pages.onCurrentWindow(DateRangePanel).enterStart('00:25');
```

- **A component is a `PageComponent` too**, so it has `shared()`, `agGrid()` and `windows()`.
- **A component keeps no state.** `component(...)` makes a new object each time; a value a later step needs goes in the
  `data` fixture.
- **`pages.get(ChartComponent)` fails** with "ChartComponent is a component, not the page of a window ...". Kept in `pages`, it
  would be built on the first window and find nothing on any other.

A worked example is in [`src/pages/instlogger`](../src/pages/instlogger): the window page `TestInstLoggerPage` has the
component `TestEditor`, which has `TestGMComponent` (reads chart data) and `TestRightPanel` (enters a time).

## Adding a page

1. **List it:** a page shown in the first window goes in `FIRST_WINDOW_PAGES`; a page of another window goes in `Window` and
   `WINDOW_PAGES`. Without this `pages.get(...)` refuses it.
2. **Give it a method in `Pages`:**

```ts
/** The Items window; open it with `windows.switchToWindow(Window.ITEMS)`. */
items(): ItemsPage {
    return this.get(ItemsPage);
}
```

How to write the page object itself is in [page-objects.md](page-objects.md).
