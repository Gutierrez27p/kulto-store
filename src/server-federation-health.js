// Server-only federation health check; never log or return the Vercel token.
export async function checkSupabaseFederation(req,fetcher=fetch){
 const token=req.headers?.["x-vercel-oidc-token"];
 if(typeof token!=="string"||!token)return {ok:false,reason:"workload-identity-unavailable"};
 try{
  const response=await fetcher("https://msxbctxgxualbirbwkxt.supabase.co/functions/v1/kulto-vercel-identity",{method:"POST",headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(10000),cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data.authenticated!==true||!["preview","production"].includes(data.environment))return {ok:false,reason:"federation-rejected"};
  return {ok:data.serverCredentialAvailable===true,authenticated:true,environment:data.environment,serverCredentialAvailable:data.serverCredentialAvailable===true};
 }catch{return {ok:false,reason:"federation-unavailable"};}
}
