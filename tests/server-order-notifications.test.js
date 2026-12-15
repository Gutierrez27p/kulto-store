import test from "node:test";
import assert from "node:assert/strict";
import {deliverOrderNotifications} from "../src/server-order-notifications.js";
const id="KULTO-261215-AAAA",now=Date.parse("2026-12-15T12:00:00Z");
const config={apiKey:"test-key",from:"Kulto <sender@example.invalid>",ownerEmail:"owner@example.invalid"};
const prefix="kulto:private:order-notification:"+id;
function fixture(createdAt=new Date(now).toISOString()){
 const records=new Map([[prefix,JSON.stringify({orderId:id,customerEmail:"customer@example.invalid",total:25,createdAt})]]);
 let failWrite=false;
 const db={from(table){assert.equal(table,"kulto_kv");return {
   select(field){assert.equal(field,"value");return {eq(_,key){return {async maybeSingle(){return {data:records.has(key)?{value:records.get(key)}:null};}};}};},
   async upsert(row){if(failWrite)return {error:{}};records.set(row.key,row.value);return {error:null};}
 };}};
 return {db,records,setFailWrite:v=>{failWrite=v;}};
}
test("sends two server-selected recipients, no duplicate emails after recording success",async()=>{
 const {db}=fixture();const calls=[];
 const fetcher=async(url,opts)=>{calls.push({url,headers:opts.headers,body:JSON.parse(opts.body)});return {ok:true,json:async()=>({id:"email-"+calls.length})};};
 assert.deepEqual(await deliverOrderNotifications(db,id,config,fetcher,now),{owner:"sent",customer:"sent"});
 assert.deepEqual(await deliverOrderNotifications(db,id,config,fetcher,now),{owner:"sent",customer:"sent"});
 assert.equal(calls.length,2);
 assert.deepEqual(calls.map(x=>x.body.to),[config.ownerEmail,"customer@example.invalid"]);
 assert.deepEqual(calls.map(x=>x.headers["Idempotency-Key"]),["kulto-order-v1/"+id+"/owner","kulto-order-v1/"+id+"/customer"]);
});
test("uncertain delivery repeats same idempotency key and payload within window only",async()=>{
 const f=fixture();f.setFailWrite(true);const calls=[];
 const fetcher=async(url,opts)=>{calls.push([opts.headers["Idempotency-Key"],opts.body]);return {ok:true,json:async()=>({id:"accepted"})};};
 assert.deepEqual(await deliverOrderNotifications(f.db,id,config,fetcher,now),{owner:"pending",customer:"pending"});
 f.setFailWrite(false);
 assert.deepEqual(await deliverOrderNotifications(f.db,id,config,fetcher,now+1000),{owner:"sent",customer:"sent"});
 assert.deepEqual(calls.slice(0,2),calls.slice(2));
 const old=fixture(new Date(now-24*3600000).toISOString());
 assert.deepEqual(await deliverOrderNotifications(old.db,id,config,async()=>assert.fail("no stale send"),now),{owner:"review",customer:"review"});
});
test("invalid configuration or absent trusted snapshot cannot send",async()=>{
 const f=fixture();
 assert.deepEqual(await deliverOrderNotifications(f.db,id,{},async()=>assert.fail("no send"),now),{owner:"pending",customer:"pending"});
 f.records.clear();
 await assert.rejects(deliverOrderNotifications(f.db,id,config,async()=>assert.fail("no send"),now));
});
