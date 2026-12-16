// Mensajes accionables para el acceso del propietario con Supabase Auth.
//
// Supabase devuelve códigos estables (error.code) y estados HTTP, pero la
// pantalla solo enseñaba un genérico que ocultaba la causa. Aquí se traduce
// la causa a español claro y se dice qué revisar, sin mostrar contraseñas,
// claves ni el mensaje crudo del servidor (que puede traer datos de la
// cuenta). Solo se añade el código/estado técnico, que no es sensible.

function errorText(error) {
  return `${error?.code || ""} ${error?.name || ""} ${error?.message || ""}`.toLowerCase();
}

function technicalDetail(error) {
  const parts = [];
  if (error?.code) parts.push(`código ${String(error.code).slice(0, 60)}`);
  if (Number(error?.status)) parts.push(`HTTP ${Number(error.status)}`);
  return parts.length ? ` (detalle de Supabase: ${parts.join(", ")})` : "";
}

export function ownerAuthErrorMessage(error, adminEmail = "admin@kulto.com") {
  const text = errorText(error);
  const status = Number(error?.status) || 0;
  const detail = technicalDetail(error);

  if (
    text.includes("email_not_confirmed") ||
    text.includes("email not confirmed") ||
    text.includes("not confirmed")
  ) {
    return `La cuenta propietaria existe en Supabase Auth, pero su correo todavía no está confirmado. En el panel de Supabase ve a Authentication → Users, abre ${adminEmail} y confirma el correo (o reenvía la confirmación) antes de volver a entrar.${detail}`;
  }

  if (
    text.includes("invalid_credentials") ||
    text.includes("invalid login credentials") ||
    text.includes("invalid_grant")
  ) {
    // Supabase responde igual si la contraseña no coincide y si la cuenta no
    // existe, para no revelar qué correos están registrados.
    return `Supabase Auth ha rechazado el acceso: la contraseña no coincide o la cuenta ${adminEmail} no existe en Supabase Auth de este proyecto. Revisa en el panel de Supabase, en Authentication → Users, que exista exactamente ${adminEmail}; si existe, restablece su contraseña desde ahí y entra con la nueva. La contraseña antigua de la tienda ya no sirve para el panel.${detail}`;
  }

  if (
    status === 429 ||
    text.includes("rate_limit") ||
    text.includes("rate limit") ||
    text.includes("too many requests") ||
    text.includes("over_request_rate_limit") ||
    text.includes("over_email_send_rate_limit")
  ) {
    return `Supabase ha bloqueado temporalmente los intentos por demasiadas solicitudes seguidas. Espera unos minutos sin reintentar y vuelve a entrar una sola vez con la contraseña correcta.${detail}`;
  }

  if (text.includes("user_banned") || text.includes("user is banned") || text.includes("banned")) {
    return `La cuenta propietaria está bloqueada en Supabase Auth. En el panel de Supabase ve a Authentication → Users, abre ${adminEmail} y quita el bloqueo si procede.${detail}`;
  }

  if (
    text.includes("email_provider_disabled") ||
    text.includes("provider is not enabled") ||
    text.includes("email logins are disabled") ||
    text.includes("signup_disabled") ||
    text.includes("signups not allowed")
  ) {
    return `El acceso por correo y contraseña está desactivado en Supabase Auth. En el panel de Supabase revisa Authentication → Providers → Email y actívalo para la cuenta propietaria.${detail}`;
  }

  if (text.includes("email_address_invalid") || text.includes("invalid email")) {
    return `Supabase no acepta el correo introducido. Entra exactamente con ${adminEmail}, sin espacios.${detail}`;
  }

  if (
    text.includes("invalid api key") ||
    text.includes("invalid apikey") ||
    text.includes("no api key") ||
    text.includes("jwt") ||
    text.includes("unauthorized") ||
    status === 401 && text.includes("key")
  ) {
    return `La configuración de Supabase de esta versión de la web no es válida para autenticar. Revisa en Vercel que VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY del entorno Preview sean las mismas que en Production y vuelve a desplegar la preview.${detail}`;
  }

  if (
    text.includes("authretryablefetcherror") ||
    text.includes("failed to fetch") ||
    text.includes("network") ||
    text.includes("fetch failed") ||
    text.includes("load failed") ||
    status === 0 ||
    status >= 500
  ) {
    return `No se ha podido contactar con Supabase Auth (fallo de red o servicio no disponible). Comprueba tu conexión, prueba si en la web de producción sí entras y, si solo falla en la preview, revisa en Vercel que las variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY de Preview coincidan con las de Production.${detail}`;
  }

  if (status === 400 || status === 422) {
    return `Supabase Auth ha rechazado el acceso del propietario. Revisa en Authentication → Users que exista ${adminEmail}, que el correo esté confirmado y que la contraseña sea la actual de Supabase Auth (no la antigua de la tienda).${detail}`;
  }

  return `No se ha podido iniciar sesión de propietario en Supabase Auth. Revisa en Authentication → Users que exista ${adminEmail}, que esté confirmado y que la contraseña sea la actual de Supabase Auth.${detail}`;
}

// Tras signInWithPassword, la sesión se verifica con getUser(). Si el acceso
// fue correcto pero el usuario devuelto no es el propietario confirmado, hay
// que decir exactamente qué falta en vez de un «no está verificada» genérico.
export function ownerVerificationErrorMessage(user, error, adminEmail = "admin@kulto.com") {
  if (error) return ownerAuthErrorMessage(error, adminEmail);
  if (!user?.id) {
    return "Supabase Auth aceptó el acceso pero no devolvió la sesión del propietario. Cierra sesión, vuelve a entrar y, si se repite, revisa la cuenta en Authentication → Users.";
  }
  const email = String(user.email || "").trim().toLowerCase();
  if (email !== String(adminEmail).trim().toLowerCase()) {
    return `La sesión iniciada no es la del propietario (${adminEmail}). Cierra sesión y entra con ese correo exacto.`;
  }
  if (user.is_anonymous === true) {
    return "La sesión es anónima y no da acceso al panel. Cierra sesión y entra con el correo y la contraseña del propietario.";
  }
  if (!user.email_confirmed_at && !user.confirmed_at) {
    return `La cuenta ${adminEmail} ha iniciado sesión, pero su correo no consta como confirmado en Supabase Auth. En el panel de Supabase ve a Authentication → Users, abre la cuenta y confirma el correo antes de volver a entrar.`;
  }
  return "La cuenta propietaria no está verificada.";
}

export function isConfirmedOwnerUser(user, adminEmail = "admin@kulto.com") {
  return !!user?.id
    && !!(user.email_confirmed_at || user.confirmed_at)
    && user.is_anonymous !== true
    && String(user.email || "").trim().toLowerCase() === String(adminEmail).trim().toLowerCase();
}
