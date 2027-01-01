// The halls. Same two actions in each, but the best choice changes.
// x runs across the hall, z runs away from the spot. The spot is at z = 0.

export type PropKind = 'case' | 'card' | 'cart';

export interface Prop {
  id: number;
  kind: PropKind;
  row: number;
  x: number;
  z: number;
  /** Half width across the hall. */
  hw: number;
  h: number;
}

export interface Hall {
  id: string;
  name: string;
  /** Why the best choice is different here. */
  twist: string;
  dark: boolean;
  props: Prop[];
}

export const DOOR_Z = 31;
export const BELT_Z = 1.6;
export const HALL_HW = 8.5;
export const ROWS = [26.5, 21.5, 16.5, 11.5, 6.8];

const HEIGHT: Record<PropKind, number> = { case: 1.5, card: 1.75, cart: 1.7 };

function build(rows: [PropKind, number, number][][]): Prop[] {
  const props: Prop[] = [];
  rows.forEach((row, r) => {
    for (const [kind, x, hw] of row) {
      props.push({ id: props.length, kind, row: r, x, z: ROWS[r]!, hw, h: HEIGHT[kind] });
    }
  });
  return props;
}

export const HALLS: Hall[] = [
  {
    id: 'crates',
    name: 'Load-in',
    twist: 'Road cases stop every shirt, so only the gaps matter.',
    dark: false,
    props: build([
      [['case', -6, 1], ['case', -1.5, 1], ['case', 3.4, 1], ['case', 6.8, 0.9]],
      [['case', -4.2, 1], ['case', 0.8, 1], ['case', 5.4, 1]],
      [['case', -6.2, 1], ['case', -2, 0.9], ['case', 2.8, 1], ['case', 6.6, 0.9]],
      [['case', -4, 0.9], ['case', 0.3, 0.9], ['case', 4.6, 0.9]],
      [['case', -5.2, 0.8], ['case', -1.4, 0.7], ['case', 2.4, 0.7], ['case', 5.6, 0.8]],
    ]),
  },
  {
    id: 'cardboard',
    name: 'Cutouts',
    twist: 'Cardboard falls when it is hit, so a shot can take the hiding place.',
    dark: false,
    props: build([
      [['card', -6, 0.9], ['case', -1.8, 1], ['card', 3, 0.9], ['case', 6.8, 0.9]],
      [['case', -4.4, 0.9], ['card', 0.4, 0.9], ['case', 5.2, 0.9]],
      [['case', -6.2, 0.9], ['card', -2.2, 0.9], ['case', 2.4, 0.9], ['card', 6.4, 0.9]],
      [['card', -4.2, 0.9], ['case', 0, 0.9], ['card', 4.4, 0.9]],
      [['case', -5, 0.8], ['card', -1.5, 0.8], ['case', 2.2, 0.7], ['card', 5.6, 0.8]],
    ]),
  },
  {
    id: 'carts',
    name: 'Catering',
    twist: 'Carts keep rolling, so cover leaves you behind if you wait.',
    dark: false,
    props: build([
      [['case', -5.6, 1], ['case', 0, 1], ['case', 5.6, 1]],
      [['cart', -4, 1.15], ['cart', 4, 1.15]],
      [['case', -6, 0.9], ['case', -2, 0.9], ['case', 2.2, 0.9], ['case', 6.2, 0.9]],
      [['cart', -3.6, 1.1], ['cart', 3.6, 1.1]],
      [['case', -5, 0.8], ['case', 0, 0.8], ['case', 5, 0.8]],
    ]),
  },
  {
    id: 'dark',
    name: 'Lights out',
    twist: 'The guard sees only where they point, so move when the light leaves.',
    dark: true,
    props: build([
      [['case', -6, 1], ['case', -1.5, 1], ['case', 3.4, 1], ['case', 6.8, 0.9]],
      [['case', -4.2, 1], ['card', 0.8, 0.9], ['case', 5.4, 1]],
      [['card', -6.2, 0.9], ['case', -2, 0.9], ['case', 2.8, 1], ['card', 6.6, 0.9]],
      [['case', -4, 0.9], ['case', 0.3, 0.9], ['case', 4.6, 0.9]],
      [['case', -5.2, 0.8], ['card', -1.4, 0.7], ['case', 2.4, 0.7], ['case', 5.6, 0.8]],
    ]),
  },
];

/** Carts roll side to side. Position depends only on time, so every screen agrees. */
export function propX(p: Prop, t: number): number {
  if (p.kind !== 'cart') return p.x;
  const w = 0.55;
  const a = Math.asin(Math.max(-1, Math.min(1, p.x / 6.4)));
  return 6.4 * Math.sin(a + t * w * (p.row % 2 ? 1 : -1));
}
