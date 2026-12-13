import test from "node:test";
import assert from "node:assert/strict";
import {GARMENT_GENERATOR_MODELS,validateGarmentModels,buildGarmentProducts,uniqueSizes} from "../src/garmentVariants.js";

const fakePhoto="https://images.example.com/camiseta-real.jpg";
const design="https://images.example.com/design.png";
function row(id,overrides={}){
  return { id,enabled:true,price:"15",stock:"3",sizes:["S","M"],photoUrl:fakePhoto,colorName:"Negro",colorHex:"#171717",...overrides };
}
test("precios sugeridos de los cuatro modelos solicitados",()=>{
  const models=Object.fromEntries(GARMENT_GENERATOR_MODELS.map(m=>[m.id,m]));
  assert.equal(models["camiseta-clasica"].price,15);
  assert.equal(models["camiseta-chow"].price,18);
  assert.equal(models["sudadera-sin-capucha"].price,25);
  assert.equal(models["sudadera-con-capucha"].price,30);
});
test("no publica una variante sin foto real, talla ni precio",()=>{
  const issues=validateGarmentModels([row("camiseta-chow",{photoUrl:"",sizes:[],price:""})]);
  assert.ok(issues.some(s=>s.includes("fotografía real")));
  assert.ok(issues.some(s=>s.includes("tallas")));
  assert.ok(issues.some(s=>s.includes("precio")));
});
test("las tallas nunca se inventan ni duplican",()=>{
  assert.deepEqual(uniqueSizes(["S","S","M",""]),["S","M"]);
  assert.ok(validateGarmentModels([{id:"camiseta-clasica",enabled:false}]).length>0);
});
test("un diseño genera diferentes tipos, precios, tallas y referencias sin cambiar fotos",()=>{
  let id=0;let sku=0;
  const rows=[
    row("camiseta-clasica",{price:"15",sizes:["S","M"],photoUrl:"https://cdn.example.com/clasica.jpg"}),
    row("camiseta-chow",{price:"18",sizes:["L","XL"],photoUrl:"https://cdn.example.com/chow.jpg"}),
    row("sudadera-con-capucha",{price:"30",sizes:["XXL"],photoUrl:"https://cdn.example.com/sudadera.jpg"})
  ];
  const products=buildGarmentProducts({
    name:"Dragón KULTO",description:"Un diseño original",group:"Kulto",
    designUrl:design,models:rows,groupId:"dg_one",
    makeId:()=>"p_"+(++id),makeSku:()=>"KULTO-"+(++sku)
  });
  assert.equal(products.length,3);
  assert.deepEqual(products.map(p=>p.price),[15,18,30]);
  assert.deepEqual(products.map(p=>p.sizes),[["S","M"],["L","XL"],["XXL"]]);
  assert.deepEqual(products.map(p=>p.category),["Camisetas","Camisetas","Sudaderas"]);
  assert.deepEqual(products.map(p=>p.subcategory),["Clásica","Chow","Con capucha"]);
  assert.deepEqual(products.map(p=>p.photoPool[0]),rows.map(r=>r.photoUrl));
  assert.deepEqual(new Set(products.map(p=>p.sku)).size,3);
  assert.ok(products.every(p=>p.designGroup==="dg_one"&&p.designs[0].image===design));
});

test("admite otros modelos creados por el administrador",()=>{
  const custom={id:"gm_extra",label:"Tops deportivos · Racer",category:"Tops deportivos",subcategory:"Racer",price:"",sizes:[]};
  const item=row("gm_extra",{price:"22",photoUrl:"https://cdn.example.com/racer.jpg",sizes:["S","L"]});
  const variants=buildGarmentProducts({
    name:"Kulto Racer",designUrl:design,models:[item],extraModels:[custom],groupId:"dg_custom",
    makeId:()=>"p_custom",makeSku:()=>"RACER-001"
  });
  assert.equal(variants.length,1);
  assert.equal(variants[0].category,"Tops deportivos");
  assert.equal(variants[0].subcategory,"Racer");
  assert.equal(variants[0].price,22);
});
