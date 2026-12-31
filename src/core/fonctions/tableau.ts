import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { cleDeLoi, ECHELLES_DE_LOI, type EchelleDeLoi, type Loi } from "../worldgen/lois";
import { DEGRES, type Degre } from "../worldgen/contestation";
import type { Groupe } from "../worldgen/groupes";
import { risqueDesDecisions } from "./comptes";
import { ceQuePeseLaSaison } from "./employer";
import type { FonctionTenue } from "./fonction";
import type { Charge } from "./gouvernement";
import { cleDuGroupe, demandesDIci, effetDeLaLoi, impotDIci, loisAPrendre, villeAGouverner, type VilleGouvernee, type Vote } from "./gouverner";
import { cranDe } from "./fonction";

/**
 * V4-300 (`specs/societes.md` §12.10, §12.15) — le tableau d'un pouvoir, le même
 * d'un atelier de six personnes à un État : une ligne par décision, une colonne
 * par groupe ou par personne, l'effet dans la case. Aucun effet n'est calculé
 * ici : les cases traduisent en signes ce que rendent les fonctions qui
 * appliqueront la décision. Module PUR.
 */

/** Une case : combien on y gagne (+) ou y perd (−), et en quoi. */
export interface Cellule {
  sens: -2 | -1 | 0 | 1 | 2;
  pourquoi: EchelleDeLoi[];
}
export type Cellules = Record<string, Cellule>;
/** Jusqu'où la colère peut monter, et chez qui : le groupe n'a pas toujours sa colonne. */
export interface ColereAttendue {
  degre: Degre;
  qui: string;
}

/** Au-delà, l'écran de l'auteur (1388 × 794) ne se lit plus : les groupes les plus lourds. */
export const GROUPES_MAX = 8;
/** La moitié d'un avis entier : deux signes. */
const FORT = 0.5;
const enSigne = (x: number, fort: number): Cellule["sens"] => (x === 0 ? 0 : ((Math.sign(x) * (Math.abs(x) >= fort ? 2 : 1)) as Cellule["sens"]));

export interface LigneDeLoi {
  loi: Loi;
  posee: boolean;
  cellules: Cellules;
  vote: Vote | null;
  /** Jusqu'où la colère peut monter, au grand jour ; `null` : personne ne bougera. */
  colere: ColereAttendue | null;
  demandee: boolean;
}

function lireLesAvis(v: VilleGouvernee, loi: Loi, posee: boolean): { cellules: Cellules; colere: ColereAttendue | null } {
  const avis = effetDeLaLoi(v, loi, posee);
  const pire = avis.filter((a) => !a.groupe.secret).sort((a, b) => b.jusqua - a.jusqua || b.groupe.part - a.groupe.part)[0];
  const degre = pire && DEGRES[pire.jusqua];
  return {
    cellules: Object.fromEntries(avis.map((a) => [a.cle, { sens: enSigne(a.avis, FORT), pourquoi: ECHELLES_DE_LOI.filter((k) => a.effets[k] !== 0) }])),
    colere: pire && degre ? { degre, qui: pire.cle } : null,
  };
}

export const lignesDesLois = (v: VilleGouvernee, lois: readonly { loi: Loi; posee: boolean }[], voter: (loi: Loi, posee: boolean) => Vote | null): LigneDeLoi[] =>
  lois.map(({ loi, posee }) => ({ loi, posee, ...lireLesAvis(v, loi, posee), vote: voter(loi, posee), demandee: false }));

/** Tout ce qu'on peut prendre ou lever : ce que des groupes demandent au grand jour d'abord, puis ce qui a le plus d'appui. */
export function optionsAPrendre(v: VilleGouvernee, charge: Charge, voter: (loi: Loi, posee: boolean) => Vote | null): LigneDeLoi[] {
  const demandes = demandesDIci(v, charge).flatMap((d) => (d.groupe.secret ? [] : [{ loi: d.demande.loi, posee: d.demande.sorte === "pose" }]));
  const cle = (o: { loi: Loi; posee: boolean }) => `${o.posee}:${cleDeLoi(o.loi)}`;
  const vues = new Set(demandes.map(cle));
  const autres = loisAPrendre(v, charge).map((loi) => ({ loi, posee: true })).filter((o) => !vues.has(cle(o)));
  const appui = (l: LigneDeLoi) => l.vote?.pour ?? effetDeLaLoi(v, l.loi, l.posee).reduce((n, a) => n + a.avis * a.groupe.part * a.groupe.rang, 0);
  return [...lignesDesLois(v, demandes, voter).map((l) => ({ ...l, demandee: true })), ...lignesDesLois(v, autres, voter).filter((l) => Object.keys(l.cellules).length > 0).sort((a, b) => appui(b) - appui(a))];
}

/** Les colonnes : les groupes que ces lignes touchent, les plus lourds d'abord. Un groupe qui se cache n'en est pas, sauf pour le MJ. */
export function colonnesDesGroupes(v: VilleGouvernee, lignes: readonly { cellules: Cellules }[], mj = false): Groupe[] {
  const touches = new Set(lignes.flatMap((l) => Object.keys(l.cellules)));
  return v.groupes
    .filter((g) => (mj || !g.secret) && touches.has(cleDuGroupe(g)))
    .sort((a, b) => b.part * b.rang - a.part * a.rang || (cleDuGroupe(a) < cleDuGroupe(b) ? -1 : 1))
    .slice(0, GROUPES_MAX);
}

// ——— Un réglage : ce qu'il change par rapport à celui d'aujourd'hui ———————————————————————

/** Le risque qui double : deux signes. */
const RISQUE_FORT = Math.log(2);
/** Dix points d'attachement d'un coup, sur cent. */
const HUMEUR_FORTE = 10;
const impotEstLourd = (t: FonctionTenue): boolean => cranDe(t.fonction, "tax") === "high" || cranDe(t.fonction, "local_tax") === "high";

/** Les cases d'un réglage : le risque de la saison (moins de risque, c'est un gain), l'humeur de chaque personne employée, et l'impôt alourdi, vu par la ville. */
export function effetDuReglage(avant: FonctionTenue, apres: FonctionTenue, page?: SettlementBlockData): { cellules: Cellules; colere: ColereAttendue | null } {
  const risque = -Math.log(risqueDesDecisions(apres.fonction) / risqueDesDecisions(avant.fonction));
  const cellules: Cellules = Math.abs(risque) > 1e-9 ? { risk: { sens: enSigne(risque, RISQUE_FORT - 1e-9), pourquoi: [] } } : {};
  (avant.employes ?? []).forEach((e, k) => {
    const pese = (t: FonctionTenue) => ceQuePeseLaSaison(t.fonction, e, { payee: true, amitie: 0 });
    const d = pese(apres) - pese(avant);
    if (d !== 0) cellules[`person:${k}`] = { sens: enSigne(d, HUMEUR_FORTE), pourquoi: [] };
  });
  if (!page || impotEstLourd(avant) === impotEstLourd(apres)) return { cellules, colere: null };
  const v = villeAGouverner(page);
  const impot = v && impotDIci(v.page);
  if (!impot) return { cellules, colere: null };
  const ville = lireLesAvis(v, impot, impotEstLourd(apres));
  return { cellules: { ...cellules, ...ville.cellules }, colere: ville.colere };
}
