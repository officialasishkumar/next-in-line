const i = (d: string, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${extra}<path d="${d}"/></svg>`;
export const mouse = i('M12 7v4M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0z', '<path d="M6.4 10.5A6 6 0 0 1 12 3v7.5z" fill="currentColor" stroke="none"/>');
export const shirt = i('M8.5 3 3 6l2 4.6L7 10v10.5h10V10l2 .6L21 6l-5.5-3a3.5 3.5 0 0 1-7 0z');
export const phone = i('M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18.5h2');
export const loud = i('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11');
export const quiet = i('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5');
export const cup = i('M7 4h10v5a5 5 0 0 1-10 0zM7 5.5H3.5V7A3.5 3.5 0 0 0 7 10.5M17 5.5h3.5V7A3.5 3.5 0 0 1 17 10.5M12 14v4M8 20.5h8');
export const tap = i('M9 11V5.5a1.9 1.9 0 0 1 3.8 0V11l4.40 1a2.40 2.40 0 0 1 1.80 2.8L18 21H10.5L6 15.2a1.70 1.70 0 0 1 2.6-2.2L9 13.4z');
export const aim = i('M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4', '<circle cx="12" cy="12" r="6.5"/>');
