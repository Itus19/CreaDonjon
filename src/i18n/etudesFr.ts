import { HEURES_PAR_JOUR } from "@/src/core/rules/pratique";
import { heuresPourApprendre, RENDEMENT } from "@/src/core/rules/recettes";
import type { SortDuMonde } from "@/src/core/worldgen/sortsDeLaVille";
import type { Enseignant, SuiteDeLaLecon } from "@/src/core/rules/etudes";
import type { Etudes, LangueEcrite, Lecon, Livre, QuiEnseigne } from "@/src/core/rules/etudesEtat";
import type { Exigence, Keeper, Savoir } from "@/src/core/worldgen/savoirs";
import type { SavoirsDeLaPage } from "@/src/core/worldgen/savoirsEnVille";
import { pluriel } from "@/src/i18n/devoirsFr";
import { formatCpFr } from "@/src/i18n/fr";
import { dansSaLangue, demanderLaLangue, laLangue } from "@/src/i18n/languesFr";
import { KEEPER_FR, LANGUE_DE_L_ECRIT_FR, LETTRES_FR } from "@/src/i18n/savoirsFr";

/**
 * V4-345 — apprendre, lire et porter un savoir, dits : au récit (« le
 * personnage ») et sur la carte « Ton savoir » (« tu »). Un savoir gardé se dit
 * sans se livrer (§8.8) : qu'il existe et qui le garde.
 */

/** « l'art des routes », « le beau métal » : le savoir au milieu d'une phrase. */
export const SAVOIR_FR: Readonly<Record<Savoir, string>> = {
  medicine: "la médecine",
  crop_rotation: "la rotation des cultures",
  irrigation: "l'art des canaux et des citernes",
  sturdy_building: "l'art de bâtir solide",
  fortification: "l'art des remparts",
  new_trades: "les métiers nouveaux",
  terraces: "l'art des terrasses",
  healing_circle: "l'usage d'un cercle de guérison",
  conjured_bread: "l'usage du pain de magie",
  called_rain: "l'usage des pluies appelées",
  magic_school: "la tenue d'une école de magie",
  shipwrights: "la charpente navale",
  fine_metal: "le beau métal",
  writing: "l'écrit",
  accounts: "l'art des comptes",
  road_building: "l'art des routes",
};
/** « de la médecine », « du beau métal », « des métiers nouveaux ». */
const deSavoir = (s: Savoir): string => SAVOIR_FR[s].replace(/^le /, "du ").replace(/^les /, "des ").replace(/^(la |l')/, "de $1");
const majuscule = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

const CHEZ: Readonly<Record<QuiEnseigne, string>> = { guild: "à la guilde", temple: "au temple", people: "chez les siens", master: "chez un maître", school: "à l'école", neighbours: "auprès des gens d'ici" };
const REFUS: Readonly<Record<NonNullable<Enseignant["refus"]>, string>> = {
  guild: "la guilde n'enseigne qu'à qui elle a reçu",
  temple: "le temple n'enseigne qu'aux siens",
  people: "le peuple qui le tient ne l'apprend qu'aux siens",
};
const dixSemaines = (jours: number, prixCp: number) => `${pluriel(jours, "journée")}, ${prixCp > 0 ? `${formatCpFr(prixCp)} chacune` : "sans rien payer"}`;

/** Le nom d'un outil du SRD, au milieu d'une phrase. */
export type NomDOutil = (cle: string) => string;

export interface SavoirIci {
  savoir: Savoir;
  keeper: Keeper;
  enseignants: readonly (Enseignant & { prixCp: number })[];
}

/** « Le beau métal : la guilde en garde le secret… À la guilde, 50 journées, 1 po chacune. » */
export function phraseDeCeQuiSApprend(s: SavoirIci, jours: number): string {
  const ouverts = s.enseignants.filter((e) => e.refus === null).map((e) => `${CHEZ[e.par]}, ${dixSemaines(jours, e.prixCp)}`);
  const ferme = s.enseignants.find((e) => e.refus !== null)?.refus;
  const suite = ouverts.length > 0 ? ` On l'apprend ${ouverts.join(", ou ")}.` : ferme && s.keeper !== "guild_secret" ? ` ${majuscule(REFUS[ferme])}.` : "";
  return `${majuscule(SAVOIR_FR[s.savoir])} : ${KEEPER_FR[s.keeper]}.${suite}`;
}
export const phraseDesLettres = (l: Pick<SavoirsDeLaPage, "lettres" | "langue">): string => `${LETTRES_FR[l.lettres]}${l.langue && l.lettres !== "none" ? ` ${LANGUE_DE_L_ECRIT_FR[l.langue]}` : ""}`;

const ceQuOnApprend = (q: Lecon["quoi"]): string => (q.genre === "langue" ? laLangue(q.langue) : SAVOIR_FR[q.savoir]);

/** Ce qui manque à une ville pour tenir un savoir. */
const MANQUE: Readonly<Record<Exclude<keyof Exigence, "ouTemple">, string>> = {
  champs: "il lui faudrait des champs",
  eau: "il lui faudrait une rivière",
  port: "il lui faudrait un port",
  ressources: "la matière qu'il demande ne se trouve pas ici",
  population: "la ville est trop petite pour en vivre",
  magie: "il y faudrait des mages, et une loi qui les admette",
  savoirs: "il faudrait d'abord y connaître l'écrit",
  commerce: "il y faudrait un vrai commerce",
  deuxVilles: "il y faudrait un État qui tienne plus d'une ville",
};

const LU: Readonly<Record<NonNullable<Livre["read"]>["kind"], string>> = { knowledge: "un savoir perdu", spell: "un sort perdu", recipe: "une recette", fact: "le récit d'un lieu" };
/** Le nom du livre, une fois lu. */
export function nomDuLivreLu(r: NonNullable<Livre["read"]>, recette?: string): string {
  if (r.kind === "spell") return `Grimoire ancien${recette ? ` (${recette})` : ""}`;
  if (r.kind === "knowledge") return `Traité ancien ${deSavoir(r.knowledge)}`;
  return r.kind === "recipe" ? `Livre de recettes ancien${recette ? ` (${recette})` : ""}` : "Chronique ancienne";
}

/** V4-381 — une langue que plus aucune ville ne parle. */
const LANGUE_MORTE = "Plus personne ne la parle : il faudrait une école, ou un temple qui prie encore dans cette langue.";

export const ETUDES_FR = {
  rienIci: "Personne ici ne tient de savoir qui vaille qu'on s'y arrête.",
  pasDeCeSavoir: "Personne ici ne sait enseigner cela.",
  savoirDEtat: (s: Savoir) => `On ne livre pas ${SAVOIR_FR[s]} : c'est un savoir d'État, qui ne se donne que par un pacte.`,
  refus: (s: Savoir, r: NonNullable<Enseignant["refus"]>) => `On n'apprendra pas ${SAVOIR_FR[s]} au personnage : ${REFUS[r]}.`,
  dejaSu: "Le personnage sait déjà cela.",
  dejaEnLecon: "Le personnage suit déjà des leçons : il faut les finir, ou les abandonner.",
  pris: "Le personnage doit déjà ses journées ailleurs : personne ne peut le prendre en leçon.",
  commence: (l: Omit<Lecon, "faits">) => `Le personnage commence à apprendre ${ceQuOnApprend(l.quoi)}, ${CHEZ[l.par]} : ${dixSemaines(l.jours, l.prixCp)}, chaque journée passée dans cette ville.`,
  abandonne: (l: Lecon) => `Le personnage laisse là ses leçons : ${ceQuOnApprend(l.quoi)} attendra.`,
  pasDeLivre: "Le personnage n'a pas de livre ancien à lire.",
  illisible: (l: LangueEcrite, traduit: boolean) => `Le livre est écrit ${dansSaLangue(l)}, que le personnage ne lit pas. ${traduit ? "Un scribe d'ici saurait le rendre, contre paiement ; on peut aussi y apprendre la langue." : l.dead !== undefined ? LANGUE_MORTE : "Personne ici ne lit : il faudrait une ville où l'on trouve un scribe, ou quelqu'un pour acheter le livre."}`,
  livreMuet: "Le temps a mangé les pages : on n'y lit plus rien de suivi.",
  dejaLu: "Le personnage a déjà lu ce livre.",
  acheteurInconnu: "Personne ici ne lit : le livre n'y vaut rien.",
  livreVendu: (nom: string, cp: number) => `On prend le livre au personnage (${nom}) pour ${formatCpFr(cp)}.`,
  inscriptionIllisible: (l: LangueEcrite) => `Les inscriptions sont ${dansSaLangue(l)}, que le personnage ne lit pas. Il peut les recopier, et faire lire sa copie là où l'on trouve un scribe.`,
  inscriptionCopiee: (lieu: string, l: LangueEcrite) => `Le personnage recopie les inscriptions (${lieu}), ${dansSaLangue(l)}, sans les comprendre.`,
  inscriptionBanale: "Les inscriptions ne disent que des noms et des prières : rien qu'on ne sache déjà.",
  pasDeCopie: "Le personnage n'a recopié aucune inscription.",
  copieRendue: (cp: number) => `Un scribe d'ici rend la copie en une journée, pour ${formatCpFr(cp)}.`,
  copieMorte: (l: LangueEcrite) => `La copie est ${dansSaLangue(l)}. ${LANGUE_MORTE}`,
  scribeInconnu: "Personne ici ne lit : aucun scribe à payer.",
  langueMorte: (l: LangueEcrite) => `Le livre est écrit ${dansSaLangue(l)}. ${LANGUE_MORTE}`,
  bourseDuScribe: (cp: number) => `Le scribe demande ${formatCpFr(cp)}, et le personnage ne les a pas.`,
  scribePaye: (cp: number) => `Un scribe d'ici rend le livre page à page, pour ${formatCpFr(cp)}.`,
  luUnSavoir: (s: Savoir) => `C'est un traité ${deSavoir(s)}. Une ville qui réunirait ce qu'il demande pourrait le faire renaître.`,
  luUneRecette: (nom: string | null) => (nom ? `C'est un livre de recettes : le personnage sait désormais où trouver les matières pour fabriquer ${nom}.` : "C'est un livre de recettes, mais le personnage les connaît toutes."),
  luUnSort: (nom: string, qui: string, annee: number) => `C'est un grimoire : ${nom}, un sort que ${qui} trouva en l'an ${annee}, et que plus aucune ville ne connaît. Le personnage peut l'étudier dans ces pages.`,
  luUnFait: (phrase: string | null) => (phrase ? `C'est une chronique. ${phrase}` : "C'est une chronique d'un pays dont il ne reste rien à voir."),
  rienAPorter: "Le personnage n'a aucun savoir à apporter ici.",
  dejaIci: (s: Savoir) => `On sait déjà ici ${SAVOIR_FR[s]} : personne n'en donnera rien.`,
  manque: (s: Savoir, q: keyof Exigence) => `La ville ne peut pas tenir ${SAVOIR_FR[s]} : ${MANQUE[q as keyof typeof MANQUE] ?? "il lui manque trop de choses"}.`,
  prend: (s: Savoir, cp: number, livre: boolean) => `${livre ? "Le personnage remet le traité" : "Le personnage enseigne ce qu'il sait"} : la ville apprend ${SAVOIR_FR[s]}, et ce savoir y ${livre ? "renaît" : "naît"}. On lui en donne ${formatCpFr(cp)}.`,
  interdit: (s: Savoir) => `Ici même, on garde ${SAVOIR_FR[s]} : en parler à qui n'en est pas est un délit.`,
  denonce: (ville: string, poursuivi: boolean) => `À ${ville}, on finira par savoir qui a livré ce qu'on y gardait${poursuivi ? " : la garde y attend le personnage" : ""}.`,
  hautFait: (s: Savoir) => `a apporté ${SAVOIR_FR[s]} à la ville`,
  trahison: (s: Savoir) => `a livré ${SAVOIR_FR[s]} à une autre ville`,
} as const;

export function phraseDeLaLecon(s: SuiteDeLaLecon, outil: NomDOutil): string {
  switch (s.quoi) {
    case "avance":
      return `${pluriel(s.jours, "journée")} de leçon${s.cp > 0 ? `, ${formatCpFr(s.cp)}` : ""} : il en reste ${s.reste}.`;
    case "bourse":
      return `Le personnage n'a pas les ${formatCpFr(s.prixCp)} de sa leçon du jour : elle attendra.`;
    case "appris":
      return `Le personnage a fini ses leçons : ${s.lecon.quoi.genre === "langue" ? `il parle et lit désormais ${ceQuOnApprend(s.lecon.quoi)}` : `il sait ${ceQuOnApprend(s.lecon.quoi)}`}${s.outil ? `, et la maîtrise de cet outil lui est acquise : ${outil(s.outil)}` : ""}.`;
  }
}

// ——— La carte « Ton savoir » ———————————————————————————————————————————————————

export type CleDeGesteDuSavoir = "apprendre" | "ecole" | "arreter" | "lire" | "scribe" | "langue" | "porter" | "remettre" | "vendre" | "sort";
export interface LigneDuSavoir {
  ville?: string;
  texte: string;
  gestes: { cle: CleDeGesteDuSavoir; phrase: string }[];
}

/** Ce que la carte montre d'un livre du sac. */
export interface LivreDuSac {
  livre: Livre;
  nom: string;
  /** Il peut le lire tout de suite. */
  lisible: boolean;
  /** Ce que demanderait un scribe d'ici ; `null` : personne ne lit ici. */
  scribeCp: number | null;
  /** Ce qu'on en donnerait ici ; `null` : personne ne lit ici. */
  venteCp: number | null;
}

export function lignesDuSavoir(p: { etudes: Etudes | undefined; ici: { nom: string; savoirs: readonly SavoirIci[]; lettres: Pick<SavoirsDeLaPage, "lettres" | "langue">; jours: number; langues: readonly LangueEcrite[]; prixLangueCp: number } | null; livres: readonly LivreDuSac[]; copies?: readonly { nom: string; langue: LangueEcrite; lisible: boolean; scribeCp: number | null }[]; villeDe: (id: string) => string }): LigneDuSavoir[] {
  const { etudes: e, ici, livres } = p;
  const lignes: LigneDuSavoir[] = [];
  const l = e?.lecon;
  if (l) lignes.push({ ville: p.villeDe(l.cityId), texte: `Tu apprends ${ceQuOnApprend(l.quoi)}, ${CHEZ[l.par]} : ${pluriel(l.faits, "journée")} sur ${l.jours}${l.prixCp > 0 ? `, ${formatCpFr(l.prixCp)} chacune` : ""}.`, gestes: [{ cle: "arreter", phrase: "J'abandonne mes leçons." }] });
  const su = [...(e?.savoirs ?? []).map((s) => SAVOIR_FR[s.savoir]), ...(e?.langues ?? []).map((x) => laLangue(x))];
  if (su.length > 0) {
    const iciAussi = new Set(ici?.savoirs.map((s) => s.savoir));
    const aPorter = ici ? (e?.savoirs ?? []).filter((s) => !iciAussi.has(s.savoir))[0] : undefined;
    lignes.push({ texte: `Tu sais ${su.join(", ")}.`, gestes: aPorter ? [{ cle: "porter", phrase: `J'enseigne aux gens d'ici ${SAVOIR_FR[aPorter.savoir]}.` }] : [] });
  }
  for (const x of livres) {
    const lu = x.livre.read;
    const gestes: LigneDuSavoir["gestes"] = lu
      ? lu.kind === "knowledge" && ici ? [{ cle: "remettre", phrase: "Je remets le traité aux gens d'ici." }] : []
      : [...(x.lisible ? [{ cle: "lire" as const, phrase: "Je lis le livre ancien." }] : []), ...(!x.lisible && x.scribeCp !== null ? [{ cle: "scribe" as const, phrase: "Je fais traduire le livre par un scribe." }] : [])];
    if (x.venteCp !== null && lu?.kind !== "knowledge") gestes.push({ cle: "vendre", phrase: "Je cède le livre ancien à qui sait lire ici." });
    const suite = lu ? `Tu l'as lu : ${LU[lu.kind]}.` : x.lisible ? "Tu sais le lire." : x.scribeCp !== null ? `Tu ne le lis pas ; un scribe d'ici le rendrait pour ${formatCpFr(x.scribeCp)}.` : "Tu ne le lis pas.";
    const offre = x.venteCp !== null && lu?.kind !== "knowledge" ? ` On t'en donnerait ici ${formatCpFr(x.venteCp)}.` : "";
    lignes.push({ texte: `${x.nom}. ${suite}${offre}`, gestes });
  }
  for (const c of p.copies ?? [])
    lignes.push({
      texte: `Inscriptions recopiées (${c.nom}), ${dansSaLangue(c.langue)}. ${c.lisible ? "Tu sais les lire." : c.scribeCp !== null ? `Tu ne les lis pas ; un scribe d'ici les rendrait pour ${formatCpFr(c.scribeCp)}.` : "Tu ne les lis pas."}`,
      gestes: c.lisible ? [{ cle: "lire", phrase: "Je lis les inscriptions." }] : c.scribeCp !== null ? [{ cle: "scribe", phrase: "Je fais traduire les inscriptions par un scribe." }] : [],
    });
  if (!ici) return lignes;
  const libre = !l;
  const connus = new Set(e?.savoirs.map((s) => s.savoir));
  ici.savoirs.forEach((s, i) => {
    const ouverts = s.enseignants.filter((x) => x.refus === null);
    lignes.push({
      ...(i === 0 ? { ville: ici.nom } : {}),
      texte: connus.has(s.savoir) ? `${majuscule(SAVOIR_FR[s.savoir])} : tu le sais déjà.` : phraseDeCeQuiSApprend(s, ici.jours),
      gestes: libre && !connus.has(s.savoir) ? ouverts.map((x) => (x.par === "school" ? { cle: "ecole" as const, phrase: `Je suis les leçons de l'école : j'apprends ${SAVOIR_FR[s.savoir]}.` } : { cle: "apprendre" as const, phrase: `Je me mets en apprentissage : j'apprends ${SAVOIR_FR[s.savoir]}.` })) : [],
    });
  });
  if (ici.savoirs.length > 0 || livres.length > 0) lignes.push({ ...(ici.savoirs.length === 0 ? { ville: ici.nom } : {}), texte: phraseDesLettres(ici.lettres), gestes: [] });
  if (libre) for (const x of ici.langues) lignes.push({ texte: `On t'apprendrait ici ${laLangue(x)} : ${dixSemaines(ici.jours, ici.prixLangueCp)}.`, gestes: [{ cle: "langue", phrase: demanderLaLangue(x) }] });
  return lignes;
}

/** Combien de sorts la carte propose d'étudier d'un geste : les plus simples de ceux qu'il ne sait pas. */
const SORTS_PROPOSES = 4;
const joursDEtude = (cout: number, source: "teacher" | "scroll"): number => Math.max(1, Math.ceil(heuresPourApprendre(cout) / (HEURES_PAR_JOUR * RENDEMENT[source])));
/**
 * V5-38 — les sorts à portée : ceux qu'on enseigne dans cette ville, et ceux
 * d'un grimoire du sac. `connus` : ce qu'il sait déjà lancer.
 */
export function lignesDesSorts(p: { ville: string; ici: { sorts: readonly SortDuMonde[]; banni: boolean }; grimoires: readonly SortDuMonde[]; connus: ReadonlySet<string>; jourCp: number }): LigneDuSavoir[] {
  const lignes: LigneDuSavoir[] = p.grimoires
    .filter(([cle]) => !p.connus.has(cle))
    .map(([, nom, cout]) => ({ texte: `Ton grimoire garde un sort perdu : ${nom}.`, gestes: [{ cle: "sort", phrase: `J'étudie le sort ${nom} dans mon grimoire pendant ${pluriel(joursDEtude(cout, "scroll"), "jour")}.` }] }));
  if (p.ici.sorts.length === 0) return lignes;
  if (p.ici.banni) return [...lignes, { ville: p.ville, texte: "Des gens d'ici connaissent des sorts, mais la magie est au ban : personne n'ose les enseigner.", gestes: [] }];
  const neufs = p.ici.sorts.filter(([cle]) => !p.connus.has(cle));
  return [
    ...lignes,
    {
      ville: p.ville,
      texte: neufs.length === 0 ? "Tu sais déjà tous les sorts qu'on enseigne ici." : `On enseigne ici ${neufs.length === 1 ? "ce sort" : "ces sorts"}, à ${formatCpFr(p.jourCp)} la journée : ${neufs.map(([, nom, cout]) => `${nom} (${pluriel(cout, "point")})`).join(", ")}.`,
      gestes: neufs.slice(0, SORTS_PROPOSES).map(([, nom, cout]) => ({ cle: "sort", phrase: `J'étudie le sort ${nom} avec un maître pendant ${pluriel(joursDEtude(cout, "teacher"), "jour")}.` })),
    },
  ];
}
