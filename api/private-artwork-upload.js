// Deliberately disabled until the full private checkout rollout is ready.
import {createClient} from "@supabase/supabase-js";
import {verifyCheckoutProof} from "./verify-email.js";
import {checkoutProofHash} from "../src/server-private-order.js";
import {artworkEmailHash,processArtworkUpload} from "../src/server-artwork-upload.js";
export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store, max-age=0");
  if(req.method!=="POST"){res.status(405).json({error:"Método no permitido"});return;}
  const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret=process.env.VERIFY_SECRET||process.env.RESEND_API_KEY;
  if(process.env.KULTO_PRIVATE_CHECKOUT_ENABLED!=="true"||!url||!key||!secret){
    res.status(503).json({error:"Servicio privado no habilitado"});return;
  }
  const body=req.body;
  if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.dataUrl!=="string"||body.dataUrl.length>4194368||typeof body.customerEmail!=="string"||body.customerEmail.length>200){
    res.status(400).json({error:"Imagen inválida"});return;
  }
  if(!verifyCheckoutProof(body.customerEmail,body.checkoutProof)){
    res.status(401).json({error:"Confirma tu correo para subir imágenes."});return;
  }
  try{
    const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const result=await processArtworkUpload(db,{proofHash:checkoutProofHash(body.checkoutProof),emailHash:artworkEmailHash(body.customerEmail,secret),dataUrl:body.dataUrl});
    if(result.limited){res.status(429).json({error:"Límite de imágenes alcanzado."});return;}
    res.status(200).json({ok:true,reference:result.reference});
  }catch{
    res.status(422).json({error:"No se pudo procesar o guardar la imagen privada."});
  }
}
