import type { MatureTone, RegistreDuRecit } from "../campaigns/recit";
import { ETAPES_DE_LA_NUIT, estUneEtape, GESTES_DE_LA_COUR, repondreALAvance, type Avance, type Demandee } from "../psyche/avances";
import type { TourDEssai } from "./partieDEssai";
import { fait, ref, type FaitNarrable, type Issue } from "./fait";
import { direLIntime } from "./intime";

/**
 * V4-388 — Une liaison d'essai, pour la page de lecture : une personne qui s'attache, jour après jour, à qui lui fait la
 * cour. Elle passe par la VRAIE réponse du moteur et la VRAIE plume, sans base ni modèle. Deux adultes. Module PUR.
 */
export type TourDeLiaison = TourDEssai & { geste: Avance; issue: Issue | null };

const ACTIONS: Record<Avance, string> = {
  regard: "Lui faire les yeux doux.", cour: "Lui faire la cour.", contact: "Lui prendre la main.", baiser: "L'embrasser.", declaration: "Lui dire que je l'aime.", invitation: "L'inviter dans ma chambre.",
  nuit: "Lui demander de passer la nuit.", approche: "Je m'approche.", devetir: "Défaire un lacet.", caresses: "La caresser.", actes: "Je continue.", jouissance: "Je m'abandonne.", apres: "Rester contre elle.", matin: "Au matin.",
};
const ISSUES = { welcome: "reussite", tempers: "partielle", refuses: "echec", offended: "fumble" } as const satisfies Record<string, Issue>;

export function nuitDEssai(graine: number, cran: MatureTone, registre?: RegistreDuRecit): TourDeLiaison[] {
  const pj = ref("pj", "Aube", { estLePersonnage: true });
  const mira = ref("mira", "Mira", { genre: "f" });
  const etat: Omit<Demandee, "geste"> = {
    adultes: true, penchants: { sexual: "any", romantic: "any" }, memeGenre: null, style: null, uni: false, ensemble: false, usages: { couple: "one", modesty: "reserved" },
    amitie: 2, attirance: 2, pudeur: -40, engagement: -20, temoins: false, refuse: null, ralentis: [],
  };
  const tours: TourDeLiaison[] = [];
  const dites: string[] = [];
  const raconter = (geste: Avance, issue: Issue | null, seuil: string, jour: number) => {
    const faits: FaitNarrable[] = [];
    fait(faits, { sorte: "intime", acteur: pj, cible: mira, moyen: { cle: geste, nom: "" }, ...(issue ? { issue } : {}), seuil, texte: "" });
    const phrases = direLIntime({ graine, tour: `liaison-${tours.length}`, personne: "tu", nom: pj.nom, faits, cran, ...(registre ? { registre } : {}), dejaDites: dites });
    dites.push(...phrases.flatMap((p) => p.tournures));
    if (phrases.length === 0) return;
    tours.push({
      lieu: "Le Fanal", jour, heure: geste === "matin" ? 8 : 21, action: ACTIONS[geste], texte: phrases.map((p) => p.texte).join(" "), phrases: phrases.map((p) => ({ texte: p.texte, moule: p.tournures[0] ?? null })),
      causes: seuil && seuil !== "free" ? [{ champ: "réponse", cause: seuil }] : [], replique: null, geste, issue,
    });
  };
  /** Demande jusqu'à ce que ce soit oui : un non se laisse reposer une semaine, le temps que le lien grandisse. */
  let jour = 1;
  const demander = (geste: Exclude<Avance, "matin">) => {
    for (let essai = 0; essai < 6; essai++) {
      const r = repondreALAvance({ ...etat, geste })!;
      raconter(geste, ISSUES[r.issue], r.motif, jour);
      if (r.issue === "welcome") return;
      if (estUneEtape(geste)) etat.ralentis = [...etat.ralentis, geste];
      else [jour, etat.amitie, etat.attirance] = [jour + 7, etat.amitie + 12, etat.attirance + 14];
    }
  };
  for (const g of GESTES_DE_LA_COUR.filter((x) => x !== "invitation")) demander(g);
  if (cran !== "modest") for (const g of ETAPES_DE_LA_NUIT) demander(g);
  raconter("matin", null, "", jour + 1);
  return tours;
}
