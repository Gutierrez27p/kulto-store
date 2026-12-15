// Server-only order construction. Never pass the request directly to storage.
// This first release candidate supports guest checkout with unrestricted public coupons, but without
// account rewards or customer artwork. Payment instructions are derived from
// trusted settings only. Unsupported flows
// fail closed rather than silently dropping a benefit or changing an order.
import crypto from "node:crypto";
import {buildServerCheckoutQuote} from "./server-checkout-quote.js";
import {evaluateGuestCoupon} from "./server-guest-coupon.js";

const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");
function field(value,max,required=false){
  if(value==null && !required)return "";
  if(typeof value!=="string")throw Error("Datos del pedido inválidos");
  const s=value.trim();
  if(s.length>max || (required&&!s) || /[\u0000-\u001f\u007f]/.test(s))throw Error("Datos del pedido inválidos");
  return s;
}
const DEFAULT_LOCAL_AREAS=["Barcelona","Sants","L'Hospitalet","Barberà del Vallès","Montgat","Badalona"];
const normalizePlace=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
export function buildTrustedPayment(totalCents,deliveryMethod,address,settings){
  if(settings.checkoutDepositEnabled===false)return null;
  if(settings.checkoutDepositEnabled!==true)throw Error("Configuración de seña no disponible");
  const percent=Number(settings.checkoutDepositPercent);
  if(!Number.isFinite(percent)||percent<0||percent>100)throw Error("Configuración de seña inválida");
  if(!percent)return null;
  const amountCents=Math.round(totalCents*percent/100);
  if(!Number.isSafeInteger(amountCents)||amountCents<0||amountCents>totalCents)throw Error("Importe de seña inválido");
  const city=normalizePlace(address?.city);
  const areas=(Array.isArray(settings.localDeliveryAreas)&&settings.localDeliveryAreas.length?settings.localDeliveryAreas:DEFAULT_LOCAL_AREAS).map(normalizePlace).filter(a=>a.length>=3);
  const local=deliveryMethod!=="envio"||(city.length>=3&&areas.some(a=>city.includes(a)||(city.length>=5&&a.includes(city))));
  return {percent,amount:amountCents/100,balance:(totalCents-amountCents)/100,immediate:!local,bizum:field(settings.payBizum,80),iban:field(settings.payIban,80),holder:field(settings.payHolder,120),note:field(settings.payNote,500)};
}
export function preparePrivateGuestOrder(request,products,settings,now=Date.now(),verifiedArtwork=null){
  if(!request||typeof request!=="object"||Array.isArray(request))throw Error("Pedido inválido");
  if(request.customerAccountEmail||Number(request.discountAmount||0)!==0)
    throw Error("Esta modalidad todavía requiere validación específica");
  const customerEmail=field(request.customerEmail,200,true).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail))throw Error("Correo inválido");
  const customerName=field(request.customerName,120,true);
  const customerPhone=field(request.customerPhone,40,true);
  const comment=field(request.comment,1000);
  const deliveryMethod=request.deliveryMethod;
  let address=null;
  if(deliveryMethod==="envio"){
    const input=request.address;
    if(!input||typeof input!=="object")throw Error("Dirección inválida");
    address={street:field(input.street,150,true),number:field(input.number,20),apartment:field(input.apartment,50),postalCode:field(input.postalCode,20,true),city:field(input.city,100,true),state:field(input.state,100,true),country:field(input.country,100,true),reference:field(input.reference,200)};
  }
  if(!Array.isArray(request.items)||request.items.some(i=>(i?.privateArtwork!=null&&verifiedArtwork===null)||i?.designImage||i?.previewImageFront||i?.previewImageBack||i?.previewImageSleeveLeft||i?.previewImageSleeveRight))
    throw Error("Imágenes personalizadas requieren validación específica");
  const q=buildServerCheckoutQuote({items:request.items,deliveryMethod,region:address?.state},products,settings,verifiedArtwork);
  const byId=new Map(products.map(p=>[p.id,p]));
  const items=q.lines.map(line=>{
    const p=byId.get(line.productId);
    return {...line,sku:p.sku||p.id,category:p.category||"",subcategory:p.subcategory||"",colorHex:(p.colors||[]).find(c=>c.name===line.colorName)?.hex||"#999"};
  });
  const coupon=evaluateGuestCoupon(request.promoCode,settings,q.discountableCents,now);
  const shippingCents=coupon.freeShipping?0:q.shippingCents;
  const totalCents=q.subtotalCents-q.seasonalCents-coupon.discountCents+shippingCents;
  if(!Number.isSafeInteger(totalCents)||totalCents<0)throw Error("Importe inválido");
  const expected=request.total;
  if(typeof expected!=="number"||!Number.isFinite(expected)||Math.round(expected*100)!==totalCents)throw Error("El importe del pedido ha cambiado");
  const payment=buildTrustedPayment(totalCents,deliveryMethod,address,settings);
  const core={items,customerName,customerPhone,customerEmail,comment,deliveryMethod,address,subtotal:q.subtotalCents/100,shippingCost:shippingCents/100,total:totalCents/100,discountAmount:0,seasonalDiscount:q.seasonalCents/100,promoCode:coupon.code,promoLabel:coupon.label,promoDiscount:coupon.discountCents/100,promoFreeShipping:coupon.freeShipping,promoGift:coupon.gift,customerAccountEmail:null,status:"pendiente",trackingNumber:"",archived:false,payment,paymentStatus:payment?"pendiente":"no_aplica"};
  const date=new Date(now).toISOString();
  const id="KULTO-"+date.slice(2,10).replace(/-/g,"")+"-"+crypto.randomBytes(2).toString("hex").toUpperCase();
  return {order:{id,date,...core},requestHash:sha256(JSON.stringify(core))};
}
export function checkoutProofHash(proof){
  return sha256(proof);
}

// Fingerprint the submitted JSON, not the current catalog or generated order ID.
// A retry must send the same payload (property order is irrelevant).
export function checkoutRequestHash(request){
  function canonical(value){
    if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
    if(value!==null&&typeof value==="object")return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
    return JSON.stringify(value);
  }
  const {checkoutProof,...payload}=request;
  return sha256(canonical(payload));
}
export function readCheckoutReceipt(record,requestHash){
  if(!record||record.requestHash!==requestHash||typeof record.orderId!=="string"||!/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/.test(record.orderId)||typeof record.total!=="number"||!Number.isFinite(record.total)||record.total<0)throw Error("El intento no coincide con el pedido confirmado");
  return {ok:true,id:record.orderId,total:record.total,...(Object.hasOwn(record,"payment")?{payment:record.payment}:{})};
}
