import test from "node:test";
import assert from "node:assert/strict";
import {isAuthorizedCommand} from "../supabase/functions/kulto-private-backend/policy.js";
import {createFederatedDb} from "../src/server-private-db.js";
test("only production can use the privileged protocol, never generic SQL or arbitrary namespaces",()=>{
 const good={op:"rpc",name:"kulto_assert_private_checkout_ready",args:{}};
 assert.equal(isAuthorizedCommand("production",good),true);
 assert.equal(isAuthorizedCommand("preview",good),false);
 for(const command of [{op:"rpc",name:"kulto_create_private_guest_order_v3",args:{}},{op:"rpc",name:"__proto__",args:{}},{op:"read",key:"kulto:customer:person@example.invalid"},{op:"read",key:"kulto:settings"},{op:"catalog",keys:["kulto:order-index"]},{op:"artwork-sign",path:"other/file.webp"},{op:"rpc",name:"kulto_assert_private_checkout_ready",args:{extra:1}}])assert.equal(isAuthorizedCommand("production",command),false);
 assert.equal(isAuthorizedCommand("production",{op:"read",key:"kulto:private:order-notification:KULTO-261215-AAAA:owner"}),true);
});
test("adapter maps only explicit commands; identity stays in authorization header",async()=>{
 const calls=[];
 const db=createFederatedDb("sample-token",async(url,opts)=>{
  assert.match(url,/\/functions\/v1\/kulto-private-backend$/);
  assert.equal(opts.headers.Authorization,"Bearer sample-token");
  const body=JSON.parse(opts.body);assert.ok(!opts.body.includes("sample-token"));calls.push(body);
  return {ok:true,json:async()=>({data:body.op==="artwork-download"?"YWJj":true,error:null})};
 });
 await db.rpc("kulto_assert_private_checkout_ready");
 await db.from("kulto_kv").select("value").eq("key","kulto:order:KULTO-261215-AAAA").maybeSingle();
 const r=await db.storage.from("kulto-private-artwork").download("example");
 assert.equal(await r.data.text(),"abc");
 assert.deepEqual(calls.map(x=>x.op),["rpc","read","artwork-download"]);
 assert.throws(()=>db.from("auth.users"));assert.throws(()=>db.storage.from("kulto-photos"));
});
