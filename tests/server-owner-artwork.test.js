import test from "node:test";
import assert from "node:assert/strict";
import {verifyArtworkOwner,validArtworkSelection,getOrderArtworkLink} from "../src/server-owner-artwork.js";
import {PRIVATE_ARTWORK_BUCKET} from "../src/server-private-artwork.js";

const owner="12345678-1234-4234-8234-123456789abc";
const orderId="KULTO-261215-AAAA";
const proofHash="a".repeat(64);
const path="checkout/"+proofHash+"/12345678-1234-4234-8234-123456789abc.png";
const confirmed={id:owner,email_confirmed_at:"2026-01-01",is_anonymous:false};
test("owner identity is verified by Auth and exact UUID, not email or browser flags",async()=>{
  for(const [user,expected] of [[confirmed,true],[{...confirmed,id:"different"},false],[{...confirmed,email_confirmed_at:null},false],[{...confirmed,is_anonymous:true},false],[null,false]]){
    const db={auth:{async getUser(token){assert.equal(token,"valid.jwt.token");return {data:{user}};}}};
    assert.equal(await verifyArtworkOwner(db,"Bearer valid.jwt.token",owner),expected);
  }
  assert.equal(await verifyArtworkOwner({},"Bearer bad token",owner),false);
  assert.equal(await verifyArtworkOwner({},"Bearer valid.jwt.token",""),false);
  assert.equal(await verifyArtworkOwner({auth:{async getUser(){return {error:{},data:{user:confirmed}};}}},"Bearer valid.jwt.token",owner),false);
});
test("rejects arbitrary paths, invalid indices and unknown slots",()=>{
  assert.equal(validArtworkSelection(orderId,0,"previewImageFront"),true);
  for(const args of [[path,0,"designImage"],[orderId,-1,"designImage"],[orderId,100,"designImage"],[orderId,0,"__proto__"],[orderId,"0","designImage"]])assert.equal(validArtworkSelection(...args),false);
});
function mockDb(manifest){
  return {
    from(table){assert.equal(table,"kulto_kv");return {select(field){assert.equal(field,"value");return {eq(key,value){assert.equal(key,"key");assert.equal(value,"kulto:private:order-artwork:"+orderId);return {async maybeSingle(){return {data:manifest?{value:JSON.stringify(manifest)}:null};}};}};}};},
    storage:{from(bucket){assert.equal(bucket,PRIVATE_ARTWORK_BUCKET);return {async createSignedUrl(p,ttl){assert.equal(p,path);assert.equal(ttl,60);return {data:{signedUrl:"https://example.invalid/signed"}};}};}}
  };
}
test("signs only an object in the trusted order manifest with the correct proof",async()=>{
  const manifest={orderId,proofHash,items:[{designImage:{bucket:PRIVATE_ARTWORK_BUCKET,path}}]};
  assert.equal(await getOrderArtworkLink(mockDb(manifest),orderId,0,"designImage"),"https://example.invalid/signed");
  assert.equal(await getOrderArtworkLink(mockDb(manifest),orderId,0,"previewImageFront"),null);
  assert.equal(await getOrderArtworkLink(mockDb(null),orderId,0,"designImage"),null);
  await assert.rejects(getOrderArtworkLink(mockDb({...manifest,proofHash:"b".repeat(64)}),orderId,0,"designImage"));
  await assert.rejects(getOrderArtworkLink(mockDb({...manifest,orderId:"other"}),orderId,0,"designImage"));
  await assert.rejects(getOrderArtworkLink(mockDb({...manifest,items:[{designImage:{bucket:"kulto-photos",path}}]}),orderId,0,"designImage"));
});
