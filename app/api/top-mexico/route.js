import { NextResponse } from 'next/server';
import top from '@/app/utils/top-mexico.cjs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await fetch(`https://open.spotify.com/embed/playlist/${top.PLAYLIST}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
      cache: 'no-store', signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) throw new Error('Spotify no respondió');
    const tracks = top.parseSpotifyEmbed(await res.text());
    if (tracks.length < 5) throw new Error('Lista incompleta');
    const momento = await Promise.all(tracks.map(async t => {
      try {
        const q = `${t.artist.split(',')[0]} ${t.name}`;
        const r = await fetch('https://api.deezer.com/search?q=' + encodeURIComponent(q) + '&limit=12', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
        const d = r.ok ? await r.json() : {};
        const match = top.coincidencia(t, d.data);
        if (match) return { ...t, album_id: String(match.album.id), cover: match.album.cover_medium || '', source: 'deezer' };
      } catch {}
      return { ...t, album_id: '', cover: '', source: '' };
    }));
    return NextResponse.json({ momento, fuente: 'Spotify · Top 50 México', consultado: new Date().toISOString(), url: `https://open.spotify.com/playlist/${top.PLAYLIST}` }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'No se pudo consultar el Top México' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
