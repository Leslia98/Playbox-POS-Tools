// Run with Node, Playwright and Microsoft Edge installed. All requests are intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = process.argv[2] || path.join(__dirname, '..', 'playbox-fulfillment.user.js');
const source = fs.readFileSync(script, 'utf8').replace(/\r\n/g, '\n');
function definition(name, type = '(?:async )?function') {
    const start = source.search(new RegExp('^    ' + type + ' ' + name + '\\b', 'm'));
    assert.ok(start >= 0, name);
    const end = source.indexOf('\n    }', start);
    assert.ok(end > start, name);
    return source.slice(start, end + 6);
}
const clickStart = source.indexOf('        root.addEventListener("click", async (event)', source.indexOf('    function bindEvents()'));
const clickEnd = source.indexOf('\n        });', clickStart);
assert.ok(clickStart >= 0 && clickEnd > clickStart);
const code = [
    ...['bindFlowStateDomain', 'bindOrderUploads', 'uploadContextActive', 'deferredOrderUpload',
        'persistOfflineOperation', 'removeOfflineOperation', 'sharedOperationRecord', 'applyOnlineUnlocked',
        'applyOnline', 'canLeaveDetail', 'closeOverlay', 'withDeviceMutationLock'].map(name => definition(name)),
    definition('OperationSaveService', 'class'),
    source.slice(clickStart, clickEnd + '\n        });'.length),
].join('\n');

function setup() {
    const root = document.body;
    const state = { view:'detail', open:true, detail:null, session:null, scanQueue:[], quantityDrafts:new Map(),
        quantityDraftBases:new Map(), offlineBlockedOrders:new Set(), outboxOrigin:'edge-test', outboxSequence:0 };
    const server = new Map(), writes = [], errors = [], toasts = [];
    let detailExitPending = false, resumeUpload, answer = false, failLocal = false;
    const stalled = new Promise(resolve => { resumeUpload = resolve; });
    const LS = {offline:'test-outbox'}, key = LS.offline + '_op:';
    const loadJson = (name, fallback) => JSON.parse(localStorage.getItem(name)) || fallback;
    function saveJson(name, value) {
        if (failLocal) throw new Error('Storage full');
        localStorage.setItem(name, JSON.stringify(value));
    }
    const offlineQueue = () => Object.keys(localStorage).filter(k => k.startsWith(key)).map(k => loadJson(k)).sort((a,b) => a.queuedOrder-b.queuedOrder);
    const noop = () => {}, no = () => false, t = k => k, pbUiText = text => text;
    const toast = message => toasts.push(message), showPrompt = async () => answer;
    const closeImagePreview = noop, commitQuantityInput = noop, refresh = noop, render = noop, stopCamera = noop;
    const resetScanInputCandidate = noop, resetExternalScanBuffer = noop, cancelScanFinalization = noop, clearProductSearch = noop;
    const productSearchInputElement = noop, pickerNameInputElement = noop, workspaceNavigation = {restoreReturn:noop};
    const cancelDetailRead = noop, cancelDashboardRead = noop, isReadOnlyDetail = no;
    const handleMutationError = error => errors.push(error.stack || String(error));
    const assertOfflineQueueHealthy = noop, updateSyncIndicator = noop, assertWritableDetail = noop, assertNotValidating = noop;
    const productFocusForOperation = noop, rememberProductFocus = noop, isSale = no, quantityOperation = () => true;
    const applyOperationToTech = tech => tech, verifyExistingOperation = (record,op) => {
        if (record.x_name !== op.id || record.pickingId !== op.pickingId) throw new Error('Wrong event');
    };
    const Core = {isSharedMode:() => true, normalizeSharedEvent:e => e, canFinalize:no, demandOf:()=>10};
    function detail(id) {
        const sharedEvents = [...server.values()].filter(e => e.pickingId === id);
        return {picking:{id,state:'assigned'}, row:{}, moves:[{id:10}], sharedEvents, tech:{counts:{10:sharedEvents.length}}};
    }
    async function syncSharedState(options) {
        const fresh = detail(state.detail.picking.id);
        if (options.expectedEventId && !fresh.sharedEvents.some(e => e.x_name === options.expectedEventId)) throw new Error('Missing event');
        state.detail = fresh;
        return fresh;
    }
    async function createSharedEvent(op, current) {
        if (current.picking.id !== op.pickingId) throw new Error('Cross-order save');
        writes.push(op.id);
        server.set(op.id, {x_name:op.id, pickingId:op.pickingId, status:'done'});
        if (op.id === 'A1') await stalled;
    }
    /* INSERT IMPLEMENTATION */
    const defaults = {mutationQueue:Promise.resolve(), queuedMutations:0, mutationSyncing:false, offlineFlushing:false,
        quantitySaveEpoch:0, pendingQuantityOps:new Map(), saveError:''};
    Object.assign(state, defaults);
    const save = bindFlowStateDomain(state, Object.keys(defaults));
    const uploadsForOrder = bindOrderUploads(state, save);
    const service = new OperationSaveService(state, save, state, {
        Core, applyOnline, offlineQueue, assertOfflineQueueHealthy, persistOfflineOperation, removeOfflineOperation, render,
        quantityOperation, isSale, isReadOnlyDetail, toast, handleMutationError, t, pbUiText, updateSyncIndicator,
        productFocusForOperation, rememberProductFocus, focusScan:noop, guardQuantityOperation:no, isNetworkError:no,
        optimisticOperation:noop, rejectedQuantityOperation:(op,error)=>({ok:false,error}), renderQuantityFeedback:noop,
        saleChanged:no, saveUndoRecord:noop, scheduleQuantityRender:noop, validationBusy:no
    });
    const pending = new Map();
    function open(id) { state.detail=detail(id); state.session={token:'session-'+id,shared:true}; state.view='detail'; state.open=true; }
    function enqueue(id) {
        const op = {id, moveId:10, type:'inc', scope:'order', amount:1, quiet:true};
        pending.set(id, Promise.resolve(service.enqueue(op)));
    }
    window.qa = {open, enqueue, done:id=>pending.get(id), flush:()=>service.flush(), release:resumeUpload,
        blockedFlush:()=>{ pending.set('delayed-flush', service.flush()); },
        draft:()=>state.quantityDrafts.set('move:10','3'), answer:value=>{answer=value;},
        bulk:kind=>{state.bulkAction={kind,confirmed:true,uploading:true};},
        localFailure:()=>{failLocal=true;},
        snapshot:()=>({open:state.open, view:state.view, id:state.detail?.picking.id, pending:offlineQueue().map(o=>o.id),
            saved:[...writes], count:state.detail?.tech.counts[10], errors, toasts, drafts:state.quantityDrafts.size})};
}

async function main() {
    const browser = await chromium.launch({channel:'msedge', headless:true});
    try {
        const page = await browser.newPage();
        const target = 'https://pb-11-23.odoo.com/odoo/qa-fulfillment-navigation';
        await page.route('**/*', route => route.request().url() === target
            ? route.fulfill({contentType:'text/html',body:'<button data-act="back">返回</button><button data-act="close">关闭</button>'})
            : route.abort());
        const errors=[];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(target);
        await page.addScriptTag({content:'(' + setup.toString().replace('/* INSERT IMPLEMENTATION */', () => code) + ')()'});
        const snapshot = () => page.evaluate(() => qa.snapshot());
        await page.evaluate(()=>{qa.open(101);qa.enqueue('A1');qa.enqueue('A2');qa.blockedFlush();});
        await page.waitForFunction(()=>qa.snapshot().saved.includes('A1'));
        assert.deepEqual((await snapshot()).pending,['A1','A2']);
        await page.click('[data-act=back]');
        await page.waitForFunction(()=>qa.snapshot().view==='dashboard', null, {timeout:1000});
        await page.evaluate(()=>{qa.open(202);qa.enqueue('B1');});
        assert.equal((await page.evaluate(()=>qa.done('B1'))).ok,true);
        assert.equal((await snapshot()).count,1);
        await page.evaluate(()=>qa.open(101));
        await page.click('[data-act=close]');
        await page.waitForFunction(()=>!qa.snapshot().open, null, {timeout:1000});
        assert.deepEqual((await snapshot()).pending,['A1','A2']);
        await page.evaluate(()=>qa.open(202));
        await page.evaluate(()=>qa.release());
        assert.equal((await page.evaluate(()=>qa.done('A1'))).offline,true);
        assert.equal((await page.evaluate(()=>qa.done('A2'))).offline,true);
        assert.equal((await page.evaluate(()=>qa.done('delayed-flush'))).needsOrder,true);
        assert.deepEqual((await snapshot()).pending,['A1','A2']);
        assert.deepEqual((await snapshot()).saved,['A1','B1']);
        await page.evaluate(()=>qa.open(101));
        assert.equal((await page.evaluate(()=>qa.flush())).synced,2);
        assert.deepEqual((await snapshot()).pending,[]);
        assert.deepEqual((await snapshot()).saved,['A1','B1','A2']);
        assert.equal((await snapshot()).count,2);
        await page.evaluate(()=>qa.draft());
        await page.click('[data-act=back]');
        assert.equal((await snapshot()).drafts,1);
        assert.equal((await snapshot()).view,'detail');
        await page.evaluate(()=>qa.answer(true));
        await page.click('[data-act=back]');
        assert.equal((await snapshot()).drafts,0);
        for (const kind of ['fill','clear','undo','offline-review']) {
            await page.evaluate(kind=>{qa.open(101);qa.bulk(kind);},kind);
            await page.click('[data-act=close]');
            assert.equal((await snapshot()).open,false,kind);
        }
        await page.evaluate(()=>{qa.open(303);qa.localFailure();qa.enqueue('C1');});
        assert.equal(await page.evaluate(async()=>(await qa.done('C1')).error.code),'LOCAL_SAVE_FAILED');
        assert.deepEqual((await snapshot()).pending,[]);
        assert.deepEqual((await snapshot()).errors,[]);
        assert.deepEqual(errors,[]);
        console.log('Edge passed: delayed acknowledgment, Back, isolated second order, replay without duplication, draft decisions, Close during four batch modes, storage failure.');
    } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
