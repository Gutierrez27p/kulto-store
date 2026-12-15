import test from "node:test";
import assert from "node:assert/strict";
import {checkSupabaseFederation,checkPrivateBackendBoundary} from "../src/server-federation-health.js";
test("no identity does not call external service",async()=>assert.deepEqual(await checkSupabaseFederation({headers:{}},()=>assert.fail("no request")),{ok:false,reason:"workload-identity-unavailable"}));
test("health probe returns only sanitized flags",async()=>{
 const result=await checkSupabaseFederation({headers:{"x-vercel-oidc-token":"sample"}},async(url,options)=>{
  assert.equal(options.headers.Authorization,"Bearer sample");
  return {ok:true,json:async()=>({authenticated:true,environment:"preview",serverCredentialAvailable:true,token:"never returned"})};
 });
 assert.deepEqual(result,{ok:true,authenticated:true,environment:"preview",serverCredentialAvailable:true});
});
test("reject failed federation",async()=>assert.deepEqual(await checkSupabaseFederation({headers:{"x-vercel-oidc-token":"sample"}},async()=>({ok:false,json:async()=>({})})),{ok:false,reason:"federation-rejected"}));

test("preview must be rejected by the actual private backend",async()=>{
 const request={headers:{"x-vercel-oidc-token":"sample"}};
 const makeFetch=status=>async(url,opts)=>url.endsWith("kulto-vercel-identity")?{ok:true,json:async()=>({authenticated:true,environment:"preview",serverCredentialAvailable:true})}:{status,ok:status===200};
 assert.deepEqual(await checkPrivateBackendBoundary(request,makeFetch(403)),{ok:true,authenticated:true,environment:"preview",privateAccessBlocked:true});
 assert.equal((await checkPrivateBackendBoundary(request,makeFetch(200))).ok,false);
});
