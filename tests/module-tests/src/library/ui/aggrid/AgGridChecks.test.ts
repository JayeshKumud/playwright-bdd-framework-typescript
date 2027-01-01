import { expect, Page, test } from '@playwright/test';
import { AgGrid } from './AgGrid';

/**
 * A small grid in AG Grid's markup: a Select checkbox, Name and Email columns with filter buttons, and a resize
 * handle on the right edge of Name that resizes it as the mouse drags it, within its data-min and data-max, as AG
 * Grid's do with a column's minWidth and maxWidth.
 */
const AG_GRID = `
  <style>.ag-header-cell, .ag-cell { display: inline-block; width: 100px; } .ag-header-cell { position: relative; } .ag-header-cell-resize { position: absolute; right: 0; top: 0; width: 6px; height: 100%; }</style>
  <div class="ag-root-wrapper">
    <div class="ag-header">
      <div class="ag-header-cell" col-id="select"><span class="ag-header-cell-text">Select</span></div>
      <div class="ag-header-cell" col-id="name" data-min="60" data-max="250"><span class="ag-header-cell-text">Name</span>
        <button class="ag-header-cell-filter-button" onclick="this.dataset.clicked='yes'">F</button><span class="ag-header-cell-resize"></span></div>
      <div class="ag-header-cell" col-id="email"><span class="ag-header-cell-text">Email</span>
        <button class="ag-header-cell-filter-button">F</button></div>
    </div>
    <div class="ag-center-cols-container">
      <div class="ag-row" row-index="0"><div class="ag-cell" col-id="select"><input type="checkbox"></div>
        <div class="ag-cell" col-id="name">Ada Lovelace</div><div class="ag-cell" col-id="email"><a href="#ada" onclick="this.dataset.clicked='yes'">ada@example.com</a></div></div>
      <div class="ag-row" row-index="1"><div class="ag-cell" col-id="select"><input type="checkbox"></div>
        <div class="ag-cell" col-id="name">Alan Turing</div><div class="ag-cell" col-id="email"><a href="#alan">alan@example.com</a></div></div>
    </div>
  </div>
  <script>
    for (const handle of document.querySelectorAll('.ag-header-cell-resize')) {
      handle.addEventListener('mousedown', (down) => {
        down.preventDefault(); // as AG Grid: a resize selects no text
        const cell = handle.closest('.ag-header-cell');
        const start = cell.getBoundingClientRect().width;
        const min = Number(cell.dataset.min || 0), max = Number(cell.dataset.max || Infinity);
        const move = (e) => { cell.style.width = Math.min(max, Math.max(min, start + e.clientX - down.clientX)) + 'px'; };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', () => document.removeEventListener('mousemove', move), { once: true });
      });
    }
  </script>`;

/** The same grid as a plain table, whose locator file has no resize handle and no filter button. */
const TABLE = `
  <table id="customers-table"><thead><tr><th>Name</th><th>Email</th></tr></thead>
    <tbody><tr><td>Ada Lovelace</td><td>ada@example.com</td></tr></tbody></table>`;

/** A header cell of {@link FILTER_GRID}, with its filter button. */
const filterHeader = (header: string) =>
    `<div class="ag-header-cell" col-id="${header.toLowerCase()}"><span class="ag-header-cell-text">${header}</span>` +
    `<button class="ag-header-cell-filter-button">F</button></div>`;

/**
 * A filterable grid in AG Grid's markup: a filter button opens a popup (.ag-filter) with a checkbox for each of the
 * column's values; rows filtered out leave the page, as AG Grid's do. Escape closes the popup. Without (Select All),
 * no value is ticked at first and none ticked shows every row. With window.selectAll set first
 * ({@link SELECT_ALL_GRID}), it is AG Grid's set filter: every value ticked at first, a "(Select All)" checkbox that
 * ticks or unticks them all and is part ticked when some are, only ticked values shown, and a search box: its list
 * shows the first value only (a long list shows the values that fit) until a search narrows it. With window.broken
 * set, the Count filter does nothing.
 */
const FILTER_GRID = `
  <div class="ag-root-wrapper">
    <div class="ag-header">${['Name', 'Time', 'Count'].map(filterHeader).join('')}</div>
    <div class="ag-center-cols-container"></div>
  </div>
  <div class="ag-filter" hidden></div>
  <script>
    const rows = [
      { name: 'Ada', time: '21:01', count: '251' },
      { name: 'Alan', time: '09:15', count: '251' },
      { name: 'Grace', time: '21:01', count: '300' },
    ];
    const keys = ['name', 'time', 'count'];
    const valuesOf = (k) => [...new Set(rows.map((r) => r[k]))];
    const chosen = {};
    for (const k of keys) chosen[k] = new Set(window.selectAll ? valuesOf(k) : []);
    const render = () => {
      // broken: the grid ignores the Count filter, whatever its checkboxes say
      const filtered = keys.filter((k) => !(k === 'count' && window.broken));
      const shown = rows.filter((r) => filtered.every((k) => (window.selectAll ? chosen[k].has(r[k]) : chosen[k].size === 0 || chosen[k].has(r[k]))));
      document.querySelector('.ag-center-cols-container').innerHTML = shown
        .map((r, i) => '<div class="ag-row" row-index="' + i + '">' +
          keys.map((k) => '<div class="ag-cell" col-id="' + k + '">' + r[k] + '</div>').join('') +
          '</div>')
        .join('');
    };
    render();
    const popup = document.querySelector('.ag-filter');
    let searched = '';
    const draw = (k) => {
      const all = valuesOf(k);
      const listed = window.selectAll ? all.filter((v) => v.includes(searched)).slice(0, searched ? undefined : 1) : all;
      const part = chosen[k].size > 0 && chosen[k].size < all.length;
      if (window.tree) {
        // as AG Grid: each tree item named its text and "Filter Value", its text in a label inside it; with
        // treeCheckbox, also a checkbox "Press SPACE to toggle" inside it, the only thing that ticks it
        const box = window.treeCheckbox
          ? '<input type="checkbox" aria-label="Press SPACE to toggle" style="opacity: 0">' : '';
        const item = (data, on, text) => '<div role="treeitem" ' + data + ' aria-checked="' + on +
          '" aria-label="' + text + ' Filter Value"><span class="ag-icon"></span><span>' + text + '</span>' + box + '</div>';
        popup.querySelector('.list').innerHTML =
          '<div role="tree">' +
          item('data-all="yes"', part ? 'mixed' : chosen[k].size === all.length, '(Select All)') +
          listed.map((v) => item('data-v="' + v + '"', chosen[k].has(v), v)).join('') +
          '</div>';
        for (const input of popup.querySelectorAll('[role=treeitem] input')) {
          const state = input.closest('[role=treeitem]').getAttribute('aria-checked');
          input.checked = state === 'true';
          input.indeterminate = state === 'mixed';
        }
        return;
      }
      popup.querySelector('.list').innerHTML =
        (window.selectAll ? '<label><input type="checkbox" data-all="yes">(Select All)</label>' : '') +
        listed.map((v) => '<label><input type="checkbox" data-v="' + v + '">' + v + '</label>').join('');
      for (const box of popup.querySelectorAll('input')) {
        if (box.dataset.all) {
          box.checked = chosen[k].size === all.length;
          box.indeterminate = chosen[k].size > 0 && chosen[k].size < all.length;
        } else box.checked = chosen[k].has(box.dataset.v);
      }
    };
    for (const button of document.querySelectorAll('.ag-header-cell-filter-button')) {
      button.addEventListener('click', () => {
        const k = button.closest('.ag-header-cell').getAttribute('col-id');
        searched = '';
        popup.innerHTML = (window.selectAll ? '<div class="ag-mini-filter"><input placeholder="Search..."></div>' : '') +
          '<div class="list"></div>';
        const search = popup.querySelector('.ag-mini-filter input');
        if (search) search.oninput = () => { searched = search.value; draw(k); };
        draw(k);
        const set = (target, on) => {
          if (target.dataset.all) chosen[k] = new Set(on ? valuesOf(k) : []);
          else if (on) chosen[k].add(target.dataset.v);
          else chosen[k].delete(target.dataset.v);
          draw(k);
          render();
        };
        popup.onchange = (e) => {
          if (e.target.matches('input[type=checkbox]')) set(e.target.closest('[data-v], [data-all]'), e.target.checked);
        };
        popup.onclick = (e) => {
          const item = e.target.closest('[role=treeitem]');
          if (item && !window.treeCheckbox) set(item, item.getAttribute('aria-checked') !== 'true');
        };
        popup.hidden = false;
      });
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') popup.hidden = true; });
  </script>`;

/** {@link FILTER_GRID} as AG Grid's set filter: every value ticked at first, and a "(Select All)" checkbox. */
const SELECT_ALL_GRID = '<script>window.selectAll = true;</script>' + FILTER_GRID;

/**
 * {@link SELECT_ALL_GRID} as a tree list filter: its values, and "(Select All)", are tree items (role treeitem) with
 * aria-checked, and no checkbox. As AG Grid, each is named its text and "Filter Value" ("09:15 Filter Value"), its
 * text in a label inside it.
 */
const TREE_GRID = '<script>window.selectAll = true; window.tree = true;</script>' + FILTER_GRID;

/**
 * {@link TREE_GRID} as AG Grid builds it: each tree item holds a checkbox labelled "Press SPACE to toggle", and only
 * a click on that checkbox ticks or unticks the item (a click on its text does nothing).
 */
const TREE_CHECKBOX_GRID = '<script>window.treeCheckbox = true;</script>' + TREE_GRID;

/**
 * A grid whose Created column holds dates (22/03/2024) and whose filter is AG Grid's tree list by year: "(Select
 * All)", 2023 and 2024 as tree items, each ticked only by the checkbox "Press SPACE to toggle" inside it. Ticking a
 * year shows the rows of that year; when every year listed is ticked, "(Select All)" shows ticked too.
 */
const DATE_TREE_GRID = `
  <div class="ag-root-wrapper">
    <div class="ag-header">${['Name', 'Created'].map(filterHeader).join('')}</div>
    <div class="ag-center-cols-container"></div>
  </div>
  <div class="ag-filter" hidden></div>
  <script>
    const rows = [['Ada', '22/03/2024'], ['Alan', '05/01/2023'], ['Grace', '14/07/2024']];
    const years = ['2023', '2024'];
    let chosen = new Set(years);
    let searched = '';
    const year = (date) => date.slice(-4);
    const render = () => {
      document.querySelector('.ag-center-cols-container').innerHTML = rows
        .filter(([, created]) => chosen.has(year(created)))
        .map(([name, created], i) => '<div class="ag-row" row-index="' + i + '"><div class="ag-cell" col-id="name">' +
          name + '</div><div class="ag-cell" col-id="created">' + created + '</div></div>')
        .join('');
    };
    const popup = document.querySelector('.ag-filter');
    const item = (data, text, on) => '<div role="treeitem" ' + data + ' aria-label="' + text + ' Filter Value"><span>' +
      text + '</span><input type="checkbox" aria-label="Press SPACE to toggle"' + (on ? ' checked' : '') + '></div>';
    const draw = () => {
      const listed = years.filter((y) => y.includes(searched));
      popup.querySelector('.list').innerHTML = '<div role="tree">' +
        item('data-all="yes"', '(Select All)', listed.every((y) => chosen.has(y))) +
        listed.map((y) => item('data-v="' + y + '"', y, chosen.has(y))).join('') + '</div>';
    };
    document.querySelector('[col-id=created] .ag-header-cell-filter-button').addEventListener('click', () => {
      searched = '';
      popup.innerHTML = '<div class="ag-mini-filter"><input placeholder="Search..."></div><div class="list"></div>';
      popup.querySelector('.ag-mini-filter input').oninput = (e) => { searched = e.target.value; draw(); };
      popup.onchange = (e) => {
        const target = e.target.closest('[data-v], [data-all]');
        if (!target) return;
        const listed = years.filter((y) => y.includes(searched));
        for (const y of target.dataset.all ? listed : [target.dataset.v]) {
          if (e.target.checked) chosen.add(y); else chosen.delete(y);
        }
        draw();
        render();
      };
      draw();
      popup.hidden = false;
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') popup.hidden = true; });
    render();
  </script>`;

/** A header cell of {@link SORTABLE_GRID}, unsorted. */
const sortableHeader = (header: string) =>
    `<div class="ag-header-cell" col-id="${header.toLowerCase()}" aria-sort="none">` +
    `<span class="ag-header-cell-label"><span class="ag-header-cell-text">${header}</span></span></div>`;

/**
 * A sortable grid in AG Grid's markup: a click on a header label goes none, ascending, descending, none, sets
 * aria-sort, and moves the rows by their row-index only, leaving the row elements where they are, as AG Grid does.
 */
const SORTABLE_GRID = `
  <div class="ag-root-wrapper">
    <div class="ag-header">${['Id', 'Created', 'Name', 'Code'].map(sortableHeader).join('')}</div>
    <div class="ag-center-cols-container"></div>
  </div>
  <script>
    const data = [
      { id: '10', created: '05/01/2026', name: 'grace', code: 'C3:55' },
      { id: '2', created: '31/12/2025', name: 'Ada', code: 'A1:21' },
      { id: '1,250', created: '20/01/2026', name: 'Émile', code: 'A1:3' },
      { id: '7', created: '02/03/2026', name: 'alan', code: 'C10:1' },
    ];
    const container = document.querySelector('.ag-center-cols-container');
    const rows = data.map((d, i) => {
      const row = document.createElement('div');
      row.className = 'ag-row';
      row.setAttribute('row-index', String(i));
      row.innerHTML = Object.entries(d).map(([k, v]) => '<div class="ag-cell" col-id="' + k + '">' + v + '</div>').join('');
      container.appendChild(row);
      return { row, d };
    });
    const numeric = (v) => Number(v.replace(/,/g, ''));
    const date = (v) => { const [dd, mm, yy] = v.split('/'); return yy + mm + dd; };
    const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    const compare = {
      id: (a, b) => numeric(a) - numeric(b),
      created: (a, b) => date(a).localeCompare(date(b)),
      name: (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }),
      code: (a, b) => natural.compare(a, b),
    };
    const next = { none: 'ascending', ascending: 'descending', descending: 'none' };
    for (const cell of document.querySelectorAll('.ag-header-cell')) {
      cell.querySelector('.ag-header-cell-label').addEventListener('click', () => {
        const key = cell.getAttribute('col-id');
        const state = next[cell.getAttribute('aria-sort')];
        for (const other of document.querySelectorAll('.ag-header-cell')) other.setAttribute('aria-sort', 'none');
        cell.setAttribute('aria-sort', state);
        const order = [...rows];
        if (state !== 'none') order.sort((a, b) => (state === 'ascending' ? 1 : -1) * compare[key](a.d[key], b.d[key]));
        order.forEach((r, position) => r.row.setAttribute('row-index', String(position))); // elements stay in place
      });
    }
  </script>`;

/**
 * A grid whose filter lists the values, and draws only the six in view.
 *
 * @param search - it has a search box
 * @param typing - typing in it filters the grid at once by every value holding the text, ticking them all
 */
const longFilterGrid = (values: string[], search: boolean, typing: boolean) => `
  <div class="ag-root-wrapper">
    <div class="ag-header"><div class="ag-header-cell" col-id="code"><span class="ag-header-cell-text">Code</span><button class="ag-header-cell-filter-button">F</button></div></div>
    <div class="ag-center-cols-container"></div>
  </div>
  <div class="ag-filter" hidden></div>
  <script>
    const values = ${JSON.stringify(values)};
    let chosen = new Set(values);
    let searched = '';
    const listed = () => values.filter((v) => v.includes(searched));
    const render = () => {
      document.querySelector('.ag-center-cols-container').innerHTML = values.filter((v) => chosen.has(v))
        .map((v, i) => '<div class="ag-row" row-index="' + i + '"><div class="ag-cell" col-id="code">' + v + '</div></div>')
        .join('');
    };
    const popup = document.querySelector('.ag-filter');
    const draw = () => {
      const list = popup.querySelector('.list');
      const items = ['(Select All)', ...listed()];
      const first = Math.floor(list.scrollTop / 24);
      list.firstElementChild.style.height = items.length * 24 + 'px';
      list.firstElementChild.innerHTML = items.slice(first, first + 6).map((v, i) =>
        '<label style="position: absolute; height: 24px; top: ' + (first + i) * 24 + 'px"><input type="checkbox" data-v="' +
        v + '">' + v + '</label>').join('');
      for (const box of popup.querySelectorAll('input[type=checkbox]')) {
        const ticked = listed().filter((v) => chosen.has(v)).length;
        const all = box.dataset.v === '(Select All)';
        box.checked = all ? ticked === listed().length : chosen.has(box.dataset.v);
        box.indeterminate = all && ticked > 0 && ticked < listed().length;
      }
    };
    document.querySelector('.ag-header-cell-filter-button').addEventListener('click', () => {
      searched = '';
      popup.innerHTML = (${search} ? '<div class="ag-mini-filter"><input placeholder="Search..."></div>' : '') +
        '<div class="list" style="height: 120px; overflow-y: auto"><div style="position: relative"></div></div>';
      popup.querySelector('.list').onscroll = draw;
      popup.oninput = (e) => {
        if (e.target.type === 'checkbox') return;
        searched = e.target.value;
        setTimeout(() => {
          if (${typing}) chosen = new Set(listed());
          popup.querySelector('.list').scrollTop = 0;
          draw();
          render();
        }, 100);
      };
      popup.onchange = (e) => {
        if (e.target.type !== 'checkbox') return;
        for (const v of e.target.dataset.v === '(Select All)' ? listed() : [e.target.dataset.v]) {
          if (e.target.checked) chosen.add(v); else chosen.delete(v);
        }
        draw();
        render();
      };
      popup.hidden = false;
      draw();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') popup.hidden = true; });
    render();
  </script>`;

async function agGrid(page: Page, html = AG_GRID): Promise<AgGrid> {
    await page.setContent(html);
    return new AgGrid(page).waitUntilLoaded();
}

/**
 * A grid filtered in its side panel, as AG Grid builds it: a Filters button, a collapsed group per column, and in each a
 * search box, a list of options with a checkbox inside, and a Clear button that, as in AG Grid 34, ticks the values but
 * leaves the grid filtered. Code has a text filter instead, whose box is hidden for Blank. While the panel is open the
 * grid does not show its Name column, as a grid too narrow for it.
 */
const PANEL_GRID = `
  <style>.ag-hidden { display: none; }</style>
  <div class="ag-root-wrapper">
    <div class="ag-header"></div>
    <div class="ag-center-cols-container"></div>
    <div class="ag-side-bar">
      <div class="ag-side-buttons">
        <button class="ag-side-button-button" aria-expanded="false"><span class="ag-side-button-label">Columns</span></button>
        <button class="ag-side-button-button" id="filters" aria-expanded="false"><span class="ag-side-button-label">Filters</span></button>
      </div>
      <div class="ag-filter-toolpanel ag-hidden"></div>
    </div>
  </div>
  <script>
    const rows = [['Item', 'Open', 'C1'], ['ItemX', 'Closed', 'C10'], ['Item-2', 'Open', 'C2']];
    const headers = ['Name', 'Status', 'Code'];
    let text = { operator: 'Contains', value: '' };
    const valuesOf = (c) => [...new Set(rows.map((r) => r[c]))];
    const chosen = headers.map((h, c) => new Set(valuesOf(c)));
    const button = document.querySelector('#filters');
    const panel = document.querySelector('.ag-filter-toolpanel');
    const render = () => {
      const columns = [0, 1, 2].filter((c) => c !== 0 || button.getAttribute('aria-expanded') !== 'true');
      document.querySelector('.ag-header').innerHTML = columns.map((c) => '<div class="ag-header-cell" col-id="' + c +
        '"><span class="ag-header-cell-text">' + headers[c] + '</span></div>').join('');
      document.querySelector('.ag-center-cols-container').innerHTML = rows
        .filter((r) => r.every((v, c) => chosen[c].has(v)) && (!text.value ||
          (text.operator === 'Equals' ? r[2] === text.value : r[2].includes(text.value))))
        .map((r, i) => '<div class="ag-row" row-index="' + i + '">' + columns.map((c) =>
          '<div class="ag-cell" col-id="' + c + '">' + r[c] + '</div>').join('') + '</div>').join('');
    };
    button.onclick = () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', open);
      panel.classList.toggle('ag-hidden', !open);
      render();
    };
    headers.forEach((header, c) => {
      const group = document.createElement('div');
      group.className = 'ag-group ag-filter-toolpanel-group';
      group.innerHTML = '<div class="ag-group-title-bar" aria-expanded="false">' +
        '<span class="ag-group-title-bar-icon ag-hidden">v</span><span class="ag-group-title-bar-icon">&gt;</span>' +
        '<span class="ag-group-title">' + header + '</span></div>' +
        '<form class="ag-filter ag-hidden">' + (header === 'Code'
          ? '<div class="ag-filter-select"><div role="combobox">Blank</div></div>' +
            '<div class="ag-filter-from ag-hidden"><input placeholder="Filter..."></div>'
          : '<div class="ag-mini-filter"><input placeholder="Search..."></div><div class="list" role="listbox"></div>') +
        '<div class="ag-filter-apply-panel">' +
        '<button type="button" data-ref="clearFilterButton">Clear</button></div></form>';
      panel.appendChild(group);
      const title = group.querySelector('.ag-group-title-bar');
      const search = group.querySelector('.ag-mini-filter input');
      const listed = () => valuesOf(c).filter((v) => v.includes(search.value));
      const draw = () => {
        const option = (text, on) => '<div role="option" aria-checked="' + on + '"><div>' + text +
          '</div><input type="checkbox" data-v="' + text + '"' + (on ? ' checked' : '') + '></div>';
        group.querySelector('.list').innerHTML = listed().length === 0 ? '' : option('(Select All)', listed().every((v) => chosen[c].has(v))) +
          listed().map((v) => option(v, chosen[c].has(v))).join('');
      };
      for (const icon of group.querySelectorAll('.ag-group-title-bar-icon')) {
        icon.onclick = () => {
          title.setAttribute('aria-expanded', title.getAttribute('aria-expanded') !== 'true');
          for (const e of group.querySelectorAll('.ag-group-title-bar-icon, form')) e.classList.toggle('ag-hidden');
        };
      }
      if (header === 'Code') {
        const operator = group.querySelector('[role=combobox]');
        const from = group.querySelector('.ag-filter-from');
        const box = from.querySelector('input');
        const choose = (name) => { operator.textContent = name; from.classList.toggle('ag-hidden', name === 'Blank'); };
        operator.onclick = () => {
          const list = document.createElement('div');
          list.className = 'ag-select-list';
          list.innerHTML = ['Contains', 'Equals', 'Blank'].map((o) => '<div role="option"><span>' + o + '</span></div>').join('');
          list.onclick = (e) => { choose(e.target.textContent); list.remove(); };
          document.addEventListener('keydown', (e) => { if (e.key === 'Escape') list.remove(); }, { once: true });
          document.body.appendChild(list);
        };
        box.oninput = () => setTimeout(() => {
          text = { operator: operator.textContent, value: box.value };
          render();
        }, 500);
        group.querySelector('button').onclick = () => { choose('Contains'); box.value = ''; };
        return;
      }
      search.oninput = draw;
      group.onchange = (e) => {
        if (e.target.type !== 'checkbox') return;
        for (const v of e.target.dataset.v === '(Select All)' ? listed() : [e.target.dataset.v]) {
          if (e.target.checked) chosen[c].add(v); else chosen[c].delete(v);
        }
        draw();
        render();
      };
      group.querySelector('button').onclick = () => {
        search.value = '';
        chosen[c] = new Set(valuesOf(c));
        draw();
      };
      draw();
    });
    render();
  </script>`;

const ada = { Name: 'Ada Lovelace' };

/** Covers the grid with its loading overlay, for some ms or (0) for good. */
const cover = (page: Page, ms: number) =>
    page.evaluate((time) => {
        const overlay = document.createElement('div');
        overlay.className = 'ag-overlay-loading-wrapper';
        overlay.style.cssText = 'position: fixed; inset: 0';
        overlay.textContent = 'Loading...';
        document.querySelector('.ag-root-wrapper')!.appendChild(overlay);
        if (time > 0) setTimeout(() => overlay.remove(), time);
    }, ms);

test.describe('AgGrid columns, filters, sorting and rows', () => {
    test('columns: shown, or every missing one named once', async ({ page }) => {
        const columns = (await agGrid(page)).columns();
        await columns.verifyVisible(['Name', 'Email']);
        await expect(columns.verifyVisible(['Name', 'Phone'])).rejects.toThrow(
            '1 of the 2 columns are not shown in the grid: ["Phone"]',
        );
    });

    test('resizes a column by dragging its handle, and checks the new width', async ({ page }) => {
        const columns = (await agGrid(page)).columns();
        expect(await columns.width('Name')).toBe(100);
        expect(await columns.resize('Name', 40)).toEqual({ before: 100, after: 140 });
        await expect(columns.resize('Email', 40)).rejects.toThrow(
            'The column "Email" of the grid has no resize handle: is it resizable?',
        );
    });

    test('resizes several columns, each by its own px, and names every one that failed', async ({ page }) => {
        const columns = (await agGrid(page)).columns();
        expect(await columns.resizeAll({ Name: 40 })).toEqual({ Name: { before: 100, after: 140 } });
        expect(await columns.resizeAll({ Name: -20 })).toEqual({ Name: { before: 140, after: 120 } });
        await expect(columns.resizeAll({ Name: 10, Email: 40, Phone: 10 })).rejects.toThrow(
            '2 of the 3 columns of the grid were not resized:\n- The column "Email" of the grid has no resize handle',
        );
        // the column that could be resized still was
        expect(await columns.width('Name')).toBe(130);
    });

    test('a column with a maxWidth or minWidth stops there', async ({ page }) => {
        const columns = (await agGrid(page)).columns();
        expect(await columns.resize('Name', 200, { maxWidth: 250 })).toEqual({ before: 100, after: 250 });
        expect(await columns.verifyMaxWidth('Name', 250)).toEqual({ before: 250, after: 250 });
        expect(await columns.verifyMinWidth('Name', 60)).toEqual({ before: 250, after: 60 });
        // a wrong limit: the column stops at 60, not 80
        await page.setContent(AG_GRID);
        await expect(columns.verifyMinWidth('Name', 80)).rejects.toThrow(
            'should be 80 px wide (100 px resized by -70, kept within minWidth 80 px), but is 60 px: is the limit right?',
        );
        // without the limit only the direction is checked: stopped at 250, it is still wider, so it passes
        await page.setContent(AG_GRID);
        expect(await columns.resize('Name', 200)).toEqual({ before: 100, after: 250 });
        // but a column already at its maxWidth cannot get wider
        await expect(columns.resize('Name', 20)).rejects.toThrow(
            'should be wider than 250 px after resizing it by 20 px, but is 250 px: is it already at its maxWidth',
        );
        await expect(columns.resize('Name', 0)).rejects.toThrow('0 leaves it as it is');
    });

    test('a resize without limits checks only the direction: wider or narrower than before', async ({ page }) => {
        const columns = (await agGrid(page)).columns();
        expect(await columns.resize('Name', -30)).toEqual({ before: 100, after: 70 });
        // 70 - 30 stops at the minWidth 60: still narrower than 70, so it passes
        expect(await columns.resize('Name', -30)).toEqual({ before: 70, after: 60 });
        await expect(columns.resize('Name', -10)).rejects.toThrow(
            'should be narrower than 60 px after resizing it by -10 px, but is 60 px: is it already at its minWidth',
        );
    });

    test('sorting: each kind of column, both ways, read in row-index order', async ({ page }) => {
        await page.setContent(SORTABLE_GRID);
        const grid = await new AgGrid(page).waitUntilLoaded();
        await grid.sorting().verify(['Id', 'Created', 'Name', 'Code']);
        await grid.sorting().sort('Code', 'asc');
        // the row elements never moved: the order comes from row-index
        expect(await grid.columnValues('Code')).toEqual(['A1:3', 'A1:21', 'C3:55', 'C10:1']);
        await grid.sorting().verify({ Id: 'number', Created: 'date', Name: 'text', Code: 'natural' });

        // one direction: sortColumn and verifySorted
        await grid.sorting().sort('Code', 'desc');
        await grid.sorting().verifySorted('Code', 'desc');
        expect(await grid.columnValues('Code')).toEqual(['C10:1', 'C3:55', 'A1:21', 'A1:3']);
    });

    test('sorting: a wrong kind or an unsorted column fails, naming the values', async ({ page }) => {
        await page.setContent(SORTABLE_GRID);
        const sorting = (await new AgGrid(page).waitUntilLoaded()).sorting();
        await sorting.sort('Code', 'asc');
        // as plain text, A1:21 comes before A1:3 ("2" before "3")
        // the two values out of order, then the whole column as sorted, the two marked
        await expect(sorting.verifySorted('Code', 'asc', { kind: 'text' })).rejects.toThrow(
            'the column "Code" of the grid is not sorted ascending (as texts): value 1 "A1:3" comes before "A1:21"\n' +
                'Every value shown, top to bottom:\n' +
                '  1. "A1:3"   <- out of order\n' +
                '  2. "A1:21"   <- out of order\n' +
                '  3. "C3:55"\n' +
                '  4. "C10:1"',
        );
        await expect(sorting.verifySorted('Name', 'asc')).rejects.toThrow('is not sorted ascending');
        // in verifySorting, each failure keeps its list, indented
        await sorting.sort('Code', 'desc');
        await expect(sorting.verify({ Code: 'text' })).rejects.toThrow(
            /- Code ascending: [^\n]+\n {2}Every value shown, top to bottom:\n {4}1\. "A1:3"   <- out of order\n/,
        );
        await expect(sorting.verify({ Id: 'date' })).rejects.toThrow(
            /Sorting failed in 2 of 2 checks of the grid:\n- Id ascending: "[^"]+" is not a date\n- Id descending: /,
        );
    });

    test("clicks a column's filter button", async ({ page }) => {
        const filters = (await agGrid(page)).filters();
        await (await filters.button('Name')).click();
        await expect(page.locator("[col-id='name'] .ag-header-cell-filter-button")).toHaveAttribute(
            'data-clicked',
            'yes',
        );
        await expect(await filters.button('Email')).toBeVisible();
    });

    test('filters each column by a value, checks it, and clears the filter', async ({ page }) => {
        await page.setContent(FILTER_GRID);
        const grid = await new AgGrid(page).waitUntilLoaded();
        await grid.filters().verifyAll({ Time: '21:01', Count: '251' });
        // each filter cleared: the whole grid again, the popup closed
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);
        await expect(page.locator('.ag-filter')).toBeHidden();

        // a value with no checkbox, and a filter that does not filter: both named, once
        await page.evaluate(() => ((window as unknown as { broken: boolean }).broken = true));
        await expect(grid.filters().verifyAll({ Time: '23:59', Count: '251' })).rejects.toThrow(
            /^Filtering failed in 2 of 2 columns of the grid:\n- Time = "23:59": the filter of the column "Time" of the grid has no value "23:59"; it shows: "21:01", "09:15"\n- Count = "251": the column "Count" of the grid shows other values after filtering by "251": "300" \(1 of 3 rows\)$/,
        );
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);
    });

    test('a filter with (Select All): unticked first, the value ticked, then all ticked again', async ({ page }) => {
        await page.setContent(SELECT_ALL_GRID);
        const grid = await new AgGrid(page).waitUntilLoaded();
        await grid.filters().verifyAll({ Time: '21:01', Count: '251' });
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);

        // part ticked when the check starts, and a value the list shows only when searched for
        await (await grid.filters().button('Time')).click();
        await expect(page.getByRole('checkbox', { name: '09:15', exact: true })).toBeHidden();
        await page.getByRole('checkbox', { name: '21:01', exact: true }).click();
        await page.keyboard.press('Escape');
        expect(await grid.columnValues('Name')).toEqual(['Alan']);
        await grid.filters().verify('Time', '09:15');
        expect(await grid.columnValues('Name')).toEqual(['Alan']);
        await grid.filters().reset('Time');
        // the search box emptied, every value ticked again
        await (await grid.filters().button('Time')).click();
        await expect(page.locator('.ag-mini-filter input')).toHaveValue('');
        await page.keyboard.press('Escape');
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);

        // a filter that does not filter: the value's rows and others still shown
        await page.evaluate(() => ((window as unknown as { broken: boolean }).broken = true));
        await expect(grid.filters().verify('Time', '23:59')).rejects.toThrow(
            'the filter of the column "Time" of the grid has no value "23:59" after searching for it; it shows: "(Select All)"',
        );
        await grid.filters().reset('Time');
        await expect(grid.filters().verify('Count', '300')).rejects.toThrow(
            'the column "Count" of the grid shows other values after filtering by "300": "251" (2 of 3 rows)',
        );
    });

    test('a filter popup left open, or checkboxes outside "filterPopup": the open filter is still found', async ({
        page,
    }) => {
        await page.setContent(SELECT_ALL_GRID);
        const grid = await new AgGrid(page).waitUntilLoaded();
        // an earlier popup still on screen, before the real one, with its own checkbox
        await page.evaluate(() =>
            document.body.insertAdjacentHTML(
                'afterbegin',
                '<div class="ag-filter"><label><input type="checkbox">Stale</label></div>',
            ),
        );
        await grid.filters().verifyAll({ Time: '21:01', Count: '251' });
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);

        // the popup without the .ag-filter class: looked for on the whole window
        await page.evaluate(() => {
            document.querySelectorAll('.ag-filter').forEach((e) => e.classList.replace('ag-filter', 'ag-menu'));
        });
        await grid.filters().verify('Time', '09:15');
        expect(await grid.columnValues('Name')).toEqual(['Alan']);
        await grid.filters().reset('Time');
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);
    });

    for (const [kind, html] of Object.entries({ FILTER_GRID, SELECT_ALL_GRID, TREE_GRID, TREE_CHECKBOX_GRID })) {
        test(`a verified filter stays on until reset: ${kind}`, async ({ page }) => {
            await page.setContent(html);
            const grid = await new AgGrid(page).waitUntilLoaded();
            const filters = grid.filters();
            await filters.verify('Time', '21:01');
            await expect(page.locator('.ag-filter')).toBeHidden();
            expect(await grid.columnValues('Name')).toEqual(['Ada', 'Grace']);
            // another column's filter comes on top; another value of the same column replaces the first
            await filters.verify('Count', '300');
            expect(await grid.columnValues('Name')).toEqual(['Grace']);
            await filters.reset('Count');
            await filters.verify('Time', '09:15');
            expect(await grid.columnValues('Name')).toEqual(['Alan']);
            await filters.reset('Time');
            await expect(page.locator('.ag-filter')).toBeHidden();
            expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);
        });
    }

    test('a tree list filter: its values are tree items, found by their text, ticked by a click', async ({ page }) => {
        await page.setContent(TREE_GRID);
        const grid = await new AgGrid(page).waitUntilLoaded();
        await expect(page.getByRole('checkbox')).toHaveCount(0);
        await grid.filters().verifyAll({ Time: '09:15', Count: '251' });
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);
        // put back: (Select All) ticked again
        await (await grid.filters().button('Time')).click();
        await expect(page.getByRole('treeitem', { name: '(Select All)' })).toHaveAttribute('aria-checked', 'true');
        await page.keyboard.press('Escape');
        // a missing value: the filter's values named by their text, without "Filter Value"
        await expect(grid.filters().verify('Time', '23:59')).rejects.toThrow(
            'the filter of the column "Time" of the grid has no value "23:59" after searching for it; it shows: "(Select All)"',
        );
    });

    test('a tree list filter as AG Grid: the checkbox inside each tree item clicked', async ({ page }) => {
        await page.setContent(TREE_CHECKBOX_GRID);
        const grid = await new AgGrid(page).waitUntilLoaded();
        await grid.filters().verifyAll({ Time: '09:15', Count: '251' });
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);
        // put back: (Select All) ticked again
        await (await grid.filters().button('Time')).click();
        await expect(
            page.getByRole('treeitem', { name: '(Select All) Filter Value' }).getByLabel('Press SPACE to toggle'),
        ).toBeChecked();
        await page.keyboard.press('Escape');
    });

    test('a date tree list filter: a year ticked, each cell holds the year', async ({ page }) => {
        await page.setContent(DATE_TREE_GRID);
        const grid = await new AgGrid(page).waitUntilLoaded();
        // searched, 2024 is the only year listed: "(Select All)" shows ticked with it, and the cells are 22/03/2024
        await grid.filters().verify('Created', '2024');
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Grace']);
        await grid.filters().verify('Created', '2023');
        expect(await grid.columnValues('Name')).toEqual(['Alan']);
        await grid.filters().reset('Created');
        expect(await grid.columnValues('Name')).toEqual(['Ada', 'Alan', 'Grace']);
        // a value is still a whole word: 202 is in no cell as one
        await expect(grid.filters().verify('Created', '202')).rejects.toThrow('has no value "202"');
    });

    for (const [kind, search, typing] of [
        ['a search box that filters while typing', true, true],
        ['a search box', true, false],
        ['no search box', false, false],
    ] as const)
        test(`a long filter with ${kind}: only the whole value, also at the end of its list`, async ({ page }) => {
            const values = [...Array.from({ length: 40 }, (_, i) => `Item-${i + 1}`), 'ItemX', 'Item'];
            await page.setContent(longFilterGrid(values, search, typing));
            const grid = await new AgGrid(page).waitUntilLoaded();
            await grid.filters().verify('Code', 'Item');
            expect(await grid.columnValues('Code')).toEqual(['Item']);
            await grid.filters().verify('Code', 'Item-2');
            expect(await grid.columnValues('Code')).toEqual(['Item-2']);
            await grid.filters().reset('Code');
            expect(await grid.columnValues('Code')).toHaveLength(42);
        });

    test('a filter that filters while typing: the whole value, not the longer ones', async ({ page }) => {
        // the search for "Item" shows it at once, and finds the others too; the one for "ItemX" finds only that
        const values = ['A', 'B', 'C', 'D', 'E', 'F', 'Item', 'ItemX', 'I-Item', 'Item30'];
        await page.setContent(longFilterGrid(values, true, true));
        const grid = await new AgGrid(page).waitUntilLoaded();
        await grid.filters().verify('Code', 'ItemX');
        expect(await grid.columnValues('Code')).toEqual(['ItemX']);
        await grid.filters().verify('Code', 'Item');
        expect(await grid.columnValues('Code')).toEqual(['Item']);
    });

    test('a grid whose locator file has no filter button or resize handle says so', async ({ page }) => {
        await page.setContent(TABLE);
        const grid = await new AgGrid(page, 'grid.customers-table').waitUntilLoaded();
        await grid.columns().verifyVisible(['Name', 'Email']);
        await expect(grid.filters().button('Name')).rejects.toThrow(
            'The grid locator file of the grid has no "headerFilterButton": its columns have no filter button',
        );
        await expect(grid.columns().resize('Name', 10)).rejects.toThrow(
            'has no "headerResize": its columns cannot be resized',
        );
    });

    test('filters: a grid with a Filters side panel is filtered there, and the panel closed', async ({ page }) => {
        const grid = await agGrid(page, PANEL_GRID);
        const panel = page.locator('.ag-filter-toolpanel');
        await grid.filters().verify('Name', 'Item');
        await expect(panel).toBeHidden();
        expect(await grid.columnValues('Name')).toEqual(['Item']);
        await grid.filters().reset('Name');
        expect(await grid.columnValues('Name')).toEqual(['Item', 'ItemX', 'Item-2']);

        // the step "I click the filter button of grid column": opens the panel and the column in it
        await (await grid.filters().button('Status')).click();
        await expect(page.getByPlaceholder('Search...').filter({ visible: true })).toHaveCount(1);
        await grid.filters().verify('Status', 'Closed');
        await expect(panel).toBeHidden();
        expect(await grid.columnValues('Name')).toEqual(['ItemX']);
    });

    test('filters: a missing value or column in the side panel fails, and the panel is closed', async ({ page }) => {
        const grid = await agGrid(page, PANEL_GRID);
        const panel = page.locator('.ag-filter-toolpanel');
        await expect(grid.filters().verify('Status', 'Other')).rejects.toThrow(
            'the filter of the column "Status" of the grid has no value "Other" after searching for it',
        );
        await expect(panel).toBeHidden();
        // the search that found nothing is still in the box: the next filter empties it
        await grid.filters().reset('Status');
        expect(await grid.columnValues('Name')).toEqual(['Item', 'ItemX', 'Item-2']);
        await expect(grid.filters().verify('Phone', '1')).rejects.toThrow(
            'the column "Phone" in the Filters side panel of the grid is shown',
        );
        await expect(panel).toBeHidden();
    });

    test('filters: a text filter is cleared, set to Equals and typed', async ({ page }) => {
        const grid = await agGrid(page, PANEL_GRID);
        // its operator is Blank at first, without a box to type in, until Clear
        await grid.filters().verify('Code', 'C1');
        expect(await grid.columnValues('Name')).toEqual(['Item']);
        await grid.filters().reset('Code');
        expect(await grid.columnValues('Name')).toEqual(['Item', 'ItemX', 'Item-2']);
        // both kinds in one step
        await grid.filters().verifyAll({ Code: 'C2', Status: 'Closed' });
        expect(await grid.columnValues('Name')).toEqual(['Item', 'ItemX', 'Item-2']);
        await expect(grid.filters().verify('Code', 'C3')).rejects.toThrow(
            'the column "Code" of the grid shows no rows after filtering by "C3"',
        );
    });

    test('filters: a text filter without Equals keeps its operator, and cells contain the value', async ({ page }) => {
        const grid = await agGrid(page, PANEL_GRID.replace("'Equals', 'Blank'", "'Blank'"));
        await grid.filters().verify('Code', 'C1');
        expect(await grid.columnValues('Code')).toEqual(['C1', 'C10']);
    });

    // its locator is longer: nested or() on it once took all of Playwright's memory
    for (const [by, pick] of [
        ['column', () => 'Status'],
        ['container', (page: Page) => ({ container: page.locator('body'), name: 'body' })],
    ] as const) {
        test(`filters: a grid picked by ${by}`, async ({ page }) => {
            await page.setContent(PANEL_GRID);
            const grid = await new AgGrid(page, undefined, pick(page)).waitUntilLoaded();
            await grid.filters().verify('Status', 'Closed');
            await grid.filters().reset('Status');
            await grid.filters().verify('Code', 'C1');
            await grid.filters().reset('Code');
            expect(await grid.columnValues('Name')).toEqual(['Item', 'ItemX', 'Item-2']);
        });
    }

    test('filters: a value with quotes or highlighted parts is found by its whole text', async ({ page }) => {
        const html = PANEL_GRID.replace("['Item-2', 'Open', 'C2']", `['A "b" (c)\\'s', 'I_MAX_I', 'C2']`)
            .replace(`'"><div>' + text +`, `'"><div>' + text.replace('I_MAX', '<b>I_MAX</b>') +`)
            .replace(`data-v="' + text + '"'`, `data-v="' + text.replaceAll('"', '&quot;') + '"'`);
        const grid = await agGrid(page, html);
        await grid.filters().verify('Name', `A "b" (c)'s`);
        await grid.filters().verify('Status', 'I_MAX_I');
        expect(await grid.columnValues('Code')).toEqual(['C2']);
    });

    test('filters: a side panel or a loading overlay that comes and goes late is waited for', async ({ page }) => {
        await page.setContent(PANEL_GRID);
        const grid = new AgGrid(page, undefined, 'Status');
        await page.evaluate(() => {
            const bar = document.querySelector('.ag-side-bar')!;
            const root = bar.parentElement!;
            bar.remove();
            setTimeout(() => root.appendChild(bar), 1_500);
        });
        await grid.filters().verify('Status', 'Closed');
        expect(await grid.columnValues('Name')).toEqual(['ItemX']);
        await cover(page, 1_500);
        await grid.filters().verify('Status', 'Open');
        await cover(page, 0);
        await expect(grid.filters().verify('Status', 'Closed')).rejects.toThrow(
            'Cannot filter the column "Status": the grid with the column "Status" was still loading after',
        );
    });

    test('filters: a grid with neither kind of filter button names what its side bar has', async ({ page }) => {
        const grid = await agGrid(page, PANEL_GRID.replace('>Filters<', '>Search<'));
        const none = await grid
            .filters()
            .verify('Status', 'Closed')
            .catch((error: Error) => error.message);
        expect(none).toContain('The column "Status" of the grid has no filter button');
        expect(none).toContain('its buttons: Columns, Search)');
    });

    test('filters: a window closed while filtering is reported, not hidden by closing the filter', async ({ page }) => {
        const grid = await agGrid(page, PANEL_GRID);
        await page.evaluate(() => document.addEventListener('change', () => console.log('ticked')));
        page.on('console', () => void page.close());
        const closed = await grid
            .filters()
            .verify('Name', 'Item')
            .catch((error: Error) => error);
        expect(closed).toBeInstanceOf(Error);
        expect((closed as Error).stack).not.toContain('closeFilter');
    });

    test('rows: values, checkboxes and clicks in the rows matching', async ({ page }) => {
        const rows = (await agGrid(page)).rowActions();
        await rows.verifyValues(ada, 'Email', 'ada@example.com');
        await expect(rows.verifyValues(ada, 'Email', 'alan@example.com')).rejects.toThrow(
            '"Email" in the rows of the grid matching "Name" is "Ada Lovelace" shows "ada@example.com"',
        );
        await rows.verifyRow({ Name: 'Alan Turing', Email: 'alan@example.com' }); // the first entry finds the row
        await expect(rows.verifyRow({ Name: 'Alan Turing', Email: 'ada@example.com' })).rejects.toThrow(
            '"Email" in the rows of the grid matching "Name" is "Alan Turing" shows "alan@example.com"',
        );

        await rows.setChecked(ada, true);
        await rows.verifyChecked(ada, true);
        await rows.verifyChecked({ Name: 'Alan Turing' }, false);
        await rows.setChecked(ada, false, 'Select');
        await rows.verifyChecked(ada, false);

        await rows.clickElement(ada, 'link', 'Email');
        await expect(page.locator("a[href='#ada']")).toHaveAttribute('data-clicked', 'yes');
        await rows.clickCell({ Name: 'Alan Turing' }, 'Name');
    });
});

/** A grid whose Item column has no header text and which shows "-" for no value; Item B has two rows. */
const ITEMS = `
  <div class="ag-root-wrapper">
    <div class="ag-header">
      <div class="ag-header-cell" col-id="item"><span class="ag-header-cell-text"></span></div>
      <div class="ag-header-cell" col-id="h1"><span class="ag-header-cell-text">Header1</span></div>
      <div class="ag-header-cell" col-id="h2"><span class="ag-header-cell-text">Header2</span></div>
    </div>
    <div class="ag-center-cols-container">
      <div class="ag-row" row-index="0"><div class="ag-cell" col-id="item">Item A</div>
        <div class="ag-cell" col-id="h1">100</div><div class="ag-cell" col-id="h2">20</div></div>
      <div class="ag-row" row-index="1"><div class="ag-cell" col-id="item">Item B</div>
        <div class="ag-cell" col-id="h1">20</div><div class="ag-cell" col-id="h2">-</div></div>
      <div class="ag-row" row-index="2"><div class="ag-cell" col-id="item">Item B</div>
        <div class="ag-cell" col-id="h1"></div><div class="ag-cell" col-id="h2">200</div></div>
    </div>
  </div>`;

test.describe('AgGrid rows with a headerless first column', () => {
    test('an empty top-left cell finds each row by its other values; empty and "-" are the same', async ({ page }) => {
        await page.setContent(ITEMS);
        const rows = (await new AgGrid(page).waitUntilLoaded()).rowActions();
        // |        | Header1 | Header2 |   as table.hashes() gives it: the empty cells are ""
        // | Item A | 100     | 20      |
        // | Item B | 20      |         |
        // | Item B | -       | 200     |
        await rows.verifyRow({ '': 'Item A', Header1: '100', Header2: '20' });
        await rows.verifyRow({ '': 'Item B', Header1: '20', Header2: '' });
        await rows.verifyRow({ '': 'Item B', Header1: '-', Header2: '200' });
        await rows.verifyRow({ '': '', Header1: '20', Header2: '-' }); // no item: the row is enough

        await expect(rows.verifyRow({ '': 'Item A', Header1: '20', Header2: '' })).rejects.toThrow(
            '"Item A" in the row of the grid where "Header1" is "20" and "Header2" is ""',
        );
        await expect(rows.verifyRow({ '': 'Item A', Header1: '100', Header2: '' })).rejects.toThrow(); // shows 20
        await expect(rows.verifyRow({ '': 'Item B', Header1: '20', Header2: '5' })).rejects.toThrow(); // shows -
    });
});
