// Owner browser transport. The server verifies the token and returns the saved row.
export async function adminOrderAction(supabase,orderId,action,value=null,fetcher=fetch){
 const {data,error}=await supabase.auth.getSession();
 if(error||!data?.session?.access_token)throw Error("Inicia sesión como administrador.");
 const response=await fetcher("/api/admin-order-action",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({orderId,action,value})});
 const body=await response.json().catch(()=>({}));
 if(!response.ok||body.ok!==true||body.order?.id!==orderId)throw Error(body.error||"No se pudo confirmar el cambio del pedido.");
 return body.order;
}
export async function retryOrderNotifications(supabase,orderId,fetcher=fetch){
 const {data,error}=await supabase.auth.getSession();
 if(error||!data?.session?.access_token)throw Error("Inicia sesión como administrador.");
 const response=await fetcher("/api/admin-order-notifications",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({orderId})});
 const body=await response.json().catch(()=>({}));
 if(!response.ok||body.ok!==true)throw Error(body.error||"No se pudo consultar el envío.");
 return body.status;
}
