// Never Heroes: a ficha tem um HP único (info.hp), então a mesa usa uma única "parte".
const BODY_PARTS_TABLE = [['hp', 'HP']];
const BODY_PART_LABEL = Object.fromEntries(BODY_PARTS_TABLE);
const DEFAULT_PART_HP = 10;
function defaultTokenHp() {
const hp = {};
BODY_PARTS_TABLE.forEach(([k]) => { hp[k] = { max: DEFAULT_PART_HP, cur: DEFAULT_PART_HP }; });
return hp;
}
function defaultTokenArmor() {
const armor = {};
BODY_PARTS_TABLE.forEach(([k]) => { armor[k] = { max: 0, cur: 0 }; });
return armor;
}
function nhHpFromSheet(sheet) {
const m = sheet && sheet.hpMax > 0 ? sheet.hpMax : DEFAULT_PART_HP;
const c = (sheet && sheet.hpMax > 0 && isFinite(sheet.hpCur)) ? Math.max(0, Math.min(m, sheet.hpCur)) : m;
return { hp: { max: m, cur: c } };
}
// HP de armadura do token = HP-Armor da armadura equipada na ficha (ou 0).
function nhArmorFromSheet(sheet) {
const a = sheet && sheet.armor;
return { hp: a ? { max: a.max, cur: a.cur, label: a.label } : { max: 0, cur: 0 } };
}
// Normaliza uma parte { max, cur }: inteiros, sem negativos, atual nunca acima do máximo.
function nhPart(p) {
p = p || {};
const max = Math.max(0, Math.round(Number(p.max)) || 0);
const cur = Math.max(0, Math.min(max, Math.round(Number(p.cur)) || 0));
return Object.assign({}, p, { max, cur });
}
// Regra do dano: a armadura equipada absorve primeiro; só o que sobra tira do HP.
// Cura mexe só no HP. Quantidade negativa (ex.: 1d4-5) vale 0: nunca cura nem recarrega a armadura.
function nhApplyDamage(hpPart, armorPart, action, amount) {
const hp = nhPart(hpPart), armor = nhPart(armorPart);
const n = Math.max(0, Math.floor(Number(amount)) || 0);
const r = { hpBefore: hp.cur, hpMax: hp.max, armorBefore: armor.cur, armorMax: armor.max };
if (action === 'heal') {
hp.cur = Math.min(hp.max, hp.cur + n);
} else {
const absorbed = Math.min(armor.cur, n);
armor.cur -= absorbed;
hp.cur = Math.max(0, hp.cur - (n - absorbed));
}
return Object.assign(r, { hp, armor, hpAfter: hp.cur, armorAfter: armor.cur });
}
function hpFractionColor(pct) {
return pct > 60 ? '#7fb27a' : (pct > 25 ? '#d8b45c' : '#c9564f');
}
function tokenPartsHpPercent(tok) {
const hp = tok.hp || {};
return BODY_PARTS_TABLE.map(([k, label]) => {
const p = hp[k] || { cur: 0, max: 0 };
const max = p.max || 0;
const pct = max ? Math.max(0, Math.min(100, Math.round(((p.cur || 0) / max) * 100))) : null;
return { key: k, label, pct };
});
}
function tokenPartsArmorPercent(tok) {
const armor = tok.armor || {};
return BODY_PARTS_TABLE.map(([k, label]) => {
const p = armor[k] || { cur: 0, max: 0 };
const max = p.max || 0;
const pct = max ? Math.max(0, Math.min(100, Math.round(((p.cur || 0) / max) * 100))) : null;
return { key: k, label, pct, broken: max > 0 && (p.cur || 0) <= 0 };
});
}
function renderDiceTargetOptions() {
const select = document.getElementById('diceTargetSelect');
const targetRow = document.getElementById('diceTargetRow');
const emptyHint = document.getElementById('diceTargetEmpty');
if (!select) return;
const prevValue = select.value;
const tokens = Object.values(liveTokens).filter(t => isTokenInActiveScene(t) && !t.prop && isTokenVisibleToViewer(t));
if (!tokens.length) {
if (targetRow) targetRow.classList.add('hidden');
if (emptyHint) emptyHint.classList.remove('hidden');
select.innerHTML = '<option value="">— sem alvo (rolagem livre) —</option>';
select.value = '';
select.dataset.sig = 'empty';
updateDiceTargetUiState();
return;
}
if (targetRow) targetRow.classList.remove('hidden');
if (emptyHint) emptyHint.classList.add('hidden');
// Só recria as opções se a lista (ids/nomes) mudou: dano e cura mexem no token a toda hora e
// refazer o <select> fechava a lista aberta e podia perder o alvo escolhido.
const optSig = tokens.map(t => t.id + '|' + (t.name || '')).join('~');
if (select.dataset.sig === optSig) { updateDiceTargetUiState(); return; }
select.dataset.sig = optSig;
const options = tokens.map(t => `<option value="${t.id}">${escapeHtml(t.name || 'Token')}</option>`).join('');
select.innerHTML = `<option value="">— sem alvo (rolagem livre) —</option>${options}`;
if (prevValue && tokens.some(t => t.id === prevValue)) select.value = prevValue;
updateDiceTargetUiState();
}
function getSelectedDiceAction() {
const checked = document.querySelector('#diceActionToggle input[name="diceAction"]:checked');
return checked ? checked.value : 'damage';
}
function getCheckedBodyParts() {
return Array.from(document.querySelectorAll('#diceBodyPartChecks input[type=checkbox]:checked'))
.map(cb => cb.value);
}
function updateDiceTargetUiState() {
const targetSel = document.getElementById('diceTargetSelect');
const partRow = document.getElementById('dicePartRow');
if (!targetSel || !partRow) return;
const targetId = targetSel.value;
if (!targetId) {
partRow.classList.add('hidden');
return;
}
partRow.classList.remove('hidden');
}
async function applyRollToBodyPart(tokenId, partKeys, action, amount) {
const ref = db.collection('tables').doc(curTable.id).collection('tokens').doc(tokenId);
try {
const applied = await db.runTransaction(async (tx) => {
const snap = await tx.get(ref);
if (!snap.exists) return { error: 'o alvo não está mais na mesa.' };
const data = snap.data();
const hp = Object.assign({}, defaultTokenHp(), data.hp || {});
const armor = Object.assign({}, defaultTokenArmor(), data.armor || {});
let semHp = false;
const results = partKeys.map(partKey => {
const r = nhApplyDamage(hp[partKey], armor[partKey], action, amount);
if (!(r.hpMax > 0)) semHp = true;
hp[partKey] = r.hp;
armor[partKey] = r.armor;
return { partKey, before: r.hpBefore, after: r.hpAfter, max: r.hpMax, armorBefore: r.armorBefore, armorAfter: r.armorAfter, armorMax: r.armorMax };
});
if (semHp) return { error: 'o alvo está sem HP configurado (HP máximo 0). Defina o HP dele em \"Fichas na mesa\".' };
tx.update(ref, { hp, armor, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
return { targetName: data.name || 'Token', results, hp, armor, sheetId: data.sheetId || null, ownerId: data.ownerId || null };
});
// O token é a "verdade" durante a sessão; a ficha recebe o HP atual e o HP-Armor da armadura.
if (applied && !applied.error && applied.sheetId) syncTokenToSheet(applied.sheetId, applied.hp, applied.armor, false);
return applied;
} catch (err) {
console.error('Erro ao aplicar dano/cura no HP do alvo:', err);
return { error: (err && (err.code || err.message)) || 'erro desconhecido' };
}
}
// ---- Sincronização token → ficha ----
// A ficha guarda info.hp (máximo), info.hpAtual e, na armadura equipada, armorHp/armorHpMax.
// Escritas em lote curto (400 ms) para vários golpes seguidos virarem uma gravação só.
function nhCanWriteSheet(ownerId) {
return !!(curUser && (ownerId === curUser.uid || (curProfile && curProfile.role === 'master')));
}
const nhSheetSyncQueue = {};
function syncTokenToSheet(sheetId, hp, armor, syncMax) {
if (!sheetId) return;
const tok = Object.values(liveTokens).find(t => t.sheetId === sheetId);
if (tok && !nhCanWriteSheet(tok.ownerId)) return; // quem não é dono nem Mestre não escreve em ficha alheia (o dono sincroniza o próprio token)
const q = nhSheetSyncQueue[sheetId] || (nhSheetSyncQueue[sheetId] = {});
if (hp) q.hp = hp;
if (armor) q.armor = armor;
if (syncMax) q.syncMax = true;
clearTimeout(q.timer);
q.timer = setTimeout(() => nhFlushSheetSync(sheetId), syncMax ? 0 : 400);
}
async function nhFlushSheetSync(sheetId) {
const q = nhSheetSyncQueue[sheetId];
if (!q) return;
delete nhSheetSyncQueue[sheetId];
const ref = db.collection('fichas').doc(sheetId);
try {
const novaRaw = await db.runTransaction(async (tx) => {
const snap = await tx.get(ref);
if (!snap.exists) return null;
const f = snap.data();
const upd = {};
const nova = Object.assign({}, f);
const p = q.hp && q.hp.hp ? nhPart(q.hp.hp) : null;
if (p) {
const info = Object.assign({}, f.info || {});
const infoMax = nhInt(info.hp, 0);
// Edição manual do máximo (syncMax) vale; dano/cura só grava se a ficha e o token têm o mesmo máximo.
if (q.syncMax && p.max > 0) { info.hp = p.max; info.hpAtual = p.cur; }
else if (infoMax > 0 && infoMax === p.max) info.hpAtual = p.cur;
if (info.hp !== (f.info || {}).hp || info.hpAtual !== (f.info || {}).hpAtual) { upd['info.hp'] = info.hp; upd['info.hpAtual'] = info.hpAtual; nova.info = info; }
}
const a = q.armor && q.armor.hp ? nhPart(q.armor.hp) : null;
if (a && Array.isArray(f.inventario)) {
const label = q.armor.hp.label;
const inv = f.inventario.slice();
const idx = inv.findIndex(it => it && typeof it === 'object' && it.tipo === 'armadura' && it.armorEquipped && (!label || it.name === label));
if (idx >= 0) {
const it = Object.assign({}, inv[idx]);
const itMax = nhInt(it.armorHpMax, 0);
let mudou = false;
if (q.syncMax) { it.armorHpMax = a.max; it.armorHp = a.cur; mudou = true; }
else if (itMax === a.max) { it.armorHp = a.cur; mudou = true; }
if (mudou) { inv[idx] = it; upd.inventario = inv; nova.inventario = inv; }
}
}
if (!Object.keys(upd).length) return null;
upd.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
tx.update(ref, upd);
return nova;
});
const sh = novaRaw ? mySheets.find(s => s.id === sheetId) : null;
if (sh) Object.assign(sh, nhSheetFromFicha(sheetId, novaRaw));
} catch (err) {
console.warn('Não foi possível gravar o HP/armadura na ficha:', err);
// Uma nova tentativa (até 2), exceto se for falta de permissão — evita laço infinito.
const tries = q.tries || 0;
if (tries < 2 && !(err && err.code === 'permission-denied')) {
const nq = nhSheetSyncQueue[sheetId] || (nhSheetSyncQueue[sheetId] = {});
if (!nq.hp && q.hp) nq.hp = q.hp;
if (!nq.armor && q.armor) nq.armor = q.armor;
if (q.syncMax) nq.syncMax = true;
nq.tries = tries + 1;
clearTimeout(nq.timer);
nq.timer = setTimeout(() => nhFlushSheetSync(sheetId), 2000);
}
}
}
// Edição manual do HP/armadura do token (lista "Fichas na mesa"): grava também o máximo na ficha.
function syncTokenHpToSheet(sheetId, hp) { syncTokenToSheet(sheetId, hp, null, true); }
function syncTokenArmorToSheet(sheetId, armor) { syncTokenToSheet(sheetId, null, armor, true); }
const TABLE_QUICK_DICE = [4, 6, 8, 10, 12, 20, 100];
let tableRollHistory = [];
function tableRollDie(sides) { return 1 + Math.floor(Math.random() * sides); }
const TABLE_DICE_HELP = 'Exemplos: d20, 2d6+3, 2#d20, 4#d6kl2.';
function parseTableRollCommand(raw) {
const cmd = (raw || '').trim().toLowerCase().replace(/\s+/g, '');
if (!cmd) return { error: 'Digite um comando de rolagem.' };
if (cmd.includes('#')) return parseTableAdvantage(cmd, raw);
return parseTableSum(cmd, raw);
}
function parseTableAdvantage(cmd, raw) {
const m = cmd.match(/^(\d*)#d(\d+)(k[hl])?(\d*)([+-]\d+)?$/);
if (!m) return { error: `Não entendi "${raw}". ${TABLE_DICE_HELP}` };
const [, nStr, xStr, keepMode, keepNStr, modStr] = m;
const sides = parseInt(xStr, 10);
if (!sides || sides < 2 || sides > 1000) return { error: 'Escolha um dado entre d2 e d1000.' };
let n = nStr ? parseInt(nStr, 10) : 2;
n = Math.max(2, Math.min(30, n));
const mod = modStr ? parseInt(modStr, 10) : 0;
const rolls = Array.from({ length: n }, () => tableRollDie(sides));
let keepN = keepNStr ? parseInt(keepNStr, 10) : 1;
keepN = Math.max(1, Math.min(n, keepN));
const mode = keepMode === 'kl' ? 'kl' : 'kh';
const sorted = rolls.map((v, i) => ({ v, i })).sort((a, b) => mode === 'kl' ? a.v - b.v : b.v - a.v);
const keptIdx = new Set(sorted.slice(0, keepN).map(o => o.i));
const kept = rolls.filter((_, i) => keptIdx.has(i));
const total = kept.reduce((a, b) => a + b, 0) + mod;
let label = `${n}#d${sides}${mode}${keepN}`;
if (mod) label += (mod > 0 ? `+${mod}` : `${mod}`);
const shown = rolls.map((v, i) => keptIdx.has(i) ? `<b style="color:var(--gold-dim)">${v}</b>` : v).join(', ');
const detail = `[${shown}]${mode === 'kl' ? ' · desvantagem' : (keepN === 1 && n === 2 ? ' · vantagem' : ' · melhor de ' + n)}`;
const isNat20 = sides === 20 && mode === 'kh' && keepN === 1 && kept[0] === 20;
const isNat1 = sides === 20 && mode === 'kl' && keepN === 1 && kept[0] === 1;
return { ok: true, label, detail, total, isNat20, isNat1 };
}
function parseTableSum(cmd, raw) {
const termRe = /([+-]?)(\d*d\d+|\d+)/gi;
const terms = [];
let idx = 0, match;
while ((match = termRe.exec(cmd)) !== null) {
if (match.index !== idx) return { error: `Não entendi "${raw}". ${TABLE_DICE_HELP}` };
idx = termRe.lastIndex;
terms.push({ sign: match[1] === '-' ? -1 : 1, text: match[2] });
}
if (idx !== cmd.length || terms.length === 0) return { error: `Não entendi "${raw}". ${TABLE_DICE_HELP}` };
let total = 0, diceCount = 0;
const parts = [];
for (const term of terms) {
const dMatch = term.text.match(/^(\d*)d(\d+)$/);
if (dMatch) {
const n = dMatch[1] ? parseInt(dMatch[1], 10) : 1;
if (n < 1 || n > 30) return { error: 'Use de 1 a 30 dados por termo (ex.: 2d6).' };
const sides = parseInt(dMatch[2], 10);
if (!sides || sides < 2 || sides > 1000) return { error: 'Escolha dados entre d2 e d1000.' };
diceCount += n;
if (diceCount > 50) return { error: 'Muitos dados na mesma rolagem — no máximo 50 ao todo.' };
const rolls = Array.from({ length: n }, () => tableRollDie(sides));
const sum = rolls.reduce((a, b) => a + b, 0);
total += term.sign * sum;
parts.push({ type: 'dice', sign: term.sign, n, sides, rolls, sum });
} else {
const value = parseInt(term.text, 10);
total += term.sign * value;
parts.push({ type: 'mod', sign: term.sign, value });
}
}
if (diceCount === 0) return { error: 'Inclua ao menos um dado na rolagem, ex: 1d20+3.' };
const label = terms.map((t, i) => (i === 0 ? (t.sign < 0 ? '-' : '') : (t.sign < 0 ? ' - ' : ' + ')) + t.text).join('');
const detail = parts.map(p => p.type === 'dice'
? `${p.sign < 0 ? '-' : ''}${p.n}d${p.sides}[${p.rolls.join(', ')}]`
: (p.sign < 0 ? '-' : '+') + p.value
).join('  ');
const isSingleD20 = parts.length === 1 && parts[0].type === 'dice' && parts[0].n === 1 && parts[0].sides === 20 && parts[0].sign === 1;
const isNat20 = isSingleD20 && parts[0].rolls[0] === 20;
const isNat1 = isSingleD20 && parts[0].rolls[0] === 1;
return { ok: true, label, detail, total, isNat20, isNat1 };
}
function renderTableDiceQuickRow() {
const el = document.getElementById('diceQuickRow');
el.innerHTML = TABLE_QUICK_DICE.map(f => `<button type="button" data-quick="d${f}">d${f}</button>`).join('') +
`<button type="button" data-quick="2#d20">Vant.</button>` +
`<button type="button" data-quick="2#d20kl">Desv.</button>` +
`<button type="button" id="diceInitBtn" class="dice-quick-init" title="Rola a sua iniciativa (d20 + seu modificador) e entra na ordem de turnos">⚔ Iniciativa</button>`;
el.querySelectorAll('[data-quick]').forEach(btn => {
btn.addEventListener('click', () => {
document.getElementById('diceCmdInput').value = btn.dataset.quick;
document.getElementById('diceCmdInput').focus();
});
});
const initBtn = document.getElementById('diceInitBtn');
if (initBtn) initBtn.addEventListener('click', () => rollMyInitiativeQuick());
}
let rollsPublicMap = {};
let rollsMineMap = {};
let diceRollSeenIds = null;
let diceFreshRollIds = new Set();
function mergeAndRenderRolls() {
const merged = Object.assign({}, rollsPublicMap, rollsMineMap);
const list = Object.keys(merged)
.map(id => merged[id])
.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))
.slice(0, 50);
if (diceRollSeenIds === null) {
diceRollSeenIds = new Set(list.map(h => h.id));
} else {
const freshOldestFirst = list.filter(h => !diceRollSeenIds.has(h.id)).reverse();
freshOldestFirst.forEach(h => {
diceRollSeenIds.add(h.id);
diceFreshRollIds.add(h.id);
showDiceRollToast(h);
});
}
tableRollHistory = list.slice();
renderTableDiceLog();
}
function tsMillis(ts) {
if (!ts) return 0;
return ts.toDate ? ts.toDate().getTime() : new Date(ts).getTime();
}
// O detalhe da rolagem é gravado por qualquer cliente: escapa tudo e só devolve como HTML
// o destaque <b> que o próprio parser gera (dados mantidos em vantagem/desvantagem).
function safeRollDetailHtml(detail) {
return escapeHtml(String(detail == null ? '' : detail))
.replace(/&lt;b style=&quot;color:var\(--gold-dim\)&quot;&gt;(\d+)&lt;\/b&gt;/g, '<b style="color:var(--gold-dim)">$1</b>');
}
function showRollsSyncError(context, err) {
console.error(`Erro ao sincronizar rolagens (${context}):`, err);
const errEl = document.getElementById('diceErr');
if (!errEl) return;
const isIndexError = err && (err.code === 'failed-precondition' || /index/i.test(err.message || ''));
errEl.textContent = isIndexError
? `Não foi possível sincronizar as rolagens (${context}): falta criar um índice no Firestore. Veja o console do navegador (F12) — o erro traz um link para criar o índice automaticamente, ou rode "firebase deploy --only firestore:indexes".`
: `Não foi possível sincronizar as rolagens (${context}): ${err.message || err}`;
errEl.style.display = 'block';
}
function listenRolls() {
const rollsRef = db.collection('tables').doc(curTable.id).collection('rolls');
if (isTableOwner()) {
rollsPublicMap = {}; rollsMineMap = {};
rollsUnsub = rollsRef.orderBy('createdAt', 'desc').limit(50)
.onSnapshot(snap => {
rollsPublicMap = {};
snap.docs.forEach(d => { rollsPublicMap[d.id] = { id: d.id, ...d.data() }; });
mergeAndRenderRolls();
}, err => showRollsSyncError('mestre', err));
return;
}
const unsubPublic = rollsRef.where('hidden', '==', false)
.onSnapshot(snap => {
rollsPublicMap = {};
snap.docs.forEach(d => { rollsPublicMap[d.id] = { id: d.id, ...d.data() }; });
mergeAndRenderRolls();
}, err => showRollsSyncError('rolagens públicas', err));
const unsubMine = rollsRef.where('by', '==', curUser.uid)
.onSnapshot(snap => {
rollsMineMap = {};
snap.docs.forEach(d => { rollsMineMap[d.id] = { id: d.id, ...d.data() }; });
mergeAndRenderRolls();
}, err => showRollsSyncError('minhas rolagens', err));
rollsUnsub = () => { unsubPublic(); unsubMine(); };
}
const DICE_LOG_COLLAPSE_KEY = 'nh_diceLogCollapsed';
function isDiceLogCollapsed() {
try { return localStorage.getItem(DICE_LOG_COLLAPSE_KEY) === '1'; }
catch (err) { return false; }
}
function applyDiceLogCollapsed(collapsed) {
const log = document.getElementById('diceLog');
const btn = document.getElementById('diceLogToggle');
if (!log || !btn) return;
log.classList.toggle('hidden', collapsed);
btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
updateDiceLogCount();
}
function updateDiceLogCount() {
const el = document.getElementById('diceLogCount');
if (!el) return;
const n = tableRollHistory.length;
el.textContent = (isDiceLogCollapsed() && n) ? `(${n} ${n === 1 ? 'rolagem' : 'rolagens'})` : '';
}
function initDiceLogToggle() {
const btn = document.getElementById('diceLogToggle');
if (!btn) return;
applyDiceLogCollapsed(isDiceLogCollapsed());
btn.addEventListener('click', () => {
const collapsed = !isDiceLogCollapsed();
try { localStorage.setItem(DICE_LOG_COLLAPSE_KEY, collapsed ? '1' : '0'); } catch (err) {}
applyDiceLogCollapsed(collapsed);
});
}
function renderTableDiceLog() {
const el = document.getElementById('diceLog');
updateDiceLogCount();
if (!tableRollHistory.length) {
el.innerHTML = '<div class="dice-empty">Nenhuma rolagem ainda.</div>';
return;
}
el.innerHTML = tableRollHistory.map(h => {
const isFresh = diceFreshRollIds.has(h.id);
const freshClass = isFresh ? ' de-fresh' + (h.isNat20 ? ' de-crit' : '') + (h.isNat1 ? ' de-fail' : '') : '';
return `
<div class="dice-entry${h.hidden ? ' de-hidden' : ''}${freshClass}">
<div class="de-head">
<span class="de-cmd">${escapeHtml(h.label)}${h.byName ? ` · ${escapeHtml(h.byName)}` : ''}${h.hidden ? ' · 🙈 oculta' : ''}</span>
<span class="de-total${h.isNat20 ? ' crit' : ''}${h.isNat1 ? ' fail' : ''}">${h.total}</span>
</div>
<div class="de-detail">${safeRollDetailHtml(h.detail)}${h.isNat20 ? ' · 🎉 20 natural!' : ''}${h.isNat1 ? ' · 💀 1 natural' : ''}</div>
${h.applyAction ? `
<div class="de-apply">
${h.applyAction === 'heal'
? `<span class="heal">❤️ Curou</span>`
: `<span class="dmg">⚔️ Dano em</span>`}
${escapeHtml(h.applyTargetName || 'alvo')}:
${(h.applyParts || []).map(p => {
const hpText = `${escapeHtml(p.partLabel || '')}: ${p.before} → ${p.after}${p.max != null ? `/${p.max}` : ''} HP`;
const hadArmor = p.armorMax != null && p.armorMax > 0;
if (!hadArmor) return hpText;
const absorbed = (p.armorBefore || 0) - (p.armorAfter || 0);
const armorText = absorbed > 0
? `🛡️ absorveu ${absorbed} (${p.armorAfter}/${p.armorMax}${p.armorAfter <= 0 ? ' — quebrou!' : ''})`
: `🛡️ ${p.armorAfter}/${p.armorMax}${p.armorAfter <= 0 ? ' — quebrada' : ''}`;
return `${hpText} <span class="de-armor-note">${armorText}</span>`;
}).join(' · ')}
</div>` : ''}
</div>`;
}).join('');
// A rolagem mais nova é a primeira do DOM: garante que ela apareça, mesmo
// que a pessoa estivesse com o log rolado pra baixo lendo algo antigo.
el.scrollTop = 0;
// Consumido — evita que a próxima chamada a renderTableDiceLog (ex.: um
// segundo snapshot que não trouxe rolagem nova nenhuma) reaplique o
// efeito de pouso nas mesmas entradas.
diceFreshRollIds.clear();
}
// Balão flutuante sobre o tabuleiro: gira mostrando números aleatórios por
// um instante (suspense) e então encaixa no resultado real já calculado
// (o total já veio pronto do Firestore — aqui só criamos o efeito visual
// de "o dado ainda está rolando"), com brilho dourado em 20 natural e
// tremor vermelho em 1 natural. Cada rolagem nova ganha o seu próprio
// balão independente — não fila nem espera o anterior sumir, pra não
// atrasar a resposta visual se vários jogadores rolarem ao mesmo tempo.
// Estima o teto plausível pros números aleatórios mostrados durante o
// "suspense" do balão — antes girava sempre entre 1 e 20, mesmo numa
// rolagem de d100 ou 2d6 (ficava saltando de "17" pra "84" no instante do
// resultado, quebrando a ilusão). Aqui lemos o(s) dNN do próprio rótulo da
// rolagem (ex.: "2d6+3" → 6, "1d100" → 100, "3#d20kh1" → 20) e giramos
// dentro da faixa do maior dado realmente usado.
function guessSpinCeiling(label) {
const sides = Array.from((label || '').matchAll(/d(\d+)/gi))
.map(m => parseInt(m[1], 10)).filter(n => n > 1);
if (!sides.length) return 20;
return Math.min(100, Math.max(...sides));
}
// Balão flutuante sobre o tabuleiro: o dado tomba (ícone rodando em várias
// etapas, não um giro plano) mostrando números de suspense dentro da faixa
// plausível do próprio dado, cada troca com um "tique" visual (pop rápido,
// como um contador de caça-níquel), até encaixar no resultado real já
// calculado (o total já veio pronto do Firestore — aqui só criamos o efeito
// de "o dado ainda está rolando"). No pouso: brilho dourado varrendo o
// balão em 20 natural, anel vermelho pulsante em 1 natural. A duração do
// giro varia um pouco a cada rolagem (não é sempre idêntica), pra não ficar
// mecânico numa sessão com muitas rolagens seguidas. Cada rolagem nova
// ganha o seu próprio balão independente — não fila nem espera o anterior
// sumir, pra não atrasar a resposta visual se vários jogadores rolarem ao
// mesmo tempo.
function showDiceRollToast(entry) {
const layer = document.getElementById('diceToastLayer');
if (!layer) return;
const el = document.createElement('div');
el.className = 'dice-toast';
// O dado deixou de ser o emoji 🎲 com o número solto ao lado: agora é um
// d20 desenhado (SVG), com o resultado DENTRO da face — que é como um
// dado de verdade se lê na mesa. Só o contorno tomba; o número fica
// parado no centro, senão viraria um borrão ilegível justamente no
// instante em que a pessoa quer ler.
el.innerHTML = `
<div class="dice-toast-die">
<svg class="dtd-shape" viewBox="0 0 100 100" aria-hidden="true">
<polygon points="50,4 93,28 93,72 50,96 7,72 7,28" class="dtd-body"/>
<polygon points="50,4 93,28 50,50 7,28" class="dtd-facet"/>
<polygon points="93,28 93,72 50,50" class="dtd-facet dim"/>
<polygon points="7,28 7,72 50,50" class="dtd-facet dim"/>
<polygon points="50,4 93,28 93,72 50,96 7,72 7,28" class="dtd-outline"/>
</svg>
<span class="dice-toast-total">–</span>
</div>
<div class="dice-toast-body">
<span class="dice-toast-who">${escapeHtml(entry.byName || 'Alguém')}${entry.hidden ? ' · 🙈' : ''}</span>
<span class="dice-toast-cmd">${escapeHtml(entry.label)}</span>
${entry.detail ? `<span class="dice-toast-detail">${escapeHtml(String(entry.detail).replace(/<[^>]*>/g, ''))}</span>` : ''}
</div>`;
layer.appendChild(el);
const totalEl = el.querySelector('.dice-toast-total');
const iconEl = el.querySelector('.dtd-shape');
const ceiling = guessSpinCeiling(entry.label);
const spinMs = 480 + Math.floor(Math.random() * 170); // varia ~480–650ms
const tickMs = 60;
const ticks = Math.max(1, Math.round(spinMs / tickMs));
iconEl.style.animationDuration = spinMs + 'ms';
let i = 0;
const setTotal = (v) => {
const txt = String(v);
totalEl.textContent = txt;
// Número comprido (ex.: soma de vários d10, d100) encolhe pra não
// vazar da face do dado.
totalEl.classList.toggle('wide', txt.replace('-', '').length >= 3);
};
const spinTimer = setInterval(() => {
setTotal(1 + Math.floor(Math.random() * ceiling));
// Reinicia a animação de "tique" a cada troca de número — remover,
// forçar reflow e reaplicar é o jeito confiável de reiniciar a mesma
// CSS animation em rápida sucessão (senão o browser ignora repetições
// da mesma classe já aplicada).
totalEl.classList.remove('ticking');
void totalEl.offsetWidth;
totalEl.classList.add('ticking');
i++;
if (i >= ticks) {
clearInterval(spinTimer);
totalEl.classList.remove('ticking');
setTotal(entry.total);
el.classList.add('settled');
if (entry.isNat20) el.classList.add('crit');
if (entry.isNat1) el.classList.add('fail');
}
}, tickMs);
// Some sozinho depois de um tempo (bate com a animação CSS de saída,
// diceToastOut, que começa em 2.35s) — remove o nó do DOM em vez de só
// deixar invisível, pra não acumular elementos escondidos numa sessão
// longa de mesa com muitas rolagens. O balão ficava 1.75s: com o detalhe
// dos dados aparecendo só depois do pouso, esse tempo mal dava pra ler o
// que tinha saído.
setTimeout(() => el.remove(), 2700);
}
// Publica uma rolagem já calculada na subcoleção de rolagens da mesa — é o
// que faz o balão aparecer sobre o tabuleiro e a entrada entrar no
// histórico de todo mundo. Extraído de doTableRoll pra que outras partes
// da mesa (hoje a iniciativa) possam registrar uma rolagem sem duplicar a
// escrita nem reimplementar o balão.
async function publishTableRoll(result, opts) {
opts = opts || {};
try {
await db.collection('tables').doc(curTable.id).collection('rolls').add({
by: curUser.uid,
byName: curProfile ? curProfile.name : '',
label: opts.label || result.label,
detail: result.detail,
total: result.total,
isNat20: !!result.isNat20,
isNat1: !!result.isNat1,
hidden: !!opts.hidden,
applyAction: null,
applyTargetName: null,
applyParts: null,
createdAt: firebase.firestore.FieldValue.serverTimestamp()
});
} catch (err) {
console.error('Erro ao registrar a rolagem:', err);
}
}
// d20 + modificador, no formato que o parser já entende — usado pela
// iniciativa (painel ⚔️ e atalho do painel de Dados).
function rollInitiativeDice(mod) {
const m = Math.round(Number(mod) || 0);
const cmd = m === 0 ? 'd20' : (m > 0 ? `d20+${m}` : `d20-${Math.abs(m)}`);
return parseTableRollCommand(cmd);
}
// Trava: enquanto a rolagem (e o dano/cura no alvo) não termina, um segundo clique ou Enter
// repetido não dispara outra — antes o dano era aplicado duas vezes.
let diceRolling = false;
async function doTableRoll() {
if (diceRolling) return;
diceRolling = true;
const rollBtn = document.getElementById('diceRollBtn');
if (rollBtn) rollBtn.disabled = true;
try { await doTableRollInner(); }
finally { diceRolling = false; if (rollBtn) rollBtn.disabled = false; }
}
async function doTableRollInner() {
const input = document.getElementById('diceCmdInput');
const errEl = document.getElementById('diceErr');
const hideChk = document.getElementById('diceHideChk');
const targetSel = document.getElementById('diceTargetSelect');
const result = parseTableRollCommand(input.value);
if (result.error) {
errEl.textContent = result.error;
errEl.style.display = 'flex';
// Reinicia a animação mesmo se o erro anterior ainda não tiver sumido
// (dois comandos errados seguidos) — remover e forçar reflow antes de
// reaplicar a classe é o jeito confiável de reiniciar uma CSS animation.
input.classList.remove('dice-input-shake');
void input.offsetWidth;
input.classList.add('dice-input-shake');
return;
}
errEl.style.display = 'none';
input.classList.remove('dice-input-shake');
const targetId = targetSel ? targetSel.value : '';
const partKeys = targetId ? getCheckedBodyParts() : [];
const action = (targetId && partKeys.length) ? getSelectedDiceAction() : '';
// Se um alvo e ao menos uma parte do corpo estiverem marcados, o total da
// própria rolagem é debitado (dano) ou somado (cura) diretamente no HP de
// cada parte marcada, no token do alvo — sem precisar de nenhum passo
// manual extra.
let apply = null;
let applyError = '';
if (targetId && partKeys.length && action) {
const r = await applyRollToBodyPart(targetId, partKeys, action, result.total);
if (r && r.error) applyError = r.error; else apply = r;
}
try {
await db.collection('tables').doc(curTable.id).collection('rolls').add({
by: curUser.uid,
byName: curProfile ? curProfile.name : '',
label: result.label,
detail: result.detail,
total: result.total,
isNat20: !!result.isNat20,
isNat1: !!result.isNat1,
hidden: !!(hideChk && hideChk.checked),
applyAction: apply ? action : null,
applyTargetName: apply ? apply.targetName : null,
applyParts: apply ? apply.results.map(r => ({
partKey: r.partKey,
partLabel: BODY_PART_LABEL[r.partKey],
before: r.before,
after: r.after,
max: r.max,
armorBefore: r.armorBefore,
armorAfter: r.armorAfter,
armorMax: r.armorMax
})) : null,
createdAt: firebase.firestore.FieldValue.serverTimestamp()
});
input.value = '';
input.focus();
updateDiceTargetUiState();
if (applyError) {
errEl.textContent = 'A rolagem foi registrada, mas o ' + (action === 'heal' ? 'cura' : 'dano') + ' não foi aplicado: ' + applyError;
errEl.style.display = 'block';
}
} catch (err) {
errEl.textContent = 'Erro ao registrar a rolagem: ' + err.message;
errEl.style.display = 'block';
}
}
