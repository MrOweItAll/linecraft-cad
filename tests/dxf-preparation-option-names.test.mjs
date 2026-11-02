import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDXFNativeCustody} from '../dwg-import.mjs';

const source='0\nSECTION\n2\nENTITIES\n0\nLINE\n10\n0\n20\n0\n11\n1\n21\n0\n0\nENDSEC\n0\nEOF\n';
for(const level of ['root','captureLimits','custodyLimits'])test('own inherited-name option keys refuse at '+level,()=>{
  for(const key of ['constructor','toString','__proto__']){
    const value={};Object.defineProperty(value,key,{value:1,enumerable:true,writable:true,configurable:true});
    assert.equal(Object.hasOwn(value,key),true);assert.equal(Object.getPrototypeOf(value),Object.prototype);
    const options=level==='root'?value:{[level]:value};
    assert.throws(()=>prepareDXFNativeCustody(source,options),error=>{
      const descriptors=Object.getOwnPropertyDescriptors(error);
      for(const name of ['name','message','code'])assert.ok(Object.hasOwn(descriptors[name],'value'));
      assert.equal(descriptors.name.value,'DXFCustodyError');
      assert.equal(descriptors.code.value,'DXF_CUSTODY_LIMITS');
      assert.equal(descriptors.message.value,'Native DXF custody envelope limits are invalid.');
      return true;
    });
  }
});
