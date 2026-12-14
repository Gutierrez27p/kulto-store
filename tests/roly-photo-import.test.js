import test from "node:test";
import assert from "node:assert/strict";
import {planUrbanPhotoImport,URBAN_VIEWS} from "../src/roly-photo-import.js";
const codes=["0155","0258","0501","1001","2001","4858","5558","5658","5758","5802","6002"];
const palette=codes.map(code=>({name:code+" Color",combined:true}));
function photo(code,view,header="RIFF0000WEBP",model="1067"){
  const blob=new Blob([header,"data"]);
  Object.defineProperty(blob,"name",{value:`p_${model}_${code}_${view}_1.webp`});
  return blob;
}
const all=codes.flatMap(c=>["1","2","7","8"].map(v=>photo(c,v)));
test("all 44 originals group into 11 combinations, preserving leading zeros and view orientation",async()=>{
  const plan=await planUrbanPhotoImport([...all].reverse(),palette);
  assert.equal(plan.size,11);
  assert.equal(plan.get("1067:155").code,"0155");
  assert.equal(plan.get("1067:258").views["7"].name,"p_1067_0258_7_1.webp");
  assert.deepEqual(URBAN_VIEWS,{"1":"frontImage","2":"backImage","7":"sleeveLeftImage","8":"sleeveRightImage"});
});
test("reject incomplete, duplicated, unknown or invalid originals before upload",async()=>{
  await assert.rejects(planUrbanPhotoImport(all.slice(1),palette),/Faltan vistas/);
  await assert.rejects(planUrbanPhotoImport([...all,all[0]],palette),/duplicada/);
  await assert.rejects(planUrbanPhotoImport([photo("9999","1")],palette),/desconocido/);
  await assert.rejects(planUrbanPhotoImport([photo("0155","1","RIFF0000JPEG")],palette),/No es WEBP/);
  await assert.rejects(planUrbanPhotoImport([photo("0155","1","RIFF0000WEBP","1070")],palette),/Archivo no válido/);
  await assert.rejects(planUrbanPhotoImport([],palette),/Selecciona/);
});
test("existing photographs cannot be silently overwritten",async()=>{
  await assert.rejects(planUrbanPhotoImport(all,palette,{"1067:155":{frontImage:"existing"}}),/ya tiene fotografías/);
});
