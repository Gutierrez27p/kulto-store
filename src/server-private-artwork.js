// Server-only helpers for future private customer artwork integration.
// No public URLs, no browser credentials, no remote URL fetching.
// Caller must authenticate the checkout proof or verify owner authorization.
// Do not expose these helpers as an unauthenticated endpoint.
import {createHash,randomUUID} from "node:crypto";

export const PRIVATE_ARTWORK_BUCKET="kulto-private-artwork";
// 3 MiB binary leaves room for base64 and JSON within Vercel's request limit.
export const MAX_ARTWORK_BYTES=3*1024*1024;
const extensions={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"};
const validHash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const validObjectPath=s=>typeof s==="string"&&/^checkout\/[a-f0-9]{64}\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(png|jpg|webp)$/.test(s);

export function parseArtworkDataUrl(input){
  if(typeof input!=="string"||input.length>Math.ceil(MAX_ARTWORK_BYTES/3)*4+64)throw Error("Imagen demasiado grande o inválida");
  const m=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
  if(!m||m[2].length%4!==0)throw Error("Formato de imagen no permitido");
  const mime=m[1], bytes=Buffer.from(m[2],"base64");
  if(!bytes.length||bytes.length>MAX_ARTWORK_BYTES||bytes.toString("base64")!==m[2])throw Error("Imagen inválida");
  // Signature screening only; not a full decoder or malware scan.
  const signatureOK=mime==="image/png"?bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString("ascii",12,16)==="IHDR":
    mime==="image/jpeg"?bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217:
    bytes.length>=16&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"&&["VP8 ","VP8L","VP8X"].includes(bytes.toString("ascii",12,16))&&bytes.readUInt32LE(4)+8===bytes.length;
  if(!signatureOK)throw Error("El contenido no coincide con el tipo de imagen");
  return {bytes,mime,extension:extensions[mime],sha256:createHash("sha256").update(bytes).digest("hex")};
}

export function assertArtworkBelongsToProof(path,proofHash){
  if(!validHash(proofHash)||!validObjectPath(path)||!path.startsWith("checkout/"+proofHash+"/"))throw Error("Archivo no autorizado");
  return path;
}

export async function uploadPrivateArtwork(db,verifiedProofHash,dataUrl){
  if(!validHash(verifiedProofHash))throw Error("Verificación requerida");
  const {bytes,mime,extension,sha256}=parseArtworkDataUrl(dataUrl);
  const path="checkout/"+verifiedProofHash+"/"+randomUUID()+"."+extension;
  const {error}=await db.storage.from(PRIVATE_ARTWORK_BUCKET).upload(path,bytes,{contentType:mime,upsert:false,cacheControl:"0"});
  if(error)throw Error("No se pudo guardar la imagen privada");
  // Persist the object reference, not a public or signed URL.
  return {bucket:PRIVATE_ARTWORK_BUCKET,path,mime,sha256,size:bytes.length};
}

export async function signOwnerArtworkUrl(db,authorizedOrderArtworkPath){
  // The caller MUST obtain this path from an order after verifying owner access.
  // Never pass an arbitrary path supplied directly by a browser.
  if(!validObjectPath(authorizedOrderArtworkPath))throw Error("Archivo inválido");
  const {data,error}=await db.storage.from(PRIVATE_ARTWORK_BUCKET).createSignedUrl(authorizedOrderArtworkPath,60);
  if(error||!data?.signedUrl)throw Error("No se pudo abrir la imagen privada");
  return data.signedUrl;
}
