// One booth. Passes messages between one big screen, many phones and any second screens.
// Shared by the local booth server (Node) and the online one (Cloudflare Durable Object).

import { MAX_PHONES } from '../src/net/protocol.ts';

export interface Sock { send(s: string): void; close(code?: number, why?: string): void }
export type Role = 'screen' | 'phone' | 'board';

interface Phone { id: string; name: string; sock: Sock; count: number; since: number }

const PHONE_MAX_BYTES = 300;
const PER_SECOND = 40;

export class Room {
  private screen: Sock | null = null;
  private key = '';
  private phones = new Map<string, Phone>();
  private bySock = new Map<Sock, string>();
  private boards = new Set<Sock>();
  private lastBoard = '';
  readonly code: string;
  onBoard: ((json: string) => void) | null = null;

  constructor(code: string, lastBoard = '') { this.code = code; this.lastBoard = lastBoard; }

  get empty(): boolean { return !this.screen && !this.phones.size && !this.boards.size; }

  open(sock: Sock, role: Role, key = ''): boolean {
    if (role === 'screen') {
      if (this.screen && this.key !== key) { sock.send('{"t":"taken"}'); sock.close(4001, 'taken'); return false; }
      const old = this.screen;
      this.screen = sock; this.key = key;
      old?.close(4002, 'replaced');
      sock.send(JSON.stringify({ t: 'room', code: this.code }));
      // A reloaded screen learns who is already in line.
      for (const p of this.phones.values()) sock.send(JSON.stringify({ t: 'join', id: p.id, name: p.name }));
      return true;
    }
    if (role === 'board') { this.boards.add(sock); if (this.lastBoard) sock.send(this.lastBoard); return true; }
    if (!this.screen) sock.send('{"t":"off"}');
    return true;
  }

  message(sock: Sock, role: Role, text: string, now = Date.now()): void {
    if (role === 'board') return;
    let m: Record<string, unknown>;
    if (role === 'phone' && text.length > PHONE_MAX_BYTES) return;
    try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (role === 'screen') {
      if (sock !== this.screen) return;
      const out = JSON.stringify(m.m);
      if (m.to === 'board') { this.lastBoard = out; this.onBoard?.(out); for (const b of this.boards) b.send(out); }
      else if (m.to === '*') for (const p of this.phones.values()) p.sock.send(out);
      else this.phones.get(String(m.to))?.sock.send(out);
      return;
    }
    if (m.t === 'hi') {
      const id = String(m.id ?? '').slice(0, 40);
      if (!/^[\w-]{6,40}$/.test(id)) return;
      const old = this.phones.get(id);
      if (!old && this.phones.size >= MAX_PHONES) { sock.send(JSON.stringify({ t: 'me', view: 'full', name: '', row: 0, place: 0, color: '#888' })); return; }
      if (old && old.sock !== sock) { this.bySock.delete(old.sock); old.sock.close(4002, 'replaced'); }
      const name = String(m.name ?? '').slice(0, 24);
      this.phones.set(id, { id, name, sock, count: 0, since: now });
      this.bySock.set(sock, id);
      this.toScreen({ t: 'join', id, name });
      return;
    }
    const id = this.bySock.get(sock), p = id ? this.phones.get(id) : undefined;
    if (!p) return;
    if (now - p.since > 1000) { p.since = now; p.count = 0; }
    // A flood is dropped, but letting go always gets through so nobody is stuck running.
    if (++p.count > PER_SECOND && m.on !== false) return;
    if (m.t === 'hold') this.toScreen({ t: 'hold', id: p.id, on: m.on === true });
    else if (m.t === 'bye') { this.toScreen({ t: 'bye', id: p.id }); this.phones.delete(p.id); this.bySock.delete(sock); }
  }

  closed(sock: Sock): void {
    this.boards.delete(sock);
    if (sock === this.screen) {
      this.screen = null;
      for (const p of this.phones.values()) p.sock.send('{"t":"off"}');
      return;
    }
    const id = this.bySock.get(sock);
    this.bySock.delete(sock);
    if (id && this.phones.get(id)?.sock === sock) { this.phones.delete(id); this.toScreen({ t: 'lost', id }); }
  }

  private toScreen(m: object): void { this.screen?.send(JSON.stringify(m)); }
}
