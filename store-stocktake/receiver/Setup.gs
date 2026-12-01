function stocktakeSetupPage_(bindings) {
  const entries = bindings.map(b => {
    if (STOCKTAKE_STORES.indexOf(b.store) < 0 || !/^[A-Za-z0-9_-]+$/.test(b.sheet) ||
        !Number.isSafeInteger(b.tab) || b.tab < 0) throw Error('门店绑定不完整。');
    return {store: b.store, sheet: b.sheet, tab: b.tab};
  });
  const items = entries.map(b => '<li><a target="_blank" rel="noopener" href="https://docs.google.com/spreadsheets/d/' +
    b.sheet + '/edit#gid=' + b.tab + '">' + b.store + ' 每日盘点</a></li>').join('');
  const href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(entries, null, 2));
  return HtmlService.createHtmlOutput('<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" ' +
    'content="width=device-width,initial-scale=1"><title>门店盘点表</title><style>body{font:16px/1.5 system-ui;' +
    'color:#243d39;margin:3rem auto;max-width:34rem;padding:0 1.2rem}li{margin:.8rem 0}a{color:#0b655a}</style></head>' +
    '<body><h1>门店盘点表</h1><ul>' + items + '</ul><p><a download="bindings.json" href="' + href +
    '">下载三家门店绑定清单</a></p></body></html>').setTitle('门店盘点表');
}
