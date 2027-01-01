import { gageDuJour, type VilleDesServices } from "../economie/services";
import { secoursDe, type PersonneDevantLeSecours, type PorteDuSecours, type RegimeDeTravail, type Secteur } from "../worldgen/travail";
import type { TravailDeLaPage } from "../worldgen/travailEnVille";
import type { Emploi, GenreDEmploi, Metier } from "./metierEtat";
import { SERVICES_SRD } from "./servicesSrd";

/**
 * V4-334 (`specs/societes.md` §5.11) — gagner sa vie là où l'on est : ce que le
 * lien de chaque secteur permet à une personne, ce que cela paie, comment une
 * guilde ou une commune la reçoit, et ce qu'on lui donne quand elle n'a plus
 * rien. Les mêmes règles pour le personnage et pour un PNJ.
 *
 * Le prix d'une journée est celui de la ville (`gageDuJour`, V4-349) ; les
 * autres nombres sont des choix maison. L'état va dans la scène : « Annuler ce
 * tour » le défait. Module PUR.
 */

/** Un ouvrage à la pièce demande tant de journées, et se paie quand il est rendu. */
export const JOURS_D_UN_OUVRAGE = 5;
/** Le droit d'entrée : autant de journées d'une personne de métier. */
export const JOURS_DU_DROIT_D_ENTREE = 10;
export const DD_DE_L_OUVRAGE = 15;
/** On ne remontre pas un ouvrage avant une lune. */
export const JOURS_AVANT_DE_REMONTRER = 30;
export const NUITS_AVANT_L_ACCUEIL = 30;
/** Autant de journées sans paraître, et la place est prise. */
export const ABSENCES_AVANT_RENVOI = 5;
export const JOURS_ENTRE_DEUX_SECOURS = 7;
/** Chaque journée travaillée sans droit : ce qu'il en faut, fois le zèle de la garde, pour être vu. */
const RISQUE_PAR_JOUR = 0.1;

/** Ce que la personne sait faire, et ce qu'elle est ici. */
export interface QuiTravaille {
  /** Les secteurs dont elle connaît le métier. */
  metiers: ReadonlySet<Secteur>;
  /** Elle sait se faire obéir : on lui confie la garde des autres. */
  commande: boolean;
  /** Reçue par la guilde du secteur, ou munie du permis. */
  recu: ReadonlySet<Secteur>;
  /** Elle est de la commune. */
  desNotres: boolean;
}

const EST = (motif: RegExp) => (outils: readonly string[]) => outils.some((o) => motif.test(o));
const OUTIL_D_ATELIER = EST(/^(?!thieves|navigators|gaming)[a-z-]+-(?:tools|supplies|utensils)$|^herbalism-kit$/);
const OUTIL_DE_MINE = EST(/^(?:masons|smiths|jewelers|tinkers)-tools$/);
const OUTIL_DU_BOIS = EST(/^(?:woodcarvers|carpenters)-tools$/);
const OUTIL_DE_ROUTE = EST(/^(?:navigators|cartographers)-(?:tools|supplies)$|^vehicles/);

/** Les secteurs dont sa fiche dit qu'elle connaît le métier : ses outils maîtrisés, et la compétence qui y sert (choix maison). */
export function metiersDeLaFiche(f: { outils: readonly string[]; competences: ReadonlySet<string> }): Set<Secteur> {
  const sait: Record<Secteur, boolean> = {
    land: f.competences.has("animal_handling") || f.competences.has("nature"),
    wilds: f.competences.has("survival") || OUTIL_DU_BOIS(f.outils),
    mines: OUTIL_DE_MINE(f.outils),
    workshops: OUTIL_D_ATELIER(f.outils),
    trade: f.competences.has("persuasion") || OUTIL_DE_ROUTE(f.outils),
  };
  return new Set((Object.keys(sait) as Secteur[]).filter((s) => sait[s]));
}

/** V5-50 : sans classe, ce qu'elle vaut dans ce métier : sa meilleure pratique parmi les outils et les compétences qui y servent. */
export function niveauAuMetier(secteur: Secteur, f: { niveauxDOutil: Readonly<Record<string, number>>; skills: Readonly<Record<string, { mod: number }>> }): number {
  const sert = (x: { outils?: string[]; competences?: string[] }) => metiersDeLaFiche({ outils: x.outils ?? [], competences: new Set(x.competences) }).has(secteur);
  return Math.max(
    0,
    ...Object.entries(f.niveauxDOutil).flatMap(([cle, n]) => (sert({ outils: [cle] }) ? [n] : [])),
    ...Object.entries(f.skills).flatMap(([cle, s]) => (sert({ competences: [cle] }) ? [s.mod] : [])),
  );
}

/** Ce qu'un secteur lui offre ; `ferme` : pourquoi il ne lui offre rien. */
export interface Offre {
  secteur: Secteur;
  regime: RegimeDeTravail;
  genres: { genre: GenreDEmploi; gageCp: number; qualifie: boolean }[];
  /** On peut demander à être reçu·e : par une guilde (un ouvrage et un droit), contre un permis (le droit seul), ou par la commune. */
  entree: { par: "guild" | "permit"; droitCp: number } | { par: "commons" } | null;
  ferme: "tenancy" | "family" | "reserved" | "bonded" | "skill" | "commons" | null;
}

/** Ce que la commune donne à qui lui doit ses journées : de quoi vivre pauvrement (choix maison). */
const partDeLaCommune = SERVICES_SRD.trainDeVieCp.pauvre;

export function offreDuSecteur(secteur: Secteur, regime: RegimeDeTravail, qui: QuiTravaille, services: VilleDesServices | null): Offre {
  const sait = qui.metiers.has(secteur);
  const gage = (qualifie: boolean) => gageDuJour(services, qualifie);
  const offre = (genres: Offre["genres"], plus: Partial<Offre> = {}): Offre => ({ secteur, regime, genres, entree: null, ferme: null, ...plus });
  const aSonCompte = { genre: "own" as const, gageCp: gage(true), qualifie: true };
  // Un métier réservé ne prend personne du dehors, quel que soit le lien.
  if (regime.entry === "reserved") return offre([], { ferme: "reserved" });
  const recu = regime.entry === "open" || qui.recu.has(secteur);
  const entree = recu ? null : { par: regime.owner === "guild" ? ("guild" as const) : ("permit" as const), droitCp: JOURS_DU_DROIT_D_ENTREE * gage(true) };
  switch (regime.bond) {
    case "wage":
      return offre([{ genre: "hired", gageCp: gage(sait), qualifie: sait }], { entree });
    case "own_account":
    case "household":
      if (!sait) return offre([], { ferme: regime.bond === "household" ? "family" : "skill" });
      return offre([recu ? aSonCompte : { ...aSonCompte, genre: "unlicensed" }], { entree });
    case "apprenticeship":
      // Chez un maître, on est payé comme une main de plus : le métier ne vaut son prix qu'une fois reçu·e.
      return offre([...(recu ? [aSonCompte] : []), { genre: "hired", gageCp: gage(false), qualifie: false }, ...(!recu && sait ? [{ ...aSonCompte, genre: "unlicensed" as const }] : [])], { entree: sait ? entree : null });
    case "putting_out":
      return offre([{ genre: "piece", gageCp: gage(sait), qualifie: sait }]);
    case "tenancy":
      return offre([], { ferme: "tenancy" });
    case "service_due":
    case "cooperative":
      return qui.desNotres ? offre([{ genre: "commons", gageCp: partDeLaCommune, qualifie: false }]) : offre([], { ferme: "commons", entree: { par: "commons" } });
    case "bonded":
      return qui.commande ? offre([{ genre: "hired", gageCp: gage(true), qualifie: true }]) : offre([], { ferme: "bonded" });
  }
}

/** Les offres de la ville, le secteur le plus lourd d'abord. */
export const offresDeTravail = (t: Pick<TravailDeLaPage, "regimes">, qui: QuiTravaille, services: VilleDesServices | null): Offre[] => t.regimes.map((r) => offreDuSecteur(r.secteur, r.regime, qui, services));

// ——— L'emploi, jour après jour ———————————————————————————————————————————————

export const nouveauMetier = (jour: number): Metier => ({ jour, recu: [], communes: [] });
const sansEmploi = ({ emploi: _emploi, ...reste }: Metier): Metier => (void _emploi, reste);

/** Prend cet emploi, à la place du précédent. */
export const prendre = (m: Metier, o: Offre, genre: GenreDEmploi, cityId: string): Metier | null => {
  const g = o.genres.find((x) => x.genre === genre);
  return g ? { ...m, emploi: { genre, cityId, secteur: o.secteur, gageCp: g.gageCp, faits: 0, absent: 0, ...(genre === "piece" ? { jours: JOURS_D_UN_OUVRAGE } : {}) } } : null;
};
export const quitterLEmploi = (m: Metier): { metier: Metier; emploi: Emploi } | null => (m.emploi ? { metier: sansEmploi(m), emploi: m.emploi } : null);

export type SuiteDuMetier = { quoi: "paye"; emploi: Emploi; jours: number; cp: number } | { quoi: "rendu"; emploi: Emploi; cp: number } | { quoi: "renvoye"; emploi: Emploi } | { quoi: "vu"; emploi: Emploi };

/**
 * Les jours passés depuis le dernier compte. Une journée compte quand minuit
 * trouve la personne dans la ville de son emploi, sans autre service qui la
 * prenne (`pris`). `zele` et `tirage` : la garde, pour qui travaille sans droit.
 */
export function passerLesJournees(m: Metier, p: { jour: number; cityId: string | null; pris: boolean; zele: number; tirage: number }): { metier: Metier; recuCp: number; suites: SuiteDuMetier[] } {
  const n = p.jour - m.jour;
  if (n <= 0) return { metier: m, recuCp: 0, suites: [] };
  let metier: Metier = { ...m, jour: p.jour };
  if (p.cityId !== null) metier.sejour = { cityId: p.cityId, nuits: n + (m.sejour?.cityId === p.cityId ? m.sejour.nuits : 0) };
  const e = m.emploi;
  if (!e || (p.pris && p.cityId === e.cityId)) return { metier, recuCp: 0, suites: [] };
  if (p.cityId !== e.cityId) {
    const absent = e.absent + n;
    return absent >= ABSENCES_AVANT_RENVOI ? { metier: sansEmploi(metier), recuCp: 0, suites: [{ quoi: "renvoye", emploi: e }] } : { metier: { ...metier, emploi: { ...e, absent } }, recuCp: 0, suites: [] };
  }
  const suite: Emploi = { ...e, faits: e.faits + n, absent: 0 };
  if (e.genre === "piece") {
    if (suite.faits < (e.jours ?? JOURS_D_UN_OUVRAGE)) return { metier: { ...metier, emploi: suite }, recuCp: 0, suites: [] };
    const cp = e.gageCp * (e.jours ?? JOURS_D_UN_OUVRAGE);
    return { metier: sansEmploi(metier), recuCp: cp, suites: [{ quoi: "rendu", emploi: suite, cp }] };
  }
  const cp = n * e.gageCp;
  // Vu à l'ouvrage sans en avoir le droit : la chance de chaque jour, sur tous ceux qui viennent de passer.
  if (e.genre === "unlicensed" && p.tirage < 1 - (1 - RISQUE_PAR_JOUR * p.zele) ** n) metier = sansEmploi(metier);
  else metier = { ...metier, emploi: suite };
  return { metier, recuCp: cp, suites: [{ quoi: "paye", emploi: suite, jours: n, cp }, ...(metier.emploi ? [] : [{ quoi: "vu" as const, emploi: suite }])] };
}

// ——— Être reçu·e ——————————————————————————————————————————————————————————————

export type IssueDeLEntree = "recu" | "ouvrage_refuse" | "trop_tot" | "bourse" | "nuits";

/** Montrer un ouvrage et payer le droit ; un permis ne demande que le droit ; une commune, que l'on ait vécu là. Le droit ne se paie que si l'on est reçu·e. */
export function demanderLEntree(m: Metier, o: Offre, p: { cityId: string; jour: number; bourseCp: number; total: number }): { metier: Metier; issue: IssueDeLEntree; payeCp: number } | null {
  if (!o.entree) return null;
  const non = (issue: IssueDeLEntree, metier = m) => ({ metier, issue, payeCp: 0 });
  if (o.entree.par === "commons") return m.sejour?.cityId === p.cityId && m.sejour.nuits >= NUITS_AVANT_L_ACCUEIL ? { metier: { ...m, communes: [...m.communes.filter((c) => c !== p.cityId), p.cityId].slice(-20) }, issue: "recu", payeCp: 0 } : non("nuits");
  if (p.bourseCp < o.entree.droitCp) return non("bourse");
  if (o.entree.par === "guild") {
    if (m.essai !== undefined && p.jour - m.essai < JOURS_AVANT_DE_REMONTRER) return non("trop_tot");
    if (p.total < DD_DE_L_OUVRAGE) return non("ouvrage_refuse", { ...m, essai: p.jour });
  }
  // Qui est reçu·e n'exerce plus en cachette.
  const emploi = m.emploi?.genre === "unlicensed" && m.emploi.cityId === p.cityId && m.emploi.secteur === o.secteur ? { emploi: { ...m.emploi, genre: "own" as const } } : {};
  return { metier: { ...m, ...emploi, recu: [...m.recu, { cityId: p.cityId, secteur: o.secteur }].slice(-40) }, issue: "recu", payeCp: o.entree.droitCp };
}

// ——— Le secours (§5.5) —————————————————————————————————————————————————————————

/** Ce que chaque porte donne par jour (choix maison) : le train de vie des règles qu'elle fait tenir. */
const PAR_JOUR_CP: Readonly<Record<PorteDuSecours, number>> = {
  common_share: SERVICES_SRD.trainDeVieCp.pauvre,
  dole: SERVICES_SRD.trainDeVieCp.pauvre,
  guild_chest: SERVICES_SRD.trainDeVieCp.modeste,
  temple_share: SERVICES_SRD.trainDeVieCp.miserable,
  kin: SERVICES_SRD.trainDeVieCp.pauvre,
  alms: Math.round(SERVICES_SRD.trainDeVieCp.miserable / 2),
};
/** Au-dessous d'une semaine de vie modeste, sans emploi, on n'a plus de revenu ni de quoi attendre. */
export const DEMUNI_CP = 7 * SERVICES_SRD.trainDeVieCp.modeste;

export type Secours = { porte: PorteDuSecours; cp: number } | "pas_dans_le_besoin" | "deja" | null;

/** Une semaine de secours, par la première porte qui s'ouvre pour elle ; `null` : aucune. */
export function demanderSecours(m: Metier, p: { jour: number; bourseCp: number; personne: PersonneDevantLeSecours; travail: TravailDeLaPage }): Secours {
  if (m.emploi || p.bourseCp >= DEMUNI_CP) return "pas_dans_le_besoin";
  if (m.secours !== undefined && p.jour - m.secours < JOURS_ENTRE_DEUX_SECOURS) return "deja";
  const porte = secoursDe(p.personne, p.travail.ville);
  return porte && { porte, cp: JOURS_ENTRE_DEUX_SECOURS * PAR_JOUR_CP[porte] };
}

// ——— Ce que dit la personne qui joue ——————————————————————————————————————————

export type ParoleDeMetier = "demande" | "prendre" | "entrer" | "quitter" | "secours";
const simple = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’`]/g, "'");

const DEMANDE = /\b(?:(?:cherch\w*|trouver|y a-t-il|avez-vous|auriez-vous) (?:du |un |de l')?(?:travail|emploi|ouvrage|boulot)|quel (?:travail|metier)|qui (?:embauche|recrute)|comment (?:travaille-t-on|on travaille|gagne-t-on sa vie|gagner ma vie))\b/;
const SECOURS = /\b(?:demand\w* (?:un |du |le |l')?(?:secours|aumone|charite|ma part de grain)|je mendie|mendier|la caisse de la guilde|la soupe du temple|je n'ai plus rien (?:a manger|pour vivre))\b/;
const QUITTE = /\b(?:quitt\w*|laiss\w*|arret\w*|rends?) (?:mon|cet?|le) (?:emploi|travail|place|metier|tablier)\b/;
const ENTRE = /\b(?:(?:entrer|etre recue?|m'accepte|me recoive|me recevoir|rejoindre|admise?)\b.{0,30}\b(?:guilde|metier|commune|assemblee)|(?:montre|presente|soumets)\w* (?:mon|un|une) (?:ouvrage|chef-d'oeuvre|piece)|achet\w* (?:un |le )?permis|demand\w* (?:un |le )?permis|(?:la commune|l'assemblee) (?:de )?m'accueill\w*)\b/;
const PREND = /\b(?:je m'embauche\w*|me faire embaucher|m'embaucher|je prends? (?:cet?|le|un) (?:emploi|travail|place|ouvrage)|je prends? de l'ouvrage|je travaille (?:a gages|a mon compte|sans permis|sous le manteau|chez un maitre|aux champs|a la mine|a l'atelier|au negoce|pour la commune|comme \w+)|exerce\w* mon metier|je donne mes journees a la commune)\b/;

/** Ce que la phrase dit de son travail ; `null` : rien. */
export function paroleDeMetier(texte: string): ParoleDeMetier | null {
  const t = simple(texte);
  if (SECOURS.test(t)) return "secours";
  if (QUITTE.test(t)) return "quitter";
  if (ENTRE.test(t)) return "entrer";
  if (PREND.test(t)) return "prendre";
  return DEMANDE.test(t) ? "demande" : null;
}

const NOMS: readonly (readonly [Secteur, RegExp])[] = [
  ["land", /\b(?:champs?|terres?|ferme|moisson|betail|troupeau\w*)\b/],
  ["wilds", /\b(?:bois|foret|peche|pecheu\w*|bucheron\w*|port|pature)\b/],
  ["mines", /\b(?:mines?|carrieres?|salines?|sel)\b/],
  ["workshops", /\ba la piece\b/],
  ["trade", /\b(?:negoce|marchand\w*|entrepot|caravanes?|commerce|comptoir)\b/],
  ["workshops", /\b(?:ateliers?|forge|forgeron\w*|artisan\w*|ouvrage|maitre)\b/],
];
/** Le secteur que la phrase nomme ; `null` : aucun, on prend ce qui s'offre. */
export const secteurNomme = (texte: string): Secteur | null => NOMS.find(([, r]) => r.test(simple(texte)))?.[0] ?? null;

/** La façon d'y travailler que la phrase nomme ; `null` : la première qui s'offre, jamais sans droit sans l'avoir dit. */
export function genreNomme(texte: string): GenreDEmploi | null {
  const t = simple(texte);
  if (/\b(?:sans permis|sans droit|sous le manteau|en cachette)\b/.test(t)) return "unlicensed";
  if (/\ba la piece\b/.test(t)) return "piece";
  if (/\b(?:pour|a) la commune\b/.test(t)) return "commons";
  if (/\b(?:a mon compte|mon metier)\b/.test(t)) return "own";
  if (/\b(?:a gages|chez un maitre|m'embauch\w*|me faire embaucher)\b/.test(t)) return "hired";
  return null;
}

/** L'offre et le genre que la phrase vise ; `null` : rien ici ne lui répond. */
export function choisirLOffre(offres: readonly Offre[], texte: string): { offre: Offre; genre: GenreDEmploi } | null {
  const [secteur, genre] = [secteurNomme(texte), genreNomme(texte)];
  const visees = offres.filter((o) => secteur === null || o.secteur === secteur);
  for (const offre of visees) {
    const g = offre.genres.find((x) => (genre === null ? x.genre !== "unlicensed" : x.genre === genre)) ?? (genre === "hired" || genre === null ? offre.genres.find((x) => x.genre !== "unlicensed") : undefined);
    if (g) return { offre, genre: g.genre };
  }
  return null;
}
