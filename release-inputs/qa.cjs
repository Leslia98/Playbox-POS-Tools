const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root=path.resolve(process.argv[2]), read=f=>fs.readFileSync(path.join(root,f),'utf8');
const files=fs.readdirSync(root).filter(n=>n.endsWith('.user.js'));
const zh=new Set(), es=new Set(), ids=new Set();
function meta(h,k){return h.match(new RegExp('^// @'+k+'\\s+([^\\r\\n]+)','m'))?.[1];}
assert.equal(files.length,15);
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
assert.equal(zh.size,15);assert.equal(es.size,15);assert.equal(ids.size,15);
assert.equal(meta(read('playbox-order-tools.user.js'),'version'),'1.0.28');
assert.equal(meta(read('playbox-receipt-printing.user.js'),'version'),'1.0.23');
assert.ok(read('playbox-receipt-printing.user.js').includes('Falta: '));
