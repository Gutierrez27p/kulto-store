// Ejecutar con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el entorno.
// Audita datos publicados, nunca ejecuta INSERT/UPDATE/DELETE.
import {summarizeMerchantReadiness} from "./merchant-readiness-lib.mjs";
const base=process.env.VITE_SUPABASE_URL;
const key=process.env.VITE_SUPABASE_ANON_KEY;
if(!base||!key){console.error("Configura las variables públicas de Supabase antes de ejecutar la auditoría.");process.exitCode=1;}
else{
  const headers={apikey:key,Authorization:"Bearer "+key,Accept:"application/json"};
  async function get(keys) {
    const url=new URL("/rest/v1/kulto_kv",base);
    url.searchParams.set("select","key,value");
    url.searchParams.set("key","in.("+keys.map(k=>'"'+k.replace(/["\\]/g,"")+'"').join(",")+")");
    const res=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});
    if(!res.ok)throw Error("Error Supabase "+res.status);
    const json=await res.json();
    return new Map(json.map(row=>[row.key,row.value]));
  }
  try{
    const index=await get(["kulto:product-index"]);
    const ids=JSON.parse(index.get("kulto:product-index")||"[]").filter(x=>/^p_[a-z0-9]+$/i.test(x));
    const products=[];
    for(let i=0;i<ids.length;i+=25){
      const rows=await get(ids.slice(i,i+25).map(id=>"kulto:product:"+id));
      for(const id of ids.slice(i,i+25)){
        const raw=rows.get("kulto:product:"+id);
        if(raw){try{products.push(JSON.parse(raw));}catch{/* informar mediante conteo */}}
      }
    }
    const result=summarizeMerchantReadiness(products);
    result.productsIndexed=ids.length;
    result.productsUnavailable=ids.length-products.length;
    result.note="Diagnóstico: no enviar a Google hasta validar variantes, inventario, políticas y calidad de fichas.";
    process.stdout.write(JSON.stringify(result,null,2)+"\n");
    if(result.productsUnavailable)process.exitCode=2;
  }catch(err){console.error("No se pudo completar auditoría:",err?.message);process.exitCode=1;}
}
