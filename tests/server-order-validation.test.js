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

test("catalog preset designs are accepted and preserved",()=>{
  const p={...product,designs:[{name:"Dragón"}]};
  const result=validate([{...line,designName:"Dragón"}],p);
  assert.equal(result.lines[0].designName,"Dragón");
  assert.equal(result.subtotalCents,2500);
});
test("unknown preset designs, uploaded images and templates remain blocked",()=>{
  const p={...product,designs:[{name:"Dragón"}]};
  assert.throws(()=>validate([{...line,designName:"Inventado"}],p),/Diseño no disponible/);
  assert.throws(()=>validate([{...line,designName:"Dragón",designImage:"data:image/png;base64,abc"}],p),/Personalización requiere validación específica/);
  assert.throws(()=>validate([line],{...p,tags:{template:true}}),/Personalización requiere validación específica/);
});

test("design service uses trusted template price and fee",()=>{
  const label="Personalizado (diseño a cargo de Kulto — a coordinar por WhatsApp)";
  const p={...product,tags:{template:true},subcategory:"Clásica"};
  const item={...line,designName:label,unitPrice:27};
  const config={...settings,designServiceFee:2,personalizeSubcategoryPrices:{"Clásica":20},personalizedBasePrice:15};
  const run=(i,pr=p,c=config)=>validateOrderLines([i],[pr],c);
  assert.equal(run(item).subtotalCents,2700);
  assert.equal(run(item).lines[0].designName,label);
  assert.throws(()=>run({...item,unitPrice:25}),/precio ha cambiado/);
  assert.equal(run({...item,unitPrice:22},{...p,price:null}).subtotalCents,2200);
  assert.equal(run({...item,unitPrice:17},{...p,price:null},{...config,personalizeSubcategoryPrices:{}}).subtotalCents,1700);
  assert.throws(()=>run(item,p,{...config,designServiceFee:-2}),/Precio inválido/);
  assert.throws(()=>run(item,{...p,tags:{}}),/Diseño no disponible/);
  assert.throws(()=>run({...item,designImage:"data:image/png;base64,abc"}),/Personalización requiere validación específica/);
});

test("custom artwork requires a verified manifest and eligible product",()=>{
  const item={...line,designName:"Personalizado",privateArtwork:{designImage:{path:"verified-by-server"}}};
  const verified=[{designImage:{path:"verified-by-server"}}];
  const p={...product,tags:{customDesign:true}};
  assert.throws(()=>validateOrderLines([item],[p],settings));
  assert.equal(validateOrderLines([item],[p],settings,verified).lines[0].designName,"Personalizado");
  assert.throws(()=>validateOrderLines([item],[product],settings,verified));
  assert.throws(()=>validateOrderLines([{...item,unitPrice:1}],[p],settings,verified));
});
test("template artwork preserves configured base price, requires a verified preview",()=>{
  const p={...product,price:null,subcategory:"Clásica",tags:{template:true}};
  const item={...line,unitPrice:20,designName:"Personalizado",privateArtwork:{previewImageFront:{path:"verified"}}};
  const config={...settings,personalizeSubcategoryPrices:{"Clásica":20}};
  assert.equal(validateOrderLines([item],[p],config,[{previewImageFront:{path:"verified"}}]).subtotalCents,2000);
  assert.throws(()=>validateOrderLines([item],[p],config,[{}]));
});
