import test from "node:test";
import assert from "node:assert/strict";
import {createPrivateCheckoutAttempt,rememberCheckoutProof,getCheckoutProof,clearCheckoutProof,readPendingPrivateCheckout,clearPendingPrivateCheckout,recoverPendingPrivateCheckout} from "../src/private-checkout-client.js";
const image="data:image/png;base64,AAAA";
const proof=String(Date.now()+60000)+"."+"a".repeat(32)+"."+"b".repeat(64);
const order={items:[{productId:"p",size:"M",colorName:"Negro",qty:1,unitPrice:15,designName:"Personalizado",designImage:image,previewImageFront:image,previewImage:image}],customerEmail:"a@example.com",customerName:"A",customerPhone:"123",comment:"",deliveryMethod:"recogida",address:null,total:15};
const reference={bucket:"kulto-private-artwork",path:"private",mime:"image/webp",sha256:"hash",size:5};
const ok=data=>({ok:true,json:async()=>({ok:true,...data})});
test("checkout proof is email scoped, expiring and clearable",()=>{
 assert.equal(rememberCheckoutProof(" A@EXAMPLE.COM ",proof),true);
 assert.equal(getCheckoutProof("a@example.com"),proof);
 assert.equal(getCheckoutProof("b@example.com"),null);
 clearCheckoutProof();
 assert.equal(getCheckoutProof("a@example.com"),null);
 assert.equal(rememberCheckoutProof("a@example.com","invalid"),false);
});
test("private retry reuses exact payload, uploads shared images once and does not mutate cart",async()=>{
 const original=JSON.stringify(order);
 const attempt=createPrivateCheckoutAttempt(order,proof);
 let uploads=0;const submits=[];
 const mock=async(path,options)=>{
   const body=JSON.parse(options.body);
   if(path==="/api/private-artwork-upload"){uploads++;assert.equal(body.dataUrl,image);return ok({reference});}
   assert.equal(path,"/api/private-order");submits.push(body);
   if(submits.length===1)throw Error("Connection interrupted");
   return ok({id:"KULTO-261215-AAAA",total:15,payment:null});
 };
 await assert.rejects(attempt.confirm(mock));
 assert.equal(attempt.submitted,true);
 assert.equal((await attempt.confirm(mock)).id,"KULTO-261215-AAAA");
 assert.equal(uploads,1);assert.deepEqual(submits[0],submits[1]);
 assert.deepEqual(submits[0].items[0].privateArtwork,{designImage:reference,previewImageFront:reference});
 assert.ok(!JSON.stringify(submits[0]).includes("data:image/"));
 assert.equal(JSON.stringify(order),original);
});
test("upload failure does not submit a partial order or discard original artwork",async()=>{
 const attempt=createPrivateCheckoutAttempt(order,proof);
 let calls=0;
 await assert.rejects(attempt.confirm(async(path)=>{calls++;assert.equal(path,"/api/private-artwork-upload");return {ok:false,json:async()=>({error:"failed"})};}));
 assert.equal(attempt.submitted,false);assert.equal(calls,1);assert.equal(order.items[0].designImage,image);
});
test("reject remote artwork and do not request public storage",async()=>{
 const attempt=createPrivateCheckoutAttempt({...order,items:[{...order.items[0],designImage:"https://example.com/image.png"}]},proof);
 await assert.rejects(attempt.confirm(async()=>{assert.fail("no request expected");}));
});

test("refresh recovery preserves submitted payload without raw image bytes",async()=>{
 const rows=new Map();
 const storage={getItem:k=>rows.get(k)||null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
 const attempt=createPrivateCheckoutAttempt(order,proof,storage);
 await assert.rejects(attempt.confirm(async(path)=>{if(path==="/api/private-artwork-upload")return ok({reference});throw Error("Lost response");}));
 const pending=readPendingPrivateCheckout(storage);
 assert.ok(pending);assert.ok(!JSON.stringify(pending).includes("data:image/"));
 const calls=[];
 const recovered=await recoverPendingPrivateCheckout(pending,order.customerEmail,proof,async(path,options)=>{
   calls.push(path);
   assert.equal(JSON.parse(options.body).originalProof,proof);
   return ok({id:"KULTO-261215-AAAA",total:15,payment:null,status:"pendiente"});
 });
 assert.equal(recovered.id,"KULTO-261215-AAAA");
 assert.deepEqual(calls,["/api/private-order-recovery"]);
 clearPendingPrivateCheckout(storage);
 assert.equal(readPendingPrivateCheckout(storage),null);
});
test("expired uncertain attempt cannot create a second order",async()=>{
 const pending={payload:{customerEmail:order.customerEmail,items:[],checkoutProof:"1000000000000."+"a".repeat(32)+"."+"b".repeat(64)}};
 const calls=[];
 await assert.rejects(recoverPendingPrivateCheckout(pending,order.customerEmail,proof,async(path)=>{
  calls.push(path);return {ok:false,status:409,json:async()=>({error:"unknown"})};
 }));
 assert.deepEqual(calls,["/api/private-order-recovery"]);
 await assert.rejects(recoverPendingPrivateCheckout(pending,"other@example.com",proof,async()=>assert.fail("wrong email")));
});
