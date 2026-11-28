import { db, guard, renderTopbar, el } from "./fb.js";
import { doc, getDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { aviso, confirmar } from "./ui.js";
import { ico } from "./icons.js";
import { custoTexto, ampliarImagem, STATUS, esc, fmt, num, normalizar, nomesNaoVazios, resumoEspaco, tipoRotulo, tipoIcone, hpDaFicha } from "./ficha-shared.js";
import { avisarMesas } from "./ficha-mesa-sync.js";

const { user, profile } = await guard();
const content = document.getElementById("content");
const id = new URLSearchParams(location.search).get("id");
if (!id) { location.replace("fichas.html"); throw new Error("sem id"); }

let raw, data, owner;
try {
  const snap = await getDoc(doc(db, "fichas", id));
  if (!snap.exists()) { location.replace("fichas.html"); throw new Error("ficha não existe"); }
  raw = snap.data();
} catch (e) {
  content.replaceChildren(el("div", { class: "msg", text: "Não foi possível abrir a ficha (" + (e.code || e.message) + ")." }));
  throw e;
}
data = normalizar(raw);
owner = { uid: raw.ownerUid, nome: raw.ownerName || "" };
const dono = owner.uid === user.uid;
const podeEditar = dono || profile.role === "master";
const voltar = dono ? "fichas.html" : "master.html";
renderTopbar(profile, dono ? "fichas" : "master", "Ficha de personagem");
document.title = (data.info.nome || "Ficha") + " | Never Heroes";

const dash = (v) => (v === "" || v == null ? "—" : esc(v));
function hpTexto(info) {
  const h = hpDaFicha(info);
  if (!h.max) return dash(info.hp);
  const tem = info.hpAtual !== "" && info.hpAtual != null;
  return tem ? h.cur + " / " + h.max : String(h.max);
}

function barraEdom(atual, max) {
  const m = num(max, 0), a = num(atual, 0);
  const pct = m > 0 ? Math.max(0, Math.min(100, (a / m) * 100)) : 0;
  return `<div class="barra-edom"><i style="width:${pct}%"></i></div>`;
}
const linha = (ic, nome, valor, extra) => `<div class="l2"><span>${ic ? `<i class="ic ${extra || ""}">${ico(ic)}</i>` : ""}${nome}</span><b class="val">${valor}</b></div>`;

function cartaoItem(it, i) {
  const sub = fmt(num(it.espaco, 0) * (it.qty || 0));
  const usar = it.tipo === "consumivel" && podeEditar && it.qty > 0
    ? `<button type="button" class="btn mini sec" data-usar="${i}">Usar 1</button>` : "";
  const armaduraBtns = it.tipo === "armadura" && podeEditar && it.armorHpMax > 0
    ? `<button type="button" class="btn mini sec" data-equipar="${i}">${it.armorEquipped ? "Desequipar" : "Equipar"}</button>${it.armorHp < it.armorHpMax ? `<button type="button" class="btn mini sec" data-reparar="${i}">Consertar</button>` : ""}` : "";
  return `<article class="inv-card is-${it.tipo}">
    <div class="inv-card-head">
      ${it.image ? `<img loading="lazy" decoding="async" src="${it.image}" alt="${esc(it.name)}" class="inv-card-thumb">` : `<span class="inv-card-icon">${tipoIcone(it.tipo)}</span>`}
      <div class="inv-card-name">${esc(it.name)}</div>
      <span class="inv-card-qty" title="Quantidade">×${it.qty}</span>
    </div>
    ${it.tipo === "consumivel" ? `<div class="inv-card-tags"><span class="effect-tag">${ico("flask")} Consumível</span>${it.effectValue ? `<span class="effect-tag dice">${ico("die")} ${esc(it.effectValue)}</span>` : ""}</div>${it.effectDesc ? `<p class="inv-card-desc"><b>Efeito:</b> ${esc(it.effectDesc)}</p>` : ""}` : ""}
    ${it.tipo === "armadura" ? `<div class="inv-card-tags"><span class="effect-tag armor">${ico("shield")} Armadura ${it.armorEquipped ? "(equipada)" : "(guardada)"}</span><span class="effect-tag">HP-Armor ${it.armorHp}/${it.armorHpMax}${it.armorHpMax > 0 && it.armorHp <= 0 ? " · quebrada" : ""}</span></div>
      <div class="armor-gauge${it.armorHpMax > 0 && it.armorHp <= 0 ? " quebrada" : ""}"><i style="width:${it.armorHpMax > 0 ? Math.max(0, Math.min(100, (it.armorHp / it.armorHpMax) * 100)) : 0}%"></i></div>` : ""}
    ${it.tipo === "mochila" ? `<div class="inv-card-tags"><span class="effect-tag backpack">${ico("bag")} Mochila ${it.backpackEquipped ? "(equipada)" : "(guardada)"}</span><span class="effect-tag">+${fmt(it.backpackBonus)} espaço</span></div>` : ""}
    ${it.description ? `<p class="inv-card-desc">${esc(it.description)}</p>` : ""}
    <div class="inv-card-foot"><span class="inv-card-kind">${tipoRotulo(it.tipo)}</span><span>${fmt(it.espaco)} por unidade · subtotal <b>${sub}</b></span>${usar}${armaduraBtns}</div>
  </article>`;
}

function render() {
  const d = data, i = d.info, dm = d.dom;
  const itens = nomesNaoVazios(d.inventario);
  const nome = i.nome || raw.nome || "Sem nome";
  const habs = d.habilidades.filter((h) => h.nome || h.desc || h.image || String(h.custo || "").trim());
  const pass = d.passivas.filter((h) => h.nome || h.desc || h.image);

  content.innerHTML = `
  <div class="toolbar view-actions">
    <a class="btn mini sec" href="${voltar}">← ${dono ? "Minhas fichas" : "Painel do Mestre"}</a>
    <div class="row-btns" style="margin:0">
      <button type="button" class="btn mini sec" id="btnImprimir">Imprimir</button>
      ${podeEditar ? `<a class="btn mini" href="ficha-editor.html?id=${encodeURIComponent(id)}">Editar ficha</a>` : ""}
    </div>
  </div>
  ${dono ? "" : `<p class="dono">Ficha de ${esc(owner.nome || "jogador")}</p>`}

  <div class="ficha">
    <div class="ficha-logo">NEVER HEROES</div>

    <section class="bloco">
      <div class="aba"><i>✦</i>Informações</div>
      <div class="corpo">
        <div class="info-wrap">
        <div class="retrato">${d.retrato ? `<img loading="lazy" decoding="async" class="pic" src="${d.retrato}" alt="Retrato">` : `<div class="pic">${ico("user")}</div>`}</div>
        <div class="info">
          <div>
            ${linha("", "Nome", dash(nome))}${linha("", "Idade", dash(i.idade))}${linha("", "Altura", dash(i.altura))}
          </div>
          <div>
            ${linha("star", "Fama", dash(i.fama))}${linha("heart", "HP", hpTexto(i), "rosa")}${linha("coin", "Dinheiro", dash(i.money), "verde")}
            ${linha("brain", "Sanidade", dash(i.sanidade) + (i.sanidade === "" || i.sanidade == null ? "" : "%"), "rosa")}
          </div>
        </div>
        </div>
        ${(() => { const h = hpDaFicha(i); return h.max && i.hpAtual !== "" && i.hpAtual != null ? `<div class="res-bar hp"><span style="width:${Math.round((h.cur / h.max) * 100)}%"></span></div>` : ""; })()}
        <div class="res-bar san"><span style="width:${Math.max(0, Math.min(100, num(i.sanidade, 0)))}%"></span></div>
      </div>
    </section>

    <section class="bloco">
      <div class="aba"><i>◎</i>Dom</div>
      <div class="corpo">
        ${(() => {
          const lista = [{ nome: dm.nome, categorias: dm.categorias, image: dm.image }].concat(d.domsExtra.filter((x) => x.nome || x.categorias || x.image));
          const varios = lista.length > 1;
          return lista.map((x, k) => `<div class="dom-card${k ? " extra" : ""}">
            ${varios ? `<div class="dom-card-head"><span class="dom-chip">Dom ${k + 1}</span></div>` : ""}
            <div class="dom">${linha("", "Dom", dash(x.nome))}${linha("", "Categorias", dash(x.categorias))}</div>
            ${x.image ? `<img loading="lazy" decoding="async" class="si-img dom-img" data-zoom src="${x.image}" alt="${esc(x.nome || "Dom")}">` : ""}
          </div>`).join("") + `<div class="dom dom-edom">
            ${linha("edom", "EDOM", dash(dm.edom) + " / " + dash(dm.edomMax), "azul")}
            ${barraEdom(dm.edom, dm.edomMax)}
            ${varios ? `<p class="hint dom-edom-nota">A EDOM é uma reserva só, usada por todos os seus doms.</p>` : ""}
          </div>`;
        })()}
      </div>
    </section>

    <section class="bloco">
      <div class="aba"><i>${ico("trend")}</i>Status</div>
      <div class="corpo"><div class="status">${STATUS.map((s) => linha(s[2], s[1], dash(d.status[s[0]]))).join("")}</div></div>
    </section>

    <section class="bloco">
      <div class="aba"><i>${ico("bag")}</i>Mochila</div>
      <div class="corpo">
        <div class="weight-summary">${resumoEspaco(d.inventario)}</div>
        ${itens.length ? `<div class="inv-card-list">${d.inventario.map((it, k) => (String(it.name).trim() ? cartaoItem(it, k) : "")).join("")}</div>` : `<p class="hint" style="margin-top:1rem">Mochila vazia.</p>`}
      </div>
    </section>

    <section class="bloco">
      <div class="aba"><i>✦</i>Habilidades</div>
      <div class="corpo">
        ${habs.length ? `<div class="sheet-item-list">${habs.map((h) => `<div class="sheet-item"><div class="si-head"><span class="si-name">${esc(h.nome || "Sem nome")}</span>${custoTexto(h.custo) ? `<span class="si-meta">${esc(custoTexto(h.custo))}</span>` : ""}</div>${h.image ? `<img loading="lazy" decoding="async" class="si-img" data-zoom src="${h.image}" alt="${esc(h.nome || "Habilidade")}">` : ""}${h.desc ? `<p>${esc(h.desc)}</p>` : ""}</div>`).join("")}</div>` : `<p class="hint" style="margin:0">Nenhuma habilidade.</p>`}
      </div>
    </section>

    <section class="bloco">
      <div class="aba"><i>${ico("lock")}</i>Habilidades passivas</div>
      <div class="corpo">
        ${pass.length ? `<div class="sheet-item-list">${pass.map((h) => `<div class="sheet-item"><div class="si-head"><span class="si-name">${esc(h.nome || "Sem nome")}</span></div>${h.image ? `<img loading="lazy" decoding="async" class="si-img" data-zoom src="${h.image}" alt="${esc(h.nome || "Habilidade")}">` : ""}${h.desc ? `<p>${esc(h.desc)}</p>` : ""}</div>`).join("")}</div>` : `<p class="hint" style="margin:0">Nenhuma habilidade passiva.</p>`}
      </div>
    </section>

    <section class="bloco">
      <div class="aba"><i>${ico("user")}</i>Aparência</div>
      <div class="corpo">${d.retrato ? `<div class="apar-view"><img loading="lazy" decoding="async" class="apar-pic" data-zoom src="${d.retrato}" alt="${esc(nome)}"></div>` : ""}${d.aparencia.trim() ? `<p class="sheet-text">${esc(d.aparencia)}</p>` : `<p class="hint" style="margin:0">Sem descrição.</p>`}</div>
    </section>
  </div>`;

  document.getElementById("btnImprimir").onclick = () => print();
  content.querySelectorAll("[data-zoom]").forEach((im) => im.addEventListener("click", () => ampliarImagem(im.src)));
  content.querySelectorAll("[data-usar]").forEach((b) => b.addEventListener("click", () => usar(parseInt(b.dataset.usar, 10), b)));
  content.querySelectorAll("[data-equipar]").forEach((b) => b.addEventListener("click", () => equipar(parseInt(b.dataset.equipar, 10), b)));
  content.querySelectorAll("[data-reparar]").forEach((b) => b.addEventListener("click", () => reparar(parseInt(b.dataset.reparar, 10), b)));
}

async function salvarInventario(antes, btn, msg) {
  btn.disabled = true;
  try {
    await updateDoc(doc(db, "fichas", id), { inventario: data.inventario, updatedAt: serverTimestamp() });
    avisarMesas(db, raw.ownerUid, id, data, false);
    render(); aviso(msg, "ok");
  } catch (e) {
    data.inventario = antes; btn.disabled = false;
    aviso("Não foi possível salvar (" + (e.code || e.message) + ").");
  }
}
// Só uma armadura equipada por vez.
async function equipar(i, btn) {
  const it = data.inventario[i]; if (!it || it.tipo !== "armadura") return;
  const antes = data.inventario.map((x) => ({ ...x }));
  const vaiEquipar = !it.armorEquipped;
  data.inventario.forEach((x, j) => { x.armorEquipped = j === i && vaiEquipar; });
  await salvarInventario(antes, btn, vaiEquipar ? it.name + " equipada." : it.name + " guardada.");
}
async function reparar(i, btn) {
  const it = data.inventario[i]; if (!it || it.tipo !== "armadura") return;
  const antes = data.inventario.map((x) => ({ ...x }));
  it.armorHp = it.armorHpMax;
  await salvarInventario(antes, btn, it.name + " consertada.");
}

async function usar(i, btn) {
  const it = data.inventario[i];
  if (!it || it.qty <= 0) return;
  if (!await confirmar("Usar 1 unidade de \"" + it.name + "\"?" + (it.effectDesc ? "\n\nEfeito: " + it.effectDesc : ""))) return;
  btn.disabled = true;
  it.qty -= 1;
  try {
    await updateDoc(doc(db, "fichas", id), { inventario: data.inventario, updatedAt: serverTimestamp() });
    render(); aviso("Usou 1 unidade de " + it.name + ".", "ok");
  } catch (e) {
    it.qty += 1; btn.disabled = false;
    aviso("Não foi possível salvar (" + (e.code || e.message) + ").");
  }
}

render();
