// Biblioteca de Monstros e NPCs dentro do Painel do Mestre.
// Reaproveita o mesmo código da mesa (js/mesa/npc-library.js), que usa o Firebase "compat",
// então o SDK compat é carregado só quando o Mestre abre a aba.
import { firebaseConfig } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.14.1/";
const carregar = (src) => new Promise((ok, falha) => {
  const s = document.createElement("script");
  s.src = src; s.async = false;
  s.onload = ok; s.onerror = () => falha(new Error("Não foi possível carregar " + src));
  document.head.append(s);
});

let pronto = null;
function preparar(uid) {
  if (pronto) return pronto;
  pronto = (async () => {
    for (const f of ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-firestore-compat.js"]) await carregar(SDK + f);
    const app = window.firebase.initializeApp(firebaseConfig); // app padrão: reaproveita o login já feito
    // npc-library.js espera estes nomes globais (mesmos da mesa)
    window.db = app.firestore();
    window.escapeHtml = (v) => (v === null || v === undefined ? "" : String(v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"));
    // espera o SDK compat restaurar o login, senão as consultas saem sem autenticação
    const u = await new Promise((res) => { const off = app.auth().onAuthStateChanged((x) => { off(); res(x); }); });
    if (!u || u.uid !== uid) throw new Error("Sessão não encontrada. Recarregue a página.");
    await carregar("js/mesa/npc-library.js");
  })();
  pronto.catch(() => { pronto = null; }); // permite tentar de novo
  return pronto;
}

export async function abrirBiblioteca(uid, box) {
  box.textContent = "Carregando biblioteca…";
  try {
    await preparar(uid);
    window.initNpcLibraryPanel(box.id, { uid, allowAddToTable: false });
  } catch (e) {
    box.textContent = "";
    const d = document.createElement("div");
    d.className = "msg";
    d.textContent = "Não foi possível abrir a biblioteca (" + (e.code || e.message) + "). Confira se as regras do Firestore foram atualizadas.";
    box.append(d);
  }
}
