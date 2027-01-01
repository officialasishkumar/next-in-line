// The same room, online. One Durable Object per booth code.
import { DurableObject } from 'cloudflare:workers';
import { codeOk } from '../src/net/protocol.ts';
import { Room, type Role, type Sock } from './room.ts';

interface Env { BOOTH: DurableObjectNamespace<Booth>; ASSETS: Fetcher }

export class Booth extends DurableObject<Env> {
  private room: Room | null = null;

  override async fetch(req: Request): Promise<Response> {
    const q = new URL(req.url).searchParams, role = (q.get('role') ?? 'phone') as Role;
    this.room ??= new Room(q.get('room')!);
    const room = this.room, pair = new WebSocketPair(), ws = pair[1];
    ws.accept();
    const sock: Sock = { send: (s) => { try { ws.send(s); } catch { /* already gone */ } }, close: (c, w) => { try { ws.close(c, w); } catch { /* already gone */ } } };
    if (room.open(sock, role, q.get('key') ?? '')) {
      ws.addEventListener('message', (e) => { const s = String(e.data); if (s === 'ping') sock.send('pong'); else if (s.length < 900_000) room.message(sock, role, s); });
      const end = () => room.closed(sock);
      ws.addEventListener('close', end);
      ws.addEventListener('error', end);
    }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
}

const PAGES: Record<string, string> = { '/j': '/join', '/board': '/board' };

// noinspection JSUnusedGlobalSymbols (Cloudflare calls it, by way of wrangler.jsonc)
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      const code = url.searchParams.get('room') ?? '', role = url.searchParams.get('role') ?? '';
      if (req.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      if (!codeOk(code) || !['screen', 'phone', 'board'].includes(role)) return new Response('Bad room', { status: 400 });
      return env.BOOTH.get(env.BOOTH.idFromName(code)).fetch(req);
    }
    if (url.pathname === '/api/booth') return Response.json({});
    const page = PAGES[url.pathname];
    if (page) return env.ASSETS.fetch(new Request(new URL(page + url.search, url), req));
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
