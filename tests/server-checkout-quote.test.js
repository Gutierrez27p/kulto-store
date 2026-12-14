import test from "node:test";
import assert from "node:assert/strict";
import {buildServerCheckoutQuote} from "../src/server-checkout-quote.js";
const p={id:"p",name:"Camiseta clásica",category:"Camisetas",sizes:["M"],colors:[{name:"01 Blanco"}],price:15,stock:10};
const o={...p,id:"o",name:"Camiseta oversize",price:18};
const sale={...p,id:"s",tags:{oferta:true},salePrice:12};
const line={productId:"p",size:"M",colorName:"01 Blanco",qty:2,unitPrice:15};
const settings={shippingFlatRate:5,shippingRegionPrices:{Barcelona:3},freeShippingThreshold:60,storefrontPromotion:{enabled:true,title:"2 camisetas",productIds:["p","o"],quantity:2,unitPrice:10,excludeOversize:true}};
test("server recalculates seasonal offer and regional shipping, ignoring supplied totals",()=>{
  const q=buildServerCheckoutQuote({items:[line],deliveryMethod:"envio",region:"Barcelona",total:1,shippingCost:0},[p,o,sale],settings);
  assert.deepEqual([q.subtotalCents,q.seasonalCents,q.discountableCents,q.shippingCents,q.totalCents],[3000,1000,0,300,2300]);
});
test("oversize and sale item stay outside additional seasonal discount",()=>{
  const q=buildServerCheckoutQuote({items:[{...line,qty:1},{...line,productId:"o",unitPrice:18,qty:1,category:"Clásica"},{...line,productId:"s",unitPrice:12,qty:1}],deliveryMethod:"recogida"},[p,o,sale],settings);
  assert.deepEqual([q.subtotalCents,q.seasonalCents,q.discountableCents,q.shippingCents,q.totalCents],[4500,0,3300,0,4500]);
});
test("free shipping is based on trusted subtotal and rejects invalid cart",()=>{
  const q=buildServerCheckoutQuote({items:[{...line,qty:4}],deliveryMethod:"envio",region:"Barcelona"},[p],settings);
  assert.equal(q.shippingCents,0);assert.equal(q.totalCents,4000);
  assert.throws(()=>buildServerCheckoutQuote({items:[{...line,unitPrice:1}],deliveryMethod:"recogida"},[p],settings),/precio ha cambiado/);
  assert.throws(()=>buildServerCheckoutQuote({items:[line],deliveryMethod:"envio",region:""},[p],settings),/Provincia/);
  assert.throws(()=>buildServerCheckoutQuote({items:[line],deliveryMethod:"otro"},[p],settings),/entrega/);
});
