// Server-only verification of uploaded objects before a private order is saved.
// Never fetch a remote URL or trust browser-provided bucket names.
import {createHash} from "node:crypto";
import {assertArtworkBelongsToProof,PRIVATE_ARTWORK_BUCKET,MAX_ARTWORK_BYTES,parseArtworkDataUrl} from "./server-private-artwork.js";
import {ARTWORK_SLOTS} from "./server-owner-artwork.js";

export async function verifyOrderArtworkManifest(db,items,proofHash){
  if(!Array.isArray(items)||items.length<1||items.length>100)throw Error("Carrito inválido");
  const manifest=[];
  const files=new Map();
  let count=0,totalBytes=0;
  // Validate all client references and enforce limits before any downloads.
  for(const item of items){
    const refs=item?.privateArtwork;
    if(refs!=null&&(typeof refs!=="object"||Array.isArray(refs)))throw Error("Archivos inválidos");
    const slots={};
    for(const [slot,ref] of Object.entries(refs||{})){
      if(!ARTWORK_SLOTS.includes(slot)||!ref||ref.bucket!==PRIVATE_ARTWORK_BUCKET||ref.mime!=="image/webp"||!Number.isSafeInteger(ref.size)||ref.size<1||ref.size>MAX_ARTWORK_BYTES||typeof ref.sha256!=="string"||!/^[a-f0-9]{64}$/.test(ref.sha256))throw Error("Referencia de imagen inválida");
      const path=assertArtworkBelongsToProof(ref.path,proofHash);
      if(!path.endsWith(".webp"))throw Error("Formato de referencia inválido");
      if(++count>20||(totalBytes+=ref.size)>20971520)throw Error("Límite de imágenes del pedido alcanzado");
      const normalized={bucket:PRIVATE_ARTWORK_BUCKET,path,mime:"image/webp",size:ref.size,sha256:ref.sha256};
      const prior=files.get(path);
      if(prior&&(prior.size!==normalized.size||prior.sha256!==normalized.sha256))throw Error("Referencias incompatibles");
      files.set(path,normalized);slots[slot]=normalized;
    }
    manifest.push(slots);
  }
  for(const ref of files.values()){
    const {data,error}=await db.storage.from(PRIVATE_ARTWORK_BUCKET).download(ref.path);
    if(error||!data||data.size!==ref.size||data.size>MAX_ARTWORK_BYTES)throw Error("No se pudo verificar una imagen privada");
    const bytes=Buffer.from(await data.arrayBuffer());
    if(bytes.length!==ref.size||createHash("sha256").update(bytes).digest("hex")!==ref.sha256)throw Error("La imagen privada no coincide");
    parseArtworkDataUrl("data:image/webp;base64,"+bytes.toString("base64"));
  }
  return manifest;
}
