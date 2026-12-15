import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/private-checkout.js";
function response(){return {code:0,body:null,setHeader(){},status(n){this.code=n;return this;},json(v){this.body=v;}};}
test("router refuses unknown operations and non-POST requests",async()=>{
 const res=response();await handler({method:"POST",query:{operation:"__proto__"}},res);assert.equal(res.code,404);
 const get=response();await handler({method:"GET",query:{operation:"private-order"}},get);assert.equal(get.code,405);
});
test("all private operations retain the disabled feature gate",async()=>{
 delete process.env.KULTO_PRIVATE_CHECKOUT_ENABLED;
 for(const operation of ["admin-order-action","admin-order-artwork","admin-order-notifications","private-artwork-upload","private-order-lookup","private-order-recovery","private-order","private-contact","private-review"]){
  const res=response();await handler({method:"POST",query:{operation},body:{}},res);assert.equal(res.code,503,operation);
 }
});
