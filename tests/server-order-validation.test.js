import test from "node:test";
import assert from "node:assert/strict";
import { validateOrderLines } from "../src/server-order-validation.js";
import { parseRolyCodes } from "../src/size-color-availability.js";

const product = {id:"p1",name:"Sudadera",rolyModelCode:"1070",sizes:["M","5XL","Niño 8"],colors:[{name:"01 Blanco"},{name:"60 Rojo"},{name:"02 Negro"}],stock:3,price:25,kidColors:["01 Blanco"]};
const settings = {sizeColorByModel:{"1070":{"5xl":parseRolyCodes("01,02"),"niños":parseRolyCodes("01,02")}}};
const line = {productId:"p1",size:"M",colorName:"60 Rojo",qty:1,unitPrice:25};
const validate = (items,p=product) => validateOrderLines(items,[p],settings);

test("valid adult variant uses trusted catalog pricing",()=>{
  assert.equal(validate([line]).subtotalCents,2500);
});
test("reject unavailable 5XL color and accept available color",()=>{
  assert.throws(()=>validate([{...line,size:"5XL"}]),/Combinación no disponible/);
  assert.equal(validate([{...line,size:"5XL",colorName:"02 Negro"}]).subtotalCents,2500);
});
test("child color restrictions apply in addition to model rules",()=>{
  assert.throws(()=>validate([{...line,size:"Niño 8",colorName:"02 Negro"}]),/Color no disponible/);
  assert.equal(validate([{...line,size:"Niño 8",colorName:"01 Blanco"}]).subtotalCents,2500);
});
test("explicit product override can prohibit every color",()=>{
  assert.throws(()=>validate([line],{...product,sizeColorAvailability:{m:[]}}),/Combinación no disponible/);
});
test("reject missing or unknown variants",()=>{
  for(const patch of [{size:"6XL"},{size:null},{colorName:"Desconocido"}]){
    assert.throws(()=>validate([{...line,...patch}]),/no disponible/);
  }
});
test("reject split quantities exceeding shared stock",()=>{
  assert.throws(()=>validate([{...line,qty:2},{...line,qty:2,colorName:"01 Blanco"}]),/Stock insuficiente/);
});
test("reject changed price, hidden products and invalid quantities",()=>{
  assert.throws(()=>validate([{...line,unitPrice:1}]),/precio ha cambiado/);
  assert.throws(()=>validate([line],{...product,hidden:true}),/Producto no disponible/);
  for(const qty of [0,-1,1.5,101]) assert.throws(()=>validate([{...line,qty}]),/Cantidad inválida/);
});
