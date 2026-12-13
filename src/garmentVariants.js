// Catálogo inicial de modelos para el generador del administrador.
// Los precios son sugerencias editables, nunca se aplican a productos existentes.
// Las tallas sugeridas deben ser confirmadas al activar cada modelo.
export const GARMENT_GENERATOR_MODELS = [
  { id: "camiseta-clasica", label: "Camiseta clásica", category: "Camisetas", subcategory: "Clásica", price: 15, sizes: ["S","M","L","XL","XXL"] },
  { id: "camiseta-chow", label: "Camiseta Chow", category: "Camisetas", subcategory: "Chow", price: 18, sizes: ["S","M","L","XL","XXL"] },
  { id: "camiseta-oversize", label: "Camiseta oversize", category: "Camisetas", subcategory: "Oversize", price: "", sizes: ["S","M","L","XL","XXL"] },
  { id: "sudadera-sin-capucha", label: "Sudadera sin capucha", category: "Sudaderas", subcategory: "Sin capucha", price: 25, sizes: ["S","M","L","XL","XXL"] },
  { id: "sudadera-con-capucha", label: "Sudadera con capucha", category: "Sudaderas", subcategory: "Con capucha", price: 30, sizes: ["S","M","L","XL","XXL"] }
];
export const uniqueSizes = (sizes) => [...new Set((Array.isArray(sizes)?sizes:[]).map(s=>String(s||"").trim()).filter(Boolean))];

export function validateGarmentModels(models, extraModels=[]) {
  const active = (models||[]).filter(m=>m.enabled);
  const errors = [];
  if(!active.length) errors.push("Activá al menos un modelo de prenda.");
  for(const item of active) {
    const model = [...GARMENT_GENERATOR_MODELS,...extraModels].find(m=>m.id===item.id);
    if(!model){errors.push("Modelo desconocido.");continue;}
    if(!String(model.category||"").trim()||!String(model.subcategory||"").trim())errors.push(model.label+": indica categoría y tipo.");
    const price=Number(item.price);
    if(!String(item.price??"").trim()||!Number.isFinite(price)||price<=0) errors.push(model.label+": indica un precio válido.");
    if(!uniqueSizes(item.sizes).length) errors.push(model.label+": confirma las tallas disponibles.");
    if(!item.photoUrl||!/^https:\/\//.test(item.photoUrl)) errors.push(model.label+": sube la fotografía real del modelo con el diseño.");
    if(!String(item.colorName||"").trim()) errors.push(model.label+": indica el color fotografiado.");
    if(!/^#[0-9a-f]{6}$/i.test(item.colorHex||"")) errors.push(model.label+": selecciona un color válido.");
    if(!Number.isInteger(Number(item.stock))||Number(item.stock)<0) errors.push(model.label+": indica un stock válido.");
  }
  return errors;
}

export function buildGarmentProducts({name,description="",group="",designUrl,models,extraModels=[],groupId,makeId,makeSku}) {
  if(!String(name||"").trim()) throw Error("Falta el nombre del diseño.");
  if(!/^https:\/\//.test(designUrl||"")) throw Error("Sube primero el diseño PNG a Storage.");
  if(!groupId) throw Error("Falta el identificador de grupo.");
  const errors = validateGarmentModels(models,extraModels);
  if(errors.length) throw Error(errors.join(" "));
  return models.filter(m=>m.enabled).map(item=>{
    const model = [...GARMENT_GENERATOR_MODELS,...extraModels].find(m=>m.id===item.id);
    const id=makeId();
    return {
      id,
      name: String(name).trim(),
      description: String(description).trim(),
      category: model.category,
      subcategory: model.subcategory,
      garmentTypes: [model.subcategory],
      group: String(group||"").trim(),
      designGroup: groupId,
      price: Number(item.price),
      salePrice: null,
      stock: Number(item.stock),
      sku: makeSku(model,id),
      tags: {bestseller:false, oferta:false, tendencia:false, template:false, customDesign:false},
      sizes: uniqueSizes(item.sizes),
      photoPool: [item.photoUrl],
      colors: [{
        name: item.colorName.trim(), hex:item.colorHex,
        images:[item.photoUrl], frontImage:item.photoUrl, backImage:null,
        sleeveLeftImage:null, sleeveRightImage:null
      }],
      designs: [{name:String(name).trim(),image:designUrl}],
      extraCategories: [],
      points: null,
      imageFit: "contain",
      imageBackground: null,
      createdAt: Date.now(),
      salesCount:0, viewsCount:0,
      generatorModelId: model.id
    };
  });
}
