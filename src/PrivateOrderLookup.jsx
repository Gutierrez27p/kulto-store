import React,{useEffect,useRef,useState} from "react";
const labels={pendiente:"Pendiente",completado:"Completado",cancelado:"Cancelado"};
const steps=["realizado","procesando","terminado","entregado"];
const stepLabels=["Pedido realizado","Procesando","Terminado","Entregado"];
async function post(path,payload){
 const r=await fetch(path,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const data=await r.json().catch(()=>({}));
 if(!r.ok||data.ok!==true)throw Error(data.error||"No se pudo completar la consulta.");
 return data;
}
export default function PrivateOrderLookup({initialOrderId=""}){
 const [id,setId]=useState(initialOrderId);
 const [email,setEmail]=useState("");
 const [token,setToken]=useState(null);
 const [code,setCode]=useState("");
 const [result,setResult]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const lock=useRef(false);
 useEffect(()=>{setId(initialOrderId);setToken(null);setResult(null);setCode("");setError("");},[initialOrderId]);
 const reset=()=>{setToken(null);setCode("");setResult(null);setError("");};
 const send=async()=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setError("");setResult(null);setToken(null);setCode("");
  try{
   if(!/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/.test(id.trim().toUpperCase())||!/^\S+@\S+\.\S+$/.test(email.trim()))throw Error("Introduce tu número de pedido y correo.");
   const data=await post("/api/verify-email",{action:"send",email:email.trim(),storeName:"KULTO STORE"});
   if(typeof data.token!=="string")throw Error("No se pudo iniciar la verificación.");
   setToken(data.token);
  }catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
 };
 const verify=async()=>{
  if(lock.current||!token)return;
  lock.current=true;setBusy(true);setError("");setResult(null);
  try{
   const proof=await post("/api/verify-email",{action:"check",email:email.trim(),token,code:code.trim()});
   if(typeof proof.checkoutProof!=="string")throw Error("Verificación no disponible.");
   const data=await post("/api/private-order-lookup",{orderId:id.trim().toUpperCase(),email:email.trim(),checkoutProof:proof.checkoutProof});
   setResult(data.order);setToken(null);setCode("");
  }catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
 };
 const inputStyle={background:"var(--ink-2)",color:"var(--bone)",border:"1px solid var(--line)"};
 return <div className="max-w-lg mx-auto px-4 md:px-6 py-14">
  <h1 className="text-3xl font-bold mb-3">Seguir mi pedido</h1>
  <p className="text-sm mb-5" style={{color:"var(--slate)"}}>Introduce tu número de pedido y el correo que utilizaste al comprar. Te enviaremos un código para proteger tus datos.</p>
  <form className="flex flex-col gap-3" onSubmit={e=>{e.preventDefault();void(token?verify():send());}}>
   <label className="text-sm">Número de pedido<input value={id} disabled={busy} onChange={e=>{setId(e.target.value);reset();}} required maxLength={24} className="block w-full rounded-xl p-3 mt-1" style={inputStyle} placeholder="KULTO-261215-AB12"/></label>
   <label className="text-sm">Correo de compra<input value={email} disabled={busy} type="email" required maxLength={200} onChange={e=>{setEmail(e.target.value);reset();}} className="block w-full rounded-xl p-3 mt-1" style={inputStyle}/></label>
   {token&&<label className="text-sm">Código recibido por correo<input value={code} disabled={busy} required inputMode="numeric" autoComplete="one-time-code" maxLength={6} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} className="block w-full rounded-xl p-3 mt-1" style={inputStyle}/></label>}
   <button disabled={busy||(!!token&&code.length!==6)} className="kulto-btn rounded-full py-3 font-semibold" style={{background:"var(--signal)",color:"var(--bone)"}}>{busy?"Comprobando…":token?"Consultar pedido":"Enviar código"}</button>
   {token&&<button type="button" disabled={busy} onClick={send} className="text-sm underline">Reenviar código</button>}
  </form>
  {error&&<p role="alert" className="text-sm mt-4" style={{color:"var(--signal)"}}>{error}</p>}
  {result&&<div className="rounded-2xl p-5 mt-5 flex flex-col gap-3" style={inputStyle}>
   <p className="font-bold">{result.id} · {labels[result.status]||"Pendiente"}</p>
   <p className="text-sm">{result.itemCount} artículo(s){typeof result.total==="number"?" · "+new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(result.total):""}</p>
   <p className="text-sm">{result.deliveryMethod==="envio"?"Envío a domicilio":"Recogida en persona"}</p>
   {result.status!=="cancelado"&&result.localTracking&&<ol className="flex flex-col gap-1">{steps.map((s,i)=><li key={s} className="text-sm" style={{color:i<=steps.indexOf(result.localStatus)?"var(--sun)":"var(--slate)"}}>{stepLabels[i]}</li>)}</ol>}
   {result.status!=="cancelado"&&!result.localTracking&&<p className="text-sm">{result.trackingNumber?.startsWith("https://")?<a href={result.trackingNumber} target="_blank" rel="noopener noreferrer" className="underline">Ver seguimiento del envío</a>:result.trackingNumber||"Seguimiento aún no disponible."}</p>}
  </div>}
 </div>;
}
