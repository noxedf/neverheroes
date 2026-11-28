const NPC_LIB_BODY_PARTS = [['hp', 'HP']];
const NPC_LIB_DEFAULT_PART_HP = 10;
const NPC_LIB_DEFAULT_VISION_RADIUS = 12;
function npcLibResizeImage(file, maxDim) {
return new Promise((resolve, reject) => {
if (!file.type.startsWith('image/')) { reject(new Error('Escolha um arquivo de imagem válido.')); return; }
const reader = new FileReader();
reader.onload = (e) => {
const img = new Image();
img.onload = () => {
const side = Math.min(img.width, img.height);
const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
const dim = Math.min(maxDim, side);
const c = document.createElement('canvas');
c.width = dim; c.height = dim;
c.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, dim, dim);
resolve(c.toDataURL('image/jpeg', 0.82));
};
img.onerror = () => reject(new Error('Não foi possível ler essa imagem.'));
img.src = e.target.result;
};
reader.onerror = () => reject(new Error('Não foi possível ler esse arquivo.'));
reader.readAsDataURL(file);
});
}
function npcLibDefaultHp() {
const hp = {};
NPC_LIB_BODY_PARTS.forEach(([k]) => { hp[k] = NPC_LIB_DEFAULT_PART_HP; });
return hp;
}
let npcLibTemplates = [];
let npcLibEditingId = null;
let npcLibFormOpen = null;
let npcLibSearch = '';
let npcLibSort = 'name';
let npcLibKindFilter = '';
async function fetchNpcTemplates(uid) {
const snap = await db.collection('npcTemplates').where('ownerId', '==', uid).get();
const list = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR'));
return list;
}
function initNpcLibraryPanel(containerId, opts) {
const box = document.getElementById(containerId);
if (!box) return;
box.innerHTML = '<p class="tc-meta">Carregando biblioteca…</p>';
npcLibEditingId = null;
npcLibFormOpen = null;
npcLibSearch = '';
npcLibSort = 'name';
npcLibKindFilter = '';
loadAndRenderNpcLibrary(box, opts);
}
async function loadAndRenderNpcLibrary(box, opts) {
try {
npcLibTemplates = await fetchNpcTemplates(opts.uid);
} catch (err) {
box.innerHTML = `<div class="error-msg">Erro ao carregar biblioteca: ${escapeHtml(err.message)}</div>`;
return;
}
if (npcLibFormOpen === null) npcLibFormOpen = npcLibTemplates.length === 0;
renderNpcLibraryUI(box, opts);
}
function npcLibTotalHp(t) {
return NPC_LIB_BODY_PARTS.reduce((s, [k]) => s + ((t.hp && t.hp[k]) || 0), 0);
}
function npcLibFilteredList() {
const term = npcLibSearch.trim().toLowerCase();
let list = term
? npcLibTemplates.filter(t => (t.name || '').toLowerCase().includes(term))
: npcLibTemplates.slice();
if (npcLibKindFilter) list = list.filter(t => (t.kind || 'monstro') === npcLibKindFilter);
if (npcLibSort === 'hp-desc') list.sort((a, b) => npcLibTotalHp(b) - npcLibTotalHp(a));
else if (npcLibSort === 'hp-asc') list.sort((a, b) => npcLibTotalHp(a) - npcLibTotalHp(b));
return list;
}
function renderNpcLibraryUI(box, opts) {
const editing = npcLibEditingId ? npcLibTemplates.find(t => t.id === npcLibEditingId) : null;
const formHp = Object.assign({}, npcLibDefaultHp(), (editing && editing.hp) || {});
const visionOn = !!(editing && editing.visionOn);
const visionRadius = (editing && editing.visionRadius) || NPC_LIB_DEFAULT_VISION_RADIUS;
const formOpen = editing ? true : npcLibFormOpen;
box.innerHTML = `
<button type="button" class="npc-lib-form-toggle" id="npcLibFormToggleBtn">
<span>${editing ? '✏️ Editando: ' + escapeHtml(editing.name || '') : '✦ Novo NPC/Monstro'}</span>
<span class="npc-lib-form-toggle-chevron">${formOpen ? '▾' : '▸'}</span>
</button>
<div class="npc-lib-form${formOpen ? '' : ' npc-lib-form-collapsed'}" id="npcLibFormBox">
<div class="npc-lib-form-grid">
<div>
<div class="field"><input type="text" id="npcLibName" placeholder="Nome (ex.: Lobo Sombrio)" value="${escapeHtml(editing ? editing.name || '' : '')}"></div>
<div class="field"><input type="file" id="npcLibImage" accept="image/*"></div>
<label class="npc-lib-color-row">
Cor (aura e contorno na mesa)
<input type="color" id="npcLibColor" value="${escapeHtml((editing && editing.color) || '#8f7a4c')}">
</label>
</div>
${editing && editing.image ? `<img src="${escapeHtml(editing.image)}" alt="" class="npc-lib-preview">` : ''}
</div>
<p class="npc-lib-subhead">HP padrão</p>
<div class="npc-lib-hp-grid">
${NPC_LIB_BODY_PARTS.map(([k, label]) => `
<label class="npc-lib-hp-field">${label}
<input type="number" min="0" step="1" data-npc-lib-hp="${k}" value="${formHp[k]}">
</label>`).join('')}
</div>
<div class="npc-lib-hp-grid" style="margin-top:8px;">
<label class="npc-lib-hp-field">🛡 HP-Armor (opcional)
<input type="number" min="0" step="1" id="npcLibArmor" value="${(editing && editing.armorHp) || 0}" title="Durabilidade da armadura: o dano tira daqui antes de tirar do HP">
</label>
<label class="npc-lib-hp-field">Tipo
<select id="npcLibKind">
<option value="monstro"${((editing && editing.kind) || 'monstro') === 'monstro' ? ' selected' : ''}>Monstro</option>
<option value="npc"${((editing && editing.kind) || 'monstro') === 'npc' ? ' selected' : ''}>NPC</option>
</select>
</label>
</div>
<label class="inv-consumable-toggle npc-lib-vision-toggle">
<input type="checkbox" id="npcLibVisionOn" ${visionOn ? 'checked' : ''}>
👁 Já nasce enxergando (revela névoa sozinho)
</label>
<div class="field" id="npcLibVisionRadiusField" style="margin-top:6px; ${visionOn ? '' : 'display:none;'}">
<input type="number" id="npcLibVisionRadius" min="1" step="1" placeholder="Alcance de visão (em quadrados)" value="${visionRadius}">
</div>
<div class="error-msg hidden" id="npcLibErr"></div>
<div class="npc-lib-form-actions">
<button class="btn small" id="npcLibSaveBtn" style="width:auto;">${editing ? 'Salvar alterações' : '💾 Salvar na biblioteca'}</button>
${editing ? `<button class="btn secondary small" id="npcLibCancelBtn" style="width:auto;">Cancelar</button>` : ''}
</div>
</div>
<div class="npc-lib-section-head">
<span class="npc-lib-section-title">📚 Biblioteca</span>
<span class="npc-lib-count" id="npcLibCount">${npcLibTemplates.length}</span>
</div>
${npcLibTemplates.length > 1 ? `
<div class="npc-lib-filter-row">
<span class="npc-lib-search-wrap">
<span class="npc-lib-search-icon">🔍</span>
<input type="text" id="npcLibSearch" placeholder="Buscar por nome…" value="${escapeHtml(npcLibSearch)}">
</span>
<select id="npcLibKindSel" title="Filtrar por tipo">
<option value=""${npcLibKindFilter === '' ? ' selected' : ''}>Todos</option>
<option value="monstro"${npcLibKindFilter === 'monstro' ? ' selected' : ''}>Monstros</option>
<option value="npc"${npcLibKindFilter === 'npc' ? ' selected' : ''}>NPCs</option>
</select>
<select id="npcLibSort">
<option value="name"${npcLibSort === 'name' ? ' selected' : ''}>Nome A-Z</option>
<option value="hp-desc"${npcLibSort === 'hp-desc' ? ' selected' : ''}>Maior HP</option>
<option value="hp-asc"${npcLibSort === 'hp-asc' ? ' selected' : ''}>Menor HP</option>
</select>
</div>` : ''}
<div id="npcLibCardsWrap">${npcLibCardsHtml(opts)}</div>
`;
const toggleBtn = box.querySelector('#npcLibFormToggleBtn');
toggleBtn.addEventListener('click', () => {
if (editing) return;
npcLibFormOpen = !npcLibFormOpen;
renderNpcLibraryUI(box, opts);
});
if (editing) toggleBtn.classList.add('npc-lib-form-toggle-locked');
const visionCheck = box.querySelector('#npcLibVisionOn');
if (visionCheck) visionCheck.addEventListener('change', () => {
box.querySelector('#npcLibVisionRadiusField').style.display = visionCheck.checked ? '' : 'none';
});
box.querySelector('#npcLibSaveBtn').addEventListener('click', () => saveNpcLibraryForm(box, opts));
const cancelBtn = box.querySelector('#npcLibCancelBtn');
if (cancelBtn) cancelBtn.addEventListener('click', () => { npcLibEditingId = null; renderNpcLibraryUI(box, opts); });
const searchEl = box.querySelector('#npcLibSearch');
if (searchEl) searchEl.addEventListener('input', () => {
npcLibSearch = searchEl.value;
refreshNpcLibCards(box, opts);
});
const kindSel = box.querySelector('#npcLibKindSel');
if (kindSel) kindSel.addEventListener('change', () => {
npcLibKindFilter = kindSel.value;
refreshNpcLibCards(box, opts);
});
const sortEl = box.querySelector('#npcLibSort');
if (sortEl) sortEl.addEventListener('change', () => {
npcLibSort = sortEl.value;
refreshNpcLibCards(box, opts);
});
bindNpcLibCardEvents(box, opts);
}
function npcLibCardsHtml(opts) {
if (npcLibTemplates.length === 0) {
return `<div class="npc-lib-empty"><span class="es-icon npc-lib-empty-icon">🗃️</span><p>Nada salvo ainda.<br>Preencha o formulário acima pra começar seu bestiário.</p></div>`;
}
const list = npcLibFilteredList();
if (list.length === 0) {
return `<div class="npc-lib-empty"><span class="es-icon npc-lib-empty-icon">🔍</span><p>Nada encontrado com esse filtro.</p></div>`;
}
return `<div class="npc-lib-list">${list.map((t, i) => {
const totalHp = npcLibTotalHp(t);
const color = t.color || '#8f7a4c';
return `
<div class="npc-lib-card" style="--npc-color:${escapeHtml(color)}; animation-delay:${Math.min(i, 8) * 0.035}s;">
<div class="npc-lib-thumb-ring">
${t.image
? `<img src="${escapeHtml(t.image)}" alt="" class="npc-lib-thumb">`
: `<div class="npc-lib-thumb npc-lib-thumb-ph">👹</div>`}
</div>
<div class="npc-lib-info">
<b>${escapeHtml(t.name || 'Sem nome')}</b>
<span class="npc-lib-badges">
<span class="npc-lib-badge">${(t.kind || 'monstro') === 'npc' ? '🧑 NPC' : '👹 Monstro'}</span>
<span class="npc-lib-badge npc-lib-badge-hp">❤ ${totalHp} HP</span>
${(t.armorHp || 0) > 0 ? `<span class="npc-lib-badge npc-lib-badge-armor">🛡 ${t.armorHp}</span>` : ''}
${t.visionOn ? '<span class="npc-lib-badge npc-lib-badge-vision">👁 visão</span>' : ''}
</span>
</div>
<div class="npc-lib-actions">
${opts.allowAddToTable ? `<button class="btn small" data-npc-lib-add="${t.id}" style="width:auto;">+ Mesa</button>` : ''}
<button class="btn secondary small" data-npc-lib-edit="${t.id}" style="width:auto;">✏️</button>
<button class="skill-remove" data-npc-lib-delete="${t.id}" title="Excluir da biblioteca">✕</button>
</div>
</div>`;
}).join('')}</div>`;
}
function refreshNpcLibCards(box, opts) {
box.querySelector('#npcLibCardsWrap').innerHTML = npcLibCardsHtml(opts);
const list = npcLibFilteredList();
const countEl = box.querySelector('#npcLibCount');
if (countEl) countEl.textContent = list.length === npcLibTemplates.length ? npcLibTemplates.length : `${list.length} de ${npcLibTemplates.length}`;
bindNpcLibCardEvents(box, opts);
}
function bindNpcLibCardEvents(box, opts) {
box.querySelectorAll('[data-npc-lib-edit]').forEach(btn => {
btn.addEventListener('click', () => {
npcLibEditingId = btn.dataset.npcLibEdit;
npcLibFormOpen = true;
renderNpcLibraryUI(box, opts);
box.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
});
box.querySelectorAll('[data-npc-lib-delete]').forEach(btn => {
btn.addEventListener('click', () => deleteNpcLibraryTemplate(box, opts, btn.dataset.npcLibDelete));
});
if (opts.allowAddToTable) {
box.querySelectorAll('[data-npc-lib-add]').forEach(btn => {
btn.addEventListener('click', () => {
const t = npcLibTemplates.find(x => x.id === btn.dataset.npcLibAdd);
if (t) opts.onAddToTable(t);
});
});
}
}
async function saveNpcLibraryForm(box, opts) {
const nameEl = box.querySelector('#npcLibName');
const fileEl = box.querySelector('#npcLibImage');
const colorEl = box.querySelector('#npcLibColor');
const visionOnEl = box.querySelector('#npcLibVisionOn');
const visionRadiusEl = box.querySelector('#npcLibVisionRadius');
const errEl = box.querySelector('#npcLibErr');
const name = nameEl.value.trim();
if (!name) { errEl.textContent = 'Dê um nome pro NPC.'; errEl.classList.remove('hidden'); return; }
const hp = {};
NPC_LIB_BODY_PARTS.forEach(([k]) => {
const inp = box.querySelector(`[data-npc-lib-hp="${k}"]`);
hp[k] = Math.max(0, parseInt(inp.value, 10) || 0);
});
const editing = npcLibEditingId ? npcLibTemplates.find(t => t.id === npcLibEditingId) : null;
const armorEl = box.querySelector('#npcLibArmor');
const kindEl = box.querySelector('#npcLibKind');
const data = {
ownerId: opts.uid,
name,
kind: kindEl && kindEl.value === 'npc' ? 'npc' : 'monstro',
armorHp: Math.max(0, parseInt(armorEl && armorEl.value, 10) || 0),
color: colorEl.value || '#8f7a4c',
hp,
visionOn: !!visionOnEl.checked,
visionRadius: Math.max(1, parseInt(visionRadiusEl.value, 10) || NPC_LIB_DEFAULT_VISION_RADIUS),
updatedAt: firebase.firestore.FieldValue.serverTimestamp()
};
try {
if (fileEl.files && fileEl.files[0]) data.image = await npcLibResizeImage(fileEl.files[0], 240);
else data.image = (editing && editing.image) || '';
if (editing) {
await db.collection('npcTemplates').doc(editing.id).update(data);
npcLibFormOpen = false;
} else {
data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
await db.collection('npcTemplates').add(data);
}
npcLibEditingId = null;
errEl.classList.add('hidden');
await loadAndRenderNpcLibrary(box, opts);
} catch (err) {
errEl.textContent = 'Erro ao salvar: ' + err.message;
errEl.classList.remove('hidden');
}
}
async function deleteNpcLibraryTemplate(box, opts, id) {
if (!confirm('Excluir este NPC da biblioteca? Isso não afeta tokens já colocados em mesas.')) return;
try {
await db.collection('npcTemplates').doc(id).delete();
if (npcLibEditingId === id) npcLibEditingId = null;
await loadAndRenderNpcLibrary(box, opts);
} catch (err) {
alert('Erro ao excluir: ' + err.message);
}
}
