import type { Charge, Gouvernement } from "@/src/core/fonctions/gouvernement";
import type { AvisDUnGroupe, DemandeDIci, VilleGouvernee, Voie, Vote } from "@/src/core/fonctions/gouverner";
import { cleDuGroupe, decideSeul, demandesDIci, effetDeLaLoi, FONT_LA_LOI } from "@/src/core/fonctions/gouverner";
import { cranDe, type Fonction, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { direLeGroupeDIci, nomDeLaLoi, REGLAGES } from "@/src/core/fonctions/paroleDePouvoir";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { direLaLoi, NOM_DU_DEGRE } from "@/src/core/worldgen/direLaContestation";
import { DEGRES } from "@/src/core/worldgen/contestation";
import { ECHELLES_DE_LOI, loiDeLaCle, type EchelleDeLoi, type Loi } from "@/src/core/worldgen/lois";
import { formatCpFr } from "./fr";

/** V4-298 (`specs/societes.md` §12.5, §12.7, §12.10) — briguer, décider, rendre des comptes, en mots. Un groupe qui se cache n'est jamais nommé (règle 5). */

export const CHARGE_FR: Readonly<Record<Charge, string>> = {
  council: "Le siège au conseil", judge: "La charge de juge", guard: "Le commandement de la garde", collector: "La perception de l'impôt", fief: "Le fief", state: "Le trône",
};
const BRIGUER: Readonly<Record<Charge, string>> = { council: "un siège au conseil", judge: "la charge de juge", guard: "le commandement de la garde", collector: "la perception de l'impôt", fief: "un fief", state: "le trône" };
const PAR: Readonly<Record<Voie, string>> = {
  election: "l'élection", cooptation: "l'accord des membres en place", lot: "le sort", trial: "l'épreuve", purchase: "l'achat", gods: "un signe des dieux", appointment: "la faveur du pouvoir", grant: "un don du pouvoir, à qui l'on doit beaucoup", blood: "la naissance",
};
const enListe = (mots: readonly string[]) => (mots.length < 2 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`);
const maj = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const surCent = (x: number): number => Math.round(100 * x);
const direLes = (page: SettlementBlockData, cles: readonly string[]): string => enListe(cles.map((c) => direLeGroupeDIci(page, c)));

const TROIS = 3;
/** Qui a pesé contre, au grand jour. */
function contre(v: VilleGouvernee, vote: Vote): string {
  const vus = vote.contre.filter((c) => !v.groupes.find((g) => cleDuGroupe(g) === c)?.secret).slice(0, TROIS);
  return vus.length > 0 ? ` Contre : ${direLes(v.page, vus)}.` : "";
}
const voix = (vote: Vote): string => `${surCent(vote.pour)} voix sur cent, il en fallait ${surCent(vote.il_faut)}`;

export type Chute = "revolt" | "coup" | "recalled" | "term" | "favours" | "quit";
const CHUTE: Readonly<Record<Chute, string>> = {
  revolt: "la révolte a emporté le pouvoir du personnage", coup: "les gens d'armes ont renversé le personnage", recalled: "on ne croit plus le personnage, et on lui a repris sa charge",
  term: "le mandat est fini, et quelqu'un d'autre a été choisi", favours: "les faveurs que le personnage acceptait ont été découvertes, et on lui a retiré sa charge", quit: "le personnage rend sa charge",
};

export const GOUVERNEMENT_FR = {
  simple: "Ici, rien ne dit qui gouverne ni comment : aucune charge ne se brigue.",
  dejaLa: (c: Charge) => `${CHARGE_FR[c]} est déjà au personnage.`,
  trop: "Le personnage tient déjà tout ce qu'une personne peut tenir.",
  sansDroit: "Ici, les charges sont aux gens de la cité : il faut d'abord en être.",
  pasLaCapitale: "Le trône n'est pas dans cette ville : il se brigue dans la capitale.",
  sang: "Ici, on naît au trône : il ne se demande pas. Reste à le prendre, le jour où la ville se soulève.",
  uneFois: "Le personnage a déjà tenté sa chance cette année : on ne l'écoutera pas avant l'an prochain.",
  enCampagne: "Le personnage brigue déjà une charge : la ville votera à la saison prochaine.",
  candidat: (c: Charge, v: Voie) => `Le personnage brigue ${BRIGUER[c]}. Ici, cela se décide par ${PAR[v]}, à la saison prochaine : d'ici là, il fait campagne.`,
  refuse: (c: Charge, v: Voie) => `Le personnage brigue ${BRIGUER[c]}, et n'obtient rien. Ici, cela se décide par ${PAR[v]}.`,
  tropCher: (c: Charge, cp: number) => `${CHARGE_FR[c]} s'achète ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  obtenue: (c: Charge, v: Voie, cp = 0) => `${CHARGE_FR[c]} est au personnage, par ${PAR[v]}${cp > 0 ? `, pour ${formatCpFr(cp)}` : ""}.`,
  fiefTropTot: "Un fief se donne à qui a fait quelque chose de grand, dont toute la ville parle en bien : on n'en est pas là.",
  sansCampagne: "Le personnage ne brigue aucune charge ici.",
  dejaParle: "La ville a déjà entendu le discours du personnage.",
  discours: (reussi: boolean) => (reussi ? "Le personnage parle à la foule, et on l'écoute : son discours lui gagne des voix." : "Le personnage parle à la foule, et on s'en va avant la fin : son discours lui coûte des voix."),
  dejaDonne: "Le personnage a déjà fait couler à boire pour cette campagne.",
  donTropCher: (cp: number) => `Donner à boire à la ville coûte ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  don: (cp: number) => `Pour ${formatCpFr(cp)}, la ville boit à la santé du personnage : cela se saura le jour du vote.`,
  promesseVaine: "Personne ici ne demande cela : la promesse ne gagnerait pas une voix.",
  assezPromis: "Le personnage a déjà promis tout ce qu'une campagne peut porter.",
  promis: (page: SettlementBlockData, qui: string, loi: Loi, posee: boolean) => `Le personnage promet ${posee ? "" : "la fin de "}${direLaLoi(loi)}, que demandent ${direLeGroupeDIci(page, qui)}. Il y est tenu : une promesse trahie se paie.`,
  quiAppuie: "Aucun groupe de ce nom ne compte ici.",
  assezDAppuis: "Le personnage a déjà les appuis qu'une campagne peut réunir.",
  appui: (page: SettlementBlockData, qui: string, reussi: boolean) => (reussi ? `${maj(direLeGroupeDIci(page, qui))} donnent leur appui au personnage.` : `${maj(direLeGroupeDIci(page, qui))} refusent leur appui au personnage, et ne changeront pas d'avis.`),
  dejaRefuse: (page: SettlementBlockData, qui: string) => `${maj(direLeGroupeDIci(page, qui))} ont déjà répondu au personnage.`,
  election: (v: VilleGouvernee, c: Charge, vote: Vote) => (vote.passe ? `Le vote est fait, et ${CHARGE_FR[c].toLowerCase()} est au personnage : ${voix(vote)}.` : `Le vote est fait, et le personnage est battu : ${voix(vote)}.${contre(v, vote)}`),
  reelu: (c: Charge, vote: Vote) => `Le mandat finissait : ${CHARGE_FR[c].toLowerCase()} reste au personnage, ${voix(vote)}.`,
  sansPouvoir: "Le personnage n'a pas ici de charge qui fasse la loi.",
  dejaCetteSaison: "Le personnage a déjà fait passer une loi cette saison : la ville n'en digère pas deux.",
  pasALui: (loi: Loi) => `${maj(direLaLoi(loi))} n'est pas du ressort de sa charge, ou ne changerait rien ici.`,
  pasEnVigueur: (loi: Loi) => `${maj(direLaLoi(loi))} n'est pas en vigueur ici.`,
  votee: (v: VilleGouvernee, loi: Loi, posee: boolean, vote: Vote | null, avis: readonly AvisDUnGroupe[]) => `${posee ? "Prend effet" : "Est levé"} ici : ${direLaLoi(loi)}${vote ? `, votée par ${voix(vote)}` : ", par la seule volonté du personnage"}. ${phraseDesAvis(v, avis)}`,
  rejetee: (v: VilleGouvernee, loi: Loi, vote: Vote) => `Le personnage propose ${direLaLoi(loi)}, et la proposition tombe : ${voix(vote)}.${contre(v, vote)}`,
  rienConteste: "Personne ici ne conteste ce que le personnage a décidé.",
  cede: (loi: string) => `Le personnage cède : ${loi} n'a plus cours, et la colère retombe.`,
  achete: (page: SettlementBlockData, qui: readonly string[], cp: number) => `Pour ${formatCpFr(cp)}, les meneurs se taisent parmi ${direLes(page, qui)}. La loi reste.`,
  meneursTropChers: (cp: number) => `Faire taire les meneurs coûte ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  ecrase: (page: SettlementBlockData, qui: readonly string[], tient: boolean) => (tient ? `La garde écrase la colère parmi ${direLes(page, qui)}. La loi reste, et l'on croit un peu moins au pouvoir du personnage.` : `La garde frappe parmi ${direLes(page, qui)}, trop peu nombreuse pour les faire taire : la colère monte.`),
  regle: (genre: keyof typeof REGLAGES, levier: string, cran: string) => `Le personnage a fixé ${dire(genre, levier).replace(/ (?:de )?(?:ma|mon|mes) .*/, "")} : ${REGLAGES[genre]![levier]!.crans[cran]}.`,
  usurpe: (reussi: boolean) => (reussi ? "Dans la ville soulevée, le personnage prend le trône. Reste à y faire croire." : "Le personnage tente de prendre le trône, et personne ne le suit : le pouvoir appelle cela une sédition."),
  pasDeTrouble: "La ville ne se soulève pas : personne ne suivrait le personnage jusqu'au trône.",
  perdue: (nom: string, c: Chute) => `${nom} : ${CHUTE[c]}.`,
  trahies: (n: number) => (n === 1 ? "Le personnage n'a pas tenu une promesse de sa campagne : on le croit un peu moins." : `Le personnage n'a pas tenu ${n} promesses de sa campagne : on le croit moins.`),
  /** Une ligne par loi contestée : le degré le plus haut, et tous ceux qui la contestent. */
  monte: (page: SettlementBlockData, cs: readonly Colere[]) => {
    const loi = loiDeLaCle(cs[0]!.law);
    return `${NOM_DU_DEGRE[DEGRES[Math.max(...cs.map((c) => c.degree))]!]} : ${direLes(page, cs.slice(0, TROIS).map((c) => c.group))} contestent ${loi ? direLaLoi(loi) : "le personnage"}.`;
  },
} as const;
type Colere = Gouvernement["colere"][number];
const dire = (genre: keyof typeof REGLAGES, levier: string): string => REGLAGES[genre]?.[levier]?.mot ?? levier;

/** Ce que l'histoire en retiendra. */
export const titreDeDecision = (qui: string, loi: Loi, posee: boolean): string => `${qui} ${posee ? "impose" : "lève"} ${direLaLoi(loi)}`.slice(0, 300);

const POURQUOI: Readonly<Record<EchelleDeLoi, string>> = { purse: "leur bourse", safety: "ce qui les protège", rank: "l'honneur qu'on leur fait", liberty: "leur liberté" };
/** Qui y gagne, qui y perd, et en quoi : les trois plus touchés de chaque côté. */
export function phraseDesAvis(v: VilleGouvernee, avis: readonly AvisDUnGroupe[]): string {
  const cote = (signe: 1 | -1) =>
    avis
      .filter((a) => !a.groupe.secret && a.avis * signe > 0)
      .sort((a, b) => Math.abs(b.avis) * b.groupe.part - Math.abs(a.avis) * a.groupe.part)
      .slice(0, TROIS)
      .map((a) => `${direLeGroupeDIci(v.page, a.cle)} (${enListe(ECHELLES_DE_LOI.filter((k) => a.effets[k] !== 0).map((k) => POURQUOI[k]))})`);
  const [gagnent, perdent] = [cote(1), cote(-1)];
  return [gagnent.length > 0 ? `Y gagnent : ${enListe(gagnent)}.` : "", perdent.length > 0 ? `Y perdent : ${enListe(perdent)}.` : ""].filter((x) => x !== "").join(" ") || "Personne ici n'y gagne ni n'y perd.";
}

// ——— La carte ——————————————————————————————————————————————————————————————————————

export interface LigneDeGouvernement {
  /** V4-299 : la fonction dont parle la ligne, si c'en est une ; elle va alors dans « Mes charges ». */
  id?: string;
  ville?: string;
  texte: string;
  gestes: { cle: string; phrase: string }[];
}
const laLoi = (loi: Loi): string => `la loi « ${nomDeLaLoi(loi)} »`;
export const PHRASES_DE_POUVOIR = {
  briguer: (c: Charge) => `Je brigue ${BRIGUER[c]}.`,
  usurper: "Je m'empare du trône.",
  parler: "Je parle à la foule pour ma campagne.",
  offrir: "J'offre à boire à la ville pour ma campagne.",
  promettre: (loi: Loi, posee: boolean) => `Pour ma campagne, je promets ${posee ? "" : "la fin de "}${laLoi(loi)}.`,
  appui: (page: SettlementBlockData, cle: string) => `Pour ma campagne, je demande l'appui ${direLeGroupeDIci(page, cle).replace(/^les /, "des ")}.`,
  prendre: (loi: Loi, seul: boolean) => `Je ${seul ? "décrète" : "propose"} ${laLoi(loi)}.`,
  lever: (loi: Loi) => `Je lève ${laLoi(loi)}.`,
  ceder: (loi: Loi) => `Je cède à la colère contre ${nomDeLaLoi(loi) ? laLoi(loi) : "l'impôt"}.`,
  acheter: (loi: Loi) => `J'achète les meneurs de la colère contre ${nomDeLaLoi(loi) ? laLoi(loi) : "l'impôt"}.`,
  reprimer: (loi: Loi) => `J'écrase la colère contre ${nomDeLaLoi(loi) ? laLoi(loi) : "l'impôt"}, avec la garde.`,
  quitter: "Je quitte ma charge.",
  regler: (genre: keyof typeof REGLAGES, levier: string, cran: string) => `Je fixe ${dire(genre, levier)} : ${REGLAGES[genre]![levier]!.crans[cran]}.`,
};
const P = PHRASES_DE_POUVOIR;

const texteDeDemande = (v: VilleGouvernee, d: DemandeDIci): string => `${maj(direLeGroupeDIci(v.page, cleDuGroupe(d.groupe)))} demandent ${d.demande.sorte === "leve" ? "la fin de " : ""}${direLaLoi(d.demande.loi)}.`;
const visibles = (d: readonly DemandeDIci[]): DemandeDIci[] => d.filter((x) => !x.groupe.secret).slice(0, TROIS);

/** Une campagne en cours : ce qu'il a fait, ce qu'il peut encore faire avant le vote. */
export function lignesDeCampagne(v: VilleGouvernee, g: Gouvernement): LigneDeGouvernement[] {
  const c = g.campagne!;
  const soutiens = g.appuis.length > 0 ? ` Tu as l'appui de : ${direLes(v.page, g.appuis)}.` : "";
  const demandes = visibles(demandesDIci(v, c.charge).filter((d) => !g.promesses.some((p) => p.demande === d.cle)));
  const appuis = v.groupes
    .filter((x) => !x.secret && !g.appuis.includes(cleDuGroupe(x)) && !c.refuse?.includes(cleDuGroupe(x)))
    .sort((a, b) => b.part * b.rang - a.part * a.rang)
    .slice(0, TROIS);
  return [
    { texte: `Tu brigues ${BRIGUER[c.charge]}. La ville vote à la saison prochaine.${soutiens}`, gestes: [...(c.parole === undefined ? [{ cle: "parler", phrase: P.parler }] : []), ...(c.don ? [] : [{ cle: "offrir", phrase: P.offrir }])] },
    ...(g.promesses.length < TROIS ? demandes.map((d) => ({ texte: texteDeDemande(v, d), gestes: [{ cle: "promettre", phrase: P.promettre(d.demande.loi, d.demande.sorte === "pose") }] })) : []),
    ...(g.appuis.length < TROIS ? appuis.map((x) => ({ texte: `${maj(direLeGroupeDIci(v.page, cleDuGroupe(x)))} ne se sont pas prononcés.`, gestes: [{ cle: "appui", phrase: P.appui(v.page, cleDuGroupe(x)) }] })) : []),
  ];
}

/** Les réglages d'une fonction, une ligne chacun : où il en est, et les autres crans. */
export const texteDuReglage = (f: Fonction, levier: string, cran: string): string => `${maj(dire(f.genre, levier).replace(/ (?:de )?(?:ma|mon|mes) .*/, ""))} : ${REGLAGES[f.genre]?.[levier]?.crans[cran] ?? cran}`;
export function lignesDesReglages(f: Fonction): LigneDeGouvernement[] {
  return Object.entries(REGLAGES[f.genre] ?? {}).map(([levier, { crans }]): LigneDeGouvernement => {
    const la = cranDe(f, levier);
    return { texte: `${texteDuReglage(f, levier, la)}.`, gestes: Object.keys(crans).filter((c) => c !== la).map((c) => ({ cle: `${levier}_${c}`, phrase: P.regler(f.genre, levier, c) })) };
  });
}

/** Une charge tenue ici : comment on y décide, ses réglages, ses lois, ce qu'on lui demande, ce qu'on lui conteste. */
export function lignesDeLaCharge(v: VilleGouvernee, g: Gouvernement, t: FonctionTenue, charge: Charge, annonce: (loi: Loi, posee: boolean) => Vote | null): LigneDeGouvernement[] {
  const f = t.fonction;
  const seul = decideSeul(charge, v.regime);
  const reglages = lignesDesReglages(f);
  const tete: LigneDeGouvernement = { texte: `${f.nom}, depuis l'an ${Math.floor(t.depuis / 4)}.${FONT_LA_LOI.has(charge) ? (seul ? " Tu y fais la loi sans demander." : " Tu y proposes des lois, qui se votent.") : ""}`, gestes: [{ cle: "quitter", phrase: P.quitter }] };
  if (!FONT_LA_LOI.has(charge)) return [tete, ...reglages];
  const siennes = g.decrets.filter((d) => d.posee).flatMap((d): LigneDeGouvernement[] => {
    const loi = loiDeLaCle(d.loi);
    return loi ? [{ texte: `En vigueur depuis l'an ${d.annee}, de ta main : ${direLaLoi(loi)}. ${phraseDesAvis(v, effetDeLaLoi(v, loi, true))}`, gestes: [{ cle: "lever", phrase: P.lever(loi) }] }] : [];
  });
  const demandes = visibles(demandesDIci(v, charge)).map((d): LigneDeGouvernement => {
    const { loi, sorte } = d.demande;
    const posee = sorte === "pose";
    const vote = annonce(loi, posee);
    const compte = vote ? ` Au vote, aujourd'hui : ${surCent(vote.pour)} voix sur cent, il en faut ${surCent(vote.il_faut)}.` : "";
    return { texte: `${texteDeDemande(v, d)} ${phraseDesAvis(v, effetDeLaLoi(v, loi, posee))}${compte}`, gestes: [posee ? { cle: "prendre", phrase: P.prendre(loi, seul) } : { cle: "lever", phrase: P.lever(loi) }] };
  });
  return [tete, ...lignesDeLaColere(v, g), ...reglages, ...siennes, ...demandes];
}
export function lignesDeLaColere(v: VilleGouvernee, g: Gouvernement): LigneDeGouvernement[] {
  return parLoi(coleresVues(v, g)).slice(0, TROIS).flatMap((cs): LigneDeGouvernement[] => {
    const loi = loiDeLaCle(cs[0]!.law);
    return loi ? [{ texte: GOUVERNEMENT_FR.monte(v.page, cs), gestes: [{ cle: "ceder", phrase: P.ceder(loi) }, { cle: "acheter", phrase: P.acheter(loi) }, { cle: "reprimer", phrase: P.reprimer(loi) }] }] : [];
  });
}
/** Les colères d'une même loi vont ensemble : on y répond d'un seul geste. */
export const parLoi = (colere: readonly Colere[]): Colere[][] => [...new Set(colere.map((c) => c.law))].map((law) => colere.filter((c) => c.law === law));
/** Ce qu'on conteste de lui au grand jour, la plus haute colère d'abord ; un groupe qui se cache n'y est pas. */
export const coleresVues = (v: VilleGouvernee, g: Gouvernement): Colere[] => g.colere.filter((c) => c.degree >= 0 && !v.groupes.some((x) => x.secret && cleDuGroupe(x) === c.group));
/** Ce qui se brigue ici, et par quelle voie. */
export function ligneDesCharges(voies: readonly { charge: Charge; voie: Voie }[], soulevee: boolean): LigneDeGouvernement {
  const ouvertes = voies.filter((x) => x.voie !== "blood");
  const voie = ouvertes.find((x) => x.charge === "council")?.voie ?? ouvertes[0]?.voie;
  const trone = voies.find((x) => x.charge === "state");
  return {
    texte: `Une charge s'obtient ici par ${voie ? PAR[voie] : "la naissance"}. Un fief se donne à qui l'on doit beaucoup.${trone?.voie === "blood" ? " On naît au trône." : ""}${trone && soulevee ? " La ville se soulève : le trône est à prendre." : ""}`,
    gestes: [...ouvertes.map((x) => ({ cle: `briguer_${x.charge}`, phrase: P.briguer(x.charge) })), ...(trone && soulevee ? [{ cle: "usurper", phrase: P.usurper }] : [])],
  };
}
