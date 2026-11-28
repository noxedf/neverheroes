import { ico } from "./icons.js";
// Modelo da ficha e regras do inventário (usado pela visualização e pelo editor).
export const STATUS = [
  ["sorte", "Sorte", "clover"], ["vontade", "Vontade", "flame"],
  ["foco", "Foco", "target"], ["destreza", "Destreza", "feather"],
  ["forca", "Força", "dumbbell"], ["agilidade", "Agilidade", "bolt"],
  ["intelecto", "Intelecto", "book"], ["constituicao", "Constituição", "shield"],
  ["carisma", "Carisma", "spark"], ["instintos", "Instintos", "eye"]
];
export const ESPACO_BASE = 30; // "Espaço 00/30" da ficha

export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
export function num(v, d) { const n = parseFloat(v); return isFinite(n) ? n : (d === undefined ? 0 : d); }
const r2 = (n) => Math.round(n * 100) / 100;
export const fmt = (n) => String(r2(n)).replace(".", ",");

// Imagens só entram se forem data-URL de imagem: o Mestre abre fichas de outras pessoas.
export function safeImg(v) {
  return typeof v === "string" && v.length < 700000 && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : "";
}

export function itemVazio() {
  return { name: "", espaco: 1, qty: 1, tipo: "comum", effectValue: "", effectDesc: "", backpackEquipped: false, backpackBonus: 0, armorHpMax: 0, armorHp: 0, armorEquipped: false, description: "", image: "" };
}
export function itemShape(it) {
  if (typeof it === "string") return { ...itemVazio(), name: it.slice(0, 80) };
  it = it || {};
  const q = parseInt(it.qty, 10);
  const tipo = it.tipo === "consumivel" || it.tipo === "mochila" || it.tipo === "armadura" ? it.tipo : "comum";
  // Armadura: "HP-Armor" é a durabilidade; o dano tira dela antes de tirar do HP normal.
  const aMax = tipo === "armadura" ? Math.max(0, Math.round(num(it.armorHpMax, 0))) : 0;
  const aTem = it.armorHp !== undefined && it.armorHp !== "" && it.armorHp !== null;
  const aCur = tipo === "armadura" ? Math.max(0, Math.min(aMax, Math.round(aTem ? num(it.armorHp, 0) : aMax))) : 0;
  return {
    name: String(it.name || "").slice(0, 80),
    espaco: Math.max(0, num(it.espaco, 1)),
    qty: isNaN(q) ? 1 : Math.max(0, q),
    tipo,
    armorHpMax: aMax, armorHp: aCur, armorEquipped: tipo === "armadura" && !!it.armorEquipped,
    effectValue: String(it.effectValue || "").slice(0, 40),
    effectDesc: String(it.effectDesc || "").slice(0, 300),
    backpackEquipped: !!it.backpackEquipped,
    backpackBonus: Math.max(0, num(it.backpackBonus, 0)),
    description: String(it.description || "").slice(0, 1500),
    image: safeImg(it.image)
  };
}

// Doms além do principal: só nome e categorias (a EDOM é uma reserva só, compartilhada).
export const domExtraVazio = () => ({ nome: "", categorias: "", image: "" });
export function domExtraShape(d) {
  d = d || {};
  return { nome: String(d.nome || "").slice(0, 80), categorias: String(d.categorias || "").slice(0, 120), image: safeImg(d.image) };
}
// Nomes de todos os doms preenchidos (principal primeiro). Aceita ficha crua ou normalizada.
export function nomesDoms(f) {
  f = f || {};
  return [f.dom && f.dom.nome].concat(Array.isArray(f.domsExtra) ? f.domsExtra.map((d) => d && d.nome) : [])
    .map((n) => String(n || "").trim()).filter(Boolean);
}

export function novaFicha() {
  const status = {}; STATUS.forEach((s) => (status[s[0]] = ""));
  return {
    info: { nome: "", idade: "", altura: "", fama: 0, hp: "", hpAtual: "", money: 0, sanidade: 100 },
    dom: { nome: "", categorias: "", edom: 100, edomMax: 100, image: "" },
    domsExtra: [],
    status, inventario: [itemVazio()], habilidades: [], passivas: [], aparencia: "", retrato: ""
  };
}

// Aceita fichas antigas (mochila = 30 textos) e converte para itens.
export function normalizar(raw) {
  raw = raw || {};
  const b = novaFicha();
  let inv;
  if (Array.isArray(raw.inventario)) inv = raw.inventario.map(itemShape);
  else if (Array.isArray(raw.mochila)) inv = raw.mochila.filter((x) => String(x || "").trim()).map(itemShape);
  else inv = [];
  const lista = (l, comCusto) => (Array.isArray(l) ? l : []).map((x) => ({
    nome: String((x && x.nome) || "").slice(0, 80),
    ...(comCusto ? { custo: x && x.custo !== undefined && x.custo !== null ? String(x.custo).trim().slice(0, 60) : "" } : {}),
    desc: String((x && x.desc) || "").slice(0, 1500),
    image: safeImg(x && x.image)
  }));
  return {
    info: { ...b.info, ...(raw.info || {}) },
    dom: { ...b.dom, ...(raw.dom || {}), image: safeImg(raw.dom && raw.dom.image) },
    domsExtra: (Array.isArray(raw.domsExtra) ? raw.domsExtra : []).slice(0, 8).map(domExtraShape),
    status: { ...b.status, ...(raw.status || {}) },
    inventario: inv.length ? inv : [itemVazio()],
    habilidades: lista(raw.habilidades, true),
    passivas: lista(raw.passivas, false),
    aparencia: String(raw.aparencia || ""),
    retrato: safeImg(raw.retrato)
  };
}

// Custo de habilidade: texto livre. Só número (fichas antigas) continua aparecendo como "N EDOM".
export function custoTexto(c) {
  const t = String(c == null ? "" : c).trim();
  if (!t) return "";
  return /^\d+([.,]\d+)?$/.test(t) ? t + " EDOM" : t;
}

export const nomesNaoVazios = (items) => (items || []).filter((i) => String(i.name || "").trim());
export function espacoUsado(items) {
  return r2(nomesNaoVazios(items).reduce((s, i) => s + num(i.espaco, 0) * (parseInt(i.qty, 10) || 0), 0));
}
export function capacidade(items) {
  return r2(ESPACO_BASE + (items || []).reduce((s, i) => s + (i.tipo === "mochila" && i.backpackEquipped ? num(i.backpackBonus, 0) : 0), 0));
}
export function estado(usado, cap) {
  const c = cap > 0 ? cap : 1;
  if (usado > c) return { chave: "sobrecarga", rotulo: "Sobrecarregada", cls: "malign" };
  if (usado === c) return { chave: "cheia", rotulo: "Mochila cheia", cls: "malign" };
  if (usado >= c * 0.8) return { chave: "quase", rotulo: "Quase cheia", cls: "info" };
  return { chave: "livre", rotulo: "Com espaço", cls: "benign" };
}
export function resumoEspaco(items) {
  const usado = espacoUsado(items), cap = capacidade(items), st = estado(usado, cap);
  const extra = r2(cap - ESPACO_BASE);
  const pct = cap > 0 ? Math.max(0, Math.min(100, (usado / cap) * 100)) : 0;
  return `<div class="weight-summary-row">
    <span>Espaço usado: <b>${fmt(usado)}</b> / ${fmt(cap)}${extra ? ` <small>(base ${ESPACO_BASE} · mochila +${fmt(extra)})</small>` : ""}</span>
    <span class="tag ${st.cls}">${st.rotulo}</span></div>
    <div class="weight-gauge"><span class="weight-gauge-fill ${st.cls}" style="width:${pct}%"></span></div>
    ${usado > cap ? `<p class="hint" style="margin:.5rem 0 0">Você carrega ${fmt(usado - cap)} de espaço além do limite.</p>` : ""}`;
}
export const tipoRotulo = (t) => (t === "consumivel" ? ico("flask") + " Consumível" : t === "mochila" ? ico("bag") + " Mochila" : t === "armadura" ? ico("shield") + " Armadura" : ico("box") + " Item comum");
export const tipoIcone = (t) => (t === "consumivel" ? ico("flask") : t === "mochila" ? ico("bag") : t === "armadura" ? ico("shield") : ico("box"));

// ---- HP e armadura (usados pela ficha e pela mesa) ----
// info.hp é o HP máximo; info.hpAtual é o HP de agora (vazio = cheio).
export function hpDaFicha(info) {
  info = info || {};
  const max = Math.round(num(info.hp, 0));
  const tem = info.hpAtual !== undefined && info.hpAtual !== "" && info.hpAtual !== null;
  const cur = Math.max(0, Math.min(max, Math.round(tem ? num(info.hpAtual, max) : max)));
  return { max: max > 0 ? max : 0, cur: max > 0 ? cur : 0 };
}
// A armadura equipada (só uma por vez). Devolve { i, item } ou null.
export function armaduraEquipada(items) {
  const lista = items || [];
  for (let i = 0; i < lista.length; i++) {
    const it = lista[i];
    if (it && it.tipo === "armadura" && it.armorEquipped && it.armorHpMax > 0) return { i, item: it };
  }
  return null;
}


// Clique numa imagem para vê-la grande (Esc ou clique fecha).
export function ampliarImagem(src) {
  if (!src) return;
  const fundo = document.createElement("div"); fundo.className = "lightbox";
  const im = document.createElement("img"); im.src = src; im.alt = "";
  fundo.append(im);
  const fechar = () => { fundo.remove(); document.removeEventListener("keydown", tecla); };
  const tecla = (e) => { if (e.key === "Escape") fechar(); };
  fundo.addEventListener("click", fechar); document.addEventListener("keydown", tecla);
  document.body.append(fundo);
}
