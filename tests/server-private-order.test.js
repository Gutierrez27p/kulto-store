import test from "node:test";
import assert from "node:assert/strict";
import {preparePrivateGuestOrder,checkoutProofHash,checkoutRequestHash,readCheckoutReceipt} from "../src/server-private-order.js";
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

test("trusted deposit is computed in cents, never from browser payment fields",()=>{
 const a=preparePrivateGuestOrder({...input,payment:{amount:1,bizum:"untrusted"},paymentStatus:"pagado"},[p],{...settings,checkoutDepositEnabled:true,checkoutDepositPercent:50,payBizum:"600000001"});
 assert.deepEqual(a.order.payment,{percent:50,amount:15,balance:15,immediate:false,bizum:"600000001",iban:"",holder:"",note:""});
 assert.equal(a.order.paymentStatus,"pendiente");
 const shipping={...input,deliveryMethod:"envio",address:{street:"Calle Mayor",city:"Madrid",state:"Madrid",postalCode:"28001",country:"España"},total:35};
 const b=preparePrivateGuestOrder(shipping,[p],{...settings,checkoutDepositEnabled:true,checkoutDepositPercent:50});
 assert.equal(b.order.payment.amount,17.5);
 assert.equal(b.order.payment.immediate,true);
 assert.equal(b.order.address.number,"");
 assert.throws(()=>preparePrivateGuestOrder(input,[p],{...settings,checkoutDepositEnabled:true,checkoutDepositPercent:101}));
});

test("public guest coupon discounts only eligible garments and deposit uses discounted total",()=>{
 const sale={...p,id:"sale",tags:{oferta:true},salePrice:10};
 const promo={code:"INVITADO",active:true,type:"percent",value:20,minSubtotal:0,maxUses:0};
 const q={...input,items:[...input.items,{productId:"sale",size:"M",colorName:"01 Blanco",qty:1,unitPrice:10}],promoCode:" invitado ",total:34,promoDiscount:100};
 const result=preparePrivateGuestOrder(q,[p,sale],{...settings,promoCodes:[promo],checkoutDepositEnabled:true,checkoutDepositPercent:50});
 assert.equal(result.order.promoDiscount,6);
 assert.equal(result.order.total,34);
 assert.equal(result.order.payment.amount,17);
 assert.throws(()=>preparePrivateGuestOrder({...q,total:1},[p,sale],{...settings,promoCodes:[promo]}));
 assert.throws(()=>preparePrivateGuestOrder(q,[p,sale],{...settings,promoCodes:[{...promo,maxUses:1}]}));
 assert.throws(()=>preparePrivateGuestOrder(q,[p,sale],{...settings,promoCodes:[{...promo,perCustomerOnce:true}]}));
});
test("guest free shipping code is calculated from trusted settings",()=>{
 const q={...input,deliveryMethod:"envio",address:{street:"Calle Mayor",city:"Madrid",state:"Madrid",postalCode:"28001",country:"España"},promoCode:"ENVIO",total:30};
 const a=preparePrivateGuestOrder(q,[p],{...settings,promoCodes:[{code:"ENVIO",type:"freeShipping",active:true}]});
 assert.equal(a.order.shippingCost,0);
 assert.equal(a.order.promoFreeShipping,true);
});

test("checkout retry fingerprint ignores JSON object key order and proof but binds order details",()=>{
 const a={customerEmail:"a@example.com",items:[{productId:"p",qty:2}],total:30,checkoutProof:"first"};
 const b={total:30,items:[{qty:2,productId:"p"}],customerEmail:"a@example.com",checkoutProof:"second"};
 assert.equal(checkoutRequestHash(a),checkoutRequestHash(b));
 for(const patch of [{total:31},{items:[{productId:"p",qty:1}]},{customerEmail:"b@example.com"}]){
  assert.notEqual(checkoutRequestHash(a),checkoutRequestHash({...a,...patch}));
 }
});
test("retry returns the original receipt, not a recalculated total",()=>{
 const h=checkoutRequestHash(input);
 const receipt={requestHash:h,orderId:"KULTO-261215-ABCD",total:30};
 assert.deepEqual(readCheckoutReceipt(receipt,h),{ok:true,id:receipt.orderId,total:30});
 for(const bad of [{...receipt,requestHash:"different"},{...receipt,total:-1},{...receipt,total:"30"},{...receipt,orderId:"bad"},null]){
  assert.throws(()=>readCheckoutReceipt(bad,h));
 }
});
