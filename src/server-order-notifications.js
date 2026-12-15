// Server-only notification delivery. Reads exclusively from the immutable
// transaction snapshot; never accepts recipients, subject or HTML from clients.
const idPattern=/^KULTO-[0-9]{6}-[A-Z0-9]{4}$/;
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_AGE_MS=23*60*60*1000;
const validEmail=v=>typeof v==="string"&&v.length<=254&&emailPattern.test(v)&&!/[\u0000-\u001f\u007f]/.test(v);
async function readRecord(db,key){
 const {data,error}=await db.from("kulto_kv").select("value").eq("key",key).maybeSingle();
 if(error)throw Error("Notification record unavailable");
 return data?JSON.parse(data.value):null;
}
export async function deliverOrderNotifications(db,orderId,config,fetcher=fetch,now=Date.now()){
 if(!idPattern.test(orderId)||!config?.apiKey||!config.from||!validEmail(config.ownerEmail))return {owner:"pending",customer:"pending"};
 const prefix="kulto:private:order-notification:"+orderId;
 const job=await readRecord(db,prefix);
 if(!job||job.orderId!==orderId||!validEmail(job.customerEmail)||typeof job.total!=="number"||!Number.isFinite(job.total)||job.total<0)throw Error("Invalid notification snapshot");
 const age=now-Date.parse(job.createdAt);
 const total=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(job.total);
 const messages=[
  ["owner",config.ownerEmail,"Nuevo pedido "+orderId,"Se ha registrado el pedido "+orderId+" por "+total+". Consulta el panel de administración de KULTO STORE para gestionar el pedido."],
  ["customer",job.customerEmail,"Confirmación de pedido "+orderId,"Hemos recibido tu pedido "+orderId+" por "+total+". Conserva este número para consultar tu compra. Gracias por comprar en KULTO STORE."]
 ];
 const status={};
 for(const [role,to,subject,text] of messages){
  const key=prefix+":"+role;
  try{
   const sent=await readRecord(db,key);
   if(sent?.providerId){status[role]="sent";continue;}
   // Resend retains idempotency keys for 24 hours. Do not retry
   // uncertain deliveries beyond our conservative 23-hour cutoff.
   if(!Number.isFinite(age)||age<0||age>=MAX_AGE_MS){status[role]="review";continue;}
   const response=await fetcher("https://api.resend.com/emails",{
    method:"POST",signal:AbortSignal.timeout(6000),
    headers:{Authorization:"Bearer "+config.apiKey,"Content-Type":"application/json","Idempotency-Key":"kulto-order-v1/"+orderId+"/"+role},
    body:JSON.stringify({from:config.from,to,subject,text})
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok||typeof result.id!=="string"||!result.id){status[role]="pending";continue;}
   const {error}=await db.from("kulto_kv").upsert({key,value:JSON.stringify({providerId:result.id,sentAt:new Date(now).toISOString()}),updated_at:new Date(now).toISOString()},{onConflict:"key"});
   status[role]=error?"pending":"sent";
  }catch{status[role]="pending";}
 }
 return status;
}
