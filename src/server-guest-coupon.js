// Only guest coupons with no account or shared usage limit are enabled here.
// Usage-limited and loyalty coupons require transactional accounting.
const normalize=v=>typeof v==="string"?v.trim().toUpperCase().replace(/\s+/g,""):"";
const cents=v=>{if(typeof v!=="number"&&(typeof v!=="string"||!v.trim()))throw Error("Promoción inválida");const n=Number(v);if(!Number.isFinite(n)||n<0||!Number.isSafeInteger(Math.round(n*100)))throw Error("Promoción inválida");return Math.round(n*100);};
function madridDate(now){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(now));return ["year","month","day"].map(type=>parts.find(p=>p.type===type).value).join("-");}
export function evaluateGuestCoupon(raw,settings,eligibleCents,now=Date.now()){
 if(raw==null||raw==="")return {code:null,label:"",discountCents:0,freeShipping:false,gift:""};
 if(typeof raw!=="string"||raw.length>80||!Number.isSafeInteger(eligibleCents)||eligibleCents<=0)throw Error("Código no aplicable");
 const code=normalize(raw);
 if(!code)throw Error("Código inválido");
 const matches=(Array.isArray(settings.promoCodes)?settings.promoCodes:[]).filter(p=>p&&normalize(p.code)===code);
 const p=matches[0];
 if(matches.length!==1||p.active===false)throw Error("Código no disponible");
 const today=madridDate(now);
 for(const d of [p.startsAt,p.endsAt])if(d!=null&&d!==""&&(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))throw Error("Fecha de promoción inválida");
 if((p.startsAt&&today<p.startsAt)||(p.endsAt&&today>p.endsAt))throw Error("Código fuera de vigencia");
 if(p.perCustomerOnce||Number(p.maxUses||0)!==0)throw Error("Código requiere validación específica");
 if(eligibleCents<cents(p.minSubtotal??0))throw Error("Compra mínima no alcanzada");
 let discountCents=0,freeShipping=false,gift="";
 if(p.type==="percent"){const v=cents(p.value);if(v>10000)throw Error("Porcentaje inválido");discountCents=Math.round(eligibleCents*v/10000);}
 else if(p.type==="fixed")discountCents=Math.min(eligibleCents,cents(p.value));
 else if(p.type==="freeShipping")freeShipping=true;
 else if(p.type==="gift")gift=String(p.giftText||p.label||"Premio sorpresa").slice(0,200);
 else throw Error("Promoción inválida");
 return {code,label:String(p.label||"").slice(0,200),discountCents,freeShipping,gift};
}
