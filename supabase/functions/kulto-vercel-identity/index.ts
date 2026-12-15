// Read-only federation probe. Never returns token, credentials, rows or claims.
import {verifyWorkload} from "./identity.ts";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req)=>{
 if(req.method!=="POST")return json({ok:false},405);
 const match=/^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.get("authorization")||"");
 if(!match)return json({ok:false},401);
 try{
  const env=await verifyWorkload(match[1]);
  return json({ok:true,authenticated:true,environment:env,serverCredentialAvailable:!!Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||!!Deno.env.get("SUPABASE_SECRET_KEYS")});
 }catch{return json({ok:false},401);}
});
