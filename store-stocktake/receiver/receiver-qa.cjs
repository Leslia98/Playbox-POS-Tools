const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');

class Sheet {
  constructor(book,name,id) {
    this.book=book; this.name=name; this.id=id; this.cells=new Map(); this.max=100;
  }
  at(r,c) {
    const key=r+'.'+c;
    if(!this.cells.has(key)) this.cells.set(key,{v:'',n:'',f:''});
    return this.cells.get(key);
  }
  getRange(row,col,h=1,w=1) {
    if(typeof row==='string') {
      const parsed=/^([A-Z])(\d+)(?::([A-Z])(\d*))?$/.exec(row);
      col=parsed[1].charCodeAt(0)-64; row=Number(parsed[2]);
      w=parsed[3] ? parsed[3].charCodeAt(0)-63-col : 1;
      h=parsed[3] ? Number(parsed[4]||this.max)-row+1 : 1;
    }
    const grid=(fn)=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>fn(this.at(i+row,j+col),i,j)));
    const self=this;
    const ret = {
      getValues:()=>grid(c=>c.f.startsWith('=E') ? self.at(row,5).v-self.at(row,4).v : c.v),
      getValue:()=>this.at(row,col).v,
      getDisplayValues:()=>grid(c=>String(c.v)), getFormulas:()=>grid(c=>c.f), getNotes:()=>grid(c=>c.n),
      setValues:(a)=>{grid((c,i,j)=>{c.v=a[i][j]; c.f='';}); return ret;},
      setValue:(v)=>{self.at(row,col).v=v; return ret;},
      setFormula:(f)=>{self.at(row,col).f=f; return ret;},
      setNote:(n)=>{self.at(row,col).n=n; return ret;},
      setRichTextValue:(v)=>{self.at(row,col).v=v; return ret;},
    };
    for(const name of ['setNumberFormat','setBackground','setFontColor','setFontWeight','setFontSize','copyFormatToRange']) ret[name]=()=>ret;
    return ret;
  }
  getLastRow() {
    return Math.max(0,...[...this.cells].filter(([,c])=>c.v!==''||!!c.f).map(([k])=>Number(k.split('.')[0])));
  }
  getMaxRows(){return this.max;}
  insertRowsAfter(pos,n){assert.equal(this.max,pos); this.max+=n;}
  getSheetId(){return this.id;}
  setName(n){this.name=n;return this;}
  setFrozenRows(){}
  setColumnWidth(){}
}
class Book {
  constructor(n,name){this.id='BOOK_'+n;this.name=name;this.tabs=[new Sheet(this,'Sheet1',0)];}
  getId(){return this.id;} getSheets(){return this.tabs;} getUrl(){return 'https://example.test/'+this.id;}
  getSpreadsheetTimeZone(){return 'America/Mexico_City';} setSpreadsheetTimeZone(){}
  getSheetById(id){return this.tabs.find(t=>t.id===id);}
  getSheetByName(n){return this.tabs.find(t=>t.name===n);}
  insertSheet(n){const t=new Sheet(this,n,this.tabs.length);this.tabs.push(t);return t;}
}

function system() {
  const props=new Map([['ODOO_SOURCE','https://inventory.example'],['ODOO_PREVIEW','https://preview.example']]), books=new Map();
  let interrupt=null, counter=0;
  const properties={
    getProperty:k=>props.has(k)?props.get(k):null, setProperty:(k,v)=>props.set(k,v), deleteProperty:k=>props.delete(k),
  };
  const SpreadsheetApp={
    create:name=>{const b=new Book(books.size,name);books.set(b.id,b);return b;},
    openById:id=>{assert(books.has(id));return books.get(id);},
    flush:()=>{if (++counter===interrupt) throw Error('simulated network failure');},
    newRichTextValue:()=>({setText:v=>({build:()=>v})}),
  };
  const env=vm.createContext({
    Date, SpreadsheetApp, console:{log(){}},
    PropertiesService:{getScriptProperties:()=>properties}, LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    ScriptApp:{getService:()=>({getUrl:()=> 'https://script.google.com/macros/s/synthetic-test/exec'})},
    Utilities:{parseDate:s=>new Date(s+'T12:00:00.000Z'),formatDate:d=>d.toISOString().slice(0,10)},
    ContentService:{createTextOutput:s=>({setMimeType:()=>s}),MimeType:{JSON:'json'}},
    HtmlService:{createHtmlOutput:s=>({setTitle:()=>s})},
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'Receiver.gs'),'utf8'),env);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'Setup.gs'),'utf8'),env);
  return {env,books,props,SpreadsheetApp,breakFlush:n=>{counter=0;interrupt=n;}};
}
const clean=v=>JSON.parse(JSON.stringify(v));
const s=system();
const result=s.env.setupStocktake();
assert.equal(s.books.size,3);
assert.equal(s.env.setupStocktake().length,3);
assert.equal(s.books.size,3);
const configs=s.env.getStocktakeBindings();
assert.deepEqual(configs.map(b=>b.store).join(','),'HR31,PB12,PB14');
const setupHTML=s.env.doGet({parameter:{}});
assert.ok(setupHTML.includes('bindings.json') && configs.every(b=>setupHTML.includes('/d/'+b.sheet+'/edit#gid='+b.tab)));
assert(s.env.doGet({parameter:{store:'PB12'}}).includes('PB12'));
assert.throws(()=>s.env.doGet({parameter:{store:'HR27'}}));

function request(config,op,event,patch={}) {
  return {channel:'playbox.'+config.store.toLowerCase()+'.stocktake.v1',store:config.store,sheet:config.sheet,
    tab:config.tab,nonce:randomUUID(),op,event,...patch};
}
function post(s,req) { return JSON.parse(s.env.doPost({postData:{type:'application/json',contents:JSON.stringify(req)}})); }
const event={store:'HR31',site:'inventory.example',id:52,day:'2026-12-01',sku:'=114B',
  before:9,counted:0,delta:-9,pending:2,available:-1,sampledAt:'2026-12-01T17:30:00.000Z'};

for(const cfg of configs) {
  const {store}=cfg, tab=s.books.get(cfg.sheet).tabs[0], e={...event,store};
  assert.equal(post(s,request(cfg,'check')).ok,true);
  assert.equal(post(s,request(cfg,'write',e)).row,5);
  assert.deepEqual(clean(tab.getRange(5,2,1,8).getValues()[0]),['','=114B',9,0,-9,'',2,-1]);
  assert.equal(tab.at(5,3).f,'');
  assert(tab.at(5,3).n.includes(e.sampledAt));
  assert.equal(post(s,request(cfg,'write',{...e,available:5,pending:0,sampledAt:'2026-12-02T20:00:00Z'})).row,5);
  assert.equal(tab.getRange(5,9).getValue(),-1);
  assert.equal(post(s,request(cfg,'write',{...e,counted:2,delta:-7})).ok,false);
  assert.equal(post(s,request(cfg,'write',{...e,day:'2026-02-31'})).ok,false);
  assert.equal(post(s,request(cfg,'write',{...e,pending:null})).ok,false);
  assert.equal(post(s,request(cfg,'write',{...e,available:undefined})).ok,false);
  assert.equal(post(s,request(cfg,'write',{...e,site:'unrelated.test'})).ok,false);
  assert.equal(post(s,request(cfg,'write',{...e,site:'preview.example'})).ok,false);
  assert.equal(post(s,request(cfg,'write',e,{sheet:'NOT_THE_SHOP'})).ok,false);
  assert.equal(post(s,request(cfg,'write',e,{tab:234})).ok,false);
  assert.equal(post(s,request(cfg,'write',e,{channel:'playbox.somewhere.stocktake.v1'})).ok,false);
}

const pb12=configs[1], sheet=s.books.get(pb12.sheet).tabs[0], e={...event,store:'PB12',id:53,sku:'PB12-B',pending:0,available:0};
s.breakFlush(2);
assert.equal(post(s,request(pb12,'write',e)).ok,false);
assert(sheet.at(6,3).n.includes('"done":false'));
sheet.at(6,2).v='M';
sheet.at(6,7).v='manual';
s.breakFlush(null);
assert.equal(post(s,request(pb12,'write',{...e,available:30,pending:20})).row,6);
assert.equal(sheet.at(6,8).v,0);
assert.equal(sheet.at(6,9).v,0);
assert.equal(sheet.at(6,2).v,'M');
assert.equal(sheet.at(6,7).v,'manual');
// Insert a later record, intentionally clear an earlier line, then fill that gap for the same day.
assert.equal(post(s,request(pb12,'write',{...e,id:54,sku:'C'})).row,7);
for(let col=1;col<=9;col++){sheet.at(6,col).v='';sheet.at(6,col).f='';}
assert.equal(post(s,request(pb12,'write',{...e,id:55,sku:'D'})).row,6);
assert.equal(post(s,request(pb12,'write',e)).row,6);
assert.equal(sheet.at(6,3).v,'D');
// Even when a crash leaves only the receipt note beyond the data area, a new event must not take that row.
s.breakFlush(1);
assert.equal(post(s,request(pb12,'write',{...e,id:56,sku:'E'})).ok,false);
s.breakFlush(null);
assert.equal(post(s,request(pb12,'write',{...e,id:57,sku:'F'})).row,9);
assert.equal(post(s,request(pb12,'write',{...e,id:56,sku:'E'})).row,8);
assert.equal(sheet.at(8,3).v,'E');

const existing=system();
const kept=existing.SpreadsheetApp.create('existing');kept.tabs[0].getRange('A1').setValue('keep me');
existing.props.set('HR31_SHEET_ID',kept.id);
existing.env.setupStocktake();
assert.equal(existing.books.size,3);
assert.equal(kept.tabs[0].getRange('A1').getValue(),'keep me');
assert.equal(kept.tabs.length,2);
const templ=system(), prepared=templ.SpreadsheetApp.create('PB14 每日盘点'), data=prepared.tabs[0].setName('每日盘点');
data.getRange('A1').setValue('PB14 每日盘点');
data.getRange('A2').setValue('盘点人和备注可手填，其他列由 Odoo 同步。');
data.getRange(4,1,1,9).setValues([['日期','盘点人','产品名称','库存数','盘点数','差异','备注','挂单数量','实际可用数量']]);
templ.props.set('PB14_SHEET_ID',prepared.id);
templ.env.setupStocktake();
assert.match(data.at(4,8).n,/Odoo/);
assert.equal(prepared.tabs.length,1);
const invalid=system(), unrelated=invalid.SpreadsheetApp.create('unrelated');
unrelated.tabs[0].setName('每日盘点').getRange('A1').setValue('do not change');
invalid.props.set('HR31_SHEET_ID',unrelated.id);
assert.throws(()=>invalid.env.setupStocktake());
assert.equal(unrelated.tabs[0].getRange('A1').getValue(),'do not change');
invalid.props.set('PB12_SHEET_ID',unrelated.id);
assert.throws(()=>invalid.env.setupStocktake());
console.log('PASS: 3 separate files, repeat setup, optional existing books, all routes, original values, invalid/missing fields, zero and negative, first snapshot, interrupted retry, same-day gap/dedupe, source/shop validation.');
