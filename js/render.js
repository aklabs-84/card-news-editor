const ICON_NO = '<svg viewBox="0 0 48 48" width="1em" height="1em" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="currentColor" stroke="#0d1b3d" stroke-width="3"/><path d="M16.5 16.5l15 15M31.5 16.5l-15 15" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>'; // 비교 카드 '이전' 배지 (이모지 대신, 레슨 L018)
const ICON_OK = '<svg viewBox="0 0 48 48" width="1em" height="1em" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="currentColor" stroke="#0d1b3d" stroke-width="3"/><path d="M14.5 24.5l6.5 6.5 12.5-13" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'; // 비교 카드 '이제' 배지
export const OLD_CHAR = { st1: 'base', st2: 'laptop', st3: 'cheer', st4: 'cool', st5: 'excited', st6: 'megaphone', st7: 'thumbs', st8: 'heart', st9: 'wave', st10: 'run', st11: 'mad', st12: 'confused' }; // 옛 손그림 상어 이름 → 새 상어(슬라이드와 같은 그림)
// 카드 한 장의 HTML을 만든다. 렌더러(~/.claude/skills/cardnews/scripts/render.mjs)와 같은 템플릿·CSS를 쓰고,
// 브라우저에서 돌도록 파일 읽기만 fetch로 바꿨다.
const ABS = (p) => new URL(p, document.baseURI).href;

export const STYLES = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
export const STYLE_NAME = {
  a: '클린 라이트', b: 'AKLABS 캐릭터', c: '흰 에디토리얼', d: '다크 테크', e: '종이 미니멀', f: '스프링 줄노트', g: '모눈 공부노트',
};
const KIT_TYPES = ['hook', 'intro', 'shot', 'compare', 'list', 'cta'];
export const TYPES = { a: ['cover', 'shot', 'list', 'step', 'stat', 'cta'] };
for (const s of STYLES.slice(1)) TYPES[s] = KIT_TYPES; // b~g는 같은 장면을 쓴다
export const TYPE_LABEL = {
  cover: '표지', shot: '화면 캡처', list: '목록', step: '단계', stat: '숫자', cta: '마지막(CTA)',
  hook: '훅', intro: '앱 소개', compare: '비교(전→후)',
};

/** 크기 조절 대상: 키 → [CSS 선택자, 방식] */
const SZ = {
  title: ['h1', 'zoom'], sub: ['.lead', 'zoom'], kicker: ['.kicker', 'zoom'], items: ['.items,.rows,.steps', 'zoom'],
  foot: ['.foot', 'scale'], bubble: ['.bubble', 'scale'], chips: ['.chips', 'scale'], char: ['.char', 'scale'],
  image: ['.shot,.phone,.frame,.stack', 'scale'],
};

/** 카드 위에서 직접 고를 수 있는 요소: 키 → CSS 선택자 (첫 번째로 맞는 요소가 대상) */
export const EL = {
  title: 'h1', sub: '.lead', kicker: '.kicker', foot: '.foot', bubble: '.bubble', char: '.char',
  image: '.phone,.frame,.stack,.shot', chips: '.chips', items: '.items,.rows,.steps',
  button: '.btn', url: '.url', brandbox: '.brandbox',
};
const OV_SEL = { image: '.phone,.stack,.shot,.frame:not(.stack .frame)' };
const STYLE_POS = new Set(['char', 'bubble', 'chips', 'image']); // 위치는 각자의 style 문자열(charStyle 등)에 있다
const ZOOM_KEYS = new Set(['title', 'sub', 'kicker', 'items']);

const tpl = {}; // 'a/cover' -> html
const css = {};

// 스타일 CSS 안의 글꼴 @import(스킬 폴더 기준 상대주소)를 편집기 assets/fonts/ 의 글꼴 CSS로 바꿔 끼운다.
// 글꼴 파일 주소는 절대주소로 바꿔야 카드 안(srcdoc)과 PNG 저장 모두에서 글꼴이 나온다.
async function inlineFonts(text) {
  const re = /@import url\("[^"]*\/fonts\/([\w-]+)\/font\.css"\);?/g;
  const names = [...new Set([...text.matchAll(re)].map((m) => m[1]))];
  const faces = {};
  await Promise.all(names.map(async (n) => {
    const t = await fetch(`assets/fonts/${n}/font.css`).then((r) => (r.ok ? r.text() : ''));
    faces[n] = t.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => (/^(data:|https?:)/.test(u) ? m : `url("${ABS(`assets/fonts/${n}/${u}`)}")`));
  }));
  return text.replace(re, (_, n) => faces[n] || '');
}

export async function loadAssets() {
  const jobs = [];
  for (const s of STYLES) {
    const base = s === 'a' ? 'base' : `base-${s}`;
    const dir = s === 'a' ? 'templates' : `templates-${s}`;
    jobs.push(fetch(`assets/${base}.css`).then((r) => r.text()).then(inlineFonts).then((t) => (css[s] = t)));
    for (const t of TYPES[s]) jobs.push(fetch(`assets/${dir}/${t}.html`).then((r) => r.text()).then((h) => (tpl[`${s}/${t}`] = h)));
  }
  await Promise.all(jobs);
}

/** 이 카드 종류가 쓰는 칸 이름들 (편집 패널에 어떤 입력을 보일지 정할 때 쓴다) */
export function slotsOf(style, type) {
  const h = tpl[`${style}/${type}`] || '';
  return new Set([...h.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]));
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (s) => esc(s).replace(/\*(.+?)\*/g, '<span class="hl">$1</span>').replace(/~(.+?)~/g, '<span class="kw">$1</span>').replace(/\n/g, '<br>');
const st = (v) => (v ? ` style="${esc(v)}"` : '');

/** 이미지 주소: 업로드한 이미지(data:)는 그대로, 샘플의 상대경로는 samples/ 기준 */
let resolver = null; // 폴더 열기로 불러온 이미지: 경로 → blob 주소
export const setImageResolver = (f) => { resolver = f; };
export function imgUrl(src, base = 'samples/') {
  if (!src) return '';
  const r = resolver?.(src);
  if (r) return r;
  return /^(data:|blob:|https?:)/.test(src) ? src : ABS(base + src);
}

/** 이미지 위치·확대 → CSS. pos = {x:0~100, y:0~100, zoom:1~3} */
export function posStyle(pos, fallback = '') {
  if (!pos) return fallback;
  const { x = 50, y = 50, zoom = 1 } = pos;
  return `object-fit:cover;object-position:${x}% ${y}%;transform:scale(${zoom});transform-origin:${x}% ${y}%;`;
}

function mediaB(card) {
  let media = '';
  if (card.image) {
    const cls = card.frame === 'phone' ? 'phone' : 'frame';
    media = `<div class="${cls}"${st(card.imgStyle)}><img src="${imgUrl(card.image)}"${st(posStyle(card.imgPos, card.imgFit))}></div>`;
  }
  if (card.images) {
    media = `<div class="stack"${st(card.imgStyle)}>${card.images
      .map((im) => `<div class="frame"><img src="${imgUrl(im.src)}"${st(posStyle(im.pos))}><span class="tag">${fmt(im.label)}</span></div>`)
      .join('')}</div>`;
  }
  return media;
}

// c~g: 이모지·캐릭터·말풍선·B용 위치값을 걷어 낸다 (스킬 render.mjs plainCard와 같다)
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]\uFE0F?\u200D?/gu;
const noEmoji = (s) => (s == null ? s : String(s).replace(EMOJI, '').replace(/^\s+/, '').replace(/ {2,}/g, ' '));
// b 목록 항목 그림: 이모지 대신 그린 선 아이콘 (레슨 L018). i에 이름(book·map·people…)이나 이모지를 쓰면 아이콘, 모르는 이모지는 번호
const LIST_ICON = {
  book: '<path d="M3 5.5C6 4 9 4 12 6c3-2 6-2 9-.5V19c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5z"/><path d="M12 6v13.5"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  people: '<circle cx="8.5" cy="8" r="3.2"/><circle cx="16.5" cy="9" r="2.6"/><path d="M2.5 19.5c.6-3.6 3-5.5 6-5.5s5.4 1.9 6 5.5M15 14.2c3.3-.4 5.8 1.3 6.5 4.8"/>',
  robot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 4.5V8"/><circle cx="12" cy="3.6" r="1.2"/><circle cx="9" cy="13" r="1.3"/><circle cx="15" cy="13" r="1.3"/><path d="M2 12.5v3M22 12.5v3"/>',
  chat: '<path d="M4 5h16v11H10l-4.5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 12.5l3 3 5.5-6"/>',
  bulb: '<path d="M8.5 15.5c-1.8-1.3-3-3.3-3-5.6a6.5 6.5 0 0113 0c0 2.3-1.2 4.3-3 5.6V18h-7z"/><path d="M9.5 21h5"/>',
  pencil: '<path d="M15 4.5l4.5 4.5L9 19.5H4.5V15z"/><path d="M13 6.5l4.5 4.5"/>',
  laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2.5 19h19"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
};
const EMOJI_ICON = { '📖': 'book', '📚': 'book', '📘': 'book', '🗺': 'map', '🧭': 'map', '🤝': 'people', '👥': 'people', '🙋': 'people', '🤖': 'robot', '💬': 'chat', '🗨': 'chat', '✅': 'check', '☑': 'check', '✔': 'check', '💡': 'bulb', '✏': 'pencil', '📝': 'pencil', '🖊': 'pencil', '💻': 'laptop', '🖥': 'laptop', '📱': 'phone', '✨': 'star', '⭐': 'star', '🌟': 'star', '🎯': 'target' };
const listIcon = (i, k) => {
  const key = String(i || '').replace(/[️‍]/g, '');
  const name = LIST_ICON[key] ? key : EMOJI_ICON[key];
  if (name) return `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LIST_ICON[name]}</svg>`;
  return /\p{Extended_Pictographic}/u.test(key) || !key ? String(k + 1) : esc(key);
};
// b: 머리말·버튼 앞에 그린 아이콘이 붙으니 글 속 이모지는 뺀다 (스킬 render.mjs bNoEmoji와 같다)
function bNoEmoji(card) {
  const c = { ...card };
  for (const k of ['kicker', 'button', 'foot']) c[k] = noEmoji(c[k]);
  if (c.brandbox) c.brandbox = { ...c.brandbox, sub: noEmoji(c.brandbox.sub) };
  return c;
}
function plainCard(card) {
  const c = { ...card, char: '', bubble: '', deco: '', imgStyle: '', chipsStyle: '', charStyle: '', bubbleStyle: '' };
  for (const k of ['kicker', 'title', 'sub', 'foot', 'button', 'url']) c[k] = noEmoji(c[k]);
  if (c.chips) c.chips = c.chips.map((x) => ({ ...x, t: noEmoji(x.t) }));
  if (c.items) c.items = c.items.map((x, k) => ({ ...x, t: noEmoji(x.t), d: noEmoji(x.d), i: x.i && !/\p{Extended_Pictographic}/u.test(x.i) ? x.i : String(k + 1).padStart(2, '0') }));
  if (c.rows) c.rows = c.rows.map((r) => ({ no: noEmoji(r.no), ok: noEmoji(r.ok) }));
  if (c.brandbox) c.brandbox = { ...c.brandbox, sub: noEmoji(c.brandbox.sub) };
  return c;
}

function slotsB(card, type, plain) {
  const tone = card.tone || (type === 'hook' ? 'dark' : type === 'cta' ? 'blue' : 'light');
  let deco = '';
  if (card.deco === 'piano') {
    const bars = Array.from({ length: 40 }, (_, i) => {
      const h = Math.round(40 + Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21)) * 190);
      return `<div class="${i % 7 === 3 ? 'y' : ''}" style="height:${h}px"></div>`;
    }).join('');
    const n = 15, W = 1080 / n;
    const white = Array.from({ length: n }, (_, i) => `<div class="w" style="left:${(i * W).toFixed(1)}px;width:${(W - 2).toFixed(1)}px"></div>`).join('');
    const black = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12].map((i) => `<div class="b" style="left:${((i + 1) * W - 24).toFixed(1)}px"></div>`).join('');
    deco = `<div class="wave">${bars}</div><div class="keys">${white}${black}</div>`;
  }
  // 사진 자리(c~g): photo.src 가 있으면 has-photo 표시를 붙여 스타일이 배치를 바꾼다
  const photo = card.photo?.src
    ? `<div class="photo"><img src="${imgUrl(card.photo.src)}"${st(posStyle(card.photo.pos))}>${card.photo.credit ? `<span class="credit">Photo: ${esc(card.photo.credit)}</span>` : ''}</div>`
    : '';
  const bb = card.brandbox;
  return {
    tone: photo ? `${tone} has-photo` : tone,
    photo,
    noLabel: esc(card.labels?.no || '이전'),
    okLabel: esc(card.labels?.ok || '이제'),
    noList: (card.rows || []).map((r) => `<li>${fmt(r.no)}</li>`).join(''),
    okList: (card.rows || []).map((r) => `<li>${fmt(r.ok)}</li>`).join(''),
    kicker: fmt(card.kicker),
    deco,
    char: card.char ? `<img class="char" src="${ABS(`assets/characters/${OLD_CHAR[card.char] || card.char}.png`)}"${st(OLD_CHAR[card.char] ? (card.charStyle || '').replace(/transform:\s*rotate\([^)]*\);?/g, '') : card.charStyle)}>` : '',
    bubble: card.bubble ? `<div class="bubble"${st(card.bubbleStyle)}>${fmt(card.bubble)}</div>` : '',
    media: mediaB(card),
    chips: (card.chips || []).length ? `<div class="chips"${st(card.chipsStyle)}>${card.chips.map((c) => `<div class="chip${c.y ? ' y' : ''}">${fmt(c.t)}</div>`).join('')}</div>` : '',
    rows: (card.rows || []).map((r) => `<div class="row"><div class="no"><span class="ic">${plain ? '' : ICON_NO}</span>${fmt(r.no)}</div><div class="ok"><span class="ic">${plain ? '' : ICON_OK}</span>${fmt(r.ok)}</div></div>`).join(''),
    items: (card.items || []).map((it, k) => `<div class="item"><div class="ic">${listIcon(it.i, k)}</div><div><div class="t">${fmt(it.t)}</div>${it.d ? `<div class="d">${fmt(it.d)}</div>` : ''}</div></div>`).join(''),
    brandbox: bb ? `<div class="brandbox"><div class="n">${esc(bb.name)} <small>${esc(bb.ko || '')}</small></div><div class="s">${esc(bb.sub || '')}</div></div>` : '',
  };
}

/** 카드 한 장 → 완성된 HTML 문서 문자열 (iframe srcdoc에 넣는다) */
export function buildCardHtml(deck, card, i, total) {
  const s = STYLES.includes(deck.style) ? deck.style : 'a';
  const plain = s !== 'a' && s !== 'b';
  if (plain) card = plainCard(card);
  else if (s === 'b') card = bNoEmoji(card);
  const type = card.type;
  let html = tpl[`${s}/${type}`];
  if (!html) return `<body style="font:40px sans-serif;padding:80px">알 수 없는 카드 종류: ${esc(type)}</body>`;
  const slots = {
    css: '',
    brand: esc(deck.brand || ''),
    page: `${i + 1}/${total}`,
    title: fmt(card.title),
    sub: fmt(card.sub),
    foot: fmt(card.foot),
    num: esc(card.num),
    unit: esc(card.unit),
    button: esc(card.button),
    url: fmt(card.url),
    items: (card.items || []).map((it, k) => `<div class="item"><div class="n">${k + 1}</div><div><div class="t">${fmt(it.t)}</div>${it.d ? `<div class="d">${fmt(it.d)}</div>` : ''}</div></div>`).join(''),
    steps: (card.steps || []).map((it, k) => `<div class="step"><div class="n">${k + 1}</div><div><div class="t">${fmt(it.t)}</div>${it.d ? `<div class="d">${fmt(it.d)}</div>` : ''}</div></div>`).join(''),
    shot: card.image
      ? `<div class="shot"><img src="${imgUrl(card.image)}"${st(posStyle(card.imgPos))}></div>`
      : '<div class="shot empty">스크린샷 자리</div>',
  };
  if (s !== 'a') Object.assign(slots, slotsB(card, type, plain));
  html = html.replace(/\{\{(\w+)\}\}/g, (_, k) => slots[k] ?? '');
  // CSS는 <link> 대신 <style>로 넣는다 (srcdoc 안에서도, 이미지로 저장할 때도 안전)
  html = html.replace(/<link rel="stylesheet" href="[^"]*">/, `<style>${css[s]}</style>`);
  // 요소별 크기: 글 덩어리는 zoom(주변 배치도 같이 밀림), 위치가 정해진 것들은 scale(제자리에서 커짐)
  const sz = Object.entries(card.sz || {})
    .filter(([k, v]) => SZ[k] && v && v !== 1)
    .map(([k, v]) => {
      const [sel, mode] = SZ[k];
      return mode === 'zoom' ? `${sel}{zoom:${v}}` : `${sel}{scale:${v}${k === 'foot' ? ';transform-origin:left bottom' : ''}}`;
    }).join('');
  if (sz) html = html.replace('</head>', `<style>${sz}</style></head>`);
  // 직접 옮기기·돌리기 값(card.ov): 글 덩어리는 zoom 때문에 이동값이 같이 커지므로 나눠 준다
  const ov = Object.entries(card.ov || {})
    .filter(([k]) => EL[k])
    .map(([k, o]) => {
      const z = ZOOM_KEYS.has(k) ? (card.sz?.[k] || 1) : 1;
      const d = [];
      if (!STYLE_POS.has(k) && (o.x || o.y)) d.push(`translate:${(o.x || 0) / z}px ${(o.y || 0) / z}px`);
      if (o.r) d.push(`rotate:${o.r}deg`);
      if (k === 'foot' && (d.length || card.sz?.foot)) d.push('transform-origin:left bottom');
      return d.length ? `${OV_SEL[k] || EL[k]}{${d.join(';')}}` : '';
    }).join('');
  if (ov) html = html.replace('</head>', `<style>${ov}</style></head>`);
  if (deck.theme) html = html.replace('</head>', `<style>:root{${Object.entries(deck.theme).map(([k, v]) => `--${k}:${v}`).join(';')}}</style></head>`);
  return html;
}
