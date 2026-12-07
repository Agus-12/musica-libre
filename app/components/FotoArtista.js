"use client";
import { useEffect, useRef, useState } from "react";
import { fotoExacta, normalizarNombre } from "../utils/fotoArtista.cjs";

const CACHE = "aura_fotos_artistas_v1";
const enCurso = new Map();
const esperando = [];
let ocupados = 0;
function siguiente() {
  while (ocupados < 3 && esperando.length) {
    const trabajo = esperando.shift();
    ocupados++;
    trabajo().finally(() => { ocupados--; siguiente(); });
  }
}
function leerCache(clave) {
  try {
    const datos = JSON.parse(localStorage.getItem(CACHE) || "{}");
    const hit = datos[clave];
    return hit && Date.now() - hit.ts < 7*24*60*60*1000 ? hit.url : "";
  } catch { return ""; }
}
function guardarCache(clave, url) {
  try {
    const datos = JSON.parse(localStorage.getItem(CACHE) || "{}");
    datos[clave] = { url, ts: Date.now() };
    const entradas = Object.entries(datos).sort((a,b) => b[1].ts-a[1].ts).slice(0,300);
    localStorage.setItem(CACHE, JSON.stringify(Object.fromEntries(entradas)));
  } catch {}
}
function buscarFoto(nombre) {
  const clave = normalizarNombre(nombre);
  if (!clave) return Promise.resolve("");
  const cached = leerCache(clave);
  if (cached) return Promise.resolve(cached);
  if (enCurso.has(clave)) return enCurso.get(clave);
  const promesa = new Promise(resolve => {
    esperando.push(async () => {
      try {
        const qs = new URLSearchParams({action:"search",type:"artist",source:"deezer",q:nombre,limit:"10"});
        const r = await fetch("/api/music?" + qs.toString());
        const d = await r.json();
        const url = r.ok && d.source === "deezer" ? fotoExacta(nombre, d.artists) : "";
        if (url) guardarCache(clave, url);
        resolve(url);
      } catch { resolve(""); }
    });
    siguiente();
  }).finally(() => enCurso.delete(clave));
  enCurso.set(clave, promesa);
  return promesa;
}

export default function FotoArtista({ nombre, favorita, enLinea, size = "100%", radius = 0 }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const [foto, setFoto] = useState("");
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    setVisible(false); setFallo(false);
    setFoto(favorita || leerCache(normalizarNombre(nombre)) || "");
  }, [nombre, favorita]);
  useEffect(() => {
    const nodo = ref.current;
    if (!nodo) return;
    if (!("IntersectionObserver" in window)) { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e=>e.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, {rootMargin:"150px"});
    observer.observe(nodo);
    return () => observer.disconnect();
  }, [nombre]);
  useEffect(() => {
    if (!visible || foto || !enLinea) return;
    let cancelado = false;
    buscarFoto(nombre).then(url => { if (!cancelado && url) { setFallo(false); setFoto(url); } });
    return () => { cancelado = true; };
  }, [nombre, visible, enLinea, foto]);
  const ancho = typeof size === "number" ? `${size}px` : size;
  return <div ref={ref} style={{width:ancho,flexShrink:0,aspectRatio:"1 / 1",overflow:"hidden",borderRadius:radius,background:"linear-gradient(135deg,var(--panel),var(--border))",display:"flex",alignItems:"center",justifyContent:"center"}}>
    {foto && !fallo ? <img src={foto} alt="" loading="lazy" onError={()=>setFallo(true)} style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/> : <svg aria-hidden="true" width="30%" height="30%" viewBox="0 0 24 24" fill="none" stroke="var(--text6)" strokeWidth="1.5"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg>}
  </div>;
}
