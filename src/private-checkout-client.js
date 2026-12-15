// Browser-side private checkout transport. No Supabase secret or public storage fallback.
export const PRIVATE_CHECKOUT_UI=import.meta.env?.VITE_PRIVATE_CHECKOUT_ENABLED==="true";
const slots=["designImage","previewImageFront","previewImageBack","previewImageSleeveLeft","previewImageSleeveRight"];
let verified=null;
export function rememberCheckoutProof(email,proof){
  const exp=typeof proof==="string"&&/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(proof)?Number(proof.split(".")[0]):0;
  if(exp<=Date.now()){verified=null;return false;}
  verified={email:email.trim().toLowerCase(),proof,exp};
  return true;
}
export function getCheckoutProof(email){
  return verified?.email===String(email||"").trim().toLowerCase()&&verified.exp>Date.now()?verified.proof:null;
}
export function clearCheckoutProof(){verified=null;}
const PENDING_KEY="kulto:private-checkout-pending-v1";
function browserSession(){return typeof window==="undefined"?null:window.sessionStorage;}
export function readPendingPrivateCheckout(storage=browserSession()){
  if(!storage)return null;
  const raw=storage.getItem(PENDING_KEY);
  if(!raw)return null;
  const parsed=JSON.parse(raw);
  if(!parsed||typeof parsed.payload?.checkoutProof!=="string"||typeof parsed.payload?.customerEmail!=="string"||!Array.isArray(parsed.payload?.items))throw Error("Hay una compra pendiente que requiere revisión.");
  return parsed;
}
export function clearPendingPrivateCheckout(storage=browserSession()){
  storage?.removeItem(PENDING_KEY);
}
function persistPendingPrivateCheckout(payload,storage){
  if(!storage)return;
  storage.setItem(PENDING_KEY,JSON.stringify({payload,createdAt:Date.now()}));
}
function validateReceipt(receipt){
  if(typeof receipt.id!=="string"||!/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/.test(receipt.id)||!Number.isFinite(receipt.total)||receipt.total<0||!Object.hasOwn(receipt,"payment"))throw Error("No se pudo verificar la confirmación. No realices ningún pago todavía.");
  return receipt;
}
export async function recoverPendingPrivateCheckout(pending,email,freshProof,fetcher=fetch){
  const payload=pending?.payload;
  if(!payload||!freshProof||payload.customerEmail.trim().toLowerCase()!==email.trim().toLowerCase())throw Error("Hay una compra pendiente. Verifica el correo original.");
  // A read-only recovery can never create an order. If no committed receipt
  // is found, replay the identical payload only while its original proof lives.
  try{
    return validateReceipt(await post("/api/private-order-recovery",{customerEmail:email,checkoutProof:freshProof,originalProof:payload.checkoutProof},fetcher));
  }catch(e){
    if(e.httpStatus!==409||Number(payload.checkoutProof.split(".")[0])<=Date.now())throw e;
    return validateReceipt(await post("/api/private-order",payload,fetcher));
  }
}

async function post(path,body,fetcher){
  const r=await fetcher(path,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||data.ok!==true){const error=Error(data.error||"No se pudo completar la compra privada.");error.httpStatus=r.status;throw error;}
  return data;
}
export function createPrivateCheckoutAttempt(order,proof,storage=browserSession()){
  if(!proof||!Array.isArray(order.items)||!order.items.length)throw Error("Verifica tu correo antes de comprar.");
  // Freeze the exact logical request and image sources, not the mutable cart.
  const snapshot=JSON.parse(JSON.stringify(order));
  const uploads=new Map();
  let payload=null,submitted=false;
  const fingerprint=JSON.stringify({items:snapshot.items,customerEmail:snapshot.customerEmail,customerName:snapshot.customerName,customerPhone:snapshot.customerPhone,comment:snapshot.comment,deliveryMethod:snapshot.deliveryMethod,address:snapshot.address,total:snapshot.total,promoCode:snapshot.promoCode,discountAmount:snapshot.discountAmount,customerAccountEmail:snapshot.customerAccountEmail});
  return {
    fingerprint,proof,
    get submitted(){return submitted;},
    async confirm(fetcher=fetch){
      if(!payload){
        const items=[];
        for(const item of snapshot.items){
          const artwork={};
          for(const slot of slots){
            const image=item[slot];
            if(image==null||image==="")continue;
            if(typeof image!=="string"||!/^data:image\/(png|jpeg|webp);base64,/.test(image))throw Error("Una imagen personalizada no se puede guardar de forma privada. Vuelve a seleccionarla.");
            if(!uploads.has(image)){
              const data=await post("/api/private-artwork-upload",{customerEmail:snapshot.customerEmail,checkoutProof:proof,dataUrl:image},fetcher);
              if(!data.reference||data.reference.bucket!=="kulto-private-artwork")throw Error("No se pudo verificar el archivo guardado.");
              uploads.set(image,data.reference);
            }
            artwork[slot]=uploads.get(image);
          }
          if(typeof item.designName==="string"&&item.designName.startsWith("Personalizado")&&typeof item.previewImage==="string"&&item.previewImage.startsWith("data:")&&!slots.some(slot=>item[slot]===item.previewImage))throw Error("Hay una vista previa sin archivo asociado. Revisa la personalización.");
          items.push({productId:item.productId,size:item.size??null,colorName:item.colorName,qty:item.qty,unitPrice:item.unitPrice,designName:item.designName??null,...(Object.keys(artwork).length?{privateArtwork:artwork}:{})});
        }
        payload={items,customerName:snapshot.customerName,customerPhone:snapshot.customerPhone,customerEmail:snapshot.customerEmail,comment:snapshot.comment,deliveryMethod:snapshot.deliveryMethod,address:snapshot.address,total:snapshot.total,discountAmount:snapshot.discountAmount||0,promoCode:snapshot.promoCode||null,customerAccountEmail:snapshot.customerAccountEmail||null,checkoutProof:proof};
      }
      // Persist only the bounded request with private references, never raw image bytes.
      // If storage is blocked, do not initiate a request whose outcome cannot be recovered.
      persistPendingPrivateCheckout(payload,storage);
      submitted=true;
      return validateReceipt(await post("/api/private-order",payload,fetcher));
    }
  };
}
