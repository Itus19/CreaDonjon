import type { MatureTone, RecitPersonne, RegistreDuRecit } from "../campaigns/recit";
import { SeededRng } from "../dice/rng";
import { AVANCES, estUneEtape, MOTIFS_DE_L_AVANCE, type Avance, type MotifDeLAvance } from "../psyche/avances";
import { deriveSeed } from "../worldgen/seed";
import { TOURNURES_DE_L_INTIME } from "@/src/i18n/plume";
import { accordable, accordableDe, pronom, type Accordable } from "./accord";
import { conditionsVraies, type Situation } from "./conditions";
import { majuscule } from "./duree";
import type { FaitNarrable } from "./fait";
import { grammairesParPersonne, type GesteDit } from "./gesteDuPersonnage";
import { developper } from "./grammaire";
import { attaqueDe, sEnchaine } from "./plan";
import type { SymboleDeLIntime } from "./symboles";

/**
 * V4-388 (`specs/plume-du-moteur.md` §13 sexies) — L'intime raconté : la demande, puis la réponse. Le moteur a tout décidé
 * (`avances.ts`) ; ici, une tournure d'étape ne se demande qu'à un fait ACCORDÉ : un refus ne peut pas en recevoir.
 * Réglage éteint, l'issue tient en une phrase. Module PUR.
 */
export interface IntimeADire {
  graine: number;
  tour: string;
  personne: RecitPersonne;
  /** Le nom du personnage, pour un récit à la troisième personne. */
  nom: string;
  faits: readonly FaitNarrable[];
  registre?: RegistreDuRecit;
  /** `cranDeLIntime` du réglage « Récit » ; `null` : éteint. */
  cran: MatureTone | null;
  explicite?: boolean;
  dejaDites: readonly string[];
}

export const estIntime = (f: Pick<FaitNarrable, "sorte">): boolean => f.sorte === "intime" || f.sorte === "intime_jalousie";

const GRAMMAIRES = grammairesParPersonne<SymboleDeLIntime>(TOURNURES_DE_L_INTIME);
const avanceDe = (f: FaitNarrable): Avance | null => AVANCES.find((a) => a === f.moyen?.cle) ?? null;
const motifDe = (f: FaitNarrable): MotifDeLAvance | null => MOTIFS_DE_L_AVANCE.find((m) => m === f.seuil) ?? null;

/** Ce que ce fait donne à dire, dans l'ordre. */
export function symbolesDeLIntime(f: FaitNarrable, cran: MatureTone | null): SymboleDeLIntime[] {
  if (f.sorte === "intime_jalousie") return cran === null ? [] : ["pc_intime_jalousie"];
  const avance = avanceDe(f);
  if (!avance) return [];
  if (avance === "matin") return [f.circonstances?.includes("ailleurs") ? "pc_intime_matin_seul" : "pc_intime_matin"];
  if (f.circonstances?.includes("arrete")) return ["pc_intime_arret"];
  if (f.circonstances?.includes("propose")) return cran === null ? [] : ["pc_intime_recue"];
  const accorde = f.issue === "reussite";
  if (f.circonstances?.includes("repond")) return accorde ? ["pc_intime_accord"] : ["pc_intime_declin"];
  if (cran === null) return ["pc_intime_bref"];
  if (!accorde) return ["pc_intime_avance", "pc_intime_reponse"];
  const plus: SymboleDeLIntime[] = [...(f.autre ? ["pc_intime_a_plusieurs" as const] : []), ...(f.moyen?.nom && cran !== "modest" ? ["pc_intime_objet" as const] : [])];
  // Le ton pudique n'a pas d'étapes : il s'est arrêté à la porte.
  if (estUneEtape(avance)) return cran === "modest" ? [] : ["pc_intime_avance", "pc_intime_etape", ...plus];
  return ["pc_intime_avance", "pc_intime_reponse", ...plus];
}

/** Une entrée par phrase. Vide : rien d'intime dans ce tour. */
export function direLIntime(t: IntimeADire): GesteDit[] {
  const dejaDites = new Set(t.dejaDites);
  const pj = accordable(t.nom);
  const dites: GesteDit[] = [];
  let avant: { texte: string; attaque: string } | null = null;
  let nomme = false;
  for (const f of t.faits.filter(estIntime)) {
    const autrui = f.sorte === "intime" && f.acteur?.estLePersonnage ? f.cible : f.sorte === "intime" ? f.acteur : f.cible;
    if (!autrui) continue;
    const noms: Record<string, Accordable> = { qui: accordableDe(autrui), ...(f.autre ? { autre: accordableDe(f.autre) } : {}), ...(f.sorte === "intime_jalousie" && f.acteur ? { temoin: accordableDe(f.acteur) } : {}) };
    const situation: Situation = { avance: avanceDe(f), motif: motifDe(f), issue: f.issue ?? null, cran: t.cran, explicite: t.cran === "raw" && t.explicite === true, registre: t.registre ?? null };
    for (const symbole of symbolesDeLIntime(f, t.cran)) {
      const sujet = t.personne !== "il" ? t.personne : ((nomme ? pronom(pj) : null) ?? t.nom);
      const connus = Object.values(noms).map((x) => x.texte);
      const dit = developper(GRAMMAIRES[t.personne], {
        symbole,
        vraies: conditionsVraies(situation),
        cases: { sujet, ...(f.moyen?.nom ? { objet: f.moyen.nom } : {}) },
        noms,
        dejaDites,
        rng: new SeededRng(deriveSeed(t.graine, "intime", t.tour, f.id, symbole)),
        convient: (texte) => sEnchaine(avant, texte, [...connus, ...(t.personne === "il" ? [t.nom] : [])]),
      });
      if (!dit) continue;
      for (const x of dit.tournures) dejaDites.add(x);
      if (dit.texte.includes(sujet)) nomme = true;
      const texte = dit.texte.replace(/(^|[.!?] )(\p{Ll})/gu, (_, debut: string, lettre: string) => debut + majuscule(lettre));
      avant = { texte, attaque: attaqueDe(texte, connus) };
      dites.push({ texte, tournures: dit.tournures });
    }
  }
  return dites;
}
