const i = (d: string, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${extra}<path d="${d}"/></svg>`;
export const mouse = i('M12 7v4M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0z', '<path d="M6.4 10.5A6 6 0 0 1 12 3v7.5z" fill="currentColor" stroke="none"/>');
export const shirt = i('M8.5 3 3 6l2 4.6L7 10v10.500h10V10l2 .6L21 6l-5.500-3a3.500 3.500 0 0 1-7 0z');
export const phone = i('M8 2.500h8a1.500 1.500 0 0 1 1.500 1.500v16a1.500 1.500 0 0 1-1.500 1.500H8A1.500 1.500 0 0 1 6.500 20V4A1.500 1.500 0 0 1 8 2.500zM11 18.500h2');
export const loud = i('M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11');
export const quiet = i('M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5');
export const cup = i('M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500V7A3.500 3.500 0 0 0 7 10.500M17 5.500h3.500V7A3.500 3.500 0 0 1 17 10.500M12 14v4M8 20.500h8');
