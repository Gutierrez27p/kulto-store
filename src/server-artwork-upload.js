// Server-only upload orchestration. The caller must verify the checkout proof
// against the email before calling. A quota denial never reaches Storage.
import {createHmac} from "node:crypto";
import {normalizePrivateArtwork} from "./server-artwork-decoder.js";
import {uploadPrivateArtwork} from "./server-private-artwork.js";

export function artworkEmailHash(email,secret){
  if(typeof secret!=="string"||!secret||typeof email!=="string"||email.length>200)throw Error("Verificación no disponible");
  return createHmac("sha256",secret).update("kulto-artwork-quota-v1:"+email.trim().toLowerCase()).digest("hex");
}
export async function processArtworkUpload(db,{proofHash,emailHash,dataUrl},normalize=normalizePrivateArtwork){
  if(!/^[a-f0-9]{64}$/.test(proofHash)||! /^[a-f0-9]{64}$/.test(emailHash))throw Error("Verificación no válida");
  const gate=await db.rpc("kulto_claim_artwork_processing",{p_proof_hash:proofHash,p_email_hash:emailHash});
  if(gate.error)throw Error("No se pudo verificar el límite de procesamiento");
  if(gate.data!==true)return {limited:true};
  const processed=await normalize(dataUrl);
  const bytes=Math.max(processed.inputBytes,processed.outputBytes);
  if(!Number.isSafeInteger(bytes)||bytes<1||bytes>3145728)throw Error("Imagen inválida");
  const {data,error}=await db.rpc("kulto_claim_artwork_upload",{p_proof_hash:proofHash,p_email_hash:emailHash,p_bytes:bytes});
  if(error)throw Error("No se pudo verificar el límite de subida");
  if(data!==true)return {limited:true};
  const reference=await uploadPrivateArtwork(db,proofHash,processed.dataUrl);
  return {reference};
}
