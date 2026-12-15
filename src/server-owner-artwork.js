// Server-only owner verification and order-scoped artwork lookup.
import {signOwnerArtworkUrl,assertArtworkBelongsToProof,PRIVATE_ARTWORK_BUCKET} from "./server-private-artwork.js";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const ARTWORK_SLOTS=Object.freeze(["designImage","previewImageFront","previewImageBack","previewImageSleeveLeft","previewImageSleeveRight"]);
export async function verifyArtworkOwner(db,authorization,ownerId){
  if(typeof ownerId!=="string"||!uuid.test(ownerId)||typeof authorization!=="string"||authorization.length>8192)return false;
  const match=/^Bearer ([A-Za-z0-9_.-]+)$/i.exec(authorization);
  if(!match)return false;
  const {data,error}=await db.auth.getUser(match[1]);
  const user=data?.user;
  return !error&&user?.id===ownerId&&!!user.email_confirmed_at&&user.is_anonymous!==true;
}
export function validArtworkSelection(orderId,itemIndex,slot){
  return typeof orderId==="string"&&/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/.test(orderId)&&Number.isSafeInteger(itemIndex)&&itemIndex>=0&&itemIndex<100&&ARTWORK_SLOTS.includes(slot);
}
export async function getOrderArtworkLink(db,orderId,itemIndex,slot){
  if(!validArtworkSelection(orderId,itemIndex,slot))throw Error("Selección inválida");
  // The manifest is written by the checkout server and is inaccessible to browser roles.
  // Never trust a path from a request or a legacy browser-writable order.
  const {data,error}=await db.from("kulto_kv").select("value").eq("key","kulto:private:order-artwork:"+orderId).maybeSingle();
  if(error)throw Error("No se pudo consultar el archivo");
  if(!data)return null;
  const manifest=JSON.parse(data.value);
  if(manifest.orderId!==orderId||!Array.isArray(manifest.items))throw Error("Registro inválido");
  const ref=manifest.items[itemIndex]?.[slot];
  if(!ref)return null;
  if(ref.bucket!==PRIVATE_ARTWORK_BUCKET)throw Error("Registro inválido");
  const path=assertArtworkBelongsToProof(ref.path,manifest.proofHash);
  return signOwnerArtworkUrl(db,path);
}
