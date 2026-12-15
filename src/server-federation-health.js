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

// A preview token is deliberately insufficient for the privileged backend.
// No customer data is queried; only the boolean readiness RPC is attempted.
export async function checkPrivateBackendBoundary(req,fetcher=fetch){
 const identity=await checkSupabaseFederation(req,fetcher);
 if(!identity.ok)return identity;
 const token=req.headers?.["x-vercel-oidc-token"];
 try{
  const response=await fetcher("https://msxbctxgxualbirbwkxt.supabase.co/functions/v1/kulto-private-backend",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({op:"rpc",name:"kulto_assert_private_checkout_ready",args:{}}),signal:AbortSignal.timeout(10000)});
  if(identity.environment==="preview")return {ok:response.status===403,authenticated:true,environment:"preview",privateAccessBlocked:response.status===403};
  const data=await response.json().catch(()=>({}));
  return {ok:response.ok&&data.error===null&&typeof data.data==="boolean",authenticated:true,environment:"production",checkoutReady:data.data===true};
 }catch{return {ok:false,reason:"backend-unavailable"};}
}
