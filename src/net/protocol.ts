// What travels between the big screen, the phones and the second screen.
// The relay in the middle only passes these along. It never decides anything.

export type PhoneMsg =
  | { t: 'hi'; id: string; name: string }
  | { t: 'hold'; on: boolean }
  | { t: 'bye' };

export type ScreenMsg = { to: string; m: ToPhone } | { to: '*'; m: ToPhone } | { to: 'board'; m: BoardView };

export type FromRelay =
  | { t: 'room'; code: string }
  | { t: 'taken' }
  | { t: 'join'; id: string; name: string }
  | { t: 'hold'; id: string; on: boolean }
  | { t: 'lost'; id: string }
  | { t: 'bye'; id: string };

/** What a phone shows. Everything is decided by the big screen. */
export type PhoneView = 'wait' | 'door' | 'run' | 'duck' | 'hidden' | 'down' | 'through' | 'next' | 'guard' | 'full' | 'off';

export type ToPhone =
  | { t: 'me'; name: string; view: PhoneView; row: number; place: number; color: string; left?: number }
  | { t: 'end'; line: string; sub: string }
  | { t: 'photo'; jpg: string }
  | { t: 'off' };

export interface BoardView {
  t: 'board';
  held: { name: string; seconds: number; tags: number }[];
  cuts: { name: string; cuts: number }[];
  now: string;
  seconds: number;
  waiting: number;
  next: string;
  join: string;
  title: string;
}

export const MAX_PHONES = 60;
export const codeOk = (s: string) => /^[A-Z0-9]{3,8}$/.test(s);
