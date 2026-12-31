import { estUneLangueNee, type Comprehension, type ForceDeLangue, type Parler, type PolitiqueDesLangues } from "@/src/core/worldgen/parlers";
import type { DangerMarque } from "@/src/core/rules/languesSecretes";
import { estUneLangueAjoutee, estUneLangueDesRegles, estUneLangueDuSrd, langueDesRegles } from "@/src/core/rules/languesDesRegles";
import { deNom } from "@/src/core/worldgen/history/lieuxAventure";
import type { RaisonDeLangue } from "@/src/core/worldgen/history/sim/langues";
import { formatCpFr } from "@/src/i18n/fr";

/** V4-375 — les langues en jeu, en phrases. */

/** Celle d'un peuple du monde, une langue née dans l'histoire (V4-381 : « la langue Vorane »), ou celle d'une espèce au cran des règles (V4-376) : « la langue du peuple des Vriens », « le nain ». */
export const laLangue = (l: Pick<Parler, "key" | "name">): string => (estUneLangueDuSrd(l.key) ? langueDesRegles(l.key).dite : estUneLangueNee(l.key) || estUneLangueAjoutee(l.key) ? `la langue ${l.name}` : `la langue du peuple ${deNom(l.name)}`);
/** Le pronom qui la reprend. */
/** « en nain », « dans la langue du peuple d'Ostral ». */
export const dansSaLangue = (l: Pick<Parler, "key" | "name">): string => (estUneLangueDesRegles(l.key) ? `en ${l.name.toLowerCase()}` : `dans ${laLangue(l)}`);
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
  interdite: (l: Parler, cour: Parler) => `Ici, la loi n'admet que ${laLangue(cour)}. Les gens parlent encore ${laLangue(l)}, chez eux et à voix basse.`,
  interditeParlee: (l: Parler, cour: Parler) => `Ici, la loi n'admet que ${laLangue(cour)}. Les gens parlent encore ${laLangue(l)}, chez eux et à voix basse ; le personnage la parle aussi, et l'on se confie à lui plus volontiers.`,
  officielle: (cour: Parler) => `Devant un juge ou un percepteur, on n'entend ici que ${laLangue(cour)}.`,
  reconnues: "Ici, chacun peut plaider et payer dans sa propre langue.",
  usage: (phrase: string) => `Une langue d'ailleurs ne passe pas inaperçue. ${phrase}`,
  interprete: (nom: string, parJourCp: number) => `${nom} parle les deux langues et accepte de traduire pour le personnage, à ${formatCpFr(parJourCp)} par jour, payés chaque soir. On ne se confie pas devant quelqu'un qu'on paie.`,
  interpreteDeja: (nom: string) => `${nom} traduit déjà pour le personnage.`,
  neParlePasLesDeux: (nom: string) => `${nom} ne parle pas à la fois une langue du personnage et celle des gens d'ici.`,
  refuseDeTraduire: (nom: string) => `${nom} ne veut pas servir le personnage.`,
  troupeComplete: "Le personnage a déjà assez de monde à ses gages.",
  remercie: (noms: readonly string[]) => (noms.length > 0 ? `Le personnage remercie ${enumere(noms)} : plus personne ne traduit pour lui.` : "Le personnage se passe de son interprète."),
  pasDInterprete: "Personne ne traduit pour le personnage.",
  interpreteInutile: "On comprend le personnage ici : un interprète ne lui servirait à rien.",
  interpreteAbsent: "Personne ici ne parle à la fois une langue du personnage et celle des gens d'ici.",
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
  prestige: "C'est la langue qu'on admire et qu'on veut savoir, bien au-delà de ses frontières.",
  revival: "Longtemps interdite, elle s'était gardée dans les maisons ; elle a repris sa place.",
};

export const phraseDuChangementDeLangue = (e: { from: Pick<Parler, "key" | "name">; to: Pick<Parler, "key" | "name">; reason: RaisonDeLangue }): string => `On y parlait surtout ${laLangue(e.from)} ; on y parle désormais surtout ${laLangue(e.to)}. ${RAISON_FR[e.reason]}`;

/** V4-425 — ce qu'un État fait des langues de ses gens. */
export const TITRE_DE_LA_LOI_FR: Readonly<Record<PolitiqueDesLangues, (etat: string) => string>> = {
  recognized: (etat) => `${etat} reconnaît les langues de ses gens`,
  tolerated: (etat) => `${etat} laisse chacun parler sa langue`,
  official: (etat) => `${etat} se donne une langue officielle`,
  forbidden: (etat) => `${etat} interdit les autres langues que la sienne`,
};
export const phraseDeLaLoi = (e: { policy: PolitiqueDesLangues; language: Pick<Parler, "key" | "name"> }): string => {
  const cour = laLangue(e.language);
  switch (e.policy) {
    case "recognized": return `À la cour, on parle ${cour} ; mais on peut plaider, payer et enseigner dans la langue de chaque ville.`;
    case "tolerated": return `La cour parle ${cour}, et la loi ne dit plus rien des autres langues.`;
    case "official": return `Les lois, les contrats et les impôts s'écrivent désormais dans une seule langue : ${cour}. Les autres se parlent encore partout, sauf devant un juge.`;
    case "forbidden": return `On ne peut plus parler en public, ni enseigner, ni écrire autre chose que ${cour}. Le reste ne se dit plus qu'à la maison.`;
  }
};
/** V4-425 — une langue interdite revient au grand jour. */
export const phraseDuRetour = (e: { language: Pick<Parler, "key" | "name">; since: number; year: number }): string =>
  `On n'avait plus le droit de parler ${laLangue(e.language)} depuis l'an ${e.since}. Elle s'était transmise de bouche à oreille, dans les maisons ; ${e.year - e.since} ans plus tard, on l'entend de nouveau dans la rue.`;

/** V4-381 — une langue naît : d'où elle vient, et pourquoi. */
export const phraseDeLaNaissance = (e: { language: Pick<Parler, "key" | "name">; mothers: readonly Pick<Parler, "key" | "name">[]; reason: "apart" | "market" }): string =>
  e.reason === "apart"
    ? `Sans route depuis des générations vers les villes qui parlent ${enumere(e.mothers.map(laLangue))}, on ne s'y comprend plus qu'à demi. Ce qu'on parle ici a son nom : ${laLangue(e.language)}.`
    : `Au marché, à force de se côtoyer, ${enumere(e.mothers.map(laLangue))} se sont mêlées. Ce qu'on y parle a son nom : ${laLangue(e.language)}.`;
/** V4-381 — une langue meurt : personne ne la parle plus à la maison. */
export const phraseDeLaMort = (e: { language: Pick<Parler, "key" | "name">; to: Pick<Parler, "key" | "name"> | null }, ville: string): string =>
  `Plus aucune ville ne parle ${laLangue(e.language)}. ${e.to ? `Elle vivait encore à ${ville}, où l'on parle désormais surtout ${laLangue(e.to)}.` : `Elle s'est éteinte avec ${ville}.`} Il en reste ce que les livres en gardent.`;

/** L'inverse : la frise garde la phrase, pas les clés. `null` : ce n'est pas elle, ou l'une des langues n'est plus au monde. */
export function lireLeChangementDeLangue(phrase: string, langues: readonly Parler[]): { from: Parler; to: Parler; reason: RaisonDeLangue } | null {
  const m = /^On y parlait surtout (.+) ; on y parle désormais surtout (.+?)\. (.+)$/.exec(phrase);
  if (!m) return null;
  const from = langues.find((l) => laLangue(l) === m[1]);
  const to = langues.find((l) => laLangue(l) === m[2]);
  const reason = (Object.keys(RAISON_FR) as RaisonDeLangue[]).find((r) => RAISON_FR[r] === m[3]);
  return from && to && reason ? { from, to, reason } : null;
}

// ——— Au wiki (V4-382) ————————————————————————————————————————————————————————

/** Le titre de sa page : « Langue des Vriens », « Nain (langue) ». */
export const titreDeLaLangue = (l: Pick<Parler, "key" | "name">): string => (estUneLangueDesRegles(l.key) ? (/langue|argot/i.test(l.name) ? l.name : `${l.name} (langue)`) : estUneLangueNee(l.key) ? `Langue ${l.name}` : `Langue du peuple ${deNom(l.name)}`);

export const FORCE_FR: Readonly<Record<ForceDeLangue, string>> = {
  dominant: "Elle gagne du terrain",
  established: "Elle tient sa place",
  receding: "Elle recule",
  dead: "Langue morte : plus aucune ville ne la parle",
};
const NOMBRES = ["", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];
/** Une part en dixièmes, en mots ; `null` : on ne sait pas. */
export const partFr = (part: number | null): string | null => (part === null ? null : part >= 10 ? "presque tout le monde" : part <= 0 ? "quelques familles" : `${NOMBRES[part]} personne${part > 1 ? "s" : ""} sur dix`);
const ROLE_FR = { trade: "langue du commerce", court: "langue du trône", cult: "langue du culte" } as const;
/** « première langue, sept personnes sur dix, langue du commerce ». */
export function langueIciFr(ici: { part: number | null; premiere: boolean; roles: readonly (keyof typeof ROLE_FR)[]; interdite?: true } | null): string {
  if (!ici) return "on ne l'y entend plus";
  return [ici.premiere ? "première langue" : null, partFr(ici.part), ...ici.roles.map((r) => ROLE_FR[r]), ici.interdite ? "interdite en public" : null].filter((x) => x !== null).join(", ") || "parlée chez elle par quelques familles";
}
const ESPECE_FR: Readonly<Record<string, string>> = { dwarf: "des nains", elf: "des elfes", goliath: "des goliaths", gnome: "des gnomes", goblin: "des gobelins", halfling: "des halfelins", orc: "des orques", dragonborn: "des drakéides", tiefling: "des tieffelins" };
/** D'où vient une langue des règles ; `null` : d'aucune espèce en particulier. */
export const origineFr = (espece: string | null): string | null => (espece === null ? null : `Langue ${ESPECE_FR[espece] ?? "d'une espèce"}`);
/** Une ligne de son histoire. */
export type LigneDeVie = { annee: number } & ({ genre: "nait" } | { genre: "revient"; ville: string } | { genre: "meurt" } | { genre: "gagne" | "perd"; ville: string; autre: Parler | null; raison: RaisonDeLangue });
export function ligneDeVieFr(v: LigneDeVie): string {
  if (v.genre === "nait") return "On lui donne un nom : elle est née.";
  if (v.genre === "meurt") return "Plus aucune ville ne la parle.";
  if (v.genre === "revient") return `Longtemps interdite à ${v.ville}, elle s'y parle de nouveau au grand jour.`;
  const autre = v.autre ? laLangue(v.autre) : "une autre langue";
  return `${v.genre === "gagne" ? `On se met à la parler à ${v.ville}, à la place ${de(autre)}` : `On la quitte à ${v.ville}, pour ${autre}`}. ${RAISON_FR[v.raison]}`;
}
const de = (x: string): string => (x.startsWith("le ") ? `du ${x.slice(3)}` : `${/^[aeiouyéèêh]/i.test(x) ? "d'" : "de "}${x}`);

// ——— La carte « Tes langues » ——————————————————————————————————————————————————

export type GesteDeLangue = "interprete" | "remercier" | "connait" | "apprendre";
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
const ENTRE_SOI = ({ langue: l, parlee, interdite }: { langue: Parler; parlee: boolean; interdite?: true }): string => interdite
  ? `La loi d'ici interdit ${laLangue(l)}, que les gens parlent encore chez eux. ${parlee ? "Tu la parles aussi : à voix basse, on se confie à toi plus volontiers." : "Tu ne la parles pas : ce qui se dit à voix basse t'échappe."}`
  : `Le commun suffit ici pour tout. Entre eux, les gens parlent ${laLangue(l)}${parlee ? ", et toi aussi : tu entends ce qui se dit au marché, et l'on se confie à toi plus volontiers." : ", que tu ne parles pas : ce qui se dit au marché t'échappe."}`;

export function lignesDesLangues(p: {
  connues: readonly Parler[];
  aChoisir: number;
  /** V5-48 : sans classes, le niveau de chaque langue entendue ou connue. */
  niveaux?: readonly { langue: Parler; niveau: number }[] | undefined;
  ici: { nom: string; langue: Parler; compris: Comprehension; entreSoi: { langue: Parler; parlee: boolean; interdite?: true } | null; inconnues: readonly { langue: Parler; jours: number }[]; interprete: { cp: number } | { jours: number } | { nom: string; cp: number; traduit: boolean } | { ami: string } | null; libre: boolean };
}): LigneDeLangue[] {
  const { ici } = p;
  const uniques = p.connues.filter((x, i) => p.connues.findIndex((y) => y.key === x.key) === i);
  const i = ici.interprete;
  const qui =
    i === null ? ""
    : "ami" in i ? ` ${i.ami} te traduit tout, sans gages : on peut même se confier.`
    : "jours" in i ? ` Ton interprète reste encore ${i.jours === 0 ? "aujourd'hui" : `${i.jours} ${i.jours === 1 ? "jour" : "jours"}`}.`
    : "nom" in i ? ` ${i.nom} ${i.traduit ? "traduit pour toi" : "est à tes gages, mais ne peut pas traduire ici"}, à ${formatCpFr(i.cp)} par jour.${i.traduit ? " On ne se confie pas devant quelqu'un que tu paies." : ""}`
    : ` Quelqu'un qui parle les deux langues demande ${formatCpFr(i.cp)} par jour.`;
  const gestesDInterprete: LigneDeLangue["gestes"] = i === null || "ami" in i ? [] : "cp" in i && !("nom" in i) ? [{ cle: "interprete", phrase: "J'engage un interprète." }] : [{ cle: "remercier", phrase: "Je remercie mon interprète." }];
  return [
    { texte: `${p.niveaux ? `Tes langues : ${p.niveaux.map((x) => `${x.langue.name}, niveau ${x.niveau}`).join(" ; ")}.` : `Tu parles ${enumere(uniques.map(laLangue))}.`}${p.aChoisir > 0 ? ` Tu en as appris ${p.aChoisir === 1 ? "une autre" : `${p.aChoisir} autres`} autrefois : tu ${p.aChoisir === 1 ? "la" : "les"} reconnaîtras en l'entendant.` : ""}`, gestes: [] },
    {
      ville: ici.nom,
      texte: `${ici.entreSoi && ici.compris === "fluent" ? ENTRE_SOI(ici.entreSoi) : `On parle ici ${laLangue(ici.langue)}. ${TU_COMPRENDS[ici.compris](ici.langue)}`}${qui}`,
      gestes: gestesDInterprete,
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

// ——— Les langues secrètes (V4-383) ———————————————————————————————————————————

/** Ce qu'on lit de druidique au bord du chemin. */
export const MARQUES_DRUIDIQUES_FR: Readonly<Record<DangerMarque | "source", string>> = {
  bete: "Une marque druidique, griffée dans l'écorce, signale la tanière d'une bête : le personnage passe au large.",
  eboulement: "Une marque druidique, sur une pierre dressée, annonce un éboulement : le personnage prend l'autre versant, sans rien perdre.",
  gue_en_crue: "Une marque druidique, au bord de l'eau, dit le gué noyé et montre le passage sûr.",
  egarement: "Là où le sentier se perd, une marque druidique donne la direction.",
  source: "Une marque druidique, au pied d'un arbre, indique une source d'eau claire à quelques pas.",
};

export const SIGNES_FR = {
  aCouvert: "Tout s'est dit avec les mains : personne d'autre n'a rien entendu.",
  incompris: "Personne ici ne connaît la langue des signes : le message n'est pas passé.",
};
