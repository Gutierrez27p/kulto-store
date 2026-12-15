import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {recoverCommittedOrder} from "../src/server-order-recovery.js";
const id="KULTO-261215-AAAA",proof="1760000000000."+"a".repeat(32)+"."+"b".repeat(64),email="a@example.invalid";
function fixture(status="pendiente",paymentStatus="pendiente"){
 const rows=new Map([
 ["kulto:private:checkout-proof:"+createHash("sha256").update(proof).digest("hex"),{orderId:id,total:20,requestHash:"f".repeat(64),payment:{amount:6}}],
 ["kulto:private:order-notification:"+id,{orderId:id,customerEmail:email}],
 ["kulto:order:"+id,{id,status,paymentStatus}]
 ]);
 return {from(){return {select(){return {eq(_,key){return {async maybeSingle(){return {data:rows.has(key)?{value:JSON.stringify(rows.get(key))}:null};}};}};}};}};
}
test("recovery requires matching immutable verified email",async()=>{
 assert.equal(await recoverCommittedOrder(fixture(),proof,"b@example.invalid"),null);
 assert.equal(await recoverCommittedOrder(fixture(),"invalid",email),null);
 const result=await recoverCommittedOrder(fixture(),proof,email);
 assert.equal(result.id,id);assert.deepEqual(result.payment,{amount:6});
});
test("recovery suppresses payment instructions for paid, deposited or cancelled orders",async()=>{
 for(const [status,payment] of [["cancelado","pendiente"],["pendiente","sena"],["pendiente","pagado"],["completado","pagado"]]){
  const result=await recoverCommittedOrder(fixture(status,payment),proof,email);
  assert.equal(result.payment,null);
 }
});
