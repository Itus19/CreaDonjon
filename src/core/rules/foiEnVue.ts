import { z } from "zod";
import { deriveSeed } from "../worldgen/seed";
import { jugerUneFoi, penchantDeLaFoi } from "../worldgen/foiJugee";
import { PEINES, rangDePeine, type LoiDeLaVille } from "../worldgen/loi";
import { valeurDe, valeursDe } from "../worldgen/valeurs";
import { foiDeLaPersonne } from "../worldgen/courants";
import { normalizeForMatching } from "../linker/normalize";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { zFaitsDeFoi } from "../worldgen/doctrineFaits";
import type { ActeDeFoi, FoiLue } from "./foi";
import type { AccueilDeFoi } from "@/src/i18n/foiEnVueFr";

/**
 * V5-80 (`specs/histoire-du-monde.md` §25.8) — ce que les gens savent de la foi
 * d'un personnage, et ce qu'ils en pensent. Rien ne change tant que personne
 * ne sait : il faut un signe porté, une parole, un rite vu, ou une rumeur. Gardé
 * dans la scène (champ facultatif, aucune migration), donc défait par « Annuler
 * ce tour » ; qui sait quoi n'est jamais envoyé au client. Module PUR.
 */
const zId = z.string().min(1).max(200);
const zJour = z.number().int().min(0);
/** Au plus tant de gens dont on retient qu'ils savent : au-delà, les plus anciens s'effacent. */
export const GENS_QUI_SAVENT_MAX = 300;
export const zFoiEnVue = z.object({
  of: z.string().min(1).max(300),
  creed: z.object({ facts: zFaitsDeFoi, ways: z.array(z.string().max(60)).max(40) }),
  /** Le signe de sa foi, porté bien en vue. */
  signe: z.literal(true).optional(),
  /** Qui la connaît, et depuis quel jour. */
  sus: z.record(zId, zJour),
  /** Les villes où on l'a vue : le premier jour, et combien de gens l'ont vue ; le bruit part de là. */
  villes: z.record(zId, z.object({ jour: zJour, temoins: z.number().int().min(1).max(100_000) })),
});
export type FoiEnVue = z.infer<typeof zFoiEnVue>;

export const foiLueDe = (f: FoiEnVue): FoiLue => ({ faits: f.creed.facts, ways: f.creed.ways });
const memeNom = (a: string, b: string): boolean => normalizeForMatching(a).trim() === normalizeForMatching(b).trim();
const court = (nom: string): string => nom.replace(/\s*\(.*\)$/, "");
export const memeFoi = (a: string, b: string): boolean => memeNom(a, b) || memeNom(court(a), court(b));

/** Les seuils, sur l'échelle de `jugerUneFoi` *(choix maison)* ; un lieu ouvert pardonne davantage. */
const ACCUEILLIE = 0.2;
const MEFIANCE = -0.15;
const MEPRIS = -0.35;
const POIDS_DE_L_OUVERTURE = 0.2;

export interface AccueilDUneFoi {
  accueil: AccueilDeFoi;
  delits: ActeDeFoi[];
}

/** Ce qu'une ville pense d'une foi. La sienne n'est jamais jugée à ses rites ; celle que l'État pourchasse l'est par la loi. */
export function commentOnTient(ville: SettlementBlockData, loi: Pick<LoiDeLaVille, "peines">, foi: { nom: string } & FoiLue): AccueilDUneFoi {
  const ici = ville.history_present?.faiths ?? [];
  const connue = ici.find((f) => memeFoi(f.name, foi.nom));
  if (connue?.status === "first") return { accueil: "own", delits: [] };
  const valeurs = valeursDe(ville.history_present);
  const { note, delits } = jugerUneFoi(penchantDeLaFoi(foi), { valeur: (r) => valeurs[r] ?? 0, gravite: (d) => rangDePeine(loi.peines[d]) / (PEINES.length - 1) });
  if (connue?.status === "hidden") return { accueil: "hunted", delits };
  const x = note + POIDS_DE_L_OUVERTURE * (valeurDe(ville.history_present, "openness") ?? 0);
  return { accueil: x >= ACCUEILLIE ? "welcomed" : x > MEFIANCE ? "indifferent" : x > MEPRIS ? "distrusted" : "despised", delits };
}

/** Ce que l'apprendre change à l'amitié et à la confiance d'une personne, une seule fois (sur 100) *(choix maison)*. */
export const RESSENTI_DE_LA_FOI: Readonly<Record<AccueilDeFoi, number>> = { own: 10, welcomed: 5, indifferent: 0, distrusted: -8, despised: -18, hunted: -25 };

/** Ce que ressent cette personne : qui suit la même foi s'en réjouit toujours, même là où on la pourchasse (`complice`, à ne jamais dire). */
export function ressentiDe(p: { graine: number | null; ville: SettlementBlockData; foi: string; accueil: AccueilDeFoi }): { delta: number; complice: boolean } {
  const sienne = p.graine === null ? null : foiDeLaPersonne(p.graine, p.ville.history_present?.faiths ?? []);
  const complice = sienne !== null && memeFoi(sienne.name, p.foi);
  return { delta: complice ? RESSENTI_DE_LA_FOI.own : RESSENTI_DE_LA_FOI[p.accueil === "own" ? "indifferent" : p.accueil], complice };
}

const BRUIT_PAR_TEMOIN_ET_PAR_JOUR = 0.04;
const BRUIT_MAX = 0.8;
/** La part d'une ville qui a entendu dire quelle est sa foi : rien le jour même, puis le bruit grandit avec les témoins et les jours. */
export const porteeDuBruit = (v: FoiEnVue["villes"][string] | undefined, jour: number): number => (v ? Math.min(BRUIT_MAX, BRUIT_PAR_TEMOIN_ET_PAR_JOUR * v.temoins * Math.max(0, jour - v.jour)) : 0);

/** Parmi les présents qui l'ignorent encore, qui l'apprend : tous s'ils le voient, sinon ceux que le bruit a touchés (tirage fixe). */
export function quiLApprend(p: { foi: FoiEnVue; cityId: string; presents: readonly string[]; vu: boolean; jour: number; graine: number }): { id: string; par: "vu" | "bruit" }[] {
  const portee = porteeDuBruit(p.foi.villes[p.cityId], p.jour);
  return p.presents.flatMap((id): { id: string; par: "vu" | "bruit" }[] => {
    if (p.foi.sus[id] !== undefined) return [];
    if (p.vu) return [{ id, par: "vu" }];
    return deriveSeed(p.graine, "foi-sue", id, p.foi.of) / 0x100000000 < portee ? [{ id, par: "bruit" }] : [];
  });
}

/** L'état après ce tour : qui sait, et ce que la ville en a vu. */
export function retenirQuiSait(f: FoiEnVue, p: { cityId: string; jour: number; appris: readonly string[]; temoins: number }): FoiEnVue {
  const sus = Object.fromEntries([...Object.entries(f.sus), ...p.appris.map((id): [string, number] => [id, p.jour])].slice(-GENS_QUI_SAVENT_MAX));
  const avant = f.villes[p.cityId];
  return { ...f, sus, villes: p.temoins === 0 ? f.villes : { ...f.villes, [p.cityId]: { jour: avant?.jour ?? p.jour, temoins: Math.min(100_000, (avant?.temoins ?? 0) + p.temoins) } } };
}

/** Le seuil pour prier en cachette : 10, et un de plus par personne au-delà de la première, 15 au plus *(choix maison)*. */
export const seuilDuSecret = (gens: number): number => 10 + Math.max(0, Math.min(5, gens - 1));
