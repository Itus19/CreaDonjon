import type { PlaceMagic } from "../schemas/blocks/nature";
import type { Empreinte } from "./empreinte";
import { normaliser } from "./lexique";
import type { OrigineDEmpreinte, Teinte } from "./teintes";

/**
 * V4-98 (specs/faune-et-flore.md §3.8) — comment le personnage apprend qu'une
 * terre est marquée par la magie : un signe vu en battant la campagne, un test
 * d'Arcanes, ou quelqu'un du pays. Pur : les dés et les écritures sont au
 * service (`src/server/services/terreMarquee.ts`).
 *
 * Une terre sans magie et une terre dont on n'a rien su répondent la même
 * chose : la réponse ne trahit pas ce que le personnage ignore.
 */

// ——— Ce que la phrase demande ———

const LIEU = "(?:terres?|lieux?|contree|pays|region|endroit|sols?|bois|foret|alentours|environs|coin|vallee|colline|collines|montagnes?|marais|plaine|lande|desert|ville|village|hameau|ruines?|campagne)";
const MARQUE = "(?:magiques?|arcaniques?|surnaturel(?:le)?s?|enchante(?:e|s|es)?|ensorcele(?:e|s|es)?|maudit(?:e|s|es)?|hante(?:e|s|es)?|sacre(?:e|s|es)?)";
/** « La magie de ces terres », « des traces de magie par ici ». */
const MAGIE_D_ICI = new RegExp(`\\b(?:magie|empreinte (?:magique|arcanique)|(?:energies?|forces?|traces?|courants?|auras?) ${MARQUE})\\b[^.!?;]*\\b(?:${LIEU}|ici|autour)\\b`);
/** « Si cette forêt est maudite », « ces terres sont-elles hantées ». */
const LIEU_MARQUE = new RegExp(`\\b(?:ce|cet|cette|ces|le|la|les|l')\\s?${LIEU}\\b[^.!?;]{0,24}\\b${MARQUE}\\b`);
const SUJET = "(?:je|j'|on|nous)";
const SONDER = new RegExp(`\\b${SUJET}\\b[^.!?;]{0,40}\\b(?:sens|sentons|sentir|ressens|ressentir|cherche|cherchons|chercher|sonde|sondons|sonder|etudie|etudions|etudier|examine|examinons|examiner|scrute|scruter|analyse|analyser|percois|percevoir|evalue|evaluer|regarde|verifie|verifier)\\b`);
const DEMANDER = new RegExp(`\\b${SUJET}\\b[^.!?;]{0,30}\\b(?:demande|demandons|demander|interroge|interrogeons|interroger|questionne|questionner|renseigne|renseigner)\\b`);

export type GesteSurLaTerre = "sonder" | "demander";

/** « Je sonde la magie de ces terres », « je demande si ces bois sont maudits » ; `null` pour toute autre phrase. */
export function gesteSurLaTerre(texte: string): GesteSurLaTerre | null {
  // Les guillemets partent, pas la question qu'ils portent : « ces terres sont-elles maudites ? ».
  const t = normaliser(texte.replace(/[«»"“”]/g, " "));
  if (!MAGIE_D_ICI.test(t) && !LIEU_MARQUE.test(t)) return null;
  return DEMANDER.test(t) ? "demander" : SONDER.test(t) ? "sonder" : null;
}

const METIERS_DE_LA_MAGIE = /\b(mages?|magicien|sorcier|enchanteu|druid|pretre|clerc|abbe|erudit|savant|archivist|bibliothecair|devin|oracle|chaman|alchimist|ermite|guerisseu|rebouteu|astrologue|sages?-?(?:femme)?$)/;
/** Ce métier (ou ce titre) sait-il lire la magie d'une terre ? */
export const connaitLaMagie = (metier: string): boolean => METIERS_DE_LA_MAGIE.test(normaliser(metier));

// ——— Ce qu'on en apprend ———

/** Ce que chacun peut voir d'une terre nettement marquée, d'après sa teinte ; jamais un nombre, jamais la cause. */
const SIGNES: Record<Teinte, string> = {
  fire: "la terre est tiède sous la main, et la rosée y sèche avant l'aube",
  cold: "une fine gelée tient à l'ombre des pierres, même par beau temps",
  storm: "l'air crépite, et les poils se dressent sans un nuage au ciel",
  life: "tout y pousse trop vite : du jour au lendemain, l'herbe couvre les traces",
  death: "rien ne pourrit et rien ne chante ; les oiseaux font un détour",
  mind: "on y perd le fil de ses pensées, et chacun y a fait le même rêve",
  shadow: "les ombres tombent un peu à côté de ce qui les jette",
  light: "une lueur pâle traîne au ras du sol après le coucher du soleil",
};
export const signeDeLaTeinte = (t: Teinte): string => SIGNES[t];

/** Le DD du test d'Arcanes : une marque forte se sent, une faible demande du savoir (facile, moyen, difficile : SRD). */
const DD: Record<"strong" | "marked" | "faint", number> = { strong: 10, marked: 15, faint: 20 };
/** Au-delà, on sait dire aussi qu'il n'y a rien. */
export const DD_DU_RIEN = DD.faint;
/** Une heure à fouiller les bois montre les signes d'une terre nettement marquée, à qui s'en sort bien ; d'une forte, à tout le monde. */
export const SURVIE_POUR_LE_SIGNE = 15;

type Appris = Omit<PlaceMagic, "day" | "date">;
const plein = (e: Exclude<Empreinte, { niveau: "none" }>, how: PlaceMagic["how"], from: string | null): Appris => ({ level: e.niveau, tint: e.teinte, origin: e.origine, nearby: e.voisine, sign: e.niveau === "faint" ? null : SIGNES[e.teinte], how, from });
const signeSeul = (t: Teinte, how: PlaceMagic["how"], from: string | null): Appris => ({ level: null, tint: null, origin: null, nearby: false, sign: SIGNES[t], how, from });

const TEINTE_FR: Record<Teinte, string> = { fire: "du feu", cold: "du froid", storm: "de l'orage", life: "de la vie", death: "de la mort", mind: "de l'esprit", shadow: "de l'ombre", light: "de la lumière" };
const ORIGINE_FR: Record<OrigineDEmpreinte, string> = {
  source: "une source naturelle", artefact: "un objet ancien resté là des siècles", mage_war: "une guerre de mages", magic_disaster: "une catastrophe magique", power: "une puissance qui s'y est installée", marked_place: "un lieu maudit ou sacré",
};
const FORCE_FR = { faint: "faible", marked: "nette", strong: "forte" } as const;
function ceQueCEst(e: Exclude<Empreinte, { niveau: "none" }>): string {
  return `une empreinte ${FORCE_FR[e.niveau]}, de la teinte ${TEINTE_FR[e.teinte]}, laissée par ${ORIGINE_FR[e.origine]}${e.voisine ? " dans une contrée voisine" : ""}`;
}

export interface ReponseDeLaTerre {
  fait: string;
  /** Ce que la page du lieu gardera ; `null` : rien appris. */
  appris: Appris | null;
}

/** Une heure ou plus dehors, dans la nature : les signes sautent-ils aux yeux ? */
export function signeVu(e: Empreinte, survie: number): ReponseDeLaTerre | null {
  if (e.niveau === "none" || e.niveau === "faint" || (e.niveau === "marked" && survie < SURVIE_POUR_LE_SIGNE)) return null;
  return { fait: `Un signe étrange dans ce pays : ${SIGNES[e.teinte]}.`, appris: signeSeul(e.teinte, "sign", null) };
}

/** Un test d'Arcanes sur la terre elle-même. */
export function sonderLaTerre(e: Empreinte, nom: string, total: number): ReponseDeLaTerre {
  if (e.niveau === "none" ? total >= DD_DU_RIEN : total >= DD[e.niveau]) {
    return e.niveau === "none"
      ? { fait: `${nom} sonde la magie du pays (Arcanes ${total}) : aucune marque, cette terre est ordinaire.`, appris: null }
      : { fait: `${nom} sonde la magie du pays (Arcanes ${total}) : ${ceQueCEst(e)}.`, appris: plein(e, "arcana", null) };
  }
  return { fait: `${nom} sonde la magie du pays (Arcanes ${total}) sans rien en tirer de sûr.`, appris: null };
}

/** Quelqu'un du pays répond : les signes que tout le monde connaît, ou ce qu'une personne du métier sait lire. */
export function demanderALHabitant(e: Empreinte, qui: string, savant: boolean): ReponseDeLaTerre {
  if (savant) {
    return e.niveau === "none"
      ? { fait: `${qui} connaît la magie de ces terres : aucune marque, le pays est ordinaire.`, appris: null }
      : { fait: `${qui} connaît la magie de ces terres : ${ceQueCEst(e)}.`, appris: plein(e, "told", qui) };
  }
  if (e.niveau === "none" || e.niveau === "faint") return { fait: `${qui} n'a jamais rien remarqué d'étrange dans le pays.`, appris: null };
  return { fait: `${qui} raconte ce que tout le monde sait ici : ${SIGNES[e.teinte]}.`, appris: signeSeul(e.teinte, "told", qui) };
}

/** Ce que la page garde : un simple signe n'efface pas ce qu'on savait déjà, une réponse complète remplace tout. */
export function apprendreDeLaTerre(avant: PlaceMagic | undefined, neuf: PlaceMagic): PlaceMagic | null {
  return avant && neuf.level === null ? null : neuf;
}
