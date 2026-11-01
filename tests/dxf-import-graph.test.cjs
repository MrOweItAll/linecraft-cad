'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.env.LINECRAFT_CAPTURE_ROOT||path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'desktop/main.cjs'),'utf8');
const start=source.indexOf('async function guardDevelopmentStaticGraph(){'),end=source.indexOf('\nfunction plotNeedsFontMetrics(',start);
assert.ok(start>=0&&end>start);
function harness(packaged=false){let change=null,reads=0;const context={app:{isPackaged:packaged},APP_ROOT:'/synthetic',path,architectureModuleNames:async()=>[],fs:{stat:async file=>{reads++;return path.basename(file)==='dxf-source.mjs'&&change?change:{mtimeMs:1,size:100};}}};vm.createContext(context);vm.runInContext('let developmentStaticGraphVersion=null;'+source.slice(start,end)+';globalThis.guard=guardDevelopmentStaticGraph;',context,{timeout:1000});return{guard:context.guard,setChange:value=>change=value,reads:()=>reads};}
for(const [name,value]of [['mtime',{mtimeMs:2,size:100}],['size',{mtimeMs:1,size:101}]])test('DEVELOPMENT shared parser '+name+' change preserves checkpoint through restart refusal',async()=>{const h=harness();await h.guard();await h.guard();h.setChange(value);await assert.rejects(h.guard(),e=>e.message==='An imported DWG/PDF modeling dependency changed. Restart launch-dev.cmd to refresh its native module graph; the drawing checkpoint is preserved.');});
test('DEVELOPMENT packaged guard remains inert with no filesystem reads',async()=>{const h=harness(true);h.setChange({mtimeMs:2,size:101});await h.guard();assert.equal(h.reads(),0);});
