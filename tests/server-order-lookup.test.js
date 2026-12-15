import test from "node:test";
import assert from "node:assert/strict";
import {validLookup,lookupVerifiedOrder} from "../src/server-order-lookup.js";
const id="KULTO-261215-AAAA";
function fixture(patch={},trustedPatch={}){
 const trusted={orderId:id,customerEmail:"a@example.invalid",total:30,createdAt:"2026-12-15T12:00:00Z",...trustedPatch};
 const order={id,customerEmail:"a@example.invalid",customerPhone:"123",address:{street:"private"},customerName:"private",items:[{designImage:"private",name:"shirt"}],status:"pendiente",deliveryMethod:"envio",trackingNumber:"ABC123",payment:{iban:"private",immediate:true},...patch};
 const rows=new Map([["kulto:private:order-notification:"+id,trusted],["kulto:order:"+id,order]]);
 const reads=[];
 return {reads,rows,db:{from(table){assert.equal(table,"kulto_kv");return {select(field){assert.equal(field,"value");return {eq(_,key){reads.push(key);return {async maybeSingle(){return {data:rows.has(key)?{value:JSON.stringify(rows.get(key))}:null};}};}};}};}}};
}
test("wrong verified email and missing immutable owner record return no order",async()=>{
 const f=fixture();
 assert.equal(await lookupVerifiedOrder(f.db,id,"b@example.invalid"),null);
 assert.equal(f.reads.length,1);
 f.rows.delete("kulto:private:order-notification:"+id);
 assert.equal(await lookupVerifiedOrder(f.db,id,"a@example.invalid"),null);
 assert.equal(validLookup("../order","a@example.invalid"),false);
});
test("lookup returns only minimal status and never addresses, images or payment data",async()=>{
 const f=fixture();
 const result=await lookupVerifiedOrder(f.db,id," A@EXAMPLE.INVALID ");
 assert.deepEqual(result,{id,status:"pendiente",localStatus:"realizado",localTracking:false,deliveryMethod:"envio",trackingNumber:"ABC123",total:30,date:"2026-12-15T12:00:00Z",itemCount:1});
 assert.ok(!JSON.stringify(result).includes("private"));
 const changed=fixture({customerEmail:"b@example.invalid"});
 assert.equal(await lookupVerifiedOrder(changed.db,id,"a@example.invalid"),null);
});
test("tracking rejects unsafe schemes and credentials, retains valid carrier links",async()=>{
 for(const trackingNumber of ["javascript:alert(1)","http://example.invalid","https://user:pass@example.invalid"]){
  const f=fixture({trackingNumber});
  assert.equal((await lookupVerifiedOrder(f.db,id,"a@example.invalid")).trackingNumber,"");
 }
 const f=fixture({trackingNumber:"https://example.invalid/track/1",status:"cancelado"});
 const result=await lookupVerifiedOrder(f.db,id,"a@example.invalid");
 assert.equal(result.trackingNumber,"https://example.invalid/track/1");
 assert.equal(result.status,"cancelado");
});
