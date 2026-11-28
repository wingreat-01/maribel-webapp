# YMCC Inventory System

Static web app hosted on GitHub Pages. No build step: edit the files and push.

## Folder structure

```
index.html            Page markup only (tabs, forms, empty tables)
css/styles.css        All styles
js/                   App logic, loaded in this order by index.html
  config.js           Sheet URLs, item code allowlist, description lookup, PIN
  state.js            STATE object and localStorage load/save
  utils.js            CSV line parsing and date formatting
  ui.js               Pagination, loading overlay, toasts
  items.js            Item code list and the item dropdowns
  calculator.js       Calculator tab
  average.js          Average tab (monthly withdrawal average, stock coverage)
  summary.js          Summary tab
  beginning.js        Beginning tab (inline editing, auto-save)
  withdrawal.js       Withdrawal tab and running balances
  received.js         Received tab (add, edit, delete, filter)
  returns.js          Returns tab
  search.js           Global search and item picker
  settings.js         Settings panel
  pin.js              PIN lock for protected tabs
  parsers.js          CSV parsers for each Google Sheet tab
  api.js              Apps Script calls and CSV fetching
  sync.js             Sync Now and hourly auto-sync
  app.js              Startup (init), tab switching, renderAll
apps-script/Code.gs   Google Apps Script backend (paste into the Sheet's Apps Script editor)
```

## Notes

- Scripts are plain `<script>` tags that share global scope, so the inline
  `onclick="..."` handlers in index.html keep working. Keep `config.js` and
  `state.js` first and `app.js` last when adding new files.
- Tables and dropdowns in index.html are intentionally empty. JavaScript fills
  them from cached or synced data on load.
