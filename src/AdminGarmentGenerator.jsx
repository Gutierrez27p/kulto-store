import React, { useState } from "react";
import { GARMENT_GENERATOR_MODELS, uniqueSizes, validateGarmentModels, buildGarmentProducts } from "./garmentVariants.js";

const initialRows = () => GARMENT_GENERATOR_MODELS.map(m=>({
  id:m.id,enabled:false,price:String(m.price),sizes:[],stock:"0",photoUrl:"",
  colorName:"",colorHex:"#ffffff"
}));
const boxStyle={background:"var(--ink-3)",border:"1px solid var(--line)",color:"var(--bone)"};
const buttonStyle={background:"var(--sun)",color:"var(--ink)"};
const AVAILABLE_SIZES=["XS","S","M","L","XL","XXL","3XL","4XL"];

export default function AdminGarmentGenerator({products,categories,groups,settings,onSaveSettings,onAddGroup,onSaveBulk,onSaveOne,onUpload,makeId,makeSku}) {
  const [name,setName]=useState("");
  const [description,setDescription]=useState("");
  const [group,setGroup]=useState("");
  const [newGroup,setNewGroup]=useState("");
  const [designUrl,setDesignUrl]=useState("");
  const savedModels = Array.isArray(settings?.garmentGeneratorModels) ? settings.garmentGeneratorModels : [];
  const [rows,setRows]=useState(()=>[...initialRows(),...savedModels.map(m=>({id:m.id,enabled:false,price:String(m.price||""),sizes:[],stock:"0",photoUrl:"",colorName:"",colorHex:"#ffffff"}))]);
  const [extraModels,setExtraModels]=useState(savedModels);
  const [newCategory,setNewCategory]=useState("Camisetas");
  const [newModelName,setNewModelName]=useState("");
  const allModels=[...GARMENT_GENERATOR_MODELS,...extraModels];
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [progress,setProgress]=useState("");
  const [search,setSearch]=useState("");
  const [fixId,setFixId]=useState("");
  const [fixModel,setFixModel]=useState("camiseta-clasica");
  const [fixSizes,setFixSizes]=useState([]);
  const [fixBusy,setFixBusy]=useState(false);
  const [fixStatus,setFixStatus]=useState("");
  const [selectedDesignGroup,setSelectedDesignGroup]=useState("");
  const [visibilityBusy,setVisibilityBusy]=useState("");
  const [visibilityMessage,setVisibilityMessage]=useState("");
  const updateRow=(id,change)=>setRows(prev=>prev.map(row=>row.id===id?{...row,...change}:row));
  const addCustomModel=async()=>{
    const subcategory=newModelName.trim();
    if(!newCategory||!subcategory){setStatus("Indica la categoría y el nuevo modelo.");return;}
    if(allModels.some(m=>m.category===newCategory&&m.subcategory.toLocaleLowerCase("es")===subcategory.toLocaleLowerCase("es"))){
      setStatus("Este modelo ya está disponible.");return;
    }
    const model={id:makeId("gm"),category:newCategory,subcategory,label:newCategory+" · "+subcategory,price:"",sizes:[]};
    try {
      await onSaveSettings({garmentGeneratorModels:[...extraModels,model]});
      setExtraModels(prev=>[...prev,model]);
      setRows(prev=>[...prev,{id:model.id,enabled:true,price:"",sizes:[],stock:"0",photoUrl:"",colorName:"",colorHex:"#ffffff"}]);
      setNewModelName("");
      setStatus("Modelo personalizado guardado. Completa su precio, tallas e imagen.");
    } catch (error) {setStatus("No se pudo guardar el nuevo modelo: "+(error.message||"error de conexión"));}
  };
  const uploadFile=async(file,done)=>{
    if(!file)return;
    if(!file.type.startsWith("image/")){setStatus("Selecciona una imagen válida.");return;}
    setBusy(true);setStatus("Subiendo imagen a Supabase…");
    try{
      const url=await onUpload(file);
      if(!url)throw Error("La imagen no se guardó en Storage.");
      done(url);
      setStatus("Imagen subida correctamente.");
    }catch(e){setStatus("Error de carga: "+(e.message||"vuelve a intentarlo"));}
    finally{setBusy(false);}
  };
  const submit=async()=>{
    if(!name.trim()||!designUrl){setStatus("Completa el nombre y sube el diseño PNG.");return;}
    const issues=validateGarmentModels(rows,extraModels);
    if(issues.length){setStatus(issues.join(" "));return;}
    const groupId=makeId("dg");
    const used=[...products];
    let variants;
    try{
      variants=buildGarmentProducts({
        name,description,group,designUrl,models:rows,extraModels,groupId,
        makeId:()=>makeId("p"),
        makeSku:(m)=>{
          const sku=makeSku(name+"-"+m.subcategory,used);
          used.push({sku});return sku;
        }
      });
    }catch(e){setStatus(e.message);return;}
    setBusy(true);setStatus("");setProgress("0 / "+variants.length);
    try{
      const outcome=await onSaveBulk(variants,(n,total)=>setProgress(n+" / "+total));
      if(outcome.failed) {
        setStatus("Guardadas "+outcome.ok+" de "+variants.length+" variantes. Revisa los borradores antes de repetir para evitar duplicados.");
      }else{
        setStatus("Creadas "+outcome.ok+" prendas del diseño «"+name+"». Pulsa «Subir cambios» en Productos para publicarlas.");
        setName("");setDescription("");setDesignUrl("");setRows([...initialRows(),...extraModels.map(m=>({id:m.id,enabled:false,price:String(m.price||""),sizes:[],stock:"0",photoUrl:"",colorName:"",colorHex:"#ffffff"}))]);setProgress("");
      }
    }catch(e){setStatus("Error al guardar: "+(e.message||"conexión interrumpida"));}
    finally{setBusy(false);}
  };
  const generatorGroups = [...new Map(products.filter(p=>p.generatorModelId&&p.designGroup).map(p=>[p.designGroup,p.name])).entries()];
  const linkedVariants = products.filter(p=>p.generatorModelId&&p.designGroup===selectedDesignGroup);
  const setVisibility = async (item, enabled) => {
    setVisibilityBusy(item.id);setVisibilityMessage("");
    try {
      const result=await onSaveOne({...item,hidden:!enabled});
      if(result===false) throw Error("No se pudo guardar");
      setVisibilityMessage("Disponibilidad de "+item.subcategory+" guardada en borrador. Pulsa «Subir cambios» para aplicarla.");
    }catch(error){setVisibilityMessage("Error: "+(error.message||"no se pudo guardar"));}
    finally{setVisibilityBusy("");}
  };
  const needsRepair=products.filter(p=>!p.tags?.template&&(
    !(Array.isArray(p.sizes)&&p.sizes.length) || !(Array.isArray(p.garmentTypes)&&p.garmentTypes.length)
  ));
  const matches=needsRepair.filter(p=>[p.name,p.sku,p.group,p.category].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase())).slice(0,80);
  const target=products.find(p=>p.id===fixId);
  const repairModel=GARMENT_GENERATOR_MODELS.find(m=>m.id===fixModel);
  const repair=async()=>{
    if(!target||!repairModel){setFixStatus("Selecciona un producto y un modelo.");return;}
    if(target.category!==repairModel.category){
      setFixStatus("Elige un modelo de la misma categoría que el producto existente.");return;
    }
    const sizes=uniqueSizes(fixSizes);
    if(!sizes.length){setFixStatus("Confirma manualmente las tallas reales que se venden.");return;}
    setFixBusy(true);setFixStatus("");
    try{
      const updated={...target,garmentTypes:[repairModel.subcategory],garmentModelId:repairModel.id,sizes};
      const ok=await onSaveOne(updated);
      if(ok===false)throw Error("No se pudo guardar la corrección");
      setFixStatus("Modelo y tallas guardados en borrador. Precio, fotos, stock y carpetas conservados.");
      setFixId("");
    }catch(e){setFixStatus(e.message||"Error al guardar");}
    finally{setFixBusy(false);}
  };
  return <section className="space-y-5 rounded-2xl p-4 md:p-6" style={{background:"var(--ink-2)",border:"1px solid var(--line)"}}>
    <div>
      <h3 className="text-xl font-bold" style={{color:"var(--bone)"}}>Generador de prendas por diseño</h3>
      <p className="text-xs mt-2" style={{color:"var(--slate)"}}>Sube un estampado una sola vez. Activa los modelos que quieras vender y establece sus precios, tallas, stock y fotografía propia. Cada prenda tendrá una ficha independiente y el cliente podrá cambiar de modelo sin perder el diseño. Todo se guarda primero en borrador.</p>
    </div>
    <div className="grid md:grid-cols-2 gap-3">
      <label className="text-xs font-semibold" style={{color:"var(--bone)"}}>Nombre del diseño
        <input value={name} onChange={e=>setName(e.target.value)} placeholder="Ej. Dragón Kulto" className="mt-1 w-full rounded-xl p-3" style={boxStyle}/>
      </label>
      <label className="text-xs font-semibold" style={{color:"var(--bone)"}}>Grupo / temática
        <select value={group} onChange={e=>setGroup(e.target.value)} className="mt-1 w-full rounded-xl p-3" style={boxStyle}>
          <option value="">Sin grupo</option>{groups.map(g=><option key={g} value={g}>{g}</option>)}
        </select>
      </label>
    </div>
    <div className="flex gap-2">
      <input value={newGroup} onChange={e=>setNewGroup(e.target.value)} placeholder="Nuevo grupo (opcional)" className="flex-1 rounded-xl p-2 text-sm" style={boxStyle}/>
      <button type="button" disabled={!newGroup.trim()} onClick={()=>{const g=newGroup.trim();onAddGroup(g);setGroup(g);setNewGroup("");}} className="kulto-btn px-3 py-2 rounded-xl text-sm" style={boxStyle}>Añadir grupo</button>
    </div>
    <textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Descripción del diseño (opcional)" rows={2} className="w-full rounded-xl p-3" style={boxStyle}/>
    <div className="rounded-xl p-3" style={{border:"1px solid var(--line)"}}>
      <label className="block text-xs font-semibold" style={{color:"var(--bone)"}}>1. Sube el estampado PNG una sola vez</label>
      <input type="file" accept="image/png" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file?.type!=="image/png"){setStatus("El diseño debe ser PNG.");return;}uploadFile(file,setDesignUrl);}} className="block w-full text-sm mt-2" style={{color:"var(--bone)"}}/>
      {designUrl&&<div className="flex items-center gap-3 mt-2"><img alt="Diseño subido" src={designUrl} className="h-20 w-20 object-contain rounded-lg"/><span className="text-xs" style={{color:"var(--slate)"}}>Estampado guardado en Storage</span></div>}
    </div>
    <div>
      <h4 className="font-semibold" style={{color:"var(--bone)"}}>2. Activa las prendas</h4>
      <p className="text-xs mb-3 mt-1" style={{color:"var(--slate)"}}>Precios sugeridos editables: clásica 15 €, Chow 18 €, sudadera sin capucha 25 € y con capucha 30 €. Confirma las tallas y sube una foto de cada modelo mostrando el diseño: no usaremos una camiseta como imagen de una sudadera.</p>
      <div className="rounded-xl p-3 mb-4 space-y-2" style={{border:"1px dashed var(--line)"}}>
        <p className="text-sm font-semibold" style={{color:"var(--bone)"}}>Añadir otro modelo de prenda</p>
        <div className="flex flex-wrap gap-2">
          <select value={newCategory} onChange={event=>setNewCategory(event.target.value)} className="rounded-lg p-2 text-sm flex-1" style={boxStyle}>
            {categories.map(cat=><option key={cat} value={cat}>{cat}</option>)}
          </select>
          <input value={newModelName} onChange={event=>setNewModelName(event.target.value)} placeholder="Modelo (ej. Polo, Premium, Crop)" className="rounded-lg p-2 text-sm flex-1" style={boxStyle}/>
          <button type="button" onClick={addCustomModel} className="rounded-lg px-3 py-2 text-sm font-semibold" style={buttonStyle}>Añadir modelo</button>
        </div>
        <p className="text-xs" style={{color:"var(--slate)"}}>El modelo personalizado también tendrá activador, precio, foto y tallas propios. Se crea dentro de una categoría que ya existe.</p>
      </div>
      <div className="grid lg:grid-cols-2 gap-3">
        {allModels.map(model=>{
          const row=rows.find(r=>r.id===model.id);
          return <div key={model.id} className="rounded-xl p-3 space-y-3" style={{border:row.enabled?"1px solid var(--sun)":"1px solid var(--line)",background:"var(--ink-3)"}}>
            <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold" style={{color:"var(--bone)"}}>
              <input type="checkbox" checked={row.enabled} onChange={e=>updateRow(model.id,{enabled:e.target.checked})}/>{model.label}
            </label>
            {row.enabled&&<>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs" style={{color:"var(--slate)"}}>Precio €
                  <input type="number" min="0.01" step="0.01" value={row.price} onChange={e=>updateRow(model.id,{price:e.target.value})} className="block mt-1 w-full p-2 rounded-lg" style={boxStyle}/>
                </label>
                <label className="text-xs" style={{color:"var(--slate)"}}>Stock de este modelo
                  <input type="number" min="0" step="1" value={row.stock} onChange={e=>updateRow(model.id,{stock:e.target.value})} className="block mt-1 w-full p-2 rounded-lg" style={boxStyle}/>
                </label>
              </div>
              <p className="text-xs font-semibold" style={{color:"var(--bone)"}}>Tallas disponibles (confirma con tu proveedor)</p>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_SIZES.map(size=><label key={size} className="text-xs flex items-center gap-1" style={{color:"var(--bone)"}}>
                  <input type="checkbox" checked={row.sizes.includes(size)} onChange={e=>updateRow(model.id,{sizes:e.target.checked?[...row.sizes,size]:row.sizes.filter(s=>s!==size)})}/>{size}
                </label>)}
              </div>
              <button type="button" onClick={()=>updateRow(model.id,{sizes:[...model.sizes]})} className="text-xs underline" style={{color:"var(--sun)"}}>Marcar tallas sugeridas (solo si están disponibles)</button>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs" style={{color:"var(--slate)"}}>Color de la foto
                  <input value={row.colorName} onChange={e=>updateRow(model.id,{colorName:e.target.value})} placeholder="Ej. Negro" className="mt-1 w-full p-2 rounded-lg" style={boxStyle}/>
                </label>
                <label className="text-xs" style={{color:"var(--slate)"}}>Muestra de color
                  <input type="color" value={row.colorHex} onChange={e=>updateRow(model.id,{colorHex:e.target.value})} className="mt-1 block w-full h-9"/>
                </label>
              </div>
              <label className="text-xs block" style={{color:"var(--bone)"}}>Fotografía real de {model.label} con ese estampado
                <input type="file" accept="image/*" disabled={busy} className="block mt-1 text-xs w-full" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)uploadFile(file,url=>updateRow(model.id,{photoUrl:url}));}}/>
              </label>
              {row.photoUrl&&<img src={row.photoUrl} alt={"Foto de "+model.label} className="h-36 w-full object-contain rounded-lg"/>}
            </>}
          </div>;
        })}
      </div>
    </div>
    <div>
      <button type="button" disabled={busy||!name.trim()||!designUrl||!rows.some(r=>r.enabled)} onClick={submit} className="kulto-btn rounded-full px-5 py-3 text-sm font-bold" style={buttonStyle}>
        {busy?"Guardando…":"Generar "+rows.filter(r=>r.enabled).length+" prenda(s) en borrador"}
      </button>
      {progress&&<p role="status" className="text-xs mt-2" style={{color:"var(--slate)"}}>Progreso: {progress}</p>}
      {status&&<p role="status" className="text-xs mt-2" style={{color:"var(--bone)"}}>{status}</p>}
    </div>
    <div className="pt-6 space-y-3" style={{borderTop:"1px solid var(--line)"}}>
      <h4 className="font-bold" style={{color:"var(--bone)"}}>Corregir tallas o tipo de prendas existentes</h4>
      <p className="text-xs" style={{color:"var(--slate)"}}>Selecciona una prenda existente para asignarle modelo y tallas reales sin alterar precio, imágenes, stock ni carpeta. Guarda en borrador y luego publica cuando lo hayas comprobado.</p>
      <p className="text-xs" style={{color:"var(--slate)"}}>{needsRepair.length} productos sin tallas o sin modelo identificado.</p>
      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nombre, referencia o grupo" className="w-full rounded-lg p-2 text-sm" style={boxStyle}/>
      <select value={fixId} onChange={e=>{setFixId(e.target.value);setFixSizes([]);setFixStatus("");const p=products.find(x=>x.id===e.target.value);if(p){const m=GARMENT_GENERATOR_MODELS.find(m=>m.category===p.category);if(m)setFixModel(m.id);}}} className="w-full rounded-lg p-2 text-sm" style={boxStyle}>
        <option value="">Selecciona un producto para corregir</option>
        {matches.map(p=><option key={p.id} value={p.id}>{p.name} · {p.category} · {(p.sizes||[]).length?"sin modelo":"sin tallas/modelo"}</option>)}
        {target&&!matches.some(p=>p.id===fixId)&&<option value={fixId}>{target.name}</option>}
      </select>
      {target&&<>
        <p className="text-xs" style={{color:"var(--slate)"}}>Actual: {target.category} · {Number(target.price||0).toFixed(2)} € · tallas {(target.sizes||[]).join(", ")||"no indicadas"}</p>
        <select value={fixModel} onChange={e=>{setFixModel(e.target.value);setFixSizes([]);}} className="w-full rounded-lg p-2 text-sm" style={boxStyle}>
          {GARMENT_GENERATOR_MODELS.filter(m=>m.category===target.category).map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <div className="flex flex-wrap gap-2">
          {AVAILABLE_SIZES.map(size=><label key={size} className="flex gap-1 items-center text-xs" style={{color:"var(--bone)"}}>
            <input type="checkbox" checked={fixSizes.includes(size)} onChange={e=>setFixSizes(prev=>e.target.checked?[...prev,size]:prev.filter(x=>x!==size))}/>{size}
          </label>)}
        </div>
        <button type="button" onClick={()=>setFixSizes((GARMENT_GENERATOR_MODELS.find(m=>m.id===fixModel)?.sizes||[]).slice())} className="text-xs underline" style={{color:"var(--sun)"}}>Marcar tallas sugeridas (si realmente las vendes)</button>
        <button type="button" disabled={fixBusy} onClick={repair} className="kulto-btn rounded-full px-4 py-2 text-sm font-semibold" style={buttonStyle}>{fixBusy?"Guardando…":"Guardar corrección en borrador"}</button>
      </>}
      {fixStatus&&<p role="status" className="text-xs" style={{color:"var(--bone)"}}>{fixStatus}</p>}

    </div>
    <div className="pt-6 space-y-3" style={{borderTop:"1px solid var(--line)"}}>
      <h4 className="font-bold" style={{color:"var(--bone)"}}>Activar o desactivar prendas de diseños ya generados</h4>
      <p className="text-xs" style={{color:"var(--slate)"}}>Puedes ocultar cualquier variante del catálogo público sin borrar su diseño, foto, stock o precio. Los cambios se guardan en borrador.</p>
      <select value={selectedDesignGroup} onChange={event=>setSelectedDesignGroup(event.target.value)} className="w-full rounded-lg p-2 text-sm" style={boxStyle}>
        <option value="">Selecciona un diseño generado</option>
        {generatorGroups.map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
      {linkedVariants.map(item=><div key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-xl" style={boxStyle}>
        <span className="min-w-0 text-sm" style={{color:"var(--bone)"}}>{item.category} · {item.subcategory} · {Number(item.price||0).toFixed(2)} €</span>
        <label className="flex items-center gap-2 text-xs shrink-0" style={{color:"var(--bone)"}}>
          <input type="checkbox" disabled={visibilityBusy===item.id} checked={!item.hidden} onChange={event=>setVisibility(item,event.target.checked)}/>
          {item.hidden?"Desactivada":"Activa"}
        </label>
      </div>)}
      {visibilityMessage&&<p role="status" className="text-xs" style={{color:"var(--bone)"}}>{visibilityMessage}</p>}
    </div>
  </section>;
}
