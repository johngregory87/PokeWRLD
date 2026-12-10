export type ItemKind = 'poke' | 'great' | 'ultra' | 'potion' | 'stone' | 'cable' | 'rod' | 'tracker' | 'raft' | 'berry' | 'camp' | 'nugget' | 'bignugget' | 'finder' | 'ballreturn';

const names: Record<ItemKind, string> = {
  poke: 'Poké Ball', great: 'Great Ball', ultra: 'Ultra Ball', potion: 'Potion', stone: 'Evolution Item',
  cable: 'Link Cable', rod: 'Fishing Rod', tracker: 'Pokémon Tracker', raft: 'Raft', berry: 'Berry', camp: 'Camping Kit', nugget: 'Nugget', bignugget: 'Big Nugget', finder: 'Itemfinder', ballreturn: 'Ball Return',
};

function ballArt(top: string, accent: string, detail: string): string {
  // CLIP is swapped for a unique id each time the picture is drawn (see itemArt): a shared id breaks
  // whenever the first copy on the page is hidden, leaving a grey outline instead of a Poké Ball.
  const clip = `CLIP-${top.slice(1)}`;
  return `<defs><clipPath id="${clip}"><circle cx="32" cy="33" r="23"/></clipPath></defs>
    <circle cx="32" cy="35" r="24" fill="#071621" opacity=".28"/>
    <g clip-path="url(#${clip})"><rect x="7" y="9" width="50" height="25" fill="${top}"/><rect x="7" y="34" width="50" height="24" fill="#f4f0e7"/>
    <path d="M8 34h48" stroke="#18242d" stroke-width="7"/><path d="M15 24c3-7 9-11 18-12" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="4" stroke-linecap="round"/>
    ${detail}</g><circle cx="32" cy="33" r="23" fill="none" stroke="#16232b" stroke-width="3"/>
    <circle cx="32" cy="34" r="8" fill="#192530"/><circle cx="32" cy="34" r="5" fill="${accent}" stroke="#fff" stroke-width="2"/>`;
}

const nuggetArt = (r: number) => `<ellipse cx="32" cy="55" rx="${r}" ry="4" fill="#071621" opacity=".24"/>
    <path d="M${32 - r} 44c-2-10 4-${r} ${r * 0.8}-${r + 2}c6-4 ${r}-1 ${r + 4} 3c5 5 4 14-2 18-7 5-${r * 1.4} 4-${r * 1.6}-3z" fill="#f2c13a" stroke="#8a6414" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M${32 - r * 0.4} 30c3-3 8-4 12-2" fill="none" stroke="#fff6c8" stroke-width="3" stroke-linecap="round"/><circle cx="${32 + r * 0.3}" cy="42" r="2" fill="#fff6c8"/>`;
const pictures: Record<ItemKind, string> = {
  finder: `<ellipse cx="32" cy="56" rx="20" ry="4" fill="#071621" opacity=".24"/><rect x="17" y="12" width="30" height="40" rx="8" fill="#4a7fc9" stroke="#1f3a5f" stroke-width="3"/>
    <circle cx="32" cy="27" r="9" fill="#bfe8ff" stroke="#1f3a5f" stroke-width="2.5"/><circle cx="32" cy="27" r="3" fill="#ffd84a"/><path d="M32 18v-9M41 27h7M23 27h-7" stroke="#ffd84a" stroke-width="2.5" stroke-linecap="round"/>
    <rect x="23" y="41" width="18" height="5" rx="2.5" fill="#1f3a5f"/>`,
  ballreturn: `<ellipse cx="32" cy="56" rx="20" ry="4" fill="#071621" opacity=".24"/><path d="M12 30a20 20 0 0 1 36-8" fill="none" stroke="#2f8f5a" stroke-width="5" stroke-linecap="round"/><path d="M50 14l-1 11-10-3" fill="none" stroke="#2f8f5a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="30" cy="38" r="14" fill="#fff" stroke="#1f2430" stroke-width="3"/><path d="M16 38a14 14 0 0 1 28 0z" fill="#e2463f" stroke="#1f2430" stroke-width="3"/><circle cx="30" cy="38" r="4" fill="#fff" stroke="#1f2430" stroke-width="3"/>`,
  nugget: nuggetArt(14),
  bignugget: nuggetArt(20),
  camp: `<ellipse cx="32" cy="55" rx="24" ry="4" fill="#071621" opacity=".24"/>
    <path d="M8 52 L30 14 L52 52 Z" fill="#e8823a" stroke="#7a3a14" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M30 14 L52 52 L58 50 L36 14 Z" fill="#c86a2a" stroke="#7a3a14" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M22 52 L30 34 L38 52 Z" fill="#3a2418"/><path d="M30 14v-4" stroke="#7a3a14" stroke-width="3" stroke-linecap="round"/>
    <path d="M12 52h40" stroke="#7a3a14" stroke-width="2.5" stroke-linecap="round"/>`,
  berry: `<ellipse cx="32" cy="55" rx="18" ry="4" fill="#071621" opacity=".24"/>
    <path d="M32 18c-3-6-9-9-15-8 2 6 7 9 15 8z" fill="#5bb04a" stroke="#2f6a30" stroke-width="2"/><path d="M32 18c3-7 9-10 16-8-3 6-8 9-16 8z" fill="#6fc455" stroke="#2f6a30" stroke-width="2"/>
    <circle cx="25" cy="36" r="11" fill="#3e5fd8" stroke="#22307a" stroke-width="2.5"/><circle cx="39" cy="38" r="12" fill="#e0303f" stroke="#7a1a24" stroke-width="2.5"/>
    <circle cx="32" cy="27" r="9" fill="#9b4ad8" stroke="#4a2070" stroke-width="2.5"/><circle cx="35" cy="34" r="3" fill="#fff" opacity=".6"/><circle cx="22" cy="32" r="2.5" fill="#fff" opacity=".55"/>
    <path d="M32 18v6" stroke="#2f6a30" stroke-width="2.5"/>`,
  poke: ballArt('#e94b46', '#f8f8ef', ''),
  great: ballArt('#307ac9', '#f8f8ef', '<path d="M12 20l10 4 4 8-13-5M52 20l-10 4-4 8 13-5" fill="#e84445" stroke="#23344a" stroke-width="1.5"/>'),
  ultra: ballArt('#26333e', '#f6c748', '<path d="M15 15l10 14 7-9 7 9 10-14-7-4-10 9-10-9z" fill="#f4c43e" stroke="#26333e" stroke-width="1.5"/>'),
  potion: `<ellipse cx="32" cy="55" rx="18" ry="4" fill="#071621" opacity=".24"/><path d="M28 7h8v10h-8z" fill="#d8edf0" stroke="#334961" stroke-width="2"/>
    <path d="M24 17h16l3 7-3 3 4 20c1 5-4 8-12 8s-13-3-12-8l4-20-3-3z" fill="#68bbdb" stroke="#294c68" stroke-width="2.5"/>
    <path d="M22 36h20l2 11c1 5-4 8-12 8s-13-3-12-8z" fill="#e774b4"/><rect x="24" y="31" width="16" height="10" rx="2" fill="#f7edec"/>
    <path d="M30 32v8m-4-4h12" stroke="#db4d83" stroke-width="2.5"/><path d="M25 25h13" stroke="#fff" stroke-width="2" opacity=".7"/>`,
  stone: `<ellipse cx="32" cy="55" rx="20" ry="4" fill="#071621" opacity=".24"/><path d="M32 7l17 12 6 19-23 18L9 38l6-19z" fill="#9e6be4" stroke="#4e3989" stroke-width="3"/>
    <path d="M32 7v49M15 19l17 8 17-8M9 38l23-11 23 11" fill="none" stroke="#dfc5ff" stroke-width="2" opacity=".75"/>
    <path d="M32 12l10 10-10 7-10-7z" fill="#f5d77c" opacity=".85"/>`,
  cable: `<ellipse cx="32" cy="56" rx="24" ry="4" fill="#071621" opacity=".24"/><path d="M15 26c-2 19 4 27 17 27s19-8 17-27" fill="none" stroke="#584bb0" stroke-width="7" stroke-linecap="round"/>
    <path d="M10 9h11v17H10zM43 9h11v17H43z" fill="#d4d9e5" stroke="#314259" stroke-width="2.5"/>
    <path d="M13 8V4m5 4V4m29 4V4m5 4V4" stroke="#e6c66b" stroke-width="3" stroke-linecap="round"/><path d="M13 17h5m29 0h5" stroke="#77a9e4" stroke-width="2"/>`,
  rod: `<ellipse cx="33" cy="55" rx="24" ry="4" fill="#071621" opacity=".24"/><path d="M16 52L48 9" stroke="#372b24" stroke-width="7" stroke-linecap="round"/><path d="M20 47L46 12" stroke="#b57a3e" stroke-width="4" stroke-linecap="round"/>
    <path d="M48 9c13 12 8 28-1 32" fill="none" stroke="#dce6e8" stroke-width="1.5"/><path d="M47 39v8" stroke="#dce6e8" stroke-width="1.5"/>
    <path d="M43 46h8l-4 7z" fill="#e24f52" stroke="#8a3239" stroke-width="1.5"/><circle cx="24" cy="38" r="5" fill="#d8c77f" stroke="#4c3b28" stroke-width="2"/>`,
  tracker: `<ellipse cx="32" cy="56" rx="21" ry="4" fill="#071621" opacity=".24"/><rect x="14" y="9" width="36" height="45" rx="7" fill="#e5c84a" stroke="#534d32" stroke-width="3"/>
    <rect x="18" y="14" width="28" height="29" rx="3" fill="#203f47"/><circle cx="32" cy="28" r="10" fill="none" stroke="#8dd6bd" stroke-width="1.5"/>
    <path d="M32 18v20M22 28h20" stroke="#79bdac" opacity=".75"/><path d="M32 19l5 11-5-2-5 2z" fill="#f6865a"/><circle cx="32" cy="48" r="2.5" fill="#283b37"/>`,
  raft: `<ellipse cx="32" cy="56" rx="25" ry="4" fill="#071621" opacity=".24"/><path d="M10 43l9 8h26l9-8-6-15H16z" fill="#ad7139" stroke="#493225" stroke-width="3"/>
    <path d="M17 29v21m9-21v22m12-22v22m9-22v21M14 36h36M16 43h32" stroke="#6b452b" stroke-width="2"/>
    <path d="M14 27h36" stroke="#eac992" stroke-width="4" stroke-linecap="round"/><path d="M32 27V6M33 7l14 15H33z" fill="#f4e6b6" stroke="#725e45" stroke-width="2"/>`,
};

let artId = 0;
export function itemArt(kind: ItemKind): string {
  const id = `art${++artId}`;
  return `<svg class="item-art" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${names[kind]}">${pictures[kind].replaceAll('CLIP-', `${id}-`)}</svg>`;
}
