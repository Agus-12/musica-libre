"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { consultarPanel, estadoYtdlp } from "../utils/panel-admin.cjs";

function Estado({ label, value, good }) {
  return <div style={{background:"var(--panel)",border:"1px solid var(--border)",borderRadius:14,padding:18}}><div style={{color:"var(--text4)",fontSize:".78em",marginBottom:8}}>{label}</div><div style={{display:"flex",alignItems:"center",gap:8,fontWeight:800,color:good?"#22c55e":"#f59e0b"}}><span style={{width:9,height:9,borderRadius:"50%",background:good?"#22c55e":"#f59e0b"}}/>{value}</div></div>;
}

export default function AdminPage() {
  const [estado,setEstado] = useState(null);
  const [usuarios,setUsuarios] = useState(null);
  const [errores,setErrores] = useState({estado:"",usuarios:""});
  const [cargando,setCargando] = useState(false);
  const cargandoRef = useRef(false);
  const montadoRef = useRef(false);

  const cargar = useCallback(async () => {
    if (cargandoRef.current) return;
    cargandoRef.current = true;
    setCargando(true);
    const cargarSeccion = async (seccion) => {
      const resultado = await consultarPanel(fetch, seccion);
      if (!montadoRef.current) return;
      if (seccion === "estado") setEstado(resultado.ok ? resultado.datos : null);
      else setUsuarios(resultado.ok ? resultado.datos : null);
      setErrores(prev => ({...prev, [seccion]: resultado.ok ? "" : resultado.error}));
    };
    try { await Promise.all([cargarSeccion("estado"), cargarSeccion("usuarios")]); }
    finally { cargandoRef.current = false; if (montadoRef.current) setCargando(false); }
  }, []);

  useEffect(() => {
    montadoRef.current = true;
    cargar();
    const t = setInterval(cargar, 30000);
    return () => { montadoRef.current = false; clearInterval(t); };
  }, [cargar]);

  const s = estado?.salud;
  const yt = estadoYtdlp(s, cargando && !estado && !errores.estado);
  const estadoTexto = errores.estado ? "No disponible" : "Consultando…";
  return (
    <main style={{maxWidth:1000,margin:"0 auto",padding:"28px 20px 140px",color:"var(--text)"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginBottom:22}}>
        <div><h1 style={{margin:0,fontSize:"1.5em"}}>Panel de administración</h1><p style={{color:"var(--text4)",margin:"6px 0 0",fontSize:".82em"}}>AURA · estado del sistema</p></div>
        <button onClick={cargar} disabled={cargando} style={{padding:"9px 13px",borderRadius:10,border:"1px solid var(--border)",background:"var(--panel)",color:"var(--text2)",cursor:cargando?"default":"pointer"}}>{cargando?"Actualizando…":"Actualizar"}</button>
      </div>
      {errores.estado && <p role="alert" style={{color:"#f59e0b",fontSize:".85em"}}>{errores.estado}</p>}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:12,marginBottom:20}}>
        <Estado label="AURA web" value={estado ? (estado.web === "ok" ? "En línea" : "Error") : estadoTexto} good={estado?.web === "ok"}/>
        <Estado label="Mac Mini" value={estado ? estado.mac : estadoTexto} good={estado?.mac === "ok"}/>
        <Estado label="Túnel" value={estado ? estado.tunel : estadoTexto} good={estado?.tunel === "respondiendo"}/>
        <Estado label="yt-dlp" value={yt.texto} good={yt.bueno}/>
      </div>
      <section style={{background:"var(--panel)",border:"1px solid var(--border)",borderRadius:14,padding:18,marginBottom:20}}>
        <h2 style={{fontSize:"1em",margin:"0 0 14px"}}>Servidor de audio</h2>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:12,color:"var(--text3)",fontSize:".82em"}}>
          <div>Modo<br/><b style={{color:"var(--text)"}}>{s?.modo || "—"}</b></div>
          <div>Canciones en Mac<br/><b style={{color:"var(--text)"}}>{s?.canciones_guardadas ?? "—"}</b></div>
          <div>Espacio audio<br/><b style={{color:"var(--text)"}}>{s?.espacio_mb != null ? `${s.espacio_mb} MB` : "—"}</b></div>
          <div>Fallos seguidos<br/><b style={{color:s?.fallos_seguidos?"#ef4444":"#22c55e"}}>{s?.fallos_seguidos ?? "—"}</b></div>
        </div>
        <div style={{marginTop:14,color:"var(--text5)",fontSize:".68em",wordBreak:"break-all"}}>{estado?.url || (estado ? "Sin URL de túnel" : "Sin información del túnel")}</div>
      </section>
      <section style={{background:"var(--panel)",border:"1px solid var(--border)",borderRadius:14,padding:18}}>
        <h2 style={{fontSize:"1em",margin:"0 0 14px"}}>Usuarios registrados ({usuarios?.length ?? "—"})</h2>
        {errores.usuarios && <p role="alert" style={{color:"#f59e0b",fontSize:".85em"}}>{errores.usuarios}</p>}
        {!usuarios && !errores.usuarios && <p style={{color:"var(--text4)",fontSize:".85em"}}>Consultando usuarios…</p>}
        {usuarios?.length === 0 && <p style={{color:"var(--text4)",fontSize:".85em"}}>No hay usuarios registrados.</p>}
        <div style={{display:"grid",gap:7}}>{(usuarios || []).slice(0,100).map(u => <div key={u.user_id} style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:10,alignItems:"center",padding:"9px 10px",background:"var(--panel2)",border:"1px solid var(--border)",borderRadius:9}}><div style={{minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontSize:".8em"}}><span style={{display:"inline-block",width:7,height:7,borderRadius:"50%",background:u.presencia?.en_linea?"#22c55e":"#6b7280",marginRight:7}}/>{u.email}<div style={{color:"var(--text5)",fontSize:".78em",marginTop:3}}>{u.presencia?.en_linea?`En línea · ${u.presencia.dispositivo||"web"}`:u.presencia?.ultima_actividad?`Último contacto: ${new Date(u.presencia.ultima_actividad).toLocaleString("es-MX")}`:u.presencia ? "Sin actividad reciente" : "Presencia no disponible"}</div></div><span style={{fontSize:".68em",color:u.aura_libre?"#22c55e":"var(--text4)"}}>{u.aura_libre?"AURA Libre":u.plan||"Gratis"}</span></div>)}</div>
      </section>
    </main>
  );
}
