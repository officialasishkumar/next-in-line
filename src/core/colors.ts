// Colours shared by the hall, the phones and the second screen.
export const C = {
  ink: '#10262B', paper: '#FFFFFF', belt: '#E4322B', cream: '#FFF3DC',
  teal: '#0F5257', coral: '#FF6F4E', mustard: '#F4B72F', lilac: '#B9A0F2', sky: '#52B9E9',
};
/** One per person. The phone shows the same colour as the badge in the hall. */
export const PEOPLE = ['#FF6F4E', '#F4B72F', '#52B9E9', '#B9A0F2', '#7ACB5B', '#F58FC0', '#FF9A3D', '#3FC8B4', '#D9DF4A', '#8AA4FF'];
export const BOT = '#9AA9AC';

export function colorOf(id: string, bot = false): string {
  if (bot) return BOT;
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PEOPLE[h % PEOPLE.length]!;
}
