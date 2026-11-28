// Avisa as mesas em que a ficha está jogando que ela mudou (HP, armadura equipada...).
// O token recebe na hora o HP/armadura da ficha; a mesa também relê a ficha quando "sheetRev" muda.
import { doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { hpDaFicha, armaduraEquipada } from "./ficha-shared.js";

// dados = ficha normalizada ({ info, inventario }). comHp=false mexe só na armadura.
export function camposDoToken(dados, comHp) {
  const upd = { sheetRev: Date.now() };
  const a = armaduraEquipada(dados.inventario);
  upd.armor = { hp: a ? { max: a.item.armorHpMax, cur: a.item.armorHp, label: String(a.item.name || "Armadura").slice(0, 80) } : { max: 0, cur: 0 } };
  const h = hpDaFicha(dados.info);
  if (comHp && h.max > 0) upd.hp = { hp: { max: h.max, cur: h.cur } };
  return upd;
}

export async function avisarMesas(db, donoUid, fichaId, dados, comHp) {
  try {
    const u = await getDoc(doc(db, "users", donoUid));
    const mesas = u.exists() && Array.isArray(u.data().activeTables) ? u.data().activeTables : [];
    for (const t of mesas) {
      try {
        const ref = doc(db, "tables", t, "tokens", donoUid);
        const s = await getDoc(ref);
        if (s.exists() && s.data().sheetId === fichaId) await updateDoc(ref, camposDoToken(dados, comHp));
      } catch (e) { /* mesa apagada ou sem permissão */ }
    }
  } catch (e) { /* sem permissão para ler o perfil: a mesa concilia na próxima vez que o token mudar */ }
}
