import { estUneLangueNee, type Comprehension, type Parler } from "@/src/core/worldgen/parlers";
import { estUneLangueDesRegles, langueDesRegles } from "@/src/core/rules/languesDesRegles";
import { deNom } from "@/src/core/worldgen/history/lieuxAventure";
import type { RaisonDeLangue } from "@/src/core/worldgen/history/sim/langues";
import { formatCpFr } from "@/src/i18n/fr";

/** V4-375 — les langues en jeu, en phrases. */

/** Celle d'un peuple du monde, une langue née dans l'histoire (V4-381 : « la langue Vorane »), ou celle d'une espèce au cran des règles (V4-376) : « la langue du peuple des Vriens », « le nain ». */
export const laLangue = (l: Pick<Parler, "key" | "name">): string => (estUneLangueDesRegles(l.key) ? langueDesRegles(l.key).dite : estUneLangueNee(l.key) ? `la langue ${l.name}` : `la langue du peuple ${deNom(l.name)}`);
/** Le pronom qui la reprend. */
const la = (l: Pick<Parler, "key" | "name">): string => (laLangue(l).startsWith("la ") ? "la" : "le");
/** Demander à l'apprendre ; le mot « langue » y est toujours : c'est lui que le moteur cherche. */
export const demanderLaLangue = (l: Pick<Parler, "key" | "name">): string => `Je prends des leçons${laLangue(l).startsWith("la langue") ? "" : " de langue"} : je veux apprendre ${laLangue(l)}.`;
const enumere = (xs: readonly string[]): string => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} et ${xs.at(-1)}`);

const COMPRIS_FR: Readonly<Record<Comprehension, string>> = {
  fluent: "que le personnage parle",
  half: "que le personnage ne parle pas : il se fait comprendre à demi, sans rien saisir des nuances",
  none: "que le personnage ne comprend pas : on ne cause ni ne marchande avec lui, il convainc mal, et la moitié de ce qui se dit lui échappe. Restent les gestes : saluer, montrer, désigner, acheter au prix affiché et payer",
};

export const LANGUES_FR = {
  depart: (langues: readonly Parler[]) => `Le personnage parle ${enumere(langues.map(laLangue))}.`,
  ici: (l: Parler, c: Comprehension) => `Ici, on parle ${laLangue(l)}, ${COMPRIS_FR[c]}.`,
  entreSoi: (l: Parler) => `Ici, le commun suffit pour tout ; entre eux, les gens parlent ${laLangue(l)}, que le personnage ne comprend pas : ce qui se dit au marché lui échappe.`,
  entreSoiParlee: (l: Parler) => `Ici, le commun suffit pour tout ; entre eux, les gens parlent ${laLangue(l)}, que le personnage parle aussi : on se confie à lui plus volontiers.`,
  usage: (phrase: string) => `Une langue d'ailleurs ne passe pas inaperçue. ${phrase}`,
  interprete: (jours: number, cp: number) => `Le personnage engage un interprète pour ${jours === 1 ? "la journée" : `${jours} jours`}, contre ${formatCpFr(cp)} : ici, il se fait comprendre.`,
  interpreteInutile: "On comprend le personnage ici : un interprète ne lui servirait à rien.",
  interpreteAbsent: "L'endroit est trop petit : personne ici ne fait métier d'interprète.",
  bourse: (cp: number) => `Il faudrait ${formatCpFr(cp)} pour l'interprète, et la bourse du personnage ne les a pas.`,
  connait: (l: Parler) => `Le personnage parle ${laLangue(l)} de longue date.`,
  dejaParlee: (l: Parler) => `Le personnage parle déjà ${laLangue(l)}.`,
  inconnue: "Personne ici ne parle cette langue-là : c'est en l'entendant que le personnage la reconnaîtra.",
  plusDeLangue: "Le personnage n'a plus d'autre langue apprise autrefois : celle-ci s'apprend auprès des gens d'ici.",
  incompris: "Personne ici ne comprend le personnage : on ne marchande pas par gestes. Un interprète, ou une langue commune, y changerait tout.",
  bruitIncompris: "Personne ici ne comprend le personnage : ce bruit-là ne courrait pas. Il lui faudrait un interprète, ou payer quelqu'un qui le dise à sa place.",
  coutumesAMoitie: "Le personnage n'en saisit que la moitié.",
} as const;

// ——— Dans l'histoire (V4-380) ————————————————————————————————————————————————

const RAISON_FR: Readonly<Record<RaisonDeLangue, string>> = {
  speakers: "Les gens venus s'y installer la parlaient.",
  court: "C'est la langue de qui gouverne.",
  trade: "C'est la langue dans laquelle on y commerce.",
  cult: "C'est la langue dans laquelle on y prie.",
  school: "C'est la langue dans laquelle on y apprend à écrire.",
};

export const phraseDuChangementDeLangue = (e: { from: Pick<Parler, "key" | "name">; to: Pick<Parler, "key" | "name">; reason: RaisonDeLangue }): string => `On y parlait surtout ${laLangue(e.from)} ; on y parle désormais surtout ${laLangue(e.to)}. ${RAISON_FR[e.reason]}`;

/** V4-381 — une langue naît : d'où elle vient, et pourquoi. */
export const phraseDeLaNaissance = (e: { language: Pick<Parler, "key" | "name">; mothers: readonly Pick<Parler, "key" | "name">[]; reason: "apart" | "market" }): string =>
  e.reason === "apart"
    ? `Sans route depuis des générations vers les villes qui parlent ${enumere(e.mothers.map(laLangue))}, on ne s'y comprend plus qu'à demi. Ce qu'on parle ici a son nom : ${laLangue(e.language)}.`
    : `Au marché, à force de se côtoyer, ${enumere(e.mothers.map(laLangue))} se sont mêlées. Ce qu'on y parle a son nom : ${laLangue(e.language)}.`;
/** V4-381 — une langue meurt : personne ne la parle plus à la maison. */
export const phraseDeLaMort = (e: { language: Pick<Parler, "key" | "name">; to: Pick<Parler, "key" | "name"> | null }, ville: string): string =>
  `Plus aucune ville ne parle ${laLangue(e.language)}. ${e.to ? `Elle vivait encore à ${ville}, où l'on parle désormais surtout ${laLangue(e.to)}.` : `Elle s'est éteinte avec ${ville}.`} Il en reste ce que les livres en gardent.`;

// ——— La carte « Tes langues » ——————————————————————————————————————————————————

export type GesteDeLangue = "interprete" | "connait" | "apprendre";
export interface LigneDeLangue {
  ville?: string;
  texte: string;
  gestes: { cle: GesteDeLangue; phrase: string }[];
}

const TU_COMPRENDS: Readonly<Record<Comprehension, (l: Parler) => string>> = {
  fluent: (l) => `Tu ${la(l)} parles.`,
  half: () => "Tu te fais comprendre à demi : tu peux marchander et convaincre, mais les nuances t'échappent.",
  none: (l) => `Tu ne ${la(l)} comprends pas : pas de conversation ni de marchandage, un désavantage pour convaincre, et la moitié de ce qui se dit t'échappe. Il te reste les gestes : saluer, montrer un objet, désigner une direction, acheter au prix affiché, payer.`,
};
const ENTRE_SOI = (l: Parler, parlee: boolean): string =>
  `Le commun suffit ici pour tout. Entre eux, les gens parlent ${laLangue(l)}${parlee ? ", et toi aussi : tu entends ce qui se dit au marché, et l'on se confie à toi plus volontiers." : ", que tu ne parles pas : ce qui se dit au marché t'échappe."}`;

export function lignesDesLangues(p: {
  connues: readonly Parler[];
  aChoisir: number;
  ici: { nom: string; langue: Parler; compris: Comprehension; entreSoi: { langue: Parler; parlee: boolean } | null; inconnues: readonly { langue: Parler; jours: number }[]; interprete: { cp: number } | { jours: number } | null; libre: boolean };
}): LigneDeLangue[] {
  const { ici } = p;
  const uniques = p.connues.filter((x, i) => p.connues.findIndex((y) => y.key === x.key) === i);
  const loue = ici.interprete && "jours" in ici.interprete ? ` Ton interprète reste encore ${ici.interprete.jours === 0 ? "aujourd'hui" : `${ici.interprete.jours} ${ici.interprete.jours === 1 ? "jour" : "jours"}`}.` : "";
  return [
    { texte: `Tu parles ${enumere(uniques.map(laLangue))}.${p.aChoisir > 0 ? ` Tu en as appris ${p.aChoisir === 1 ? "une autre" : `${p.aChoisir} autres`} autrefois : tu ${p.aChoisir === 1 ? "la" : "les"} reconnaîtras en l'entendant.` : ""}`, gestes: [] },
    {
      ville: ici.nom,
      texte: `${ici.entreSoi && ici.compris === "fluent" ? ENTRE_SOI(ici.entreSoi.langue, ici.entreSoi.parlee) : `On parle ici ${laLangue(ici.langue)}. ${TU_COMPRENDS[ici.compris](ici.langue)}`}${loue}${ici.interprete && "cp" in ici.interprete ? ` Un interprète demande ${formatCpFr(ici.interprete.cp)} par jour.` : ""}`,
      gestes: ici.interprete && "cp" in ici.interprete ? [{ cle: "interprete", phrase: "J'engage un interprète pour 1 jour." }] : [],
    },
    ...ici.inconnues.map(({ langue, jours }): LigneDeLangue => ({
      texte: `On entend ici ${laLangue(langue)}, que tu ne parles pas. ${la(langue) === "la" ? "Elle" : "Il"} s'apprend en ${jours} journées de leçon.`,
      gestes: [
        ...(p.aChoisir > 0 ? [{ cle: "connait" as const, phrase: `Je connais ${laLangue(langue)} depuis l'enfance.` }] : []),
        ...(ici.libre ? [{ cle: "apprendre" as const, phrase: demanderLaLangue(langue) }] : []),
      ],
    })),
  ];
}
