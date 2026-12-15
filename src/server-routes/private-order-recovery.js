import {createClient} from "@supabase/supabase-js";
import {verifyCheckoutProof} from "../../api/verify-email.js";
import {recoverCommittedOrder} from "../server-order-recovery.js";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!url||!key){res.status(503).json({error:"Recuperación no disponible"});return;}
 const {customerEmail,checkoutProof,originalProof}=req.body||{};
 if(typeof customerEmail!=="string"||customerEmail.length>200||!verifyCheckoutProof(customerEmail,checkoutProof)){res.status(401).json({error:"Verifica tu correo de compra."});return;}
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const receipt=await recoverCommittedOrder(db,originalProof,customerEmail);
  if(!receipt){res.status(409).json({error:"No se ha podido confirmar la compra anterior. No hagas otro pedido ni pagues; contacta con KULTO."});return;}
  res.status(200).json(receipt);
 }catch{res.status(503).json({error:"No se pudo verificar el pedido. Conserva tu carrito."});}
}
