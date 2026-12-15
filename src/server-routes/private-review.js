import {createClient} from "@supabase/supabase-js";
import {verifyCheckoutProof} from "../../api/verify-email.js";
import {validLookup} from "../server-order-lookup.js";
import {verifyArtworkOwner} from "../server-owner-artwork.js";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!url||!key){res.status(503).json({error:"Servicio privado no habilitado"});return;}
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const body=req.body||{};
  if(body.action==="submit"){
   if(!validLookup(body.orderId,body.email)||!verifyCheckoutProof(body.email,body.checkoutProof)){res.status(401).json({error:"Verifica el correo de compra."});return;}
   if(typeof body.name!=="string"||!body.name.trim()||body.name.length>80||typeof body.text!=="string"||!body.text.trim()||body.text.length>2000||!Number.isInteger(body.rating)||body.rating<1||body.rating>5){res.status(400).json({error:"Reseña inválida."});return;}
   const {data,error}=await db.rpc("kulto_submit_verified_review",{p_id:body.orderId,p_email:body.email.trim().toLowerCase(),p_name:body.name.trim(),p_rating:body.rating,p_text:body.text.trim()});
   if(error||typeof data?.alreadySubmitted!=="boolean"){res.status(409).json({error:"No se pudo registrar la reseña. Comprueba que tu pedido está completado."});return;}
   res.status(200).json({ok:true,alreadySubmitted:data.alreadySubmitted});return;
  }
  if(!await verifyArtworkOwner(db,req.headers?.authorization,process.env.KULTO_OWNER_USER_ID)){res.status(403).json({error:"Acceso no autorizado."});return;}
  if(!["approve","delete","reorder"].includes(body.action)||typeof body.reviewId!=="string"||!/^rev[-_][A-Za-z0-9_-]{1,100}$/.test(body.reviewId)){res.status(400).json({error:"Acción inválida."});return;}
  const {data,error}=await db.rpc("kulto_admin_review_action",{p_id:body.reviewId,p_action:body.action,p_direction:body.action==="reorder"?body.direction:null});
  if(error||data!==true){res.status(409).json({error:"No se pudo guardar el cambio."});return;}
  res.status(200).json({ok:true});
 }catch{res.status(503).json({error:"Servicio de reseñas no disponible."});}
}
