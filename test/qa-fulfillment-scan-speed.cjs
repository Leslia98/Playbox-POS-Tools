// Run with Node, Playwright and Microsoft Edge installed. No live instance or persistent profile.
// node test/qa-fulfillment-scan-speed.cjs [first.user.js] [second.user.js]
// Default: hold sync forever, verify durable local scans and burst handling.
// QA_RPC=90: simulate 90 ms per RPC, verify uploads, totals and duplicate replay.
// With QA_RPC set, QA_FAULT=drop simulates a lost successful batch response.
// QA_FAULT=single simulates an Odoo instance rejecting array-based creation.
// QA_FAULT=reconnect scans while offline, then runs the normal background retry.
// QA_FAULT=mixed or reject exercises local undo/manual edits or a concurrent rejection.
// QA_GAP=65: minimum intended gap between decoded barcodes. QA_RUNS=2: repeat each fixture.
// Timings start at decoded barcode admission and end at the DOM update, not physical scanout.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {chromium} = require('playwright');
const url = 'https://fixture.invalid/odoo';

function testBoot() {
    const held = [];
    const remote = {calls:[], sizes:[], errors:[], delay:window.rpcMs,events:[],picking:null,faultInjected:false};
    // Default mode suspends the first synchronization. QA_RPC=90 instead exercises the
    // original per-order read/append/replay/verification logic against a fake server.
    if (!remote.delay) syncSharedState = async () => {
        held.push(performance.now());
        return new Promise(() => {});
    };
    else {
        availableFields = async (model,wanted)=>wanted;
        rpc = async (model, method, args=[])=>{
            remote.calls.push(model+'.'+method);
            if(remote.delay) await new Promise(r=>setTimeout(r,remote.delay));
            if(model==='stock.picking' && method==='read' && args[0][0]===17) return [structuredClone(remote.picking)];
            if(model===SHARED_EVENT_MODEL && method==='search_read'){
                const filter = args[0].find(clause=>clause[0]==='x_name');
                return structuredClone(remote.events.filter(e=>!filter || (filter[1]==='=' ? filter[2]===e.x_name : filter[2].includes(e.x_name))));
            }
            if(model===SHARED_EVENT_MODEL && method==='create') {
                const values=Array.isArray(args[0])?args[0]:[args[0]];
                if (values.some(e=>e.x_pb_picking_id!==17 || e.x_pb_status!=='done' || (window.fault!=='mixed' && e.x_pb_quantity!==1))) {
                    remote.errors.push('Invalid event');
                    throw Error('Invalid event');
                }
                if(window.fault==='single' && Array.isArray(args[0])){
                    remote.faultInjected=true;
                    throw Object.assign(new Error('Mock Odoo rejected a multi-create before commit'),{odoo:true});
                }
                if(window.fault==='reject' && !remote.faultInjected) {
                    remote.faultInjected = true;
                    remote.events.push({id:remote.events.length+1,name:'peer',picker:'QA',deviceId:'other',
                        status:'done',op:{id:'peer',type:'inc',moveId:12,amount:99,pickingId:17}});
                }
                const ids = values.map(e=>{
                    const id=remote.events.length+1;
                    remote.events.push({id,...structuredClone(e)});
                    return id;
                });
                remote.sizes.push(ids.length);
                if(window.fault==='drop' && ids.length>1 && !remote.faultInjected) {
                    remote.faultInjected=true;
                    throw new TypeError('Failed to fetch');
                }
                return Array.isArray(args[0]) ? ids : ids[0];
            }
            if(model==='stock.picking' && method==='write' && args[0][0]===17) {
                Object.assign(remote.picking,structuredClone(args[1]));
                return true;
            }
            remote.errors.push(model+'.'+method);
            throw Error('Unexpected fixture call '+model+'.'+method);
        };
        writeTech = (id,tech)=>rpc('stock.picking','write',[[id],{x_tech:JSON.stringify(tech)}]);
    }
    installSharedFulfillmentView();
    window.qa = {state, Core, root, render, offlineQueue, displayTech, enqueueCompletedScan, held,remote,
        autoPullSharedState, guardQuantityOperation, queueOperation, setManualQuantity, latestQuantityAction};
}

function setup() {
    const {state, Core, root, render} = window.qa;
    const products = Array.from({length:200}, (_,i) => {
        const id = i+1, default_code = 'P'+String(id).padStart(3,'0');
        const type = ['CABLE','CARGADOR','DIFUSOR','MICROFONO','RADIO'][Math.floor(i/40)];
        return {id, default_code, display_name:type+' N-'+default_code, barcode:String(7000000000000+id)};
    });
    const moves = products.map(p=>({id:p.id+10, product_id:[p.id,p.display_name], product_uom_qty:99, quantity:0}));
    const picking = {id:17,name:'QA/17',state:'assigned'};
    const row = {key:'p:17',kind:'pos',order:{id:100,name:'QA/12345',state:'paid',partner_id:[1,'QA']},picking};
    const sharedEvents = Array.from({length:120},(_,i)=>{
        const moveId = 31+i, name = 'history-'+(i+1);
        return {id:i+1, name, status:'done', picker:'ANA', deviceId:'previous', at:new Date(1700000000000+i*2000).toISOString(),
                op:{id:name,moveId,type:'inc',amount:1,pickingId:picking.id,code:products[moveId-11].barcode,source:'barcode',scannerInput:true}};
    });
    const tech = Core.replaySharedEvents(Core.enableSharedMode(Core.createTech(moves),moves),moves,sharedEvents);
    if (tech.eventSync.eventCount!==120 || tech.eventSync.rejectedEvents.length || Core.progress(tech,moves).scanned!==120)
        throw Error('History replay mismatch '+JSON.stringify([tech.eventSync.rejectedEvents.slice(0,2),Core.progress(tech,moves)]));
    const detail = {picking,row,products,moves,tech,stock:new Map(products.map(p=>[p.id,200])),sharedEvents,
        index:Core.productCodeIndex(products,[],[]),systemCodes:[],orderProductIds:products.map(p=>p.id),responsible:{name:'ANA'}};
    qa.remote.events=structuredClone(sharedEvents);
    qa.remote.picking={...picking,x_tech:JSON.stringify(tech)};
    Object.assign(state,{open:true,lang:'zh',view:'detail',detail,theme:'reference',fieldMap:{tech:'x_tech'},session:{shared:true,token:'qa',deviceId:'fixture',picker:'ANA'}});
    state.quantityDrafts.set('move:210','23');
    render();
    if(root.querySelectorAll('.pbful-line').length !== 200) throw Error('Expected all 200 rows');
    if(root.querySelector('[data-qty-for="210"]')?.value!=='23') throw Error('Draft not visible before starting');
}

async function checkMixedOrRejected(fault) {
    const {state,root,queueOperation,latestQuantityAction,displayTech,offlineQueue,remote} = window.qa;
    const count = id => Number(displayTech(state.detail).counts[id] || 0);
    const scan = (id, moveId, amount=1) => queueOperation({
        id, moveId, amount, pickingId:17, type:'inc', code:'TEST'+id, scannerInput:true, source:'barcode'
    });
    if (fault==='reject') {
        const outcomes = await Promise.all([scan('first',11), scan('rejected',12), scan('third',13)]);
        if (!outcomes[0].ok || outcomes[1].ok || outcomes[1].error?.code!=='OVER_SCAN' || !outcomes[2].ok ||
            count(11)!==1 || count(12)!==99 || count(13)!==1 || offlineQueue().length || remote.sizes.join()!=='3')
            throw Error('Rejected scan contaminated the rest of the batch');
        if (!(await scan('next',13)).ok || count(13)!==2) throw Error('Upload queue stalled after rejection');
        return 'one rejected, other scans and subsequent upload confirmed';
    }
    Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
    await scan('unit',11);
    const box = scan('box',12,5);
    if (latestQuantityAction()?.moveId!==12 || latestQuantityAction()?.amount!==5) throw Error('Stale undo target');
    const undo = root.querySelector('[data-act="undo"]');
    undo.disabled=false;
    undo.click();
    await box;
    await state.mutationQueue;
    if (count(11)!==1 || count(12)!==0 || latestQuantityAction()) throw Error('Wrong undo during lag');
    if (!qa.setManualQuantity(11,'0')) throw Error('Could not clear locally');
    await state.mutationQueue;
    if (count(11)!==0 || offlineQueue().length!==4) throw Error('Lost offline zero');
    await scan('again',11);
    await scan('another',11);
    delete navigator.onLine;
    await qa.autoPullSharedState();
    if (count(11)!==2 || count(12)!==0 || offlineQueue().length || remote.sizes.join()!=='2,1,1,2' ||
        remote.events.slice(120).map(e=>e.x_pb_quantity).join()!=='1,5,-5,0,1,1')
        throw Error('Manual edit ordering failed '+JSON.stringify({sizes:remote.sizes, pending:offlineQueue().length, a:count(11), b:count(12)}));
    return 'offline box + immediate undo + clear to zero + two scans replayed in order';
}

async function measure({burst, gap}) {
    const {state, root, Core, offlineQueue, displayTech, held, enqueueCompletedScan, remote} = window.qa;
    const {products,moves} = state.detail;
    const frame = ()=>new Promise(requestAnimationFrame);
    const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms));
    await frame(); await frame();
    const expected = [0,0,0,0];
    const codes = Array.from({length:48},(_,i)=>i<24 ? 0 : (i+1)%4);
    const findRow = i=>root.querySelector('.pbful-line[data-move-id="'+(i+11)+'"]');
    const getCount = i=>Number(findRow(i)?.querySelector('.pbful-line-numbers')?.children[1].querySelector('b').textContent);
    const isVisible = i=>{
        const el = findRow(i).querySelector('.pbful-line-numbers').children[1].querySelector('b');
        const {top,bottom,width} = el.getBoundingClientRect();
        return top>=0 && bottom<=innerHeight && width>0 && el.checkVisibility();
    };
    const data = [];
    // Read DOM changes at the mutation microtask following the quantity text update.
    // This ends before physical display / GPU scanout.
    const observe = ()=>{
        if(!data.length || data[data.length-1].end!==undefined) return;
        const t = performance.now();
        const current = expected.map((_,i)=>getCount(i));
        for (const item of data) if(item.end===undefined && current[item.i]>=item.target) item.end=t;
    };
    const observer = new MutationObserver(observe);
    observer.observe(root,{childList:true,subtree:true,characterData:true});
    const start = performance.now();
    if (window.fault === 'reconnect') Object.defineProperty(navigator, 'onLine', {value:false, configurable:true});
    for (const i of codes) {
        const item = {i,target:++expected[i],start:performance.now()};
        data.push(item);
        enqueueCompletedScan(products[i].barcode,'hid');
        item.returned = performance.now();
        if(!burst && data.length<codes.length) await sleep(Math.max(0,gap+item.start-performance.now()));
        if(state.scanAlert) break;
    }
    while (!state.scanAlert && data.some(item=>item.end===undefined) && performance.now()-data.at(-1).start<5000) await frame();
    observer.disconnect();
    if(state.scanAlert || data.some(item=>item.end===undefined)) throw Error('Did not finish '+JSON.stringify({
        alert:state.scanAlert?.message,debug:state.scanDebug.slice(-4),feedback:state.scanFeedback,observed:expected.map((_,i)=>getCount(i)),
        queued:state.queuedMutations,held:held.length, offline:offlineQueue().length, pending:state.pendingQuantityOps.size}));
    await frame(); await frame();
    const ops = offlineQueue();
    const finalTech = displayTech(state.detail);
    const counts = expected.map((_,i)=>getCount(i));
    const final = moves.map(m=>Number(finalTech.counts[m.id]||0));
    const all = moves.map((m,i)=>Number(m.id>=31 && m.id<=150)+(expected[i]||0));
    if(final.some((n,i)=>n!==all[i])) throw Error('Unexpected counts');
    if(!ops.every((op,k)=>op.moveId===codes[k+48-ops.length]+11 && op.code===products[codes[k+48-ops.length]].barcode && op.amount===1 && op.pickingId===17))
        throw Error('Persisted sequence mismatch '+JSON.stringify(ops.slice(0,2)));
    const stats = a=>{
        const times = a.slice().sort((a,b)=>a-b);
        const pct = n=>Number(times[Math.ceil(times.length*n/100)-1].toFixed(1));
        return {p50:pct(50),p95:pct(95),max:pct(100)};
    };
    const times = data.map(item=>item.end-item.start);
    const result = {
        pattern:burst?'same task burst':'paced '+gap+'ms',
        elapsedMs:+(data.at(-1).end-start).toFixed(1),
        inputMs:stats(data.map(item=>item.returned-item.start)),
        domMs:stats(times),sameMs:stats(times.slice(0,24)),mixedMs:stats(times.slice(24)),
        counts, inputs:expected.map((_,i)=>Number(findRow(i).querySelector('[data-qty-for]').value)),
        scanned:Core.progress(finalTech,moves).scanned, onScreen:expected.every((_,i)=>isVisible(i)),
        draft:state.quantityDrafts.get('move:210'), draftInput:root.querySelector('[data-qty-for="210"]').value,
        persisted:ops.length, unique:new Set(ops.map(op=>op.id)).size, pending:state.pendingQuantityOps.size, held:held.length
    };
    // Replay the complete queue twice alongside its original history. Operation IDs must protect against duplicate delivery.
    let records = ops.map((op,i)=>({id:i+121,name:op.id,status:'done',op,picker:'ANA',deviceId:'fixture'}));
    if(window.rpcMs) {
        result.sentAtLastScan=remote.events.length-120;
        if (window.fault === 'reconnect') {
            await state.mutationQueue;
            if (remote.calls.length || offlineQueue().length !== 48 || state.queuedMutations)
                throw Error('Offline scans did not remain local');
            const error = qa.guardQuantityOperation({type:'inc',id:'too-many',moveId:11,amount:70,scannerInput:true});
            if (error?.code !== 'OVER_SCAN') throw Error('Local over-scan protection failed');
            delete navigator.onLine;
            remote.faultInjected=true;
            const retry = qa.autoPullSharedState();
            while (state.offlineFlushing || !remote.calls.length) {
                if (performance.now()-start>12000) throw Error('Reconnect did not start');
                await sleep(20);
                if (Core.progress(displayTech(state.detail),moves).scanned !== 168) throw Error('Lost counts during reconnect');
            }
            await retry;
        }
        const deadline=performance.now()+100000;
        while((state.queuedMutations || state.mutationSyncing || state.pendingQuantityOps.size || offlineQueue().length) && !state.saveError && performance.now()<deadline){
            if(remote.errors.length) throw Error(remote.errors.join(','));
            await sleep(35);
        }
        await frame();await frame();
        records = remote.events.slice(120);
        result.server={rpcMs:window.rpcMs, calls:remote.calls.length, batches:remote.sizes.length, maxBatch:Math.max(...remote.sizes),fault:remote.faultInjected?window.fault:null,
            totalMs:+(performance.now()-start).toFixed(1), stored:records.length, unique:new Set(records.map(r=>r.x_name)).size,remaining:offlineQueue().length,
            final:expected.map((_,i)=>getCount(i)), draft:root.querySelector('[data-qty-for="210"]').value,
            serverCount:Core.progress(JSON.parse(remote.picking.x_tech),moves).scanned};
        if(state.saveError || remote.errors.length || records.length!==48 || !records.every((r,k)=>r.x_pb_move_id===codes[k]+11 && r.x_pb_barcode===products[codes[k]].barcode))
            throw Error('Upload mismatch '+JSON.stringify({server:result.server,errors:remote.errors,saveError:state.saveError,feedback:state.scanFeedback}));
    }
    const replayed = Core.replaySharedEvents(state.detail.tech,moves,[...remote.events.slice(0,120),...records,...records]);
    if(replayed.eventSync.rejectedEvents.length || moves.some((m,i)=>Number(replayed.counts[m.id]||0)!==all[i]))
        throw Error('Replaying duplicate records changed the result');
    result.replay = Core.progress(replayed,moves).scanned;
    return result;
}

async function main(){
    const files=process.argv.slice(2);
    if (!files.length) files.push(path.join(__dirname,'..','playbox-fulfillment.user.js'));
    const runs=Number(process.env.QA_RUNS||1), rpc=Number(process.env.QA_RPC||0), gap=Number(process.env.QA_GAP||65), fault=process.env.QA_FAULT||null;
    assert.ok(Number.isSafeInteger(runs) && runs>0 && Number.isSafeInteger(rpc) && rpc>=0 && Number.isSafeInteger(gap) && gap>0);
    assert.ok(!fault || (rpc && ['single','drop','reconnect','mixed','reject'].includes(fault)));
    const browser=await chromium.launch({channel:'msedge',headless:true});
    try {
        console.log('Edge '+browser.version()+' | 200 moves, 120 history, 24 repeated + 24 alternating scan frames');
        for(let run=1;run<=runs;run++) for(const file of run%2 ? files : files.slice().reverse()){
            const src=fs.readFileSync(file,'utf8');
            assert.equal(src.split('    boot();').length,2);
            const script=src.replace('    boot();',()=> '('+testBoot.toString()+')();');
            console.log('run',run,path.basename(file),src.match(/@version\s+(\S+)/)?.[1],createHash('sha256').update(src).digest('hex').slice(0,12));
            for(const burst of (rpc?[Boolean(fault)]:[false,true])){
                const page=await browser.newPage({viewport:{width:1320,height:960},serviceWorkers:'block'});
                const errors=[], attempts=[];
                page.on('pageerror',e=>errors.push(e.message));
                await page.route('**/*',r=>{
                    if(r.request().url()===url && r.request().isNavigationRequest())
                        return r.fulfill({contentType:'text/html',body:'<!doctype html><body class="o_web_client"><script>window.odoo={define(){},pos_config_id:1,__session_info__:{db:"fixture",uid:1}}</script></body>'});
                    if(!['image','font'].includes(r.request().resourceType())) attempts.push(r.request().url());
                    return r.abort();
                });
                await page.goto(url);
                await page.evaluate(({rpc,fault})=>{window.rpcMs=rpc;window.fault=fault;localStorage.setItem('pbful-detail-sheet','always')},{rpc,fault});
                await page.addScriptTag({content:script});
                if(errors.length) throw Error(errors.join('\n'));
                await page.evaluate(setup);
                if (fault==='mixed' || fault==='reject') {
                    console.log(await page.evaluate(checkMixedOrRejected, fault));
                    assert.deepEqual(errors,[]);
                    assert.deepEqual(attempts,[]);
                    await page.close();
                    continue;
                }
                const r=await page.evaluate(measure,{burst,gap});
                console.log(JSON.stringify(r));
                assert.deepEqual(errors,[]);
                assert.deepEqual(attempts,[]);
                assert.deepEqual(r.counts,[30,6,6,6]);
                assert.deepEqual(r.inputs,r.counts);
                assert.equal(r.onScreen,true);
                assert.equal(r.scanned,168);
                assert.equal(r.replay,168);
                assert.equal(r.draft,'23');
                assert.equal(r.draftInput,'23');
                if(r.server){
                    assert.equal(r.server.fault,fault);
                    assert.equal(r.server.unique,48);
                    assert.equal(r.server.remaining,0);
                    assert.equal(r.server.serverCount,168);
                    assert.deepEqual(r.server.final,r.counts);
                    assert.equal(r.server.draft,'23');
                    await page.close();
                    continue;
                }
                assert.equal(r.persisted,48);
                assert.equal(r.unique,48);
                assert.equal(r.pending,48);
                assert.ok(r.held>0);
                await page.reload();
                await page.addScriptTag({content:script});
                const reload=await page.evaluate(()=>{const q=qa.offlineQueue();return [q.length,new Set(q.map(op=>op.id)).size]});
                assert.deepEqual(reload,[48,48]);
                await page.close();
            }
        }
    } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
