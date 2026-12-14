import test from "node:test";
import assert from "node:assert/strict";
import {requireKultoAdmin} from "../src/server-admin-auth.js";
const token="Bearer aaaaaaaaaaaaaaaaaaaa.bbb.ccc";
const client=(user,error=null)=>({auth:{getUser:async()=>({data:{user},error})}});
const verified={id:"owner",email_confirmed_at:"2026-01-01",app_metadata:{kulto_admin:true}};
test("server-verified provisioned administrator is accepted",async()=>{
 assert.deepEqual(await requireKultoAdmin(token,client(verified)),{id:"owner"});
});
test("reject missing or invalid sessions and unverified users",async()=>{
 for(const [header,auth] of [[null,client(verified)],[token,client(null,new Error("bad token"))],[token,client({...verified,email_confirmed_at:null})],[token,client({...verified,is_anonymous:true})]]) await assert.rejects(requireKultoAdmin(header,auth),{status:401});
});
test("user-editable metadata, string flags and account identity cannot grant admin",async()=>{
 for(const user of [{...verified,app_metadata:{},user_metadata:{kulto_admin:true}},{...verified,app_metadata:{kulto_admin:"true"}},{...verified,app_metadata:{},email:"owner@example.com"}]) await assert.rejects(requireKultoAdmin(token,client(user)),{status:403});
});
