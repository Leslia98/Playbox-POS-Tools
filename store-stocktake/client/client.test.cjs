const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');

const template = fs.readFileSync(path.join(__dirname,'client.user.js.in'),'utf8');
const pause = () => new Promise(resolve => setImmediate(resolve));
const sql = n => new Date(n).toISOString().slice(0,19).replace('T',' ');

async function run(store, options = {}) {
    const binding = {source:'https://inventory.example', preview:'https://preview.example',
        sheet:'sheet_'+store, tab:123, deployment:'deployment_demo'};
    const source = template.replaceAll('__STORE__',store).replaceAll('__STORE_LOWER__',store.toLowerCase())
        .replace('const preset = null;', 'const preset = '+JSON.stringify(binding)+';');
    const clock = Date.now(), date = sql(clock - (options.old ? 300000 : 0));
    const loc = {id:81, company_id:[1,'Company'], complete_name:store+'/Stock'};
    const row = {id:901, is_inventory:true, date, create_date:date, move_id:[802,'Inventory'],
        product_id:[75,'TEST'], company_id:loc.company_id, location_id:[22,'Inventory adjustment'],
        location_dest_id:[81,loc.complete_name], lot_id:false, owner_id:false, package_id:false,
        result_package_id:false, quantity_product_uom:3};
    const quant = {id:101, quantity:10, company_id:loc.company_id, location_id:row.location_dest_id,
        product_id:row.product_id, lot_id:false, owner_id:false, package_id:false,
        x_studio_outgoing_qty:0, x_studio_actual_available:-4};
    const state = new Map(), menus = new Map(), timers = new Set(), sent = [], requests = [];
    const page = new URL((options.other ? 'https://unrelated.example' : options.qa ? binding.preview : binding.source)+'/odoo/physical-inventory');
    const doc = {readyState:'loading',body:null,addEventListener() {}};
    const win = {self:null,top:null,alert(){}, prompt(){ return '901'; }};
    win.self = win.top = win;
    function payload(url, params) {
        const [filter] = params.args || [];
        const fields = params.kwargs?.fields || [];
        requests.push(params.model || 'session');
        if (url.endsWith('get_session_info')) return {uid:1,company_id:1};
        switch (params.model) {
        case 'stock.warehouse':
            assert.ok(filter.some(x=>x[0]==='code' && x[2]===store));
            return [{lot_stock_id:[81,loc.complete_name],company_id:loc.company_id}];
        case 'stock.location': return [loc];
        case 'stock.move.line':
            if (fields.length===1) return [];
            return [row];
        case 'stock.move': return [{id:802, date, state:'done',is_inventory:true}];
        case 'product.product': return [{default_code:'TEST',uom_id:[3,'Units']}];
        case 'uom.uom': return [{rounding:1}];
        case 'stock.quant':
            if (fields.includes('x_studio_actual_available')) {
                if (options.noQuantity) return [{...quant,x_studio_outgoing_qty:false}];
                if (options.duplicate) return [quant,{...quant,id:102}];
                return [quant,{...quant,id:106,lot_id:[10,'Another lot'],x_studio_outgoing_qty:999}];
            }
            return [{quantity:10}];
        }
        throw Error('Unexpected mock request');
    }
    const box = {location:page, window:win,document:doc, navigator:{onLine:true},
        URL,AbortController,Intl,console,crypto:{randomUUID},unsafeWindow:{},addEventListener(){},
        GM_getValue:(k,fallback)=>state.has(k)?structuredClone(state.get(k)):fallback,
        GM_setValue:(k,v)=>state.set(k,structuredClone(v)), GM_deleteValue:k=>state.delete(k),
        GM_listValues:()=>[...state.keys()],GM_addValueChangeListener(){},
        GM_registerMenuCommand:(k,v)=>menus.set(k,v), GM_openInTab(){},
        setTimeout:(cb,ms)=>{const h={cb,ms};timers.add(h);return h;},
        clearTimeout:h=>timers.delete(h),setInterval(){},
        fetch:async(url,req)=>({ok:true,headers:{get:()=>new Date().toUTCString()},
            json:async()=>({result:payload(url,JSON.parse(req.body).params)})}),
        GM_xmlhttpRequest(req){
            const body=JSON.parse(req.data);
            assert.equal(new URL(req.url).searchParams.get('store'),store);
            assert.equal(body.store,store); assert.equal(body.sheet,binding.sheet); assert.equal(body.tab,binding.tab);
            assert.equal(body.channel,'playbox.'+store.toLowerCase()+'.stocktake.v1');
            sent.push(body);
            const result = {channel:body.channel,store,sheet:body.sheet,tab:body.tab,nonce:body.nonce,
                ok:true,id:body.event?.id,row:5};
            if (options.wrongAck && body.op==='write') result.store='wrong';
            req.onload({status:200,responseText:JSON.stringify(result)});
        }};
    vm.runInNewContext(source,box);
    async function timer(ms) {
        const t=[...timers].find(x=>x.ms===ms);
        assert.ok(t,'missing timer '+ms);
        timers.delete(t); t.cb();
        for(let i=0;i<5;i++) await pause();
    }
    if (!options.other) await timer(350);
    return {state,sent,requests,menus,timer};
}

(async()=>{
    for (const store of ['HR31','PB12','PB14']) {
        const result=await run(store);
        const writes=result.sent.filter(x=>x.op==='write');
        assert.equal(writes.length,1);
        const e=writes[0].event;
        assert.equal(e.store,store); assert.equal(e.before,7); assert.equal(e.counted,10);
        assert.equal(e.pending,0); assert.equal(e.available,-4);
        assert.ok(Number.isFinite(Date.parse(e.sampledAt)));
        assert.ok([...result.state.keys()].some(k=>k.endsWith('done:901')));
        assert.ok(result.menus.has(store+' · 打开盘点表'));
    }
    for (const opts of [{noQuantity:true},{duplicate:true},{wrongAck:true}]) {
        const r=await run('PB12',opts);
        assert.ok(![...r.state.keys()].some(k=>k.endsWith('done:901')));
        if (!opts.wrongAck) assert.equal(r.sent.filter(x=>x.op==='write').length,0);
    }
    const later=await run('PB12',{old:true});
    assert.equal(later.sent.filter(x=>x.op==='write').length,0);
    later.menus.get('PB12 · 采用当前字段值')();
    await later.timer(0);
    assert.equal(later.sent.filter(x=>x.op==='write').length,1);
    const preview=await run('HR31',{qa:true});
    assert.equal(preview.sent.length,0);
    assert.ok([...preview.state.keys()].some(k=>k.endsWith('qa:lastPreview')));
    const other=await run('PB14',{other:true});
    assert.equal(other.sent.length+other.requests.length+other.state.size,0);
    console.log('PASS: all three store writes, receipt identity, exact lot, real zero, negative availability, missing/ambiguous fields, late review, preview and unrelated site.');
})().catch(e=>{console.error(e); process.exitCode=1;});
