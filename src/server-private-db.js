// Server-only database client. The normal deployment uses short-lived Vercel
// workload identity; an explicitly configured private key remains supported
// for isolated staging/local testing. Neither credential enters the browser.
import {createClient} from "@supabase/supabase-js";
const endpoint="https://msxbctxgxualbirbwkxt.supabase.co/functions/v1/kulto-private-backend";
const url=()=>process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
const token=req=>req.headers?.["x-vercel-oidc-token"];
export function privateBackendAvailable(req){
 return !!(url()&&process.env.SUPABASE_SERVICE_ROLE_KEY)||(typeof token(req)==="string"&&!!token(req)&&process.env.VERCEL_ENV==="production");
}
export function createFederatedDb(identity,fetcher=fetch){
 const call=async command=>{
  try{
   const response=await fetcher(endpoint,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+identity},body:JSON.stringify(command),signal:AbortSignal.timeout(20000)});
   const r=await response.json().catch(()=>({}));
   return response.ok&&r.error===null?{data:r.data,error:null}:{data:null,error:{message:"Private backend unavailable"}};
  }catch{return {data:null,error:{message:"Private backend unavailable"}};}
 };
 const reject=()=>{throw Error("Unsupported private database operation");};
 return {
  rpc:(name,args={})=>call({op:"rpc",name,args}),
  auth:{getUser:jwt=>call({op:"owner",jwt})},
  from(table){
   if(table!=="kulto_kv")return reject();
   return {
    select(fields){
     if(fields==="value")return {eq:(column,key)=>{if(column!=="key")return reject();return {maybeSingle:()=>call({op:"read",key})};}};
     if(fields==="key,value")return {in:(column,keys)=>{if(column!=="key")return reject();return call({op:"catalog",keys});}};
     return reject();
    },
    upsert(row,opts){
     if(opts?.onConflict!=="key")return reject();
     const value=JSON.parse(row.value);
     return call({op:"notification",key:row.key,providerId:value.providerId,sentAt:value.sentAt});
    }
   };
  },
  storage:{from(bucket){
   if(bucket!=="kulto-private-artwork")return reject();
   return {
    upload(path,bytes,opts){if(opts?.upsert!==false||opts?.contentType!=="image/webp")return reject();return call({op:"artwork-upload",path,base64:Buffer.from(bytes).toString("base64")});},
    async download(path){const r=await call({op:"artwork-download",path});return r.error?r:typeof r.data==="string"?{data:new Blob([Buffer.from(r.data,"base64")]),error:null}:{data:null,error:{message:"Invalid storage response"}};},
    createSignedUrl(path,expiresIn){if(expiresIn!==60)return reject();return call({op:"artwork-sign",path});}
   };
  }}
 };
}
export function createPrivateDb(req){
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(key&&url())return createClient(url(),key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 if(!privateBackendAvailable(req))throw Error("Private backend unavailable");
 return createFederatedDb(token(req));
}
