// Privileged credentials never leave Supabase. Only a verified production
// Vercel workload for this exact project can use the bounded operations below.
import {createClient} from "npm:@supabase/supabase-js@2.45.4";
import {verifyWorkload} from "./identity.ts";
import {isAuthorizedCommand} from "./policy.js";
const BUCKET="kulto-private-artwork",MAX=3145728;
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const fail=(status=403)=>json({data:null,error:{message:"Private operation unavailable"}},status);
function result(r:{data?:unknown,error?:unknown}){return r.error?fail(409):json({data:r.data??null,error:null});}
function encode(bytes:Uint8Array){let out="";for(let i=0;i<bytes.length;i+=32768)out+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(out);}
function isWebp(b:Uint8Array){return b.length>=16&&String.fromCharCode(...b.subarray(0,4))==="RIFF"&&String.fromCharCode(...b.subarray(8,12))==="WEBP"&&new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)+8===b.length;}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return fail(405);
 const match=/^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.get("authorization")||"");
 if(!match)return fail(401);
 let env;
 try{env=await verifyWorkload(match[1]);}catch{return fail(401);}
 if(env!=="production")return fail();
 try{
  // Reject excessive content before allocating it, including chunked requests.
  const reader=req.body?.getReader();
  if(!reader)return fail(400);
  const chunks:Uint8Array[]=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4300000){await reader.cancel();return fail(413);}chunks.push(value);}
  const raw=new Uint8Array(size);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
  const c=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
  if(!isAuthorizedCommand(env,c))return fail(400);
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return fail(503);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const ready=await db.rpc("kulto_assert_private_checkout_ready");
  if(c.op==="rpc"&&c.name==="kulto_assert_private_checkout_ready")return result(ready);
  if(ready.error||ready.data!==true)return fail(503);
  switch(c.op){
   case "rpc":return result(await db.rpc(c.name,c.args));
   case "read":return result(await db.from("kulto_kv").select("value").eq("key",c.key).maybeSingle());
   case "catalog":return result(await db.from("kulto_kv").select("key,value").in("key",c.keys));
   case "owner":{
    const {data,error}=await db.auth.getUser(c.jwt);
    const u=data?.user;
    if(error||!u||u.id!=="383af8c8-2f8c-47e3-a4b3-2297aaa16a95"||!u.email_confirmed_at||u.is_anonymous===true)return fail();
    return json({data:{user:{id:u.id,email_confirmed_at:u.email_confirmed_at,is_anonymous:false}},error:null});
   }
   case "notification":{
    const sentAt=new Date(c.sentAt).toISOString();
    return result(await db.from("kulto_kv").upsert({key:c.key,value:JSON.stringify({providerId:c.providerId,sentAt}),updated_at:sentAt},{onConflict:"key"}));
   }
   case "artwork-upload":{
    const bytes=Uint8Array.from(atob(c.base64),x=>x.charCodeAt(0));
    if(bytes.length>MAX||!isWebp(bytes))return fail(400);
    return result(await db.storage.from(BUCKET).upload(c.path,bytes,{contentType:"image/webp",upsert:false,cacheControl:"0"}));
   }
   case "artwork-download":{
    const {data,error}=await db.storage.from(BUCKET).download(c.path);
    if(error||!data||data.size>MAX)return fail(409);
    return json({data:encode(new Uint8Array(await data.arrayBuffer())),error:null});
   }
   case "artwork-sign":return result(await db.storage.from(BUCKET).createSignedUrl(c.path,60));
   default:return fail(400);
  }
 }catch{return fail(503);}
});
