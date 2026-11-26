// 원본 deck과 편집한 deck을 비교해 변경 요약을 만들고, Claude Code용 수정 지시문(md)을 쓴다. DOM을 쓰지 않는다.
// 카드마다 편집기가 `_o`(원본 번호)와 `_memo`(재작성 요청)를 붙여 두며, deck.json으로 내보낼 때는 clean()으로 뺀다.
import { TYPE_LABEL } from './render.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cut = (v, n = 70) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  const one = String(s ?? '(없음)').replace(/\s+/g, ' ');
  return one.length > n ? `${one.slice(0, n)}…` : one;
};
const pad = (n) => String(n).padStart(2, '0');
export const stamp = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
const clock = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** 편집기 전용 필드(_o, _memo)를 뺀 깨끗한 deck 사본 */
export const clean = (deck) => ({ ...deck, cards: deck.cards.map(({ _o, _memo, ...c }) => c) });

// 업로드한 이미지(data:)는 너무 커서 비교·보관·복사에 그대로 쓰지 않고 길이+해시로 줄인다
const tag = (u) => {
  let h = 0;
  for (let i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) | 0;
  return `data:#${u.length}-${(h >>> 0).toString(36)}`;
};
const shrink = (u) => (typeof u === 'string' && u.startsWith('data:') && u.length > 40 ? tag(u) : u);
/** data: 이미지를 짧은 표식으로 바꾼 사본(비교·보관용). `_o`·`_memo`는 그대로 둔다 */
export function lite(deck) {
  return {
    ...deck,
    cards: deck.cards.map((c) => ({
      ...c,
      ...(c.image ? { image: shrink(c.image) } : {}),
      ...(c.images ? { images: c.images.map((im) => ({ ...im, src: shrink(im.src) })) } : {}),
    })),
  };
}
export const embeddedImages = (deck) => deck.cards.flatMap((c, i) => [c.image, ...(c.images || []).map((im) => im.src)].filter((u) => typeof u === 'string' && u.startsWith('data:')).map(() => i + 1));

const strip = ({ _o, _memo, ...c }) => c;

/**
 * orig: lite(원본 deck, 카드마다 _o 없음 — 인덱스가 원본 번호), deck: lite(편집본, 카드에 _o/_memo)
 * 같은 _o가 두 번 나오면 첫 카드만 원본이고 나머지는 복제로 본다
 */
export function diffDecks(orig, deck, isPlaceholder) {
  const seen = new Set();
  const ids = deck.cards.map((c) => {
    if (c._o === undefined || c._o === null || seen.has(c._o) || !orig.cards[c._o]) return null;
    seen.add(c._o);
    return c._o;
  });
  // 원래 순서를 유지한 카드(최장 증가 부분수열)를 뺀 나머지를 "이동"으로 본다
  const seq = ids.map((id, pos) => ({ id, pos })).filter((x) => x.id !== null);
  const len = seq.map(() => 1), prev = seq.map(() => -1);
  for (let i = 0; i < seq.length; i++) for (let j = 0; j < i; j++) if (seq[j].id < seq[i].id && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
  let best = len.indexOf(Math.max(0, ...len));
  const keep = new Set();
  while (best >= 0) { keep.add(seq[best].pos); best = prev[best]; }
  const moved = new Set(seq.filter((x) => !keep.has(x.pos)).map((x) => x.pos));

  const cards = deck.cards.map((c, i) => {
    const id = ids[i], o = id === null ? null : orig.cards[id], s = strip(c);
    const memo = (c._memo || '').trim();
    const changes = [];
    if (o) for (const k of new Set([...Object.keys(o), ...Object.keys(s)])) if (!same(o[k], s[k])) changes.push({ key: k, from: o[k], to: s[k] });
    return { i, id, s, memo, changes, isNew: !o, placeholder: !o && isPlaceholder(s), moved: moved.has(i) };
  });
  const deleted = orig.cards.map((s, id) => ({ id, s })).filter((x) => !seen.has(x.id));
  return {
    cards, deleted,
    styleChanged: (orig.style || 'b') !== (deck.style || 'b'),
    count: {
      from: orig.cards.length, to: deck.cards.length, deleted: deleted.length,
      added: cards.filter((x) => x.isNew).length, moved: cards.filter((x) => x.moved).length,
      edited: cards.filter((x) => x.changes.length).length, memo: cards.filter((x) => x.memo).length,
    },
  };
}

const label = (s) => `${TYPE_LABEL[s.type] || s.type}(${s.type})`;
const name = (s) => (s.title || s.kicker || s.sub || '제목 없음').replace(/\s+/g, ' ');

/** 한 줄 요약(화면 알림에도 쓴다) */
export function summaryLines(d) {
  const c = d.count, out = [`${c.from}장 → ${c.to}장`];
  if (c.deleted) out.push(`삭제 ${c.deleted}장`);
  if (c.added) out.push(`추가·복제 ${c.added}장`);
  if (c.moved) out.push(`순서 이동 ${c.moved}장`);
  if (c.edited) out.push(`내용 수정 ${c.edited}장`);
  if (c.memo) out.push(`재작성 요청 ${c.memo}장`);
  if (d.styleChanged) out.push('스타일 변경');
  return out;
}

/** o: { deckJson, deckName, only, imgCards, styleFrom, styleTo, brand } */
export function buildMarkdown(d, o) {
  const L = [];
  L.push('# 카드뉴스 수정 지시서', '');
  L.push('아래 지시대로 `cardnews` 스킬로 카드뉴스를 완성하고 PNG까지 렌더해줘.', '');
  L.push(`- 만든 시각: ${clock()}`);
  L.push(`- 스타일: ${d.styleChanged ? `${o.styleFrom} → ${o.styleTo} (변경됨)` : o.styleTo} (a=클린 라이트, b=AKLABS 캐릭터, c=흰 에디토리얼, d=다크 테크, e=종이 미니멀, f=스프링 줄노트, g=모눈 공부노트)`);
  L.push(`- 수정본: 이 지시문 맨 아래 JSON (사용자가 편집기에서 이미 고친 최신본). 이미지가 있는 프로젝트 폴더에 \`${o.deckName}\` 로 저장해서 쓴다`);
  if (o.only) L.push(`- 범위: ${o.only} 덱 전체가 아니라 이 한 장만 다룬다. 아래 JSON에는 이 카드만 들어 있다. 다른 카드는 건드리지 않는다.`);
  L.push(`- 변경 요약: ${summaryLines(d).join(' · ')}`, '');

  L.push('## Claude가 할 일', '');
  L.push('1. `cardnews` 스킬(SKILL.md)을 읽고 규칙을 따른다.');
  L.push('2. 수정본 deck.json은 사용자가 이미 고친 최종 구성이다. **아래 "재작성 요청"과 "내용 채우기" 카드 외에는 내용·순서·종류를 바꾸지 않는다.**');
  L.push('3. **재작성 요청** 카드는 메모대로 해당 카드만 다시 쓴다. 제목 9~14자·목록 4개 이하 등 글자 수 한도는 SKILL.md를 따른다.');
  L.push('4. **내용 채우기** 카드는 기본 문구가 그대로 들어 있다. 앞뒤 카드 맥락에 맞게 채운다. 모르는 사실·수치는 쓰지 말고 사용자에게 묻는다.');
  L.push('5. 카드의 `ov`(이동·회전), `sz`(크기), `imgPos`(이미지 위치·확대), `imgStyle` 등은 편집기에서 손으로 고친 값이다. **지우지 말고 그대로 둔다.** render.mjs가 모두 자동으로 적용한다. 글이나 구조를 크게 바꾼 카드는 그 카드의 `ov`·`sz`를 지우고 보고한다.');
  L.push(`6. 수정이 끝나면 렌더한다: \`node ~/.claude/skills/cardnews/scripts/render.mjs ${o.deckName}\``);
  L.push('7. 경고 0건 확인 후 PNG 전 장을 눈으로 훑는다(잘림·겹침).');
  L.push('8. 마지막에 바꾼 카드 번호와 내용, 렌더 경로를 보고한다.');
  if (o.imgCards.length) L.push(`9. ⚠️ ${o.imgCards.join('·')}번 카드의 업로드 이미지는 편집기 안에만 있어서 JSON에서 \`data:#…\` 표식으로 줄였다. 그 이미지는 프로젝트 폴더의 실제 파일(screenshots/ 등)로 연결하거나 사용자에게 파일을 받는다. 이 표식을 그대로 렌더하지 않는다.`);
  L.push('');

  const ask = d.cards.filter((x) => x.memo), fill = d.cards.filter((x) => x.placeholder && !x.memo);
  L.push('## 재작성 요청', '');
  if (ask.length) for (const x of ask) L.push(`- **${x.i + 1}번** ${label(x.s)} "${name(x.s)}": ${x.memo.replace(/\s+/g, ' ')}`);
  else L.push('- 없음');
  L.push('', '## 내용 채우기 (기본 문구 그대로인 새 카드)', '');
  if (fill.length) for (const x of fill) L.push(`- **${x.i + 1}번** ${label(x.s)} "${name(x.s)}"`);
  else L.push('- 없음');

  L.push('', '## 카드별 상태', '');
  for (const x of d.cards) {
    const tags = [];
    if (x.isNew) tags.push(x.placeholder ? '새로 추가(기본 내용)' : '추가·복제');
    if (x.moved) tags.push(`순서 이동(원래 ${x.id + 1}번)`);
    if (x.changes.length) tags.push('내용 수정');
    if (x.memo) tags.push('재작성 요청');
    L.push(`${x.i + 1}. [${x.s.type}] ${name(x.s)} — ${tags.length ? tags.join(', ') : '변경 없음'}`);
    for (const c of x.changes.slice(0, 8)) L.push(`   - ${c.key}: ${cut(c.from)} → ${cut(c.to)}`);
    if (x.changes.length > 8) L.push(`   - …외 ${x.changes.length - 8}개 항목`);
  }
  L.push('', '## 삭제된 카드', '');
  if (d.deleted.length) for (const x of d.deleted) L.push(`- 원본 ${x.id + 1}번 [${x.s.type}] ${name(x.s)}`);
  else L.push('- 없음');
  L.push('', '## 수정본 deck.json', '', '```json', o.deckJson, '```', '');
  return L.join('\n');
}
