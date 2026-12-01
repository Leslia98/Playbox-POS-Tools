const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root=path.resolve(process.argv[2]), read=f=>fs.readFileSync(path.join(root,f),'utf8');
const files=fs.readdirSync(root).filter(n=>n.endsWith('.user.js'));
const zh=new Set(), es=new Set(), ids=new Set();
function meta(h,k){return h.match(new RegExp('^// @'+k+'\\s+([^\\r\\n]+)','m'))?.[1];}
assert.equal(files.length,14);
for(const name of files){
    const source=read(name), header=source.split('// ==/UserScript==',1)[0];
    new vm.Script(source,{filename:name});
    const cn=meta(header,'name:zh-CN'),mx=meta(header,'name:es-MX');
    assert.equal(meta(header,'name:zh'),cn);assert.equal(meta(header,'name:es'),mx);
    assert.ok(cn.includes('｜'));assert.ok(mx.includes(' · '));
    zh.add(cn); es.add(mx);ids.add(meta(header,'namespace')+'/'+meta(header,'name'));
    const url='https://raw.githubusercontent.com/Leslia98/Playbox-POS-Tools/main/'+name;
    assert.equal(meta(header,'updateURL'),url);assert.equal(meta(header,'downloadURL'),url);
}
assert.equal(zh.size,14);assert.equal(es.size,14);assert.equal(ids.size,14);
const src=read('playbox-hr27-stocktake.user.js');
const fields=new Map(), field=k=>{if(!fields.has(k))fields.set(k,{value:'',listeners:{},select(){},addEventListener(type,fn){this.listeners[type]=fn;}});return fields.get(k);};
const t='hr27-stocktake/';
field('templates').textContent=JSON.stringify({client:read(t+'client.user.js.in'),receiver:read(t+'receiver.gs.in')});
const cfg=vm.createContext({document:{getElementById:field},URL,URLSearchParams});
vm.runInContext(read(t+'configure.html.in').match(/<script>\s*([\s\S]+?)<\/script>/)[1],cfg);
function configure(source,preview,suffix) {
    field('source').value=source;field('preview').value=preview;
    field('sheet').value='https://docs.google.com/spreadsheets/d/FixtureSheet'+suffix+'/edit#gid=42';
    field('deployment').value='https://script.google.com/macros/s/FixtureApp'+suffix+'/exec';
    field('showBinding').listeners.click();
    const client=vm.runInContext("sourceFor('client')",cfg),receiver=vm.runInContext("sourceFor('receiver')",cfg);
    new vm.Script(client); new vm.Script(receiver);assert.doesNotMatch(client,/__PB_/);
    return {b:JSON.parse(field('binding').value),client};
}
const one=configure('https://playboxelectronics1.odoo.com','https://pb-11-23.odoo.com','A');
const two=configure('https://erp.example.test:8443','https://preview.example.test:9443','B');
assert.equal(meta(one.client,'namespace'),meta(src,'namespace'));assert.equal(meta(one.client,'name'),meta(src,'name'));
assert.equal(meta(two.client,'namespace'),'playbox.hr27.stocktake/erp.example.test%3A8443');
const storage=new Map(), register='HR27 · 绑定本站盘点表';
function open(source,url,options={}) {
    const menus={},notices=[];
    const win={prompt:()=>options.input,alert:s=>notices.push(s)}; win.self=win;win.top=options.frame?{}:win;
    const env={window:win,location:new URL(url),URL,document:{readyState:'complete',body:{classList:{contains:k=>!options.foreign&&k==='o_web_client'}},querySelector:()=>options.foreign?null:{}},
        GM_info:{script:{namespace:options.ns||'playbox.hr27.stocktake'}},GM_registerMenuCommand:(s,f)=>menus[s]=f,
        GM_getValue:(k,d)=>storage.has(k)?storage.get(k):d,GM_setValue:(k,v)=>storage.set(k,v),GM_listValues:()=>[...storage.keys()],
        GM_xmlhttpRequest:()=>{throw Error('Unexpected network request');}};
    const entry="if (location.hostname === 'script.google.com') googleTab();\n    else odooTab();";
    assert.ok(source.includes(entry));
    vm.runInNewContext(source.replace(entry,'globalThis.selected={site:SITE,preview:PREVIEW_ORIGIN,sheet:SHEET,prefix:statePrefix};return;'),env);
    return {menus,notices,selected:env.selected};
}
const home=b=>b.source+'/odoo/stock', google=b=>'https://script.google.com/macros/s/'+b.deployment+'/exec';
const first=open(src,home(one.b),{input:JSON.stringify(one.b)});
assert.ok(!first.selected && first.menus[register]);first.menus[register]();
assert.ok(first.notices[0].includes('已保存'));
assert.equal(open(src,home(one.b)).selected.prefix,''); // previous 1.0.1 queue keys
assert.equal(open(src,one.b.preview+'/web').selected.sheet,one.b.sheet);
const second=open(src,home(two.b),{input:JSON.stringify(two.b)});second.menus[register]();
assert.equal(open(src,home(two.b)).selected.prefix,'site:'+two.b.source+':');
assert.equal(open(src,two.b.preview+'/odoo').selected.sheet,two.b.sheet);
assert.equal(open(src,google(one.b)).selected.sheet,one.b.sheet);
assert.equal(open(src,google(two.b)).selected.sheet,two.b.sheet);
assert.equal(open(src,google(two.b).replace('/s/','/u/1/s/')).selected.site,'erp.example.test:8443');
const wrong=open(src,'https://third.example.test/odoo',{input:JSON.stringify(two.b)});wrong.menus[register]();
assert.ok(wrong.notices[0].includes('不一致'));
const clash={...two.b,source:'https://third.example.test',preview:''};
const collision=open(src,home(clash),{input:JSON.stringify(clash)});collision.menus[register]();
assert.ok(collision.notices[0].includes('已'));assert.equal(storage.size,2);
for(const url of ['https://script.google.com/macros/s/Unknown/exec',two.b.source+'/web/login',two.b.source+'/shop','http://erp.example.test:8443/odoo']){
    const r=open(src,url);assert.ok(!r.selected && !Object.keys(r.menus).length);
}
assert.ok(!open(src,home(one.b),{frame:true}).selected);
assert.equal(Object.keys(open(src,'https://ordinary.example.test/web',{foreign:true}).menus).length,0);
storage.clear();storage.set('send:99',{event:{id:99}});
assert.equal(open(one.client,one.b.preview+'/odoo').selected.sheet,one.b.sheet);
assert.equal(open(src,home(one.b)).selected.prefix,'');assert.equal(storage.get('send:99').event.id,99);
assert.equal(open(two.client,home(two.b),{ns:meta(two.client,'namespace')}).selected.prefix,'');
console.log('PASS 14 unique Chinese and Spanish names, 14 stable update URLs, private upgrade, preview and host/port/queue separation.');
