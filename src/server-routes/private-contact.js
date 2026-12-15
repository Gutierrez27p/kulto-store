import {createClient} from "@supabase/supabase-js";
import {verifyCheckoutProof} from "../../api/verify-email.js";
import {checkoutProofHash,checkoutRequestHash} from "../server-private-order.js";
const subjects=new Set(["Consulta general","Estado de mi pedido","Cambios y devoluciones","Talles y medidas","Otro"]);
export function validateContact(body){
 if(!body||typeof body!=="object"||Array.isArray(body))throw Error("Mensaje inválido.");
 const field=(k,max)=>{const s=typeof body[k]==="string"?body[k].trim():"";if(!s||s.length>max||s.includes("\u0000"))throw Error("Datos de contacto inválidos.");return s;};
 const name=field("name",120),email=field("email",200).toLowerCase(),subject=field("subject",80),message=field("message",3000);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!subjects.has(subject))throw Error("Datos de contacto inválidos.");
 return {name,email,subject,message};
}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!url||!key){res.status(503).json({error:"Servicio privado no habilitado"});return;}
 let ticket;
 try{ticket=validateContact(req.body);}catch(e){res.status(400).json({error:e.message});return;}
 if(!verifyCheckoutProof(ticket.email,req.body.checkoutProof)){res.status(401).json({error:"Confirma tu correo."});return;}
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await db.rpc("kulto_create_verified_contact",{p_proof_hash:checkoutProofHash(req.body.checkoutProof),p_request_hash:checkoutRequestHash(ticket),p_ticket:ticket});
  if(error||typeof data?.id!=="string"||!/^ctc-[a-f0-9]{32}$/.test(data.id)){res.status(409).json({error:"No se pudo confirmar el mensaje. Conserva tus datos y vuelve a intentar."});return;}
  // Fixed recipient and fixed notification text. No customer-controlled HTML.
  // Provider idempotency protects retries during the proof's short lifetime.
  try{
   const to=process.env.KULTO_ORDER_NOTIFICATION_EMAIL,apiKey=process.env.RESEND_API_KEY;
   if(to&&apiKey&&Date.now()-Date.parse(data.createdAt)<23*3600000)await fetch("https://api.resend.com/emails",{method:"POST",signal:AbortSignal.timeout(6000),
    headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"kulto-contact/"+data.id},
    body:JSON.stringify({from:process.env.RESEND_FROM_EMAIL||"Kulto <onboarding@resend.dev>",to,subject:"Nuevo mensaje de contacto KULTO STORE",text:"Hay un nuevo mensaje en el panel de administración. Referencia: "+data.id})});
  }catch{/* Saved ticket remains available in admin. */}
  res.status(200).json({ok:true,id:data.id});
 }catch{res.status(503).json({error:"No se pudo confirmar el mensaje."});}
}
