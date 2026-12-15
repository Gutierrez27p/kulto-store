// Minimal customer-facing status. Only a verified email and an immutable
// server-created notification record can authorize a lookup.
const norm=v=>typeof v==="string"?v.trim().toLowerCase():"";
const orderIdPattern=/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/;
export function validLookup(orderId,email){
 return typeof orderId==="string"&&orderIdPattern.test(orderId)&&typeof email==="string"&&email.length<=200&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm(email));
}
async function read(db,key){
 const {data,error}=await db.from("kulto_kv").select("value").eq("key",key).maybeSingle();
 if(error)throw Error("Order lookup unavailable");
 return data?JSON.parse(data.value):null;
}
export async function lookupVerifiedOrder(db,orderId,verifiedEmail){
 if(!validLookup(orderId,verifiedEmail))return null;
 const trusted=await read(db,"kulto:private:order-notification:"+orderId);
 if(!trusted||trusted.orderId!==orderId||norm(trusted.customerEmail)!==norm(verifiedEmail))return null;
 const order=await read(db,"kulto:order:"+orderId);
 if(!order||order.id!==orderId||norm(order.customerEmail)!==norm(verifiedEmail))return null;
 // Do not project personal information or customer-provided links.
 const status=["pendiente","completado","cancelado"].includes(order.status)?order.status:"pendiente";
 const localStatus=["realizado","procesando","terminado","entregado"].includes(order.localStatus)?order.localStatus:"realizado";
 const deliveryMethod=order.deliveryMethod==="envio"?"envio":"recogida";
 const localTracking=typeof order.localTracking==="boolean"?order.localTracking:deliveryMethod==="recogida"||(order.payment?.immediate===false);
 const raw=typeof order.trackingNumber==="string"?order.trackingNumber.trim().slice(0,250):"";
 // Only ordinary tracking codes or HTTPS links; do not render arbitrary schemes.
 let trackingNumber="";
 if(/^[A-Za-z0-9 -]{1,100}$/.test(raw))trackingNumber=raw;
 else if(raw.startsWith("https://")){
  try{const u=new URL(raw);if(!u.username&&!u.password)trackingNumber=u.href;}catch{}
 }
 return {id:orderId,status,localStatus,localTracking,deliveryMethod,trackingNumber,
  total:typeof trusted.total==="number"&&Number.isFinite(trusted.total)&&trusted.total>=0?trusted.total:null,
  date:typeof trusted.createdAt==="string"&&Number.isFinite(Date.parse(trusted.createdAt))?trusted.createdAt:null,
  itemCount:Array.isArray(order.items)?order.items.length:0};
}
