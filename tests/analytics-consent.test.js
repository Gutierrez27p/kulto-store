import test from "node:test";
import assert from "node:assert/strict";
import {getAnalyticsChoice,loadAnalytics,setAnalyticsChoice,trackStoreEvent,ga4Item,ANALYTICS_CHOICE_KEY} from "../src/analytics.js";

function fakeBrowser() {
  const values = new Map();
  const scripts = [];
  let reloads = 0;
  globalThis.window = {
    localStorage: {getItem:(k)=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},
    dataLayer:[],location:{reload:()=>reloads++}
  };
  globalThis.document = {head:{appendChild:(el)=>scripts.push(el)},createElement:()=>({})};
  return {values,scripts,get reloads(){return reloads;}};
}
test("GA4 no se carga antes del consentimiento",()=>{
  const mock=fakeBrowser();
  assert.equal(getAnalyticsChoice(),null);
  assert.equal(loadAnalytics(),false);
  trackStoreEvent("view_item",{items:[]});
  assert.equal(mock.scripts.length,0);
  assert.equal(window.dataLayer.length,0);
  delete globalThis.window;delete globalThis.document;
});
test("rechazo explícito impide cargar Analytics",()=>{
  const mock=fakeBrowser();
  setAnalyticsChoice("rejected");
  assert.equal(getAnalyticsChoice(),"rejected");
  trackStoreEvent("add_to_cart",{items:[]});
  assert.equal(mock.scripts.length,0);
  delete globalThis.window;delete globalThis.document;
});
test("aceptación carga una única etiqueta y permite eventos",()=>{
  const mock=fakeBrowser();
  setAnalyticsChoice("accepted");
  loadAnalytics();
  assert.equal(mock.scripts.length,1);
  assert.match(mock.scripts[0].src,/G-425Y2C0H8X/);
  trackStoreEvent("add_to_cart",{currency:"EUR",items:[]});
  trackStoreEvent("purchase",{transaction_id:"not-an-actual-payment"});
  assert.equal(window.dataLayer.filter(x=>x[0]==="event").length,1);
  setAnalyticsChoice("rejected");
  assert.equal(mock.reloads,1);
  delete globalThis.window;delete globalThis.document;
});
test("los eventos usan únicamente campos del producto",()=>{
  const item=ga4Item({productId:"p_test",name:"Camiseta",category:"Camisetas",unitPrice:13.5,qty:2,customerEmail:"secret@example.com"});
  assert.deepEqual(item,{item_id:"p_test",item_name:"Camiseta",item_category:"Camisetas",price:13.5,quantity:2});
});
