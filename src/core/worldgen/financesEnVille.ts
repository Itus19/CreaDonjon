import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { RegimeDesArmes } from "./armes";
import type { Poste } from "./depense";
import type { RegimeFiscal, VilleQuiSoigne } from "./finances";
import type { FinancesDeVille } from "./financesPresentes";
import { formeDeSociete, villeDuPresent } from "./groupes";
import { regimeDeDepart, regimeDepuisRangs, statutDeLaMagie, type Appartenance, type Regime, type VilleDevantLaLoi } from "./regimeAxes";
import { tailleDuLieu } from "../rules/sortsPayants";

/**
 * V4-342 (`specs/societes.md` §7.8) — ce que la page d'une ville porte de
 * l'impôt, des armes et de la dépense de son État (`history_present.finances`),
 * et ce que le jeu en lit. Des faits que l'histoire a décidés et que la page ne
 * sait pas retrouver ; jamais un trésor : on en voit les effets.
 *
 * Module PUR.
 */

type Page = Pick<SettlementBlockData, "history_present">;
export const financesDeLaPage = (v: Page): FinancesDeVille | null => v.history_present?.finances ?? null;
export const paieIci = (v: Page, p: Poste): boolean => financesDeLaPage(v)?.funded.includes(p) ?? false;
export const occupee = (v: Page): boolean => financesDeLaPage(v)?.garrison === true;

/** Les axes écrits par le MJ dans le bloc « Régime » l'emportent, en jeu, sur ce que l'histoire a déduit. Sans finances vivantes, rien ne change. */
export function avecLesFinancesDuMJ<T extends Page>(ville: T, ecrit: { fiscal?: Partial<RegimeFiscal>; arms?: Partial<RegimeDesArmes> } | null): T {
  const f = financesDeLaPage(ville);
  if (!f || !ecrit || (!ecrit.fiscal && !ecrit.arms)) return ville;
  return { ...ville, history_present: { ...ville.history_present!, finances: { ...f, ...ecrit.fiscal, ...ecrit.arms } } };
}

// ——— La ville devant laquelle se tient une personne ——————————————————————————————

/** Le régime que l'histoire a donné à son État ; au réglage simple de la politique, celui que sa forme lui donnerait. */
export function villeDevantLaLoiDeLaPage(s: SettlementBlockData): VilleDevantLaLoi {
  const v = villeDuPresent(s);
  const h = s.history_present;
  return { regime: h?.politics ? regimeDepuisRangs(h.politics.axes) : regimeDeDepart(formeDeSociete(v), v.valeurs, 0), valeurs: v.valeurs, traces: v.traces };
}

/** En dessous, un hameau : personne n'y fait métier de soigner (choix maison ; les métiers tirés d'une ville ne le nomment pas). */
const HABITANTS_POUR_UNE_GUERISSEUSE = 200;
const METIER_DE_SOIN = /gueriss|rebouteu|medecin|herborist|apothicaire|chirurg|sage-?femme/;
const sansAccents = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Ce que `portesDuSoin` lit d'une ville. */
export function villeQuiSoigneDeLaPage(s: SettlementBlockData): VilleQuiSoigne {
  const loi = villeDevantLaLoiDeLaPage(s);
  return {
    valeurs: loi.valeurs,
    institutions: villeDuPresent(s).institutions,
    traces: loi.traces,
    guerisseuse: s.population >= HABITANTS_POUR_UNE_GUERISSEUSE || s.trades.some((t) => METIER_DE_SOIN.test(sansAccents(t.key))),
    lanceur: tailleDuLieu(s) !== "village",
    magie: statutDeLaMagie(loi),
    soinFinance: paieIci(s, "care"),
  };
}

/**
 * Le personnage est-il des leurs ? Personne ne l'a écrit : on lit ce que le
 * régime tient pour appartenir (`belonging`, §2.1) et ce qu'il a fait ici. Une
 * espèce ne s'acquiert pas. Sans logis tenu une saison, il est de passage.
 */
export function appartenanceIci(belonging: Regime["belonging"], p: { habite: boolean; alliance: boolean; jure: boolean; fidele: boolean; proprietaire: boolean }): Appartenance {
  if (!p.habite) return "guest";
  const desNotres: Record<Regime["belonging"], boolean> = { soil: true, blood: p.alliance, oath: p.jure, faith: p.fidele, species: false, purchase: p.proprietaire };
  return desNotres[belonging] ? "ours" : "resident";
}
