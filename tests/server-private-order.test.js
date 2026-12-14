import test from "node:test";
import assert from "node:assert/strict";
import {preparePrivateGuestOrder,checkoutProofHash} from "../src/server-private-order.js";
const p={id:"p",name:"Camiseta",sku:"SKU1",category:"Camisetas",sizes:["M"],colors:[{name:"01 Blanco",hex:"#fff"}],price:15,stock:5};
const settings={checkoutDepositEnabled:false,freeShippingThreshold:60,shippingFlatRate:5};
const input={items:[{productId:"p",size:"M",colorName:"01 Blanco",qty:2,unitPrice:15,name:"untrusted",sku:"bad"}],customerName:"Cliente",customerPhone:"600000000",customerEmail:"CLIENTE@example.com",deliveryMethod:"recogida",total:30,status:"pagado",paymentStatus:"pagado",subtotal:1};
test("constructs trusted guest order rather than persisting browser fields",()=>{
 const a=preparePrivateGuestOrder(input,[p],settings,Date.UTC(2026,11,14));
 assert.match(a.order.id,/^KULTO-261214-[A-F0-9]{4}$/);
 assert.equal(a.order.items[0].name,"Camiseta");
 assert.equal(a.order.items[0].sku,"SKU1");
 assert.equal(a.order.customerEmail,"cliente@example.com");
 assert.equal(a.order.status,"pendiente");
 assert.equal(a.order.total,30);
 assert.equal(a.order.subtotal,30);
 assert.equal(a.requestHash,preparePrivateGuestOrder(input,[p],settings).requestHash);
 assert.equal(checkoutProofHash("proof").length,64);
});
test("rejects unsupported checkout, manipulated prices, private artwork and invalid customer details",()=>{
 for(const data of [{...input,total:1},{...input,promoCode:"EXAMPLE"},{...input,customerAccountEmail:"x@example.com"},{...input,customerEmail:"invalid"},{...input,items:[{...input.items[0],designImage:"data:image/png;base64,AAAA"}]},{...input,deliveryMethod:"envio",address:null}]){
  assert.throws(()=>preparePrivateGuestOrder(data,[p],settings));
 }
 assert.throws(()=>preparePrivateGuestOrder(input,[p],{...settings,checkoutDepositEnabled:true}));
});
