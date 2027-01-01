// One WebSocket that keeps itself alive and comes back after a drop. `In` and `Out` are the messages it may carry.
export class Link<In, Out> {
  ws: WebSocket | null = null;
  private tries = 0;
  up = false;
  on: (m: In) => void = () => {};
  onUp: (up: boolean) => void = () => {};
  private readonly url: () => string;
  constructor(url: () => string) { this.url = url; }

  start(): void { this.open(); }

  private open(): void {
    const ws = new WebSocket(this.url());
    this.ws = ws;
    let beat = 0, heard = performance.now();
    ws.onopen = () => {
      this.tries = 0; this.up = true; this.onUp(true);
      beat = window.setInterval(() => { if (performance.now() - heard > 9000) ws.close(); else if (ws.readyState === 1) ws.send('ping'); }, 3000);
    };
    ws.onmessage = (e) => {
      heard = performance.now();
      if (e.data === 'pong') return;
      try { this.on(JSON.parse(e.data as string) as In); } catch (err) { console.error(err); }
    };
    ws.onclose = (e) => {
      clearInterval(beat);
      if (this.ws !== ws) return;
      if (this.up) { this.up = false; this.onUp(false); }
      if (e.code === 4002) return;
      window.setTimeout(() => this.open(), Math.min(5000, 300 * 2 ** this.tries++));
    };
  }

  send(m: Out): void { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  /** Bytes waiting to leave. Lets the sender skip an update on a slow network. */
  get queued(): number { return this.ws?.bufferedAmount ?? 0; }
}

export const wsUrl = (q: Record<string, string>) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?${new URLSearchParams(q)}`;
