import assert from 'node:assert/strict';

// Assertion helpers only: no editor, transaction, history or budget implementation.
export function fields(value,keys){
 assert.ok(value!==null&&typeof value==='object');assert.ok([Object.prototype,null].includes(Object.getPrototypeOf(value)));
 const own=Reflect.ownKeys(value);assert.equal(own.length,keys.length);assert.ok(own.every(k=>typeof k==='string'&&keys.includes(k)));
 const out=Object.create(null);for(const key of keys){const d=Object.getOwnPropertyDescriptor(value,key);assert.ok(d&&d.enumerable&&Object.hasOwn(d,'value'));out[key]=d.value;}return out;
}
const message=value=>{assert.equal(typeof value,'string');assert.ok(value.length>0&&value.length<180);assert.equal(/PRIVATE|replacement-7|LinecraftDXFSourceCapture/i.test(value),false);};
export function refused(value,code){const r=fields(value,['ok','changed','code','message']);assert.equal(r.ok,false);assert.equal(r.changed,false);assert.equal(r.code,code);message(r.message);return r;}
export function released(value){const r=fields(value,['ok','changed']);assert.equal(r.ok,true);assert.equal(r.changed,false);return r;}
export function committed(value){const r=fields(value,['ok','message','changed']);assert.equal(r.ok,true);assert.equal(r.changed,true);message(r.message);return r;}
export function prepared(value){const r=fields(value,['ok','changed','reservation','text']);assert.equal(r.ok,true);assert.equal(r.changed,false);assert.equal(typeof r.text,'string');assert.ok(r.reservation!==null&&typeof r.reservation==='object');assert.ok([Object.prototype,null].includes(Object.getPrototypeOf(r.reservation)));assert.deepEqual(Reflect.ownKeys(r.reservation),[]);assert.equal(Object.isFrozen(r.reservation),true);return r;}

export function observer(){
 const ids=new WeakMap(),symbols=new Map();let next=1;
 const id=o=>{if(!ids.has(o))ids.set(o,next++);return ids.get(o);};
 const key=k=>{if(typeof k==='string')return['string',k];if(!symbols.has(k))symbols.set(k,next++);return['symbol',symbols.get(k)];};
 return(...roots)=>{
  const nodes=[],seen=new Set(),pending=[];
  const value=v=>{if(v!==null&&['object','function'].includes(typeof v)){const n=id(v);if(typeof v==='object'&&!seen.has(v)){seen.add(v);pending.push(v);}return[typeof v,n];}return[typeof v,v];};
  const rootIds=roots.map(value);
  for(let i=0;i<pending.length;i++){
   assert.ok(i<10000,'bounded fixture descriptor graph');const object=pending[i],proto=Object.getPrototypeOf(object),own=Reflect.ownKeys(object);assert.ok(own.length<10000);
   const properties=own.map(k=>{const d=Object.getOwnPropertyDescriptor(object,k);assert.ok(d);return Object.hasOwn(d,'value')?[key(k),'data',d.enumerable,d.configurable,d.writable,value(d.value)]:[key(k),'accessor',d.enumerable,d.configurable,d.get?id(d.get):null,d.set?id(d.set):null];});
   nodes.push([id(object),proto===null?null:id(proto),Object.isExtensible(object),properties]);
  }
  return{roots:rootIds,nodes};
 };
}
