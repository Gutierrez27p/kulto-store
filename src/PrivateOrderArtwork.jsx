import React,{useEffect,useRef,useState} from "react";

const labels={designImage:"Diseño original",previewImageFront:"Delante",previewImageBack:"Espalda",previewImageSleeveLeft:"Manga izq.",previewImageSleeveRight:"Manga der."};
export default function PrivateOrderArtwork({supabase,orderId,itemIndex,slots}){
  const [active,setActive]=useState(null);
  const [link,setLink]=useState(null);
  const [error,setError]=useState("");
  const busy=useRef(false);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    if(!link)return;
    const timer=setTimeout(()=>setLink(null),50000);
    return()=>clearTimeout(timer);
  },[link]);
  const available=Object.keys(labels).filter(slot=>Array.isArray(slots)&&slots.includes(slot));
  const open=async(slot)=>{
    if(busy.current)return;
    busy.current=true;setActive(slot);setLink(null);setError("");
    try{
      const {data,error:sessionError}=await supabase.auth.getSession();
      if(sessionError||!data?.session?.access_token)throw Error("Inicia sesión como administrador.");
      const result=await fetch("/api/admin-order-artwork",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({orderId,itemIndex,slot})});
      const body=await result.json();
      if(!result.ok||typeof body.signedUrl!=="string")throw Error("No se pudo abrir la imagen privada.");
      const url=new URL(body.signedUrl);
      if(url.protocol!=="https:")throw Error("Enlace inválido.");
      if(alive.current)setLink({url:url.href,slot});
    }catch(e){if(alive.current)setError(e.message||"No se pudo abrir la imagen.");}
    finally{busy.current=false;if(alive.current)setActive(null);}
  };
  if(!available.length)return null;
  return <div className="flex flex-col gap-1">
    <p className="text-xs font-semibold" style={{color:"var(--bone)"}}>Archivos privados</p>
    <div className="flex flex-wrap gap-1">
      {available.map(slot=><button type="button" key={slot} disabled={!!active} onClick={()=>open(slot)} className="kulto-btn text-xs px-2 py-1 rounded border" style={{borderColor:"var(--line)",color:"var(--bone)"}}>{active===slot?"Abriendo…":labels[slot]}</button>)}
    </div>
    {error&&<p role="alert" className="text-xs" style={{color:"var(--sun)"}}>{error}</p>}
    {link&&<a href={link.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="text-xs underline" style={{color:"var(--sun)"}}>Ver {labels[link.slot]} (enlace temporal)</a>}
  </div>;
}
