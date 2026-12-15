// Disabled until order privacy policies and OTP throttling are deployed.
import {createClient} from "@supabase/supabase-js";
import {verifyCheckoutProof} from "../../api/verify-email.js";
import {validLookup,lookupVerifiedOrder} from "../server-order-lookup.js";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!url||!key){
  res.status(503).json({error:"Consulta privada no disponible"});return;
 }
 const {orderId,email,checkoutProof}=req.body||{};
 if(!validLookup(orderId,email)||!verifyCheckoutProof(email,checkoutProof)){
  res.status(401).json({error:"Verifica tu correo y revisa el número de pedido."});return;
 }
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const order=await lookupVerifiedOrder(db,orderId,email);
  if(!order){res.status(404).json({error:"No se encontró un pedido asociado al correo verificado."});return;}
  res.status(200).json({ok:true,order});
 }catch{res.status(503).json({error:"No se pudo consultar el pedido."});}
}
