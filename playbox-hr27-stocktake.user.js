// ==UserScript==
// @name         Playbox Odoo - HR27 盘点实时填表
// @name:zh       盘点｜HR27 实盘同步到表格
// @name:zh-CN    盘点｜HR27 实盘同步到表格
// @name:zh-Hans  盘点｜HR27 实盘同步到表格
// @name:es       Inventario · Conteos de HR27 a Google Sheets
// @name:es-MX    Inventario · Conteos de HR27 a Google Sheets
// @name:en       Inventory · HR27 counts to Google Sheets
// @namespace    playbox.hr27.stocktake
// @version      1.0.4
// @downloadURL  https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/main/playbox-hr27-stocktake.user.js
// @updateURL    https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/main/playbox-hr27-stocktake.user.js
// @description  将 HR27 确认后的实盘数量、盘前库存同步到本站绑定的每日盘点表。
// @match        https://*/odoo*
// @match        https://*/web*
// @match        https://script.google.com/macros/s/*/exec*
// @match        https://script.google.com/macros/u/*/s/*/exec*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_info
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_xmlhttpRequest
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @grant        unsafeWindow
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
    'use strict';
    const preset = null;
    const bindingKey = 'pb:hr27:binding:';
    const legacyOrigin = 'https://playboxelectronics1.odoo.com';
    const configDownload = 'https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-HR27-Stocktake.zip';
    function validBinding(b) {
        function validOrigin(origin) {
            if (typeof origin !== 'string') return false;
            try {
                const url = new URL(origin);
                return url.protocol === 'https:' && url.origin === origin && !url.hostname.includes('*') &&
                    !['script.google.com','docs.google.com'].includes(url.hostname);
            } catch { return false; }
        }
        const id = value => typeof value === 'string' && /^[\w-]+$/.test(value);
        return b && validOrigin(b.source) && (b.preview === '' || validOrigin(b.preview) && b.preview !== b.source) &&
            id(b.sheet) && id(b.deployment) && Number.isSafeInteger(b.tab) && b.tab >= 0;
    }
    function bindings() {
        return GM_listValues().filter(k => k.startsWith(bindingKey)).map(k => GM_getValue(k)).filter(validBinding);
    }
    function saveBinding(b) {
        if (!validBinding(b)) throw Error('绑定资料格式无效。请从 HR27 配置工具重新复制。');
        for (const other of bindings()) {
            if (other.source === b.source) {
                if (other.deployment === b.deployment && other.sheet === b.sheet && other.tab === b.tab && other.preview === b.preview) return;
                throw Error('本站已有盘点表绑定。请核对原配置，以免把待同步记录转入另一张表。');
            }
            if ((other.sheet === b.sheet && other.tab === b.tab) || other.deployment === b.deployment || other.source === b.preview ||
                other.preview && (other.preview === b.source || other.preview === b.preview))
                throw Error('此站点或 Google 接收端已经绑定到其他站点。');
        }
        GM_setValue(bindingKey + b.source, b);
    }
    function offerSetup(attempt = 0) {
        const asset = document.querySelector('script[src*="/web/assets/"][src*="web.assets_web"]');
        const nativeRuntime = typeof unsafeWindow !== 'undefined' && typeof unsafeWindow.odoo?.define === 'function';
        if (!document.body?.classList.contains('o_web_client') || !(asset || nativeRuntime)) {
            if (attempt < 120 && (asset || nativeRuntime || document.readyState !== 'complete'))
                setTimeout(() => offerSetup(attempt + 1), 500);
            return;
        }
        GM_registerMenuCommand('HR27 · 绑定本站盘点表', () => {
            const raw = window.prompt('从 HR27 配置工具的「显示绑定资料」复制内容，粘贴到这里。');
            if (!raw) return;
            try {
                const b = JSON.parse(raw);
                if (!validBinding(b) || b.source !== location.origin) throw Error('绑定资料中的正式站与当前 Odoo 站点不一致。');
                saveBinding(b);
                window.alert('已保存本站盘点表。刷新 Odoo 后开始同步。');
            } catch (err) { window.alert(err instanceof SyntaxError ? '请粘贴配置工具生成的完整绑定资料。' : err.message); }
        });
        GM_registerMenuCommand('HR27 · 下载盘点配置工具', () => GM_openInTab(configDownload,{active:true,insert:true}));
    }
    function resolveBinding() {
        if (window.top !== window.self || location.protocol !== 'https:') return;
        const google = location.hostname === 'script.google.com';
        const receiverRoute = google && location.pathname.match(/^\/macros\/(?:u\/\d+\/)?s\/([\w-]+)\/exec\/?$/);
        const backend = !google && /^\/(?:odoo|web)(?:\/|$)/.test(location.pathname) &&
            !/^\/web\/(?:login|signup|reset_password|database|session|dataset|assets|webclient|image|content|static)(?:\/|$)/.test(location.pathname);
        if (!backend && !receiverRoute) return;
        const here = b => receiverRoute ? b.deployment === receiverRoute[1] : b.source === location.origin || b.preview === location.origin;
        if (validBinding(preset) && here(preset) && !GM_getValue(bindingKey + preset.source)) saveBinding(preset);
        const direct = backend && GM_getValue(bindingKey + location.origin);
        const active = validBinding(direct) && direct.source === location.origin ? direct : bindings().find(here);
        if (!active && backend) {
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => offerSetup(), {once:true});
            else offerSetup();
        }
        return active;
    }
    const binding = typeof window === 'undefined' ? preset || {source:legacyOrigin} : resolveBinding();
    if (!binding) return;
    // Earlier per-site installations used their own extension namespace and unprefixed queues.
    const legacyNamespace = 'playbox.hr27.stocktake/' + encodeURIComponent(new URL(binding.source).host);
    const usesOldQueue = binding.source === legacyOrigin || (typeof GM_info !== 'undefined' && GM_info.script?.namespace === legacyNamespace);
    const statePrefix = usesOldQueue ? '' : 'site:' + binding.source + ':';
    const PREVIEW_ORIGIN = binding.preview;
    const SITE = new URL(binding.source).host;
    const DEPLOYMENT = binding.deployment;
    const RECEIVER = 'https://script.google.com/macros/s/' + DEPLOYMENT + '/exec';
    const SHEET = binding.sheet;
    const CHANNEL = 'playbox.hr27.stocktake.v1';
    const PAGE = 100;
    const get = (k, fallback) => GM_getValue(statePrefix + k, fallback);
    const put = (k, v) => GM_setValue(statePrefix + k, v);
    const forget = k => GM_deleteValue(statePrefix + k);
    const keys = prefix => GM_listValues().filter(k => k.startsWith(statePrefix + prefix)).map(k => k.slice(statePrefix.length));
    const rel = v => Array.isArray(v) ? v[0] : v || false;
    const identity = line => String(line.id);
    const sqlTime = t => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
    const one = (rows, msg) => {
        if (rows.length !== 1) throw Error(msg);
        return rows[0];
    };
    function localDay(utc) {
        if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(utc)) throw Error('Odoo 的盘点时间不完整');
        const parts = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Mexico_City',
            year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date(utc.replace(' ', 'T') + 'Z'));
        const part = type => parts.find(p => p.type === type).value;
        return [part('year'), part('month'), part('day')].join('-');
    }
    function scopeOf(line, locationId) {
        const from = rel(line.location_id) === locationId;
        const to = rel(line.location_dest_id) === locationId;
        if (from === to) throw Error('库存调整的来源或目的库位不明确');
        return {product: rel(line.product_id), company: rel(line.company_id), location: locationId,
            lot: rel(line.lot_id), owner: rel(line.owner_id),
            pkg: rel(to ? line.result_package_id : line.package_id)};
    }
    function signed(row, scope) {
        const incoming = rel(row.location_dest_id) === scope.location && rel(row.result_package_id) === scope.pkg;
        const outgoing = rel(row.location_id) === scope.location && rel(row.package_id) === scope.pkg;
        if (!Number.isFinite(row.quantity_product_uom)) throw Error('库存移动缺少基本单位数量');
        return (Number(incoming) - Number(outgoing)) * row.quantity_product_uom;
    }
    function computed(raw, scope, movements, balance, unit, sku, businessTime, savedCount) {
        const original = movements.find(x => x.id === raw.id);
        if (!original || original.date !== raw.date) throw Error('盘点明细时间已变更，待重新核对');
        const delta = signed(original, scope);
        const nearest = n => {
            if (!Number.isFinite(n)) throw Error('库存数量无效');
            return Number((Math.round(n / unit) * unit).toFixed(10)) || 0;
        };
        const concurrent = movements.some(x => x.id !== raw.id && x.date === raw.date && nearest(signed(x, scope)) !== 0);
        const later = movements.filter(x => x.date > raw.date).reduce((n, x) => n + signed(x, scope), 0);
        const count = nearest(balance - later);
        let counted = count, before = nearest(count - delta);
        if (savedCount) {
            if (nearest(savedCount.counted - savedCount.before - delta) !== 0) throw Error('已录实盘数与过账差额冲突');
            if (!concurrent && nearest(savedCount.counted - count) !== 0) throw Error('盘点后余额和原实盘数不一致，待核对');
            counted = savedCount.counted;
            before = savedCount.before;
        } else if (concurrent) {
            throw Error('同一秒有其他库存变动，待核对原实盘数');
        }
        return {site: SITE, id: raw.id, day: localDay(businessTime), sku, before, counted, delta: nearest(delta)};
    }
    function isReversal(name) {
        return /[\[【（(]\s*(?:reverted|revertid[oa]|reversad[oa]|anulad[oa]|已?(?:撤销|还原|冲销|回退|逆转|恢复|撤回|回滚|反转))\s*[\]】）)]/iu.test(name || '');
    }
    function committedDomain(locationId, companyId) {
        return [['state', '=', 'done'], ['move_id.is_inventory', '=', true], ['move_id.scrap_id', '=', false],
            ['move_id.origin_returned_move_id', '=', false], ['picking_id', '=', false], ['company_id', '=', companyId],
            '|', '&', ['location_id', '=', locationId], ['location_dest_id.usage', '=', 'inventory'],
            '&', ['location_dest_id', '=', locationId], ['location_id.usage', '=', 'inventory']];
    }
    function relevant(params) {
        if (!params || /^(?:read|search|web_read|web_search_read|search_read|fields_get|onchange|name_search)$/.test(params.method)) return false;
        return /^(?:stock\.quant|stock\.inventory\.[\w.]+|product\.(?:product|template)|stock\.change\.product\.qty)$/.test(params.model);
    }
    if (typeof window === 'undefined' && typeof module === 'object') {
        module.exports = {computed, localDay, signed, scopeOf, relevant, isReversal, committedDomain};
        return;
    }
    if (location.hostname === 'script.google.com') googleTab();
    else odooTab();

    function confirmRow(event, row, via) {
        if (!get('done:' + event.id)) {
            put('lastAck', {id: event.id, row, sku: event.sku, via, time: Date.now()});
            put('done:' + event.id, true);
        }
        forget('send:' + event.id);
    }

    function postToSheet(op, event) {
        const nonce = crypto.randomUUID();
        return new Promise((resolve, reject) => {
            const fail = message => reject(new Error(message));
            GM_xmlhttpRequest({
                method: 'POST', url: RECEIVER, timeout: 45000, anonymous: false, withCredentials: true,
                headers: {'Content-Type': 'application/json'}, responseType: 'text',
                data: JSON.stringify({channel: CHANNEL, sheet: SHEET, nonce, op, event}),
                onload(response) {
                    let reply;
                    try { reply = JSON.parse(response.responseText); } catch { /* Google may return a sign-in page. */ }
                    if (response.status !== 200 || reply?.nonce !== nonce || reply.channel !== CHANNEL ||
                        reply.sheet !== SHEET || reply.tab !== binding.tab) {
                        fail('未收到 Google 后台确认，请检查当前浏览器的 Google 登录');
                    } else if (!reply.ok) {
                        const error = new Error(String(reply.message || '表格正在核对').slice(0, 240));
                        error.fromSheet = true;
                        reject(error);
                    } else if (op === 'write' && (reply.id !== event.id || !Number.isSafeInteger(reply.row) || reply.row < 5)) {
                        fail('Google 回执中的盘点编号或行号未核实');
                    } else {
                        resolve(reply);
                    }
                },
                onerror: () => fail('暂时连不上 Google，稍后自动重试'),
                onabort: () => fail('Google 请求已中断，稍后自动重试'),
                ontimeout: () => fail('Google 确认超时，稍后自动重试')
            });
        });
    }

    function googleTab() {
        let peer, peerOrigin, pending, timer;
        function pump() {
            if (!peer || pending) return;
            const now = Date.now();
            const candidates = keys('send:').map(k => get(k)).filter(x => x?.useTab && (x.retryAt || 0) <= now)
                .sort((a, b) => a.event.id - b.event.id);
            const first = candidates[0];
            if (!first) return;
            const nonce = crypto.randomUUID();
            pending = {nonce, id: first.event.id};
            peer.postMessage({channel: CHANNEL, sheet: SHEET, type: 'write', event: first.event, nonce}, peerOrigin);
            timer = setTimeout(() => { pending = null; pump(); }, 70000);
        }
        window.addEventListener('message', e => {
            if (!/^https:\/\/(?:[a-z0-9-]+-)?script\.googleusercontent\.com$/i.test(e.origin) ||
                !e.source || e.source === window || !e.data || e.data.channel !== CHANNEL || e.data.sheet !== SHEET) return;
            const m = e.data;
            if (m.type === 'ready') {
                peer = e.source;
                peerOrigin = e.origin;
                put('googleAlive', Date.now());
                pump();
                return;
            }
            if (e.source !== peer || e.origin !== peerOrigin || !pending || m.nonce !== pending.nonce || m.id !== pending.id) return;
            if (m.type !== 'saved' && m.type !== 'failed') return;
            const k = 'send:' + m.id;
            if (m.type === 'saved' && Number.isSafeInteger(m.row) && m.row >= 5) {
                const saved = get(k);
                if (saved) confirmRow(saved.event, m.row, 'tab');
            } else {
                const entry = get(k);
                if (entry) {
                    entry.error = String(m.message || '表格尚未确认').slice(0, 250);
                    entry.retryAt = Date.now() + 60000;
                    put(k, entry);
                }
            }
            clearTimeout(timer);
            pending = null;
            pump();
        });
        GM_addValueChangeListener(statePrefix + 'wake', pump);
        setInterval(pump, 8000);
    }

    function odooTab() {
        const qa = location.origin === PREVIEW_ORIGIN;
        const prefix = qa ? 'qa:' : '';
        const firstVisit = Date.now();
        let session, warehouse, domain, bus, running = false, requested = false, timeout, dueAt = Infinity;
        let sending = false, deliverAgain = false, retryTimer;
        let serverOffset = 0;
        const qtyFields = ['id','date','is_inventory','product_id','company_id','move_id','lot_id','owner_id',
            'location_id','location_dest_id','package_id','result_package_id','quantity_product_uom'];
        const touch = (text, error = false) => put(prefix + 'status', {text, error, time: Date.now()});
        function openReceiver(manual) {
            if (qa) return;
            if (!manual) {
                const now = Date.now();
                if (now - get('googleAlive', 0) < 90000) return;
                const ids = keys('send:').map(k => Number(k.slice(5)));
                if (!ids.length) return;
                const id = Math.min(...ids), previous = get('fallbackTab');
                const attempts = previous?.id === id ? previous.attempts : 0;
                if (previous && now - previous.time < 90000 || attempts >= 2) return;
                put('fallbackTab', {id, attempts: attempts + 1, time: now});
            }
            GM_openInTab(RECEIVER, {active: !!manual, insert: true});
        }

        const inventoryPage = () => /physical-inventory|inventory-adjustment/.test(location.pathname);
        const linkKey = prefix + 'directLink';
        function showProgress() {
            if (!document.body) return;
            let badge = document.getElementById('pb-hr27-sync-state');
            if (!inventoryPage()) { badge?.remove(); return; }
            if (!badge) {
                let tray = document.getElementById('pb-store-stocktake-status');
                if (!tray) {
                    tray = document.createElement('div');
                    tray.id = 'pb-store-stocktake-status';
                    tray.style.cssText = 'position:fixed;bottom:10px;right:12px;z-index:1000;display:grid;justify-items:end;gap:4px;pointer-events:none';
                    document.body.append(tray);
                }
                badge = document.createElement('button');
                badge.type = 'button';
                badge.id = 'pb-hr27-sync-state';
                badge.setAttribute('aria-live', 'polite');
                badge.title = '查看 HR27 盘点同步状态';
                badge.style.cssText = 'max-width:75vw;pointer-events:auto;border:1px solid #bfd3d1;cursor:pointer;' +
                    'font:13px/1.35 system-ui;padding:5px 10px;border-radius:5px;background:#f0f5f5;color:#234a48';
                badge.addEventListener('click', status);
                tray.append(badge);
            }
            const link = get(linkKey), ack = get('lastAck'), preview = qa && get('qa:lastPreview');
            const pending = keys(prefix + 'send:').length;
            const review = keys(prefix + 'raw:').map(k => get(k)).find(x => x?.error);
            const source = get(prefix + 'status');
            const messages = [];
            if (source?.error) messages.push(source.text);
            if (review) messages.push('盘点待核对');
            if (link?.error && (pending || !ack || link.time > ack.time)) messages.push(link.error);
            if (pending) messages.push('待写表 ' + pending + ' 条');
            if (qa && preview) messages.push('仅预览 ' + preview.sku + '，实盘 ' + preview.counted);
            if (!qa && ack) messages.push((ack.via === 'direct' ? '后台已写入 ' : '已写入 ') + ack.sku + '，第 ' + ack.row + ' 行');
            if (link?.ok && !pending && (qa || ack?.via !== 'direct')) messages.push('Google 后台已连接');
            const text = (qa ? 'HR27 测试' : 'HR27 盘点') + ' · ' + (messages.join(' · ') || '正在连接…');
            if (badge.textContent !== text) badge.textContent = text;
        }
        function retryDelivery(delay) {
            clearTimeout(retryTimer);
            retryTimer = setTimeout(kickDelivery, delay);
        }
        async function deliver() {
            const now = Date.now();
            const link = get(linkKey);
            const queue = qa ? [] : keys('send:').map(k => get(k)).filter(x => x?.event).sort((a,b) => a.event.id - b.event.id);
            if (!queue.length) {
                if (!inventoryPage() || link && now - link.time < (link.ok ? 1800000 : 60000)) return;
                try {
                    await postToSheet('check');
                    put(linkKey, {ok: true, time: Date.now()});
                } catch (error) {
                    put(linkKey, {error: error.message, time: Date.now()});
                    retryDelivery(60000);
                }
                return;
            }
            for (const item of queue) {
                const event = item.event, key = 'send:' + event.id;
                if (get('done:' + event.id)) { forget(key); continue; }
                if (!get(key) || item.directRetryAt > Date.now()) continue;
                try {
                    const reply = await postToSheet('write', event);
                    confirmRow(event, reply.row, 'direct');
                    put(linkKey, {ok: true, time: Date.now()});
                } catch (error) {
                    const current = get(key);
                    if (!current || get('done:' + event.id)) continue;
                    const failures = (current.directFailures || 0) + 1;
                    const delay = failures === 1 && !error.fromSheet ? 10000 : 60000;
                    const useTab = !error.fromSheet && failures >= 2 && navigator.onLine !== false;
                    put(key, {...current, directFailures: failures, directRetryAt: Date.now() + delay, error: error.message, useTab});
                    put(linkKey, {error: error.message, time: Date.now()});
                    if (useTab) { put('wake', crypto.randomUUID()); openReceiver(false); }
                    if (!error.fromSheet) break;
                }
            }
            const next = keys('send:').map(k => get(k)?.directRetryAt).filter(t => t > Date.now());
            if (next.length) retryDelivery(Math.max(100, Math.min(...next) - Date.now()));
        }
        async function kickDelivery() {
            if (sending) { deliverAgain = true; return; }
            sending = true;
            try {
                if (navigator.locks) {
                    await navigator.locks.request('pb-hr27-sheet-' + prefix, {ifAvailable:true}, lock => lock ? deliver() : undefined);
                } else await deliver();
            } catch (error) {
                put(linkKey, {error:String(error.message || error).slice(0,200), time:Date.now()});
                retryDelivery(60000);
            } finally {
                sending = false;
                showProgress();
                if (deliverAgain) { deliverAgain = false; void kickDelivery(); }
            }
        }
        async function request(url, params) {
            const ac = new AbortController();
            const timer = setTimeout(() => ac.abort(), 25000);
            try {
                const r = await fetch(url, {method:'POST', credentials:'same-origin', signal:ac.signal,
                    headers:{'Content-Type':'application/json'}, body:JSON.stringify({jsonrpc:'2.0',method:'call',id:1,params})});
                if (!r.ok) throw Error('Odoo 请求失败 ' + r.status);
                const serverTime = Date.parse(r.headers.get('Date') || '');
                if (Number.isFinite(serverTime)) serverOffset = serverTime - Date.now();
                const body = await r.json();
                if (body.error) throw Error(body.error.data?.message || body.error.message || 'Odoo 未返回数据');
                return body.result;
            } finally { clearTimeout(timer); }
        }
        function call(model, method, args, kwargs = {}) {
            return request('/web/dataset/call_kw/' + model + '/' + method, {model, method, args,
                kwargs: Object.assign({context:session}, kwargs)});
        }
        const search = (model, filter, fields, options={}) =>
            call(model, 'search_read', [filter], {fields, ...options});
        async function initialize() {
            if (warehouse) return;
            const data = await request('/web/session/get_session_info', {});
            if (!data?.uid) throw Error('请先登录 Odoo');
            const company = data.user_companies?.current_company || data.company_id;
            const current = unsafeWindow.odoo?.loader?.modules?.get('@web/core/user')?.user?.context;
            session = {lang:'en_US', active_test:false,
                allowed_company_ids: Array.from(current?.allowed_company_ids || data.user_context?.allowed_company_ids || [company]).filter(Number.isInteger)};
            if (!session.allowed_company_ids.length) throw Error('未能确认 Odoo 公司');
            const wh = await search('stock.warehouse', [['code','=','HR27'],['active','=',true]], ['lot_stock_id','company_id'], {limit:2});
            const list = wh.length === 1 ? await search('stock.location',
                [['id','=',rel(wh[0].lot_stock_id)],['usage','=','internal']], ['complete_name','company_id'], {limit:2}) :
                await search('stock.location', [['complete_name','in',['HR27/Stock','HR27/库存','HR27/Existencias']],['usage','=','internal'],['active','=',true]],
                    ['complete_name','company_id'], {limit:2});
            const loc = one(list, '未找到唯一的 HR27 门店库存库位');
            if (loc.complete_name.split('/')[0].trim().toUpperCase() !== 'HR27' || !rel(loc.company_id)) throw Error('HR27 库位或公司未核实');
            const selectedDomain = committedDomain(loc.id, rel(loc.company_id));
            if (get(prefix + 'startId', null) === null) {
                const start = sqlTime(firstVisit + serverOffset);
                const latest = await search('stock.move.line', [...selectedDomain,['create_date','<',start]], ['id'], {order:'id desc',limit:1});
                put(prefix + 'startedAt', start);
                put(prefix + 'startId', latest[0]?.id || 0);
            }
            warehouse = loc;
            domain = [...selectedDomain,['create_date','>=',get(prefix+'startedAt')]];
        }
        async function pages(filter, fields, firstId, callback) {
            let id = firstId;
            while (true) {
                const rows = await search('stock.move.line', [...filter,['id','>',id]], fields,{order:'id asc',limit:PAGE});
                for (const row of rows) await callback(row);
                if (rows.length < PAGE) break;
                id = rows[rows.length-1].id;
            }
        }
        async function collect() {
            const floor = get(prefix + 'startId',0);
            const sweep = Date.now() - get(prefix + 'sweptAt',0) > 24*3600000;
            let cursor = get(prefix + 'cursor',floor);
            await pages(domain, qtyFields, sweep ? floor : cursor, row => {
                const id = identity(row);
                if (!get(prefix+'done:'+id) && !get(prefix+'send:'+id) && !get(prefix+'raw:'+id))
                    put(prefix+'raw:'+id,{row, retryAt:0});
                cursor = Math.max(cursor,row.id);
            });
            put(prefix+'cursor',cursor);
            if (sweep) put(prefix+'sweptAt',Date.now());
        }
        const dimKey = s => [s.company,s.location,s.product,s.lot,s.owner,s.pkg].join('.');
        async function rememberCounts() {
            if (!warehouse || !session) return;
            const pending = await search('stock.quant', [['location_id','=',warehouse.id],['company_id','=',rel(warehouse.company_id)],
                ['inventory_quantity_set','=',true]], ['product_id','company_id','lot_id','owner_id','package_id',
                'inventory_quantity','inventory_diff_quantity','is_outdated','write_date'], {limit:0});
            for (const q of pending) {
                if (q.is_outdated || !Number.isFinite(q.inventory_quantity) || !Number.isFinite(q.inventory_diff_quantity)) continue;
                const dims={product:rel(q.product_id),company:rel(q.company_id),location:warehouse.id,lot:rel(q.lot_id),owner:rel(q.owner_id),pkg:rel(q.package_id)};
                const k = prefix+'draft:'+dimKey(dims);
                put(k,{time:Date.now()+serverOffset, writeDate:q.write_date, counted:q.inventory_quantity, before:q.inventory_quantity-q.inventory_diff_quantity});
            }
        }
        async function build(raw) {
            const scope = scopeOf(raw, warehouse.id);
            const common = [['product_id','=',scope.product],['company_id','=',scope.company],['lot_id','=',scope.lot],['owner_id','=',scope.owner]];
            const quantFilter = [...common,['location_id','=',scope.location],['package_id','=',scope.pkg]];
            const move = one(await call('stock.move','read',[[rel(raw.move_id)],['date','inventory_name','state','is_inventory','scrap_id','origin_returned_move_id']]), '未找到盘点移动');
            if (move.state !== 'done' || !move.is_inventory || move.scrap_id || move.origin_returned_move_id || isReversal(move.inventory_name)) return null;
            const [product] = await call('product.product','read',[[scope.product],['default_code','uom_id']]);
            if (!product?.default_code) throw Error('产品没有内部型号');
            const [uom] = await call('uom.uom','read',[[rel(product.uom_id)],['rounding']]);
            if (!(uom?.rounding > 0)) throw Error('产品基本单位未确认');
            const sum = async () => (await search('stock.quant',quantFilter,['quantity'],{limit:0})).reduce((n,q) => {
                if (!Number.isFinite(q.quantity)) throw Error('盘前库存记录不完整');
                return n+q.quantity;
            },0);
            const balance = await sum();
            const filter=[...common,['state','=','done'],['date','>=',raw.date],'|',
                '&',['location_id','=',scope.location],['package_id','=',scope.pkg],
                '&',['location_dest_id','=',scope.location],['result_package_id','=',scope.pkg]];
            const history=[];
            await pages(filter,qtyFields,0,r=>history.push(r));
            if (Math.abs(balance-await sum()) > uom.rounding/1000) throw Error('核对期间库存有变动，稍后自动重试');
            const draft = get(prefix+'draft:'+dimKey(scope));
            const posted = Date.parse(raw.date.replace(' ','T')+'Z');
            // A recent saved count can disambiguate simultaneous movements. Never reuse a draft for a later count.
            const closeDraft = draft && draft.time <= posted+999 && posted-draft.time <= 30000 &&
                draft.writeDate <= raw.date && history.filter(r=>r.date===raw.date && r.is_inventory).length===1;
            return computed(raw,scope,history,balance,uom.rounding,String(product.default_code),move.date,
                closeDraft ? draft : null);
        }
        function bindBus() {
            const candidate=unsafeWindow.odoo?.loader?.modules?.get('@web/core/network/rpc')?.rpcBus;
            if (!candidate || candidate===bus) return;
            bus=candidate;
            bus.addEventListener('RPC:REQUEST', ev=>{
                const p=ev.detail?.data?.params;
                if (relevant(p) && (p.model.startsWith('stock.inventory.') || /apply|confirm/.test(p.method)))
                    rememberCounts().catch(()=>{});
            });
            bus.addEventListener('RPC:RESPONSE', ev=>{
                const p=ev.detail?.data?.params;
                if (!ev.detail?.error && relevant(p)) {
                    if (p.model==='stock.quant' && /save|write|inventory_quantity/.test(p.method)) rememberCounts().catch(()=>{});
                    schedule(50);
                }
            });
        }
        async function scan() {
            await initialize();
            await collect();
            const now=Date.now();
            const rawKeys=keys(prefix+'raw:').sort((a,b)=>Number(a.split(':').pop())-Number(b.split(':').pop()));
            for (const k of rawKeys) {
                const item=get(k);
                if (!item || item.retryAt>now) continue;
                const id=identity(item.row);
                try {
                    const event=await build(item.row);
                    if (!event || qa) {
                        put(prefix+'done:'+id,true);
                        if (event) put('qa:lastPreview',{...event,site:location.host});
                    } else if (!get('done:'+id)) {
                        put('send:'+id,{event});
                        void kickDelivery();
                    }
                    forget(k);
                } catch (err) {
                    item.retryAt=Date.now()+60000;
                    item.error=String(err.message||err).slice(0,200);
                    put(k,item);
                }
            }
            touch(qa ? '测试库已连接，仅预览' : '已连接 HR27/库存');
        }
        async function tick() {
            if (running) {requested=true;return;}
            running=true;
            try {
                bindBus();
                if (navigator.locks) await navigator.locks.request('pb-hr27-inventory-scan',{ifAvailable:true},lock=>lock ? scan() : undefined);
                else await scan();
            } catch(err) {touch(String(err.message||err).slice(0,200),true);}
            finally {running=false;void kickDelivery();showProgress();if(requested){requested=false;schedule(150);}}
        }
        function schedule(delay) {
            const next = Date.now() + delay;
            if (dueAt <= next) return;
            clearTimeout(timeout);
            dueAt = next;
            timeout=setTimeout(() => { dueAt = Infinity; void tick(); }, delay);
        }
        function status() {
            const ack=get('lastAck'), issues=keys(prefix+'raw:').map(k=>get(k)).filter(x=>x?.error);
            const pending=keys(prefix+'send:').map(k=>get(k));
            const latest=get(prefix+'status');
            const lines=[latest?.text || '正在连接 Odoo', '待写表 '+pending.length+' 条，待核对 '+issues.length+' 条'];
            const link = get(linkKey);
            if (link?.error) lines.push(link.error);
            else if (link?.ok) lines.push('Google 后台已连接');
            if (!qa && ack) lines.push('最近写入 '+ack.sku+'，第 '+ack.row+' 行');
            if (qa && get('qa:lastPreview')) lines.push('最近预览 '+JSON.stringify(get('qa:lastPreview')));
            for (const e of issues.slice(0,4)) lines.push('#'+e.row.id+' '+e.error);
            for (const e of pending.filter(x=>x?.error).slice(0,3)) lines.push(e.event.sku+' '+e.error);
            window.alert(lines.join('\n'));
        }
        GM_registerMenuCommand('HR27 · 同步状态',status);
        GM_registerMenuCommand('HR27 · 打开盘点表',()=>GM_openInTab(
            'https://docs.google.com/spreadsheets/d/'+SHEET+'/edit#gid='+binding.tab, {active:true,insert:true}));
        GM_registerMenuCommand('HR27 · 立即核对',()=>{
            for(const k of [...keys(prefix+'raw:'), ...keys(prefix+'send:')]){
                const v=get(k);if(v)put(k,{...v,retryAt:0,directRetryAt:0});
            }
            schedule(0);void kickDelivery();
        });
        if (!qa) GM_registerMenuCommand('HR27 · 打开表格接收页',()=>openReceiver(true));
        GM_addValueChangeListener(statePrefix + 'lastAck', showProgress);
        addEventListener('online',()=>{schedule(0);void kickDelivery();});
        addEventListener('pageshow',()=>schedule(100));
        document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(100);});
        let lastUiCheck=0;
        const interaction=e=>{
            if (!/physical-inventory|inventory-adjustment/.test(location.pathname)) return;
            if (e.type==='keydown' && e.key!=='Enter') return;
            if (e.type==='click' && !e.target?.closest?.('button,[role=button]')) return;
            if (Date.now()-lastUiCheck<400) return;
            lastUiCheck=Date.now();
            schedule(550);
        };
        document.addEventListener('click',interaction,true);
        document.addEventListener('keydown',interaction,true);
        setInterval(()=>schedule(0),60000);
        void kickDelivery();
        schedule(350);
    }
})();
