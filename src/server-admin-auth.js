// Server-only administrator authorization. Never trust legacy KV customer
// roles, local browser state, user_metadata or an email supplied in the request.
// Pass a Supabase auth client configured on the server for the Kulto project.
export async function requireKultoAdmin(authorization, authClient) {
  const match=typeof authorization==="string" && /^Bearer ([A-Za-z0-9._-]{20,8192})$/.exec(authorization);
  if (!match) throw Object.assign(Error("Sesión requerida"),{status:401});
  const {data,error}=await authClient.auth.getUser(match[1]);
  const user=data?.user;
  if(error||!user?.id||!user.email_confirmed_at||user.is_anonymous===true) throw Object.assign(Error("Sesión inválida"),{status:401});
  if(user.app_metadata?.kulto_admin!==true) throw Object.assign(Error("Acceso no autorizado"),{status:403});
  return {id:user.id};
}
