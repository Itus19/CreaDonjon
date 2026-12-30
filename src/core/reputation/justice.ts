import { z } from "zod";
import { formatCpFr } from "../../i18n/fr";
import { SeededRng } from "../dice/rng";
import type { PalierDeVie } from "../rules/servicesSrd";
import { DELITS, delitAvecArticle, delitDuHautFait, gardeAchetable, PEINES, rangDePeine, type Delit, type LoiDeLaVille, type Peine } from "../worldgen/loi";
import { deriveSeed } from "../worldgen/seed";
import { rangDeGravite, type DeedGravity, type DeedKind } from "./natures";

/**
 * V4-47 (specs/vie-du-monde.md §18) — la suite qu'un acte vu reçoit de la loi
 * du lieu. Le moteur décide de tout (règle 8) : si la garde vient, ce qu'elle
 * exige, ce que chaque réponse du personnage entraîne. Le récit raconte.
 *
 * Une affaire par ville : la plus grave. Elle est `attendue` (la garde vient,
 * dès que le combat est fini), `graciee` (elle vient, puis laisse passer un
 * rang), `posee` (elle attend une réponse), `purgee`
 * (au cachot jusqu'à `fin` : la suite se raconte, avec des jets ordinaires),
 * `bannie` ou `recherchee`. La captivité reste racontée (décision de
 * l'auteur, 28 novembre).
 *
 * Module PUR.
 */

export const STATUTS_DE_JUSTICE = ["attendue", "graciee", "posee", "purgee", "bannie", "recherchee"] as const;

export const zAffaire = z.object({
  delit: z.enum(DELITS),
  peine: z.enum(PEINES),
  montantCp: z.number().int().min(0),
  statut: z.enum(STATUTS_DE_JUSTICE),
  /** L'heure de jeu absolue du dernier changement de statut. */
  depuis: z.number().int(),
  /** Où la garde attend la réponse : le quitter, c'est se dérober. */
  lieuId: z.string().min(1).nullable(),
  /** La fin de la peine, en heures absolues. */
  fin: z.number().int().optional(),
  /** V4-279 : l'État dont la loi le poursuit, pour qui rend les fugitifs. Absent d'un monde sans pactes. */
  etat: z.string().min(1).max(64).optional(),
});
export type Affaire = z.infer<typeof zAffaire>;
/** Les affaires de la partie, par ville. */
export const zJustice = z.record(z.string().min(1), zAffaire);
export type Justice = z.infer<typeof zJustice>;

const POIDS_DE_LA_GRAVITE: Record<DeedGravity, number> = { mineur: 0.5, notable: 1, marquant: 1.3, legendaire: 1.5 };
/** Au-delà, un témoin de plus ne change rien. */
const TEMOINS_QUI_COMPTENT = 4;

/** La chance qu'un acte vu par tant de gens amène la garde ; nulle sans témoin. */
export function chanceDeLaGarde(loi: LoiDeLaVille, p: { gravite: DeedGravity; temoins: number }): number {
  if (p.temoins <= 0) return 0;
  const bouches = 0.6 + 0.15 * Math.min(TEMOINS_QUI_COMPTENT, p.temoins);
  return Math.min(0.95, loi.zele * bouches * POIDS_DE_LA_GRAVITE[p.gravite]);
}

/** Une faute légère coûte un cran de moins, jamais jusqu'à l'impunité : la garde est déjà là. */
function peineDuCas(peine: Peine, gravite: DeedGravity): Peine {
  return gravite === "mineur" && rangDePeine(peine) > rangDePeine("fine") ? PEINES[rangDePeine(peine) - 1] : peine;
}

const echappe = (loi: LoiDeLaVille, palier: PalierDeVie | undefined): boolean =>
  (loi.privilege === "rich" && (palier === "riche" || palier === "aristocratique")) || (loi.privilege === "nobles" && palier === "aristocratique");

export type SuiteDeLaLoi =
  /** Personne n'est venu, ou l'acte est toléré ici. */
  | { issue: "rien" }
  | { issue: "affaire"; affaire: Affaire };

/** Ce que la loi du lieu fait d'un acte. `tirage` : de 0 à 1, lancé par le serveur. */
export function suiteDeLaLoi(loi: LoiDeLaVille, acte: { kind: DeedKind; gravite: DeedGravity; temoins: number; palier?: PalierDeVie; heure: number; lieuId: string | null }, tirage: number): SuiteDeLaLoi {
  const delit = delitDuHautFait(acte.kind);
  if (delit === null || loi.peines[delit] === "tolerated") return { issue: "rien" };
  if (tirage >= chanceDeLaGarde(loi, { gravite: acte.gravite, temoins: acte.temoins })) return { issue: "rien" };
  return { issue: "affaire", affaire: affaireDe(loi, delit, acte) };
}

function affaireDe(loi: LoiDeLaVille, delit: Delit, p: { gravite: DeedGravity; palier?: PalierDeVie; heure: number; lieuId: string | null }): Affaire {
  const statut = echappe(loi, p.palier) && delit !== "murder" ? "graciee" : "attendue";
  return { delit, peine: peineDuCas(loi.peines[delit], p.gravite), montantCp: Math.round((loi.amendesCp[delit] * (1 + 0.5 * rangDeGravite(p.gravite))) / 100) * 100, statut, depuis: p.heure, lieuId: p.lieuId };
}

/**
 * V4-88 — Le personnage est pris à trafiquer, ou à la porte avec ce qu'il
 * cachait. La garde est déjà prévenue : aucun dé de plus. `null` : la ville
 * ferme les yeux. À la porte (`surPlace`), elle attend sa réponse tout de suite.
 */
export function affaireDeContrebande(loi: LoiDeLaVille, p: { gravite: DeedGravity; palier?: PalierDeVie; heure: number; lieuId: string | null; surPlace: boolean }): Affaire | null {
  if (loi.peines.smuggling === "tolerated") return null;
  const affaire = affaireDe(loi, "smuggling", p);
  return p.surPlace && affaire.statut === "attendue" ? { ...affaire, statut: "posee" } : affaire;
}

/** V4-339 — le personnage est pris là où la loi défend d'être : l'affaire du délit, `null` si la ville ne le punit pas. */
export const affaireDuDelit = (loi: LoiDeLaVille, delit: Delit, p: { gravite: DeedGravity; palier?: PalierDeVie; heure: number; lieuId: string | null }): Affaire | null => (loi.peines[delit] === "tolerated" ? null : affaireDe(loi, delit, p));

/** La garde a-t-elle mis la main sur la contrebande ? Oui quand le personnage paie ou se rend ; pas s'il l'achète ou s'enfuit. */
export function saisitLaContrebande(a: Affaire, reponse: ReponseALaGarde, apres: Affaire | null): boolean {
  return a.delit === "smuggling" && (reponse === "payer" || reponse === "se_rendre" || (reponse === "partir" && a.peine === "banishment")) && apres?.statut !== "posee" && apres?.statut !== "recherchee";
}

/** La nouvelle affaire de la ville : la plus grave des deux ; à peine égale, l'ancienne reste si elle court déjà. */
export function retenirLAffaire(justice: Justice | undefined, cityId: string, nouvelle: Affaire): Justice {
  const ancienne = justice?.[cityId];
  if (ancienne && nouvelle.statut === "graciee") return justice!;
  if (ancienne && ancienne.statut !== "graciee" && ancienne.statut !== "bannie" && rangDePeine(ancienne.peine) >= rangDePeine(nouvelle.peine)) return justice!;
  return { ...justice, [cityId]: nouvelle };
}

export function sansLAffaire(justice: Justice | undefined, cityId: string): Justice | undefined {
  if (!justice?.[cityId]) return justice;
  const { [cityId]: _fini, ...reste } = justice;
  void _fini;
  return Object.keys(reste).length > 0 ? reste : undefined;
}

/** La durée au cachot, en jours : plus long pour un délit plus lourd (l'amende qu'il vaudrait), de deux à trente. */
export const joursDeCachot = (a: Pick<Affaire, "montantCp" | "peine">): number => (a.peine === "death" ? 3 : Math.min(30, Math.max(2, Math.round(a.montantCp / 500))));

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const enPhrase = (d: Delit): string => delitAvecArticle(d);

/** Ce que la garde exige, dit au personnage quand elle se présente. */
export function phraseDeLExigence(a: Affaire): string {
  const pour = `La garde se présente au personnage pour ${enPhrase(a.delit)}`;
  switch (a.peine) {
    case "fine":
      return `${pour} : ${formatCpFr(a.montantCp)} d'amende, à payer sur-le-champ. Elle attend sa réponse.`;
    case "jail":
      return `${pour} : ${pluriel(joursDeCachot(a), "jour")} de cachot. Elle lui demande de se rendre et attend sa réponse.`;
    case "banishment":
      return `${pour} : le personnage est banni et doit avoir quitté la ville avant demain. Elle attend sa réponse.`;
    case "death":
      return `${pour} : ici, cela se punit de mort. Elle lui ordonne de se rendre et attend sa réponse.`;
    case "tolerated":
      return `${pour}, puis hausse les épaules.`;
  }
}

// ——— La réponse du personnage ————————————————————————————————————————————

export type ReponseALaGarde = "payer" | "soudoyer" | "se_rendre" | "partir" | "refuser";

const SOUDOYER = /\b(soudoi\w*|soudoy\w*|graisse\w* la patte|pot[- ]de[- ]vin|(?:glisse|tends?|offre|propose) (?:discr[eè]tement )?(?:une bourse|une pi[eè]ce|(?:quelques|des) pi[eè]ces|de l'(?:argent|or))|j'ach[eè]te (?:le|la|les) gardes?|je l'ach[eè]te)/;
const PAYER = /\b(?:je|on|nous) (?:la |l'|lui |leur )?(?:paie|paye|payons|r[eè]gle|r[eé]glons)\b|\bje (?:donne|verse) (?:l'amende|la somme|l'argent|l'or)\b/;
const SE_RENDRE = /\b(?:je|on|nous) (?:me |se |nous )(?:rends?|rendons|laisse (?:faire|emmener|arr[eê]ter)|laissons)\b|\bje (?:(?:les|la|le) suis|suis (?:la garde|les gardes))\b|\bj'(?:ob[eé]is|accepte)\b|\bje (?:tends?|donne) mes (?:poignets|mains|armes)\b/;
const PARTIR = /\bje (?:quitte (?:la ville|les lieux)|pars|m'en vais)\b/;
const REFUSER = /\b(?:je|on|nous) (?:refuse|refusons|fuis|fuit|m'enfuis|me sauve|cours|d[eé]gaine|r[eé]siste|les bouscule|bouscule|attaque|frappe)\b|\bje ne (?:paie|paye|paierai|me rends?|me rendrai|suis) pas\b|\bj'attaque\b|\bje prends la fuite\b|^jamais\b|^non\b/;

/** Ce que la phrase du personnage répond à la garde ; `null` : il parlemente, le récit raconte, elle attend. */
export function reponseALaGarde(texte: string): ReponseALaGarde | null {
  const t = texte.toLowerCase().replace(/[«»"“”]/g, " ").replace(/’/g, "'").trim();
  if (REFUSER.test(t)) return "refuser";
  if (SOUDOYER.test(t)) return "soudoyer";
  if (PAYER.test(t)) return "payer";
  if (SE_RENDRE.test(t)) return "se_rendre";
  if (PARTIR.test(t)) return "partir";
  return null;
}

/** Un pot-de-vin vaut la moitié de l'amende que le délit vaudrait. */
export const potDeVinCp = (a: Affaire): number => Math.max(100, Math.round(a.montantCp / 200) * 100);

export interface SuiteDeLaReponse {
  /** La nouvelle affaire ; `null` : la justice en a fini. */
  affaire: Affaire | null;
  fait: string;
  /** Ce que la bourse perd, en cuivre. L'appelant l'a vérifié : `bourseCp` suffisait. */
  debitCp: number;
}

/** Ce que la réponse entraîne. `bourseCp` : ce que le personnage peut payer. */
export function repondreALaGarde(loi: LoiDeLaVille, a: Affaire, reponse: ReponseALaGarde, p: { bourseCp: number; heure: number }): SuiteDeLaReponse {
  const recherche = (fait: string): SuiteDeLaReponse => ({ affaire: { ...a, statut: "recherchee", depuis: p.heure }, fait, debitCp: 0 });
  const auCachot = (fait: string, affaire: Affaire = a): SuiteDeLaReponse => ({ affaire: { ...affaire, statut: "purgee", depuis: p.heure, fin: p.heure + joursDeCachot(affaire) * 24 }, fait, debitCp: 0 });

  // Partir, c'est obéir à un bannissement ; à toute autre peine, c'est se dérober.
  switch (reponse === "partir" ? (a.peine === "banishment" ? "se_rendre" : "refuser") : reponse) {
    case "refuser":
      return recherche("Le personnage se dérobe à la garde : la ville le recherche désormais.");
    case "soudoyer": {
      const prix = potDeVinCp(a);
      if (!gardeAchetable(loi)) {
        const pire: Affaire = { ...a, peine: a.peine === "fine" ? "jail" : a.peine, depuis: p.heure };
        return { affaire: pire, fait: `La garde n'est pas à vendre : l'offre aggrave le cas du personnage. ${phraseDeLExigence(pire)}`, debitCp: 0 };
      }
      if (p.bourseCp < prix) return { affaire: a, fait: `La garde veut ${formatCpFr(prix)} pour fermer les yeux, plus que la bourse du personnage ne contient. Elle attend.`, debitCp: 0 };
      return { affaire: null, fait: `La garde empoche ${formatCpFr(prix)} et n'a rien vu : l'affaire est close.`, debitCp: prix };
    }
    case "payer": {
      if (a.peine !== "fine") return { affaire: a, fait: `Ici, ${enPhrase(a.delit)} ne se règle pas avec une amende. La garde attend toujours sa réponse.`, debitCp: 0 };
      if (p.bourseCp < a.montantCp) return auCachot(`La bourse du personnage ne contient pas ${formatCpFr(a.montantCp)} : la garde l'emmène au cachot pour ${pluriel(joursDeCachot(a), "jour")}.`);
      return { affaire: null, fait: `Le personnage paie ${formatCpFr(a.montantCp)} d'amende : la garde s'en va, l'affaire est close.`, debitCp: a.montantCp };
    }
    case "se_rendre":
      if (a.peine === "banishment") return { affaire: { ...a, statut: "bannie", depuis: p.heure }, fait: "Le personnage est banni : il doit avoir quitté la ville avant demain, et n'y sera plus chez lui.", debitCp: 0 };
      if (a.peine === "death") return auCachot(`La garde désarme le personnage et l'enferme : l'exécution est fixée dans ${pluriel(joursDeCachot(a), "jour")}.`);
      if (a.peine === "fine" && p.bourseCp >= a.montantCp) return { affaire: null, fait: `Le personnage paie ${formatCpFr(a.montantCp)} d'amende : la garde s'en va, l'affaire est close.`, debitCp: a.montantCp };
      return auCachot(`La garde emmène le personnage au cachot pour ${pluriel(joursDeCachot(a), "jour")}.`);
  }
}

// ——— Ce que l'affaire devient avec le temps ——————————————————————————————

/** Un exilé a un jour pour partir. */
const HEURES_POUR_PARTIR = 24;
/** La chance, chaque jour passé en ville, qu'une personne recherchée soit reconnue : à moitié du zèle. */
const PART_DU_ZELE = 0.5;

/**
 * L'affaire à ce moment, quand le personnage est dans la ville : la garde
 * attendue se présente, une peine purgée s'éteint, une personne bannie ou
 * recherchée peut être reconnue (une chance par jour, à graine fixe : relire
 * la même journée ne relance pas le dé). `null` : rien n'a changé.
 */
export function avancerLAffaire(a: Affaire, p: { loi: LoiDeLaVille; heure: number; lieuId: string | null; seed: number }): { affaire: Affaire | null; fait: string } | null {
  switch (a.statut) {
    case "attendue": {
      const affaire: Affaire = { ...a, statut: "posee", depuis: p.heure, lieuId: p.lieuId };
      return { affaire, fait: phraseDeLExigence(affaire) };
    }
    case "graciee":
      return { affaire: null, fait: `La garde arrive, reconnaît le rang du personnage à sa mise, et s'en va : ici, ${enPhrase(a.delit)} ne se reproche pas à qui vit ainsi.` };
    case "posee":
      return p.lieuId === a.lieuId ? null : { affaire: { ...a, statut: "recherchee", depuis: p.heure }, fait: "Le personnage est parti sans répondre à la garde : la ville le recherche désormais." };
    case "purgee": {
      if (a.fin === undefined || p.heure < a.fin) return null;
      if (a.peine === "death") return { affaire: { ...a, statut: "recherchee", depuis: p.heure }, fait: "Le jour de l'exécution est venu : on vient chercher le personnage dans sa cellule." };
      return { affaire: null, fait: "La peine du personnage est purgée : on le relâche." };
    }
    case "bannie":
    case "recherchee": {
      const jour = Math.floor(p.heure / 24);
      const depuis = Math.floor(a.depuis / 24);
      if (jour <= depuis || (a.statut === "bannie" && p.heure - a.depuis < HEURES_POUR_PARTIR)) return null;
      const tirage = new SeededRng(deriveSeed(p.seed, "justice", a.delit, jour)).nextInt(1_000) / 1_000;
      if (tirage >= p.loi.zele * PART_DU_ZELE) return null;
      const affaire: Affaire = { ...a, peine: a.statut === "bannie" ? "jail" : a.peine, statut: "posee", depuis: p.heure, lieuId: p.lieuId };
      const pourquoi = a.statut === "bannie" ? "Une patrouille reconnaît le personnage, banni de cette ville." : "Une patrouille reconnaît le personnage, que la ville recherche.";
      return { affaire, fait: `${pourquoi} ${phraseDeLExigence(affaire)}` };
    }
  }
}

/**
 * V4-279 (`specs/societes.md` §3.3) — banni ou recherché ailleurs, dans la
 * ville d'un État qui rend les fugitifs : une chance par jour d'y être
 * reconnu. L'affaire passe alors ici, et se règle devant cette garde-ci.
 * `rend` : pourquoi cet État-ci rend ceux de celui-là, `null` s'il ne le fait pas.
 */
export function fugitifReconnu(justice: Justice | undefined, p: { cityId: string; loi: LoiDeLaVille; heure: number; lieuId: string | null; seed: number; rend: (etat: string) => string | null }): { justice: Justice; fait: string } | null {
  if (!justice || justice[p.cityId]) return null;
  const jour = Math.floor(p.heure / 24);
  for (const [ville, a] of Object.entries(justice)) {
    if ((a.statut !== "bannie" && a.statut !== "recherchee") || a.etat === undefined || jour <= Math.floor(a.depuis / 24)) continue;
    const pourquoi = p.rend(a.etat);
    if (pourquoi === null || new SeededRng(deriveSeed(p.seed, "fugitif", ville, jour)).nextInt(1_000) / 1_000 >= p.loi.zele * PART_DU_ZELE) continue;
    const affaire: Affaire = { ...a, peine: a.statut === "bannie" ? "jail" : a.peine, statut: "posee", depuis: p.heure, lieuId: p.lieuId };
    return { justice: { ...sansLAffaire(justice, ville), [p.cityId]: affaire }, fait: `On reconnaît le personnage, que la justice d'un autre pays cherche, et ici on ne l'abrite pas (${pourquoi}). ${phraseDeLExigence(affaire)}` };
  }
  return null;
}

/** L'affaire à la sortie de la ville : la garde qui attendait n'a plus personne ; au cachot, sortir de la ville, c'est s'évader. */
export function quitterLaVille(a: Affaire, heure: number): Affaire {
  if (a.statut === "attendue" || a.statut === "posee") return a.peine === "banishment" ? { ...a, statut: "bannie", depuis: heure } : { ...a, statut: "recherchee", depuis: heure };
  if (a.statut === "purgee") return a.fin !== undefined && heure >= a.fin && a.peine !== "death" ? a : { ...a, statut: "recherchee", depuis: heure };
  return a;
}

/** L'affaire en cours, pour la narration (réservé au MJ) ; `null` quand il n'y a rien à tenir. */
export function phraseDeLAffaire(a: Affaire | undefined): string | null {
  if (!a) return null;
  switch (a.statut) {
    case "attendue":
    case "graciee":
      return null;
    case "posee":
      return `${phraseDeLExigence(a)} N'invente ni sa réponse, ni la suite.`;
    case "purgee":
      return a.peine === "death" ? `Le personnage est au cachot, condamné à mort pour ${enPhrase(a.delit)}.` : `Le personnage purge sa peine au cachot pour ${enPhrase(a.delit)}.`;
    case "bannie":
      return "Le personnage est banni de cette ville : la garde l'arrêtera si elle le reconnaît.";
    case "recherchee":
      return `La garde de cette ville recherche le personnage pour ${enPhrase(a.delit)}.`;
  }
}

/** Le personnage demande la loi du lieu : « quelles sont les lois ici ? », « qu'est-ce qui est interdit ? ». */
const DEMANDER_LA_LOI = /\b(?:quelles? (?:sont|est) (?:les?|la|vos|votre) lois?|(?:les?|la|vos) lois? (?:d'ici|de la ville|du lieu|locales?|en vigueur)|(?:ce qui|qu'est-ce qui|quoi) est interdit|ce qui est (?:d[eé]fendu|puni)|que risque-t-on|qu'est-ce qu'on risque)\b/;
export const demandeLaLoi = (texte: string): boolean => DEMANDER_LA_LOI.test(texte.toLowerCase().replace(/’/g, "'"));
