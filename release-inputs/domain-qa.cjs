const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const repo = path.resolve(process.argv[2]);
const get = filename => fs.readFileSync(path.join(repo, filename), 'utf8');
const files = fs.readdirSync(repo).filter(name => name.endsWith('.user.js'));
const domains = ['playboxelectronics1.odoo.com', 'pb-11-23.odoo.com', 'third.odoo.com', 'demo.odoo.sh', 'erp.example.test:8443', '192.0.2.21'];
let checks = 0;
assert.equal(files.length, 13);
for (const file of files) {
    const source = get(file);
    new vm.Script(source, {filename:file});
    const header = source.split('// ==/UserScript==')[0];
    const patterns = [...header.matchAll(/^\/\/ @match\s+(\S+)/gm)].map(m => m[1]);
    const short = file.slice(8, -8);
    const pos = '/pos/ui', backend = '/odoo', web = '/web';
    const paths = ['fulfillment','replenishment','transfer'].includes(short) ? [pos,backend,web]
        : ['stock-history','warehouse-routes'].includes(short) ? [backend,web]
        : short === 'color-manufacturing' ? [backend] : [pos];
    assert.deepEqual(patterns,[...paths].map(route=>'https://*'+route+'*'),file);
    assert.match(header,/^\/\/ @noframes\b/m);
    for (const key of ['updateURL','downloadURL'])
        assert.equal(header.match(new RegExp('^// @'+key+'\\s+(\\S+)','m'))[1],
            'https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/main/'+file);
    const start = file.includes('fulfillment') ? 'startFulfillment' : 'startPlayboxScript';
    const cut = source.indexOf('function '+start+'() {');
    assert.ok(cut>0);
    const entry = new vm.Script(source.slice(0,cut)+'function '+start+'() {window.started++;}\n})();');
    function run(url, options={}) {
        const location = new URL(url), posPage = location.pathname.startsWith('/pos/ui');
        let active = !options.delay, onDom, timers=[];
        const app = {define(){},pos_config_id:1,__session_info__:{db:'fixture',uid:1}};
        const window={started:0,addEventListener(){},odoo:options.runtime ? app : undefined};
        window.self=window; window.top=options.frame ? {} : window;
        const document={readyState:options.loading?'loading':'complete',
            body:{classList:{contains(value){return active && !options.noBody && value===(posPage?'pos':'o_web_client');}}},
            querySelector(s){return !options.noAsset && s.includes(posPage?'point_of_sale.assets':'web.assets_web') ? {} : null;},
            addEventListener(name,listener){assert.equal(name,'DOMContentLoaded');onDom=listener;}};
        entry.runInNewContext({window,document,location,setTimeout:fn=>timers.push(fn)});
        if(onDom){document.readyState='complete';onDom();}
        active=true;
        for(let i=0;timers.length && i<125;i++) timers.shift()();
        assert.equal(timers.length,0);
        return window.started;
    }
    function test(domain,route,expected,options={},scheme='https') {
        const uri = scheme+'://'+domain+route;
        const matches = scheme==='https' && paths.some(prefix=>new URL(uri).pathname.startsWith(prefix));
        assert.equal(matches && run(uri,options)===1,expected,file+' '+uri+' '+JSON.stringify(options));
        checks++;
    }
    for (const host of domains) {
        for (const route of ['/pos/ui/1','/pos/ui/1/resume','/odoo','/odoo/inventory','/web#action=1'])
            test(host,route,paths.some(p=>route.startsWith(p)));
    }
    for (const route of paths) {
        const host='odoo.example.test';
        test(host,route,true,{runtime:true,noAsset:true});
        test(host,route,true,{delay:true,loading:true});
        test(host,route,false,{noBody:true});
        test(host,route,false,{noAsset:true});
        test(host,route,false,{frame:true});
        test(host,route,false,{},'http');
    }
    for (const route of ['/pos/ui-other','/webfake','/odootest','/shop','/web/login','/web/assets/bundle','/web/database/selector'])
        test('ordinary.example.test',route,false);
}
const dir='hr27-stocktake/';
const config=get(dir+'configure.html.in').match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const fields=new Map(), field=id=>{
    if(!fields.has(id)) fields.set(id,{value:'',addEventListener(){}});
    return fields.get(id);
};
field('templates').textContent=JSON.stringify({client:get(dir+'client.user.js.in'),receiver:get(dir+'receiver.gs.in')});
const context=vm.createContext({document:{getElementById:field},URL,URLSearchParams});
vm.runInContext(config, context);
function generate(host,preview='') {
    field('source').value=host; field('preview').value=preview;
    field('sheet').value='https://docs.google.com/spreadsheets/d/Fake_Local_Sheet/edit#gid=123';
    field('deployment').value='https://script.google.com/macros/s/Fake_Local_Deployment/exec';
    const client=vm.runInContext("sourceFor('client')",context);
    const receiver=vm.runInContext("sourceFor('receiver')",context);
    for (const part of [receiver,client]) {assert.doesNotMatch(part,/__PB_[A-Z_]+__/); new vm.Script(part);}
    return {client,receiver};
}
const original=generate('https://playboxelectronics1.odoo.com/odoo','https://pb-11-23.odoo.com/odoo');
assert.match(original.client,/^\/\/ @namespace\s+playbox\.hr27\.stocktake\s*$/m);
const bound=generate('https://custom.example.test:8443/odoo','https://custom.example.test:9443/odoo');
assert.match(bound.client,/^\/\/ @namespace\s+playbox\.hr27\.stocktake\/custom\.example\.test%3A8443\s*$/m);
assert.ok(bound.client.includes("SOURCE_ORIGIN = 'https://custom.example.test:8443'"));
assert.ok(bound.client.includes("PREVIEW_ORIGIN = 'https://custom.example.test:9443'"));
assert.equal((bound.client.match(/@match\s+https:\/\/custom\.example\.test\//g)||[]).length,2);
assert.ok(!generate('https://second.example.test/odoo').client.includes('pb-11-23.odoo.com'));
const server=vm.createContext({});vm.runInContext(bound.receiver,server);
for(const [site,valid] of [['custom.example.test:8443',true],['custom.example.test:9443',false],['second.example.test',false]]) {
    server.e={site,id:1,day:'2026-11-30',sku:'TEST',before:2,counted:4,delta:2};
    if(valid) assert.equal(vm.runInContext('validate_(e)',server)[0],1);
    else assert.throws(()=>vm.runInContext('validate_(e)',server));
}
for (const host of ['http://custom.example.test','https://*.example.test','https://docs.google.com'])
    assert.throws(()=>generate(host));
assert.throws(()=>generate('https://same.example.test/odoo','https://same.example.test/web'));
console.log('OK:',files.length,'complete programs;',checks,'domain/route/entry cases; per-site stocktake generation, ports, preview and receiver isolation.');
