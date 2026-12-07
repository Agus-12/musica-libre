import { NextResponse } from 'next/server';
import top from '@/app/utils/top-mexico.cjs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req) {
  const tipo = req.nextUrl.searchParams.get('tipo') === 'global' ? 'global' : 'mexico';
  const limite = req.nextUrl.searchParams.get('limite') === '50' ? 50 : 14;
  const playlist = top.PLAYLISTS[tipo];
  const desde = limite === 50 && req.nextUrl.searchParams.get('desde') === '15' ? 15 : 1;
  try {
    const res = await fetch(`https://open.spotify.com/embed/playlist/${playlist}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
      cache: 'no-store', signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) throw new Error('Spotify no respondió');
    const tracks = top.parseSpotifyEmbed(await res.text(), limite);
    if (tracks.length < 5) throw new Error('Lista incompleta');
    const momento = Array(tracks.length);
    let siguiente = 0;
    async function worker() {
      while (siguiente < tracks.length) {
        const i = siguiente++;
        const t = tracks[i];
        let result = { ...t, album_id: '', cover: '', source: '' };
        if (t.rank < desde) { momento[i] = result; continue; }
        try {
          const q = `${t.artist.split(',')[0]} ${t.name}`;
          const r = await fetch('https://api.deezer.com/search?q=' + encodeURIComponent(q) + '&limit=12', { cache: 'no-store', signal: AbortSignal.timeout(1800) });
          const d = r.ok ? await r.json() : {};
          const match = top.coincidencia(t, d.data);
          if (match) result = { ...t, album_id: String(match.album.id), cover: match.album.cover_medium || '', source: 'deezer' };
        } catch {}
        if (!result.cover) {
          // Spotify oEmbed aporta la carátula de esta pista exacta, sin
          // atribuirle un álbum si Deezer no encontró coincidencia segura.
          const oembed = top.urlOembedPista(t.id);
          if (oembed) {
            try {
              const r = await fetch(oembed, { cache: 'no-store', signal: AbortSignal.timeout(2200) });
              const d = r.ok ? await r.json() : {};
              result.cover = top.portadaOembed(d.thumbnail_url);
            } catch {}
          }
        }
        momento[i] = result;
      }
    }
    await Promise.all(Array.from({ length: Math.min(10, tracks.length) }, worker));
    return NextResponse.json({ momento, fuente: tipo === 'global' ? 'Spotify · Top 50 Global' : 'Spotify · Top 50 México', consultado: new Date().toISOString(), url: `https://open.spotify.com/playlist/${playlist}` }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'No se pudo consultar el Top' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
