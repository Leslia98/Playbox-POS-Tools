const STOCKTAKE_STORES = ['HR31', 'PB12', 'PB14'];
const STOCKTAKE_HEADERS = ['日期', '盘点人', '产品名称', '库存数', '盘点数', '差异', '备注', '挂单数量', '实际可用数量'];
const STOCKTAKE_TAB = '每日盘点';
const STOCKTAKE_MARKER = 'Playbox Odoo 盘点 v1\n';
const STOCKTAKE_HINT = '盘点人和备注可手填，其他列由 Odoo 同步。';

function validStore_(store) {
  if (STOCKTAKE_STORES.indexOf(store) < 0) throw Error('门店编号无效。');
  return store;
}

function channel_(store) {
  return 'playbox.' + validStore_(store).toLowerCase() + '.stocktake.v1';
}

function sourceSettings_() {
  // 在 Apps 脚本「项目设置 → 脚本属性」填写 ODOO_SOURCE（正式站的 HTTPS 根地址）。
  // 如有仅预览的测试站，再填写 ODOO_PREVIEW。保存后运行 setupStocktake。
  const properties = PropertiesService.getScriptProperties();
  const source = properties.getProperty('ODOO_SOURCE');
  const preview = properties.getProperty('ODOO_PREVIEW') || '';
  if (!source || ![source, preview].filter(Boolean).every(x => /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(x)) || source === preview) {
    throw Error('请核对 ODOO_SOURCE 与 ODOO_PREVIEW 的 HTTPS 站点地址。');
  }
  return {source: source, preview: preview};
}

function dateText_(value, zone) {
  return value instanceof Date ? Utilities.formatDate(value, zone, 'yyyy-MM-dd') : String(value || '');
}

function checkHeader_(sheet) {
  if (!sheet || sheet.getRange(4, 1, 1, 9).getDisplayValues()[0].join('|') !== STOCKTAKE_HEADERS.join('|')) {
    throw Error('请核对「每日盘点」第 4 行 A:I 表头。');
  }
}

function formatNewSheet_(sheet, store) {
  sheet.getRange('A1').setValue(store + ' 每日盘点').setFontSize(16).setFontWeight('bold');
  sheet.getRange('A2').setValue(STOCKTAKE_HINT);
  sheet.getRange(4, 1, 1, 9).setValues([STOCKTAKE_HEADERS]).setBackground('#244c55').setFontColor('#ffffff').setFontWeight('bold');
  sheet.getRange(4, 8, 1, 2).setBackground('#126755');
  sheet.getRange('H4').setNote('Odoo 挂单数量，取自本次同步时的系统字段。');
  sheet.getRange('I4').setNote('Odoo 实际可用数量，取自与挂单数量同一次读取的系统字段。');
  sheet.setFrozenRows(4);
  [113,105,160,100,100,90,230,118,135].forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  sheet.getRange('A5:A').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('C5:C').setNumberFormat('@');
  sheet.getRange('D5:F').setNumberFormat('0.######');
  sheet.getRange('H5:I').setNumberFormat('0.######');
}

function configuredIds_(p) {
  const ids = STOCKTAKE_STORES.map(store => p.getProperty(store + '_SHEET_ID')).filter(Boolean);
  if (ids.some(id => !/^[a-zA-Z0-9_-]+$/.test(id)) || new Set(ids).size !== ids.length) {
    throw Error('三家门店需分别填写三个不同表格的文件 ID。');
  }
}

// Run once from the editor. Existing store files may be specified in Script Properties before setup.
function setupStocktake() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const p = PropertiesService.getScriptProperties();
    configuredIds_(p);
    sourceSettings_();
    const results = STOCKTAKE_STORES.map(store => {
      const prefix = store + '_', saved = p.getProperty(prefix + 'SHEET_ID');
      const book = saved ? SpreadsheetApp.openById(saved) : SpreadsheetApp.create(store + ' 每日盘点');
      if (!saved) {
        p.setProperty(prefix + 'SHEET_ID', book.getId());
        p.setProperty(prefix + 'NEW_FILE', book.getId());
      }
      const tabProperty = p.getProperty(prefix + 'TAB_ID');
      const initial = p.getProperty(prefix + 'NEW_FILE') === book.getId();
      if (initial) book.setSpreadsheetTimeZone('America/Mexico_City');
      let sheet = tabProperty !== null ? book.getSheetById(Number(tabProperty)) : book.getSheetByName(STOCKTAKE_TAB);
      if (!sheet && tabProperty !== null) throw Error(store + ' 的原工作表已删除，请核对绑定。');
      if (!sheet) {
        const first = book.getSheets()[0];
        sheet = initial && first.getLastRow() === 0 ? first.setName(STOCKTAKE_TAB) : book.insertSheet(STOCKTAKE_TAB);
      }
      const ownTitle = sheet.getRange('A1').getValue() === store + ' 每日盘点';
      const importedBlank = tabProperty === null && sheet.getLastRow() === 4 && ownTitle &&
        sheet.getRange('A2').getValue() === STOCKTAKE_HINT &&
        sheet.getRange(4, 1, 1, 9).getDisplayValues()[0].join('|') === STOCKTAKE_HEADERS.join('|');
      if (importedBlank && book.getSheets().length === 1) book.setSpreadsheetTimeZone('America/Mexico_City');
      if (sheet.getLastRow() === 0 || (initial && ownTitle) || importedBlank) {
        formatNewSheet_(sheet, store);
      }
      checkHeader_(sheet);
      p.setProperty(prefix + 'TAB_ID', String(sheet.getSheetId()));
      p.deleteProperty(prefix + 'NEW_FILE');
      const url = book.getUrl().split('#')[0] + '#gid=' + sheet.getSheetId();
      console.log(store + '  ' + url);
      return {store: store, sheet: book.getId(), tab: sheet.getSheetId(), url: url};
    });
    SpreadsheetApp.flush();
    return results;
  } finally {
    lock.releaseLock();
  }
}

function binding_(store) {
  validStore_(store);
  const p = PropertiesService.getScriptProperties();
  configuredIds_(p);
  const sheet = p.getProperty(store + '_SHEET_ID'), tab = p.getProperty(store + '_TAB_ID');
  if (!sheet || tab === null || !/^\d+$/.test(tab) || !Number.isSafeInteger(Number(tab))) {
    throw Error('请先在 Apps 脚本中运行 setupStocktake。');
  }
  return Object.assign({store: store, sheet: sheet, tab: Number(tab)}, sourceSettings_());
}

function getStocktakeBindings() {
  const url = ScriptApp.getService().getUrl() || '';
  const deployment = /\/s\/([a-zA-Z0-9_-]+)\/exec$/.exec(url);
  if (!deployment) throw Error('请先部署为 Web 应用，然后打开以 /exec 结尾的网址。');
  return STOCKTAKE_STORES.map(store => Object.assign(binding_(store), {deployment: deployment[1]}));
}

function target_(config) {
  const book = SpreadsheetApp.openById(config.sheet);
  const sheet = book.getSheetById(config.tab);
  checkHeader_(sheet);
  return {sheet: sheet, zone: book.getSpreadsheetTimeZone()};
}

function coreData_(event, config) {
  const goodNumber = value => Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
  if (!event || event.store !== config.store || event.site !== config.source.slice(8) ||
      !Number.isSafeInteger(event.id) || event.id < 1 ||
      typeof event.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(event.day) ||
      !Number.isFinite(Date.parse(event.day + 'T12:00:00Z')) ||
      new Date(event.day + 'T12:00:00Z').toISOString().slice(0, 10) !== event.day ||
      typeof event.sku !== 'string' || !event.sku.trim() || event.sku.length > 200 ||
      ![event.before, event.counted, event.delta, event.pending, event.available].every(goodNumber) ||
      typeof event.sampledAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(event.sampledAt) ||
      !Number.isFinite(Date.parse(event.sampledAt)) ||
      Math.abs(event.counted - event.before - event.delta) > 0.000001) {
    throw Error('来源、实盘、挂单数量或实际可用数量核对失败。');
  }
  return [event.store, event.site, event.id, event.day, event.sku, event.before, event.counted, event.delta];
}

// Keep receipts in the product cell so sorting moves both the entry and its receipt together.
function rowFor_(sheet, core, snapshot, sampledAt, zone) {
  const first = 5, last = sheet.getLastRow();
  const p = PropertiesService.getScriptProperties();
  const reservedThrough = Math.min(sheet.getMaxRows(), Number(p.getProperty(core[0] + '_RESERVED_THROUGH')) || 0);
  const end = Math.max(last, reservedThrough);
  let lastProtected = last;
  let empty = null;
  if (end >= first) {
    const range = sheet.getRange(first, 1, end - first + 1, 9);
    const values = range.getValues(), notes = range.getNotes(), formulas = range.getFormulas();
    let day = '';
    for (let i = 0; i < values.length; i++) {
      const row = first + i, note = notes[i][2], cells = values[i];
      let mark;
      if (note && note.indexOf(STOCKTAKE_MARKER) === 0) {
        mark = JSON.parse(note.slice(STOCKTAKE_MARKER.length));
        if (!Array.isArray(mark.core) || !Array.isArray(mark.snapshot) || !Array.isArray(mark.retired)) {
          throw Error('请核对第 ' + row + ' 行的同步备注。');
        }
        const receipt = [mark.core].concat(mark.retired).find(c => c[0] === core[0] && c[1] === core[1] && c[2] === core[2]);
        if (receipt) {
          if (JSON.stringify(receipt) !== JSON.stringify(core)) throw Error('同一库存移动的盘点数据发生变化。');
          return {row: row, mark: mark, done: receipt !== mark.core || mark.done};
        }
      }
      if (cells[0] !== '') day = dateText_(cells[0], zone);
      const occupied = cells.some((val, col) => val !== '' || formulas[i][col] || (notes[i][col] && col !== 2));
      if (occupied || note) lastProtected = Math.max(lastProtected, row);
      const originalDay = mark ? mark.core[3] : day;
      if (!empty && !occupied && originalDay === core[3] && (!note || (mark && mark.done))) {
        empty = {row: row, retired: mark ? mark.retired.concat([mark.core]) : []};
      }
    }
  }
  return {row: empty ? empty.row : Math.max(first, lastProtected + 1),
    mark: {core: core, snapshot: snapshot, sampledAt: sampledAt, done: false, retired: empty ? empty.retired : []}, fresh: true};
}

function receive_(config, event) {
  const core = coreData_(event, config);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const target = target_(config), sheet = target.sheet, zone = target.zone;
    const result = rowFor_(sheet, core, [event.pending, event.available], event.sampledAt, zone);
    const row = result.row, mark = result.mark;
    if (result.done) return {id: event.id, row: row};
    if (row > sheet.getMaxRows()) {
      const max = sheet.getMaxRows();
      sheet.insertRowsAfter(max, 32);
      sheet.getRange(max, 1, 1, 9).copyFormatToRange(sheet, 1, 9, max + 1, max + 32);
    }
    const sku = sheet.getRange(row, 3);
    if (result.fresh) {
      // A note alone may be outside getLastRow() after a failed write.
      const p = PropertiesService.getScriptProperties(), key = config.store + '_RESERVED_THROUGH';
      if (row > Number(p.getProperty(key))) p.setProperty(key, String(row));
      sku.setNote(STOCKTAKE_MARKER + JSON.stringify(mark));
      SpreadsheetApp.flush();
    }
    // A retry after a network loss preserves the first observed Odoo snapshot.
    const cells = sheet.getRange(row, 1, 1, 9).getValues()[0];
    const compatible = (value, expected) => value === '' || value === expected;
    if (!compatible(dateText_(cells[0], zone), event.day) || !compatible(cells[2], event.sku) ||
        !compatible(cells[3], event.before) || !compatible(cells[4], event.counted) ||
        !compatible(cells[7], mark.snapshot[0]) || !compatible(cells[8], mark.snapshot[1])) {
      throw Error('目标行有不同数据，请核对第 ' + row + ' 行。');
    }
    if (!cells[0]) sheet.getRange(row, 1).setValue(Utilities.parseDate(event.day, zone, 'yyyy-MM-dd'));
    if (cells[2] === '') sku.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(event.sku).build());
    sheet.getRange(row, 4, 1, 2).setValues([[event.before, event.counted]]);
    sheet.getRange(row, 6).setFormula('=E' + row + '-D' + row);
    sheet.getRange(row, 8, 1, 2).setValues([mark.snapshot]);
    SpreadsheetApp.flush();
    const actual = sheet.getRange(row, 1, 1, 9).getValues()[0];
    if (dateText_(actual[0], zone) !== event.day || actual[2] !== event.sku || actual[3] !== event.before ||
        actual[4] !== event.counted || !Number.isFinite(actual[5]) || Math.abs(actual[5] - event.delta) > 0.000001 ||
        actual[7] !== mark.snapshot[0] || actual[8] !== mark.snapshot[1]) throw Error('写入后复核失败，请稍候重试。');
    mark.done = true;
    sku.setNote(STOCKTAKE_MARKER + JSON.stringify(mark));
    SpreadsheetApp.flush();
    return {id: event.id, row: row};
  } finally {
    lock.releaseLock();
  }
}

function stocktakeRequest(body) {
  if (!body || typeof body.nonce !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.nonce)) throw Error('请求编号无效。');
  const config = binding_(body.store);
  const reply = {store: config.store, channel: channel_(config.store), sheet: config.sheet, tab: config.tab, nonce: body.nonce, ok: false};
  try {
    if (body.channel !== reply.channel || body.sheet !== config.sheet || body.tab !== config.tab) throw Error('工作表绑定不匹配。');
    if (body.op === 'check') target_(config);
    else if (body.op === 'write') Object.assign(reply, receive_(config, body.event));
    else throw Error('请求类型无效。');
    reply.ok = true;
  } catch (error) {
    reply.message = String(error.message || '表格核对失败。').slice(0, 220);
  }
  return reply;
}

function doPost(request) {
  let reply;
  try {
    const post = request && request.postData;
    if (!post || !/^application\/json(?:\s*;|$)/i.test(post.type) || !post.contents || post.contents.length > 8192) throw Error('请求格式无效。');
    reply = stocktakeRequest(JSON.parse(post.contents));
  } catch (error) {
    reply = {ok: false, message: String(error.message || '请求失败。').slice(0, 220)};
  }
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(request) {
  const store = request && request.parameter && request.parameter.store;
  if (!store) return stocktakeSetupPage_(getStocktakeBindings());
  const b = binding_(store);
  const config = {channel: channel_(store), store: b.store, sheet: b.sheet, tab: b.tab};
  return HtmlService.createHtmlOutput('<!doctype html><html lang="zh"><meta charset="utf-8"><title>' + store + ' 盘点同步</title>' +
    '<style>body{font:16px system-ui;color:#243d39;margin:3rem auto;padding:0 1.5rem;max-width:42rem}p{line-height:1.6}</style>' +
    '<h1>' + store + ' 盘点同步</h1><p id="state">正在核对工作表…</p><script>(' + stocktakeReceiverPage_.toString() + ')(' +
    JSON.stringify(config) + ');</script></html>').setTitle(store + ' 盘点同步');
}

function stocktakeReceiverPage_(config) {
  const host = 'https://script.google.com', state = document.getElementById('state');
  const send = data => window.top.postMessage(Object.assign({}, config, data), host);
  let ready = false, writing = false;
  function run(op, event, nonce, done, failed) {
    google.script.run.withSuccessHandler(reply => {
      if (!reply || !reply.ok || reply.nonce !== nonce || reply.store !== config.store || reply.channel !== config.channel ||
          reply.sheet !== config.sheet || reply.tab !== config.tab) failed((reply && reply.message) || '工作表未确认。');
      else done(reply);
    }).withFailureHandler(err => failed(err.message || 'Google 请求未完成。')).stocktakeRequest(Object.assign({}, config, {op, event, nonce}));
  }
  window.addEventListener('message', e => {
    const m = e.data;
    if (!ready || e.source !== window.top || e.origin !== host || !m || m.channel !== config.channel || m.sheet !== config.sheet ||
        m.store !== config.store || m.tab !== config.tab) return;
    if (m.type === 'hello') { send({type: 'ready'}); return; }
    if (m.type !== 'write' || writing || !m.event) return;
    writing = true;
    run('write', m.event, m.nonce, reply => {
      writing = false;
      state.textContent = '已同步 ' + m.event.sku + '，第 ' + reply.row + ' 行。';
      send({type: 'saved', nonce: m.nonce, id: reply.id, row: reply.row});
    }, message => {
      writing = false;
      state.textContent = message;
      send({type: 'failed', nonce: m.nonce, id: m.event.id, message: message});
    });
  });
  function check() {
    run('check', null, crypto.randomUUID(), () => {
      ready = true; state.textContent = '已连接 ' + config.store + ' 每日盘点表，可以切回 Odoo。';
      send({type: 'ready'});
    }, message => { state.textContent = message; setTimeout(check, 30000); });
  }
  check();
  setInterval(() => { if (ready) send({type: 'ready'}); }, 8000);
}
