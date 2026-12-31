import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { raconterLeFaitDeVie, saisonDeVieFr } from "../../i18n/filDeVieFr";
import { estCache, type FaitDeVie } from "../worldgen/filDeVie";
import { garderLesFaits, type EtatDeVie, type EvenementDeVie, type FaitGarde, type VieSuivie, type ViesSuivies } from "../worldgen/filDeVieEtat";
import type { SceneState } from "./scene";
import { presenceApresLesVies } from "./sceneLife";
import { avancerUneVie, mauxDeLaVille, suitLePersonnage } from "./viesDesGens";

/**
 * V4-361 (specs/vie-du-monde.md §20.9) — la main du MJ sur le fil de vie, et ce
 * que la page d'une personne en montre. Un fait écrit à la main change l'état
 * d'où la vie repart : il l'emporte donc sur ce que le moteur aurait tiré.
 * Module PUR.
 */

/** Les mots du MJ, au plus. */
export const TEXTE_DU_MJ_MAX = 200;

const memeFait = (f: FaitGarde, saison: number, quoi: string): boolean => f.saison === saison && f.quoi === quoi;

/** Ce que le fait change à la vie, comme quand le moteur le tire (`filDeVie.ts`). */
function apresLeFait(e: EtatDeVie, quoi: EvenementDeVie): EtatDeVie {
  const fragile = e.travail === "steady" ? "precarious" : e.travail;
  switch (quoi) {
    case "wedding":
      return { ...e, unie: true };
    case "birth":
      return { ...e, enfants: Math.min(12, e.enfants + 1) };
    case "bereavement":
      return e;
    case "illness":
      return { ...e, sante: "ill", travail: fragile };
    case "injury":
      return { ...e, sante: "hurt", travail: fragile };
    case "promotion":
      return { ...e, travail: "steady", bourse: Math.min(4, e.bourse + 1), cran: 0, epuisees: [] };
    case "ruin":
      return { ...e, bourse: 0, travail: "precarious", cran: Math.max(4, e.cran), toit: e.toit === "own" || e.toit === "rent" ? "lodger" : e.toit, metier: e.metier === null || e.metier === "enfant" || e.metier === "vieillard" ? e.metier : "journalier" };
    case "departure":
      return { ...e, absente: "left" };
    case "return":
      return e.absente === null ? e : { ...e, absente: null, travail: "precarious" };
    case "death":
      return { ...e, sante: "dead" };
  }
}

export type RefusDuFait = "figees" | "inconnue" | "morte" | "mineure";

/** Le MJ écrit un fait de vie. Sa vie avance d'abord jusqu'à aujourd'hui ; le même fait dans la même saison est remplacé. */
export function ecrireUnFaitDeVie(
  scene: SceneState,
  p: { id: string; quoi: EvenementDeVie; texte: string | null; dit: boolean; quand: number; /** Sa ville, si on la connaît. */ settlement: SettlementBlockData | null }
): { ok: true; scene: SceneState } | { ok: false; raison: RefusDuFait } {
  const vies = scene.vies;
  if (!vies) return { ok: false, raison: "figees" };
  const avant = vies.gens.find((v) => v.id === p.id);
  if (!avant) return { ok: false, raison: "inconnue" };
  const v = p.settlement
    ? avancerUneVie(avant, { settlement: p.settlement, maux: mauxDeLaVille(vies.maux[avant.ville], p.settlement.history_present, p.quand), quand: p.quand, avecLePersonnage: suitLePersonnage(scene).has(avant.id) }).vie
    : avant;
  if (v.depart.sante === "dead") return { ok: false, raison: "morte" };
  // Rien de ce qui touche à une union ne concerne une personne mineure ou d'âge inconnu (V4-49).
  if ((p.quoi === "wedding" || p.quoi === "birth") && (v.age === undefined || v.age < Math.max(18, v.adulte ?? 18))) return { ok: false, raison: "mineure" };
  const fait: FaitGarde = { saison: v.depuis, quoi: p.quoi, cause: "luck", dit: p.dit, mj: true, ...(p.texte ? { texte: p.texte.slice(0, TEXTE_DU_MJ_MAX) } : {}) };
  // Le même fait, déjà écrit cette saison : ses mots changent, sa vie ne bouge pas une seconde fois.
  const deja = v.faits.some((f) => f.mj && memeFait(f, v.depuis, p.quoi));
  const suite: VieSuivie = { ...v, avantLeMj: v.avantLeMj ?? v.depart, depart: deja ? v.depart : apresLeFait(v.depart, p.quoi), faits: garderLesFaits([...v.faits.filter((f) => !memeFait(f, v.depuis, p.quoi)), fait]) };
  return { ok: true, scene: avecCetteVie(scene, vies, suite) };
}

/** Le MJ retire un fait qu'il avait écrit. Dans la même saison, sa vie redevient ce qu'elle était ; plus tard, seule la ligne s'efface. `null` : aucun fait de sa main à cet endroit. */
export function retirerUnFaitDeVie(scene: SceneState, p: { id: string; saison: number; quoi: string }): SceneState | null {
  const vies = scene.vies;
  const v = vies?.gens.find((x) => x.id === p.id);
  if (!vies || !v?.faits.some((f) => f.mj && memeFait(f, p.saison, p.quoi))) return null;
  const faits = v.faits.filter((f) => !(f.mj && memeFait(f, p.saison, p.quoi)));
  if (p.saison !== v.depuis || !v.avantLeMj) return avecCetteVie(scene, vies, { ...v, faits });
  const restent = faits.filter((f) => f.mj && f.saison === v.depuis);
  const rejoue = restent.reduce((e, f) => apresLeFait(e, f.quoi as EvenementDeVie), v.avantLeMj);
  // Une mort survenue en jeu depuis n'est pas de la main du MJ : elle reste.
  const mortEnJeu = v.depart.sante === "dead" && p.quoi !== "death";
  return avecCetteVie(scene, vies, { ...v, faits, depart: mortEnJeu ? { ...rejoue, sante: "dead" } : rejoue, avantLeMj: restent.length > 0 ? v.avantLeMj : undefined });
}

const avecCetteVie = (scene: SceneState, vies: ViesSuivies, v: VieSuivie): SceneState => presenceApresLesVies({ ...scene, vies: { ...vies, gens: vies.gens.map((x) => (x.id === v.id ? v : x)) } });

export interface FaitDeVieLu {
  saison: number;
  quoi: string;
  quand: string;
  texte: string;
  dit: boolean;
  mj: boolean;
}

const duPlusRecent = (v: VieSuivie): FaitDeVieLu[] =>
  v.faits
    .flatMap((f): FaitDeVieLu[] => {
      const texte = f.mj || !estCache(f as FaitDeVie) ? raconterLeFaitDeVie(v.nom, f, v.depart) : null;
      return texte === null ? [] : [{ saison: f.saison, quoi: f.quoi, quand: saisonDeVieFr(f.saison), texte, dit: f.dit, mj: f.mj === true }];
    })
    .reverse()
    .sort((a, b) => b.saison - a.saison);

/** Ce que la page de cette personne montre à qui joue (règle 5) : les faits appris, déjà en phrases ; le genre, la cause et ce qui se cache n'en sortent pas. */
export const ceQuiLuiEstArrive = (v: VieSuivie | undefined): { quand: string; texte: string }[] => (v ? duPlusRecent(v).filter((f) => f.dit).map(({ quand, texte }) => ({ quand, texte })) : []);

/** Ce que l'outil du MJ montre : les faits appris et ceux de sa main. Ce que le moteur a tiré sans le dire reste une surprise. */
export const viesPourLeMj = (vies: ViesSuivies | null | undefined): { id: string; nom: string; faits: FaitDeVieLu[] }[] => (vies?.gens ?? []).map((v) => ({ id: v.id, nom: v.nom, faits: duPlusRecent(v).filter((f) => f.dit || f.mj) }));
