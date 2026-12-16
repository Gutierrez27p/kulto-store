import React, { useEffect, useState } from "react";
import { getAnalyticsChoice, loadAnalytics, setAnalyticsChoice } from "./analytics.js";

export default function AnalyticsConsent() {
  const [choice, setChoice] = useState(getAnalyticsChoice);
  const [open, setOpen] = useState(() => getAnalyticsChoice() === null);
  useEffect(() => { if (choice === "accepted") loadAnalytics(); }, [choice]);
  useEffect(() => {
    const openPrivacy = () => setOpen(true);
    window.addEventListener("kulto:open-privacy", openPrivacy);
    return () => window.removeEventListener("kulto:open-privacy", openPrivacy);
  }, []);
  const choose = (value) => {
    setAnalyticsChoice(value);
    setChoice(value);
    setOpen(false);
  };
  return (
    <>
      {open && (
        <section role="dialog" aria-modal="false" aria-label="Preferencias de estadísticas" style={{
          position: "fixed", left: 12, right: 12, bottom: 12, maxWidth: 570,
          margin: "0 auto", zIndex: 3000, background: "#201e22",
          color: "#f6f1e9", border: "1px solid #827a71", borderRadius: 16,
          boxShadow: "0 10px 36px #0007", padding: 18, fontFamily: "Archivo, sans-serif"
        }}>
          <strong>Tu privacidad en KULTO STORE</strong>
          <p style={{fontSize: 13, lineHeight: 1.5, margin: "8px 0 12px"}}>
            Usamos almacenamiento necesario para mantener el carrito. Con tu permiso
            también utilizamos Google Analytics para conocer visitas y mejorar la tienda.
            Puedes rechazarlo y seguir comprando con normalidad.
            {" "}<a href="https://policies.google.com/technologies/partner-sites?hl=es"
              target="_blank" rel="noopener noreferrer" style={{color:"#f4c430",textDecoration:"underline"}}>Información de Google</a> y nuestra <a href="/privacidad"
              style={{color:"#f4c430",textDecoration:"underline"}}>política de privacidad</a>.
          </p>
          <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
            <button type="button" onClick={()=>choose("rejected")} style={{flex:1,minWidth:120,background:"transparent",color:"#f6f1e9",border:"1px solid #ddd",borderRadius:8,padding:12,cursor:"pointer"}}>Rechazar estadísticas</button>
            <button type="button" onClick={()=>choose("accepted")} style={{flex:1,minWidth:120,background:"#f4c430",color:"#15131a",border:0,borderRadius:8,padding:12,fontWeight:700,cursor:"pointer"}}>Aceptar estadísticas</button>
          </div>
        </section>
      )}
      {!open && choice !== null && (
        <button type="button" className="kulto-privacy-float" onClick={()=>setOpen(true)} aria-label="Cambiar preferencias de cookies"
          style={{position:"fixed",left:8,bottom:8,zIndex:1100,fontFamily:"Archivo, sans-serif",
            background:"#201e22",color:"#f6f1e9",border:"1px solid #827a71",
            borderRadius:7,padding:"5px 8px",fontSize:11,cursor:"pointer"}}>
          Privacidad
        </button>
      )}
    </>
  );
}
