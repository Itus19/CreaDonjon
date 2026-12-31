import { cranDeViolence, type RecitSettings } from "../campaigns/recit";
import { direLaScene } from "../rules/texteDeScene";
import { CORPS_HUMAIN } from "./anatomie";
import { direLeCombat } from "./combat";
import { fait, ref, type FaitNarrable } from "./fait";
import { direAvecSaVoix } from "./voix";

/**
 * V4-316 — Un tour d'exemple, écrit par la VRAIE plume avec les réglages donnés :
 * on entre la nuit dans une auberge, une bougie sur le comptoir, et quelqu'un
 * qui zozote répond. Toujours les mêmes faits et la même graine : seul le
 * réglage change le texte. Il se calcule dans le navigateur, sans serveur. Module PUR.
 */
export type ReglagesDeLaPlume = Pick<RecitSettings, "personne" | "registre_plume" | "richesse_plume" | "voix" | "causes_plume" | "violence_crue" | "ton_violence">;

export interface ApercuDeLaPlume {
  scene: string;
  /** V4-390 : un coup d'épée, au cran de violence réglé. */
  combat: string;
  replique: { qui: string; texte: string; incise: string | null };
  /** Vide quand le réglage les tait, ou que le texte ne fait rien sentir. */
  causes: string[];
}

const GRAINE = 7;
const REPLIQUE = "Je vous jure que je n'ai rien vu. Demandez à Bran, c'est lui qui servait ce soir.";

export function apercuDeLaPlume(r: ReglagesDeLaPlume): ApercuDeLaPlume {
  const dite = direLaScene({
    graine: GRAINE,
    tour: "apercu",
    registre: r.registre_plume,
    richesse: r.richesse_plume,
    moment: { day: 3, hour: 23, minute: 10 },
    lumiere: "dim",
    lieu: "Le Fanal",
    piece: null,
    entre: true,
    ecoulees: 10,
    meteo: null,
    reperes: ["le comptoir", "une longue table"],
    presences: 2,
    mouvements: [],
    gestes: [{ nom: "Mabelle", geste: "essuie une chope", air: "las", voix: null }],
    phrases: [],
    sensible: { exposition: "indoor", lieu: "inn", rang: "correct", foule: "du_monde", flamme: true },
    geste: { personne: r.personne, nom: "Aubin", gestes: [{ verbe: "aller", cible: { sorte: "lieu", nom: "Le Fanal" }, paroles: null, issue: null }] },
    dejaDites: [],
  })!;
  const faits: FaitNarrable[] = [];
  const garde = ref("garde", "Garde");
  fait(faits, { sorte: "coup", acteur: ref("pj", "Aubin", { estLePersonnage: true }), cible: garde, moyen: { cle: "slashing", nom: "Épée" }, issue: "reussite", mesures: { total: 17, dd: 14, de: 12 }, texte: "" });
  fait(faits, { sorte: "pv", cible: garde, mesures: { degats: 9, part_pv: 0.6 }, circonstances: ["a_zero"], texte: "" });
  const combat = direLeCombat({ graine: GRAINE, tour: "apercu", personne: r.personne, violence: cranDeViolence(r), corps: { garde: CORPS_HUMAIN }, registre: r.registre_plume, richesse: r.richesse_plume, faits });
  return {
    combat: combat?.texte ?? "",
    scene: dite.texte,
    replique: { qui: "Mabelle", ...direAvecSaVoix({ texte: REPLIQUE, facon: "lisp", noms: ["Bran", "Mabelle"], reglage: r.voix, graine: GRAINE, premiere: true }) },
    causes: r.causes_plume ? [...new Set(dite.causes.map((c) => c.cause))] : [],
  };
}
