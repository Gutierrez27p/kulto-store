// Server-only order construction. Never pass the request directly to storage.
// This first release candidate supports ordinary guest checkout without coupon,
// account rewards, customer artwork or payment instructions. Unsupported flows
// fail closed rather than silently dropping a benefit or changing an order.
import crypto from "node:crypto";
import {buildServerCheckoutQuote} from "./server-checkout-quote.js";

const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");
function field(value,max,required=false){
  if(value==null && !required)return "";
  if(typeof value!=="string")throw Error("Datos del pedido inválidos");
  const s=value.trim();
  if(s.length>max || (required&&!s) || /[\u0000-\u001f\u007f]/.test(s))throw Error("Datos del pedido inválidos");
  return s;
}
export function preparePrivateGuestOrder(request,products,settings,now=Date.now()){
  if(!request||typeof request!=="object"||Array.isArray(request))throw Error("Pedido inválido");
  if(request.promoCode||request.customerAccountEmail||Number(request.discountAmount||0)!==0||settings.checkoutDepositEnabled!==false)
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
    address={street:field(input.street,150,true),number:field(input.number,20,true),apartment:field(input.apartment,50),postalCode:field(input.postalCode,20,true),city:field(input.city,100,true),state:field(input.state,100,true),country:field(input.country,100,true),reference:field(input.reference,200)};
  }
  if(!Array.isArray(request.items)||request.items.some(i=>i?.designImage||i?.previewImageFront||i?.previewImageBack||i?.previewImageSleeveLeft||i?.previewImageSleeveRight))
    throw Error("Imágenes personalizadas requieren validación específica");
  const q=buildServerCheckoutQuote({items:request.items,deliveryMethod,region:address?.state},products,settings);
  const byId=new Map(products.map(p=>[p.id,p]));
  const items=q.lines.map(line=>{
    const p=byId.get(line.productId);
    return {...line,sku:p.sku||p.id,category:p.category||"",subcategory:p.subcategory||"",colorHex:(p.colors||[]).find(c=>c.name===line.colorName)?.hex||"#999"};
  });
  const expected=request.total;
  if(typeof expected!=="number"||!Number.isFinite(expected)||Math.round(expected*100)!==q.totalCents)throw Error("El importe del pedido ha cambiado");
  const core={items,customerName,customerPhone,customerEmail,comment,deliveryMethod,address,subtotal:q.subtotalCents/100,shippingCost:q.shippingCents/100,total:q.totalCents/100,discountAmount:0,seasonalDiscount:q.seasonalCents/100,promoCode:null,promoDiscount:0,customerAccountEmail:null,status:"pendiente",trackingNumber:"",archived:false,payment:null,paymentStatus:"no_aplica"};
  const date=new Date(now).toISOString();
  const id="KULTO-"+date.slice(2,10).replace(/-/g,"")+"-"+crypto.randomBytes(2).toString("hex").toUpperCase();
  return {order:{id,date,...core},requestHash:sha256(JSON.stringify(core))};
}
export function checkoutProofHash(proof){
  return sha256(proof);
}
