import type { TextBlockData } from "../../schemas/blocks/text";
import type { InfoboxBlockData } from "../../schemas/blocks/infobox";
import type { InventoryBlockData } from "../../schemas/blocks/inventory";
import type { RoomsBlockData } from "../../schemas/blocks/rooms";
import type { TrapsBlockData } from "../../schemas/blocks/traps";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { SeededRng } from "../../dice/rng";
import { palierDuPiege, piegeDeLInstance } from "../../rules/pieges";
import { fichesDesTypes, type FicheDeMonstre, type TypeDeMenace } from "../../threats/creatures";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import { artefactDuResume, type Artefact } from "./artefacts";
import { DE_LA_PUISSANCE, puissanceAuFond, puissanceDuLieu } from "./grandDonjon";
import { legendeDuResume } from "./legendes";
import { deNom, lieuDuResume, type GenreDeLieu, type LieuDAventure } from "./lieuxAventure";
import { langueDuLieu, livreDuLieu, nomDuLivre } from "./livresAnciens";
import { dansSaLangue } from "../../../i18n/languesFr";
import { estUneLangueDesRegles } from "../../rules/languesDesRegles";
import type { LangueEcrite, Livre } from "../../rules/etudesEtat";
import type { LigneHistoire } from "./histoire";

/**
 * V4-43 — Ce qu'est un lieu d'aventure, déduit de son histoire à graine fixe
 * (spec `histoire-du-monde.md` §19) : qui l'a bâti, pourquoi il est vide, ce
 * qui y est resté, ce qui s'y est installé, ses pièces, et ce qu'on en dit.
 * Le résumé n'en garde rien : le même lieu, retiré, rend le même contenu.
 *
 * Aucun chiffre de règle ici (règle 8) : un trésor est une fiche du ruleset,
 * qui porte son prix ; un piège, une fiche du SRD à la tranche du niveau ;
 * les créatures, des fiches du ruleset choisies au budget de rencontre.
 *
 * Module PUR : le serveur (`lieuxAventure.ts`) écrit les pages.
 */

/** Ce qui s'est installé dans le lieu depuis qu'il est vide. */
export const OCCUPANTS = ["personne", "morts", "monstres", "vases", "gardiens", "brigands", "adeptes"] as const;
export type Occupant = (typeof OCCUPANTS)[number];

export interface Piece {
  name: string;
  description: string;
  /** Le gabarit du plan (`SPACE_TEMPLATES`). */
  kind: string;
  features?: string[];
}

interface Gabarit {
  /** Ce que c'était, pour l'infobox. */
  genre: string;
  /** Pourquoi il est vide, quand la frise n'a que son titre à dire. */
  vide: string;
  /** Ce qu'on voit en arrivant. */
  vue: string;
  /** La première pièce est toujours là, les autres se tirent. */
  pieces: readonly Piece[];
  /** Des clés de fiches d'équipement du SRD : ce que ce lieu a pu garder. */
  restes: readonly string[];
  occupants: readonly Occupant[];
  /** Des clés de pièges du SRD (`pieges-2024.json`) ; vide : ce lieu n'est pas piégé. */
  pieges: readonly string[];
}

const GABARITS: Readonly<Record<GenreDeLieu, Gabarit>> = {
  ville_morte: {
    genre: "Ville morte",
    vide: "Ses derniers habitants sont partis.",
    vue: "Des murs sans toits, des rues où l'herbe a pris la place des pas. Rien ne fume, rien n'aboie.",
    pieces: [
      { name: "La place envahie", kind: "cour-ruinee", description: "Les pavés se soulèvent autour d'un puits à sec.", features: ["le puits à sec"] },
      { name: "La salle du conseil", kind: "salle-ruinee", description: "Les bancs sont encore rangés, sous une charpente ouverte au ciel." },
      { name: "La cave aux jarres", kind: "salle-ruinee", description: "Des jarres brisées, une odeur de terre froide." },
      { name: "La chapelle sans toit", kind: "salle-ruinee", description: "L'autel tient encore debout, verdi par la pluie.", features: ["l'autel"] },
      { name: "La forge éteinte", kind: "salle-ruinee", description: "Le foyer est froid, l'enclume a été emportée." },
    ],
    restes: ["lamp", "book", "mirror", "smiths-tools", "clothes-fine", "lock", "bell"],
    occupants: ["personne", "morts", "monstres", "brigands"],
    pieges: ["collapsing-roof", "hidden-pit"],
  },
  tombeau: {
    genre: "Tombeau d'une lignée éteinte",
    vide: "Plus personne ne règne pour l'entretenir.",
    vue: "Une porte basse dans la pierre, des noms gravés que le temps mange, et une marche qui descend.",
    pieces: [
      { name: "La crypte", kind: "crypte", description: "Des gisants alignés, le visage usé.", features: ["un gisant"] },
      { name: "Le caveau scellé", kind: "crypte", description: "La dalle porte un nom et une date.", features: ["une dalle scellée"] },
      { name: "La chapelle funéraire", kind: "salle-ruinee", description: "Des bancs de pierre, des coupes noircies par l'encens." },
      { name: "La crypte basse", kind: "crypte", description: "Le plafond oblige à se courber ; l'air ne bouge pas." },
    ],
    restes: ["reliquary", "amulet", "longsword", "shield", "clothes-fine", "perfume", "orb"],
    occupants: ["morts", "morts", "gardiens", "personne"],
    pieges: ["falling-net", "poisoned-darts", "fire-casting-statue", "glyph-of-warding", "rolling-stone"],
  },
  forteresse: {
    genre: "Forteresse tombée",
    vide: "Prise, puis laissée.",
    vue: "Un pan de rempart noirci, une porte qui ne ferme plus, des merlons tombés dans le fossé.",
    pieces: [
      { name: "La cour d'armes", kind: "cour-ruinee", description: "Des ronces poussent entre les dalles.", features: ["un rempart effondré"] },
      { name: "La salle des gardes", kind: "salle-ruinee", description: "Une longue table, des crochets vides au mur." },
      { name: "La cave voûtée", kind: "salle-ruinee", description: "Des tonneaux éventrés, une grille rouillée.", features: ["une grille rouillée"] },
      { name: "La chambre du haut", kind: "salle-ruinee", description: "Une fenêtre étroite surveille encore la route." },
      { name: "L'écurie basse", kind: "salle-ruinee", description: "Le foin est devenu de la poussière." },
    ],
    restes: ["chain-mail", "longsword", "heavy-crossbow", "shield", "spear", "manacles", "map", "lantern-hooded"],
    occupants: ["brigands", "brigands", "morts", "monstres"],
    pieges: ["hidden-pit", "spiked-pit", "falling-net", "poisoned-darts"],
  },
  lazaret: {
    genre: "Lazaret d'une épidémie",
    vide: "On y enfermait les malades ; la maladie passée, personne n'a voulu y revenir.",
    vue: "Un bâtiment long, aux fenêtres murées, avec de la chaux sur le seuil.",
    pieces: [
      { name: "Le dortoir des malades", kind: "salle-ruinee", description: "Des paillasses en rangs, trop proches les unes des autres." },
      { name: "La réserve d'apothicaire", kind: "salle-ruinee", description: "Des pots étiquetés, la plupart vides.", features: ["des pots étiquetés"] },
      { name: "La fosse commune", kind: "cour-ruinee", description: "Une terre plus basse que le reste, blanchie de chaux.", features: ["la fosse"] },
      { name: "La chapelle", kind: "salle-ruinee", description: "Des noms écrits au charbon couvrent les murs, jusqu'à hauteur de bras." },
    ],
    restes: ["healers-kit", "herbalism-kit", "potion-of-healing", "antitoxin", "holy-water", "book"],
    occupants: ["morts", "vases", "personne", "adeptes"],
    pieges: ["collapsing-roof"],
  },
  mine: {
    genre: "Mine abandonnée",
    vide: "La crise venue, plus personne n'a payé pour l'extraire.",
    vue: "Une gueule étayée de bois noir, des rails tordus, un tas de déblais où rien ne pousse.",
    pieces: [
      { name: "La galerie d'entrée", kind: "galerie", description: "Les étais ploient, l'eau goutte.", features: ["un étai fendu"] },
      { name: "La galerie noyée", kind: "galerie", description: "Une eau noire couvre le sol.", features: ["l'eau noire"] },
      { name: "La forge de la mine", kind: "salle-ruinee", description: "On y réparait les pics." },
      { name: "La réserve d'outils", kind: "salle-ruinee", description: "Des manches sans fer, des cordes moisies." },
    ],
    restes: ["lantern-bullseye", "war-pick", "block-and-tackle", "chain", "masons-tools", "magnifying-glass"],
    occupants: ["monstres", "vases", "personne", "gardiens"],
    pieges: ["collapsing-roof", "hidden-pit", "rolling-stone"],
  },
  temple: {
    genre: "Temple d'une foi quittée",
    vide: "On a changé de foi ; le temple n'a plus eu personne.",
    vue: "Une façade dont on a martelé les visages, et une porte que personne n'a pris la peine de fermer.",
    pieces: [
      { name: "La nef", kind: "salle-ruinee", description: "Des bancs renversés face à un autel nu.", features: ["l'autel nu"] },
      { name: "La crypte", kind: "crypte", description: "Ceux qui ont servi ici y reposent.", features: ["un gisant"] },
      { name: "La réserve du culte", kind: "salle-ruinee", description: "Des coffres ouverts, des étoffes que les mites ont finies.", features: ["un coffre ouvert"] },
      { name: "La cour du cloître", kind: "cour-ruinee", description: "Un arbre mort, un bassin vide." },
    ],
    restes: ["reliquary", "holy-water", "amulet", "book", "robe", "candle", "bell"],
    occupants: ["adeptes", "adeptes", "gardiens", "morts", "personne"],
    pieges: ["fire-casting-statue", "glyph-of-warding", "poisoned-darts"],
  },
  village: {
    genre: "Village abandonné",
    vide: "Les gens sont partis, ou ne se sont pas relevés.",
    vue: "Quelques maisons basses, les portes ouvertes, un champ retourné à la friche.",
    pieces: [
      { name: "La rue vide", kind: "cour-ruinee", description: "Des volets battent au moindre vent." },
      { name: "La grange", kind: "salle-ruinee", description: "Le grain a pourri, ou il n'y en a jamais eu." },
      { name: "La cave", kind: "salle-ruinee", description: "On y a gravé des jours, un trait par jour.", features: ["les traits gravés"] },
      { name: "La cuisine froide", kind: "salle-ruinee", description: "La table est mise, les assiettes sont vides." },
    ],
    restes: ["hunting-trap", "tinderbox", "blanket", "lamp", "carpenters-tools", "pot-iron", "mirror"],
    occupants: ["personne", "monstres", "brigands", "morts"],
    pieges: ["hidden-pit", "collapsing-roof"],
  },
  camp: {
    genre: "Camp d'une révolte",
    vide: "La révolte finie, on n'y a laissé que ce qu'on ne pouvait pas porter.",
    vue: "Un talus, des pieux arrachés, la trace ronde des feux.",
    pieces: [
      { name: "La cour aux feux", kind: "cour-ruinee", description: "Des cercles de pierres noircies.", features: ["un foyer froid"] },
      { name: "La réserve enterrée", kind: "salle-ruinee", description: "Une trappe, une échelle, l'odeur du cuir mouillé.", features: ["la trappe"] },
      { name: "L'atelier de fortune", kind: "salle-ruinee", description: "On y a redressé des lames et cloué des boucliers." },
    ],
    restes: ["crowbar", "leather-armor", "shortbow", "map", "signal-whistle", "horn", "thieves-tools"],
    occupants: ["brigands", "brigands", "personne", "monstres"],
    pieges: ["falling-net", "spiked-pit", "poisoned-darts"],
  },
  antre: {
    genre: "Antre d'une puissance",
    vide: "Ce qui tenait le pays n'y est plus, ou ne bouge plus.",
    vue: "Une entrée trop haute pour des gens, une pierre noircie ou polie par l'usage, et pas un oiseau.",
    pieces: [
      { name: "La grande salle", kind: "salle-ruinee", description: "Tout y est trop grand. Le sol porte des creux que rien d'humain n'a faits.", features: ["un creux dans le sol"] },
      { name: "Le tas des offrandes", kind: "crypte", description: "Ce que le pays payait pour vivre : des coffres vides, des cloches fondues.", features: ["un coffre vide"] },
      { name: "La galerie des os", kind: "galerie", description: "Des os rangés par taille, avec soin." },
      { name: "Le seuil gravé", kind: "cour-ruinee", description: "Des suppliques gravées dans la pierre, dans plusieurs écritures.", features: ["les suppliques"] },
    ],
    restes: ["chain", "mirror", "reliquary", "clothes-fine", "bell", "orb", "longsword"],
    occupants: ["monstres", "adeptes", "gardiens", "personne"],
    pieges: ["collapsing-roof", "glyph-of-warding", "rolling-stone"],
  },
};

const OCCUPANT_FR: Readonly<Record<Occupant, string>> = {
  personne: "Rien ni personne : le lieu est vide.",
  morts: "Les morts du lieu ne sont pas restés couchés.",
  monstres: "Des monstres y ont fait leur gîte.",
  vases: "Des vases y rampent, venues de l'humidité.",
  gardiens: "Ce qu'on avait mis là pour garder le lieu le garde encore.",
  brigands: "Une bande s'y cache et surveille la route.",
  adeptes: "Un culte s'y réunit, à l'abri des regards.",
};

/** Ce qu'un lieu contient, déduit de son histoire. */
export interface ContenuDuLieu {
  batisseurs: string | null;
  /** La langue des inscriptions, celle du peuple qui l'a bâti ; au cran des règles, celle de son espèce. */
  inscriptions: LangueEcrite | null;
  occupant: Occupant;
  pieces: Piece[];
  /** Les fiches d'équipement laissées là, chacune une fois. */
  restes: string[];
  /** Le piège, et la pièce qui le porte ; `null` : le lieu n'est pas piégé. */
  piege: { cle: string; piece: string } | null;
  artefacts: Artefact[];
  /** V4-345 : le livre ancien qu'il a gardé, là où le savoir vit dans l'histoire. */
  livre: Livre | null;
}

const tirer = <T>(rng: SeededRng, liste: readonly T[]): T => liste[rng.nextInt(liste.length)]!;

/** `n` éléments distincts d'une liste, dans l'ordre de la liste. */
function plusieurs<T>(rng: SeededRng, liste: readonly T[], n: number): T[] {
  const reste = liste.map((_, k) => k);
  const pris: number[] = [];
  while (pris.length < n && reste.length > 0) pris.push(...reste.splice(rng.nextInt(reste.length), 1));
  return pris.sort((a, b) => a - b).map((k) => liste[k]!);
}

/** Les lieux d'aventure du résumé ; aucun pour un monde écrit avant ce ticket. */
export function lieuxDuResume(resume: HistorySummary | undefined): LieuDAventure[] {
  return (resume?.places ?? []).map(lieuDuResume);
}

/**
 * Les artefacts restés dans ce lieu : la couronne du royaume dont c'est le
 * tombeau, l'épée ou la relique d'une figure du fait qui l'a vidé, ceux dont
 * la ville morte est le dernier lieu connu.
 */
export function artefactsDuLieu(lieu: LieuDAventure, resume: HistorySummary): Artefact[] {
  return (resume.artefacts ?? []).map(artefactDuResume).filter((a) => {
    if (lieu.ruinSiteId !== null) return a.siteId === lieu.ruinSiteId;
    if (a.genre === "couronne") return lieu.genre === "tombeau" && a.stateId === lieu.stateId;
    return a.figureId !== null && a.figureId === `figure:${lieu.factId}`;
  });
}

/** Le peuple qui a bâti le lieu ; `null` : la carte ne le dit pas. */
export function peupleDuLieu(lieu: LieuDAventure, world: AbstractWorld): string | null {
  const libre = lieu.ruinSiteId === null ? undefined : (world.freeSites ?? []).find((f) => f.id === lieu.ruinSiteId);
  return libre?.cultureId ?? world.sites.find((s) => s.id === (lieu.ruinSiteId ?? lieu.anchorSiteId))?.cultureId ?? null;
}

/** Les pièges du SRD que ce genre de lieu peut porter. */
export const piegesDuGenre = (genre: GenreDeLieu): readonly string[] => GABARITS[genre].pieges;

/** Ce qui peut s'installer dans ce genre de lieu, hors personne ; un genre dit deux fois y est deux fois plus fréquent. */
export const occupantsDuGenre = (genre: GenreDeLieu): readonly Exclude<Occupant, "personne">[] => GABARITS[genre].occupants.filter((o): o is Exclude<Occupant, "personne"> => o !== "personne");

/** Les fiches d'équipement que ce genre de lieu a pu garder. */
export const restesDuGenre = (genre: GenreDeLieu): readonly string[] => GABARITS[genre].restes;

/** Le contenu d'un lieu, à graine fixe : la même entrée rend toujours le même lieu. */
export function contenuDuLieu(lieu: LieuDAventure, world: AbstractWorld, resume: HistorySummary): ContenuDuLieu {
  const g = GABARITS[lieu.genre];
  const rng = new SeededRng(deriveSeed(world.seed, "history:lieu", lieu.id));
  const cultureId = peupleDuLieu(lieu, world);
  const peuple = cultureId === null ? null : (world.cultures.find((c) => c.id === cultureId)?.name ?? null);
  const tire = tirer(rng, g.occupants);
  // V4-360 : un grand donjon n'est jamais désert à son entrée.
  const creusePar = puissanceDuLieu(lieu);
  const occupant = creusePar && tire === "personne" ? DE_LA_PUISSANCE[creusePar] : tire;
  const pieces = [g.pieces[0]!, ...plusieurs(rng, g.pieces.slice(1), 1 + rng.nextInt(g.pieces.length - 1))];
  const restes = plusieurs(rng, g.restes, 1 + rng.nextInt(3));
  // Un lieu habité a déjà son danger : il est piégé moins souvent qu'un lieu vide.
  const piege = g.pieges.length > 0 && rng.nextInt(100) < (occupant === "personne" ? 80 : 40) ? { cle: tirer(rng, g.pieges), piece: pieces[pieces.length - 1]!.name } : null;
  return { batisseurs: peuple, inscriptions: langueDuLieu(lieu, world, resume), occupant, pieces, restes, piege, artefacts: artefactsDuLieu(lieu, resume), livre: livreDuLieu(lieu, world, resume) };
}

const titreDuFait = (lieu: LieuDAventure, frise: readonly TimelineEntry[]): string | null => frise.find((e) => e.id === `history:${lieu.factId}`)?.title ?? null;

/** V4-360 — ce qui fait un grand donjon, à la place de ce qui a vidé les autres lieux. */
const CREUSE = "Elle creuse sous le pays depuis sa venue, toujours plus bas, et repeuple ce qu'on vide ; elle se tient au fond.";

/** La section « Histoire » du lieu (réservée au MJ) : la vérité, que le récit joue sans la dire. */
export function histoireDuLieu(lieu: LieuDAventure, c: ContenuDuLieu, frise: readonly TimelineEntry[], presentYear: number): LigneHistoire[] {
  const g = GABARITS[lieu.genre];
  const lignes: LigneHistoire[] = [];
  if (c.batisseurs) lignes.push({ year: lieu.year, text: `Bâti par le peuple ${deNom(c.batisseurs)}${c.inscriptions ? ` ; les inscriptions sont ${estUneLangueDesRegles(c.inscriptions.key) ? dansSaLangue(c.inscriptions) : "dans sa langue"}` : ""}.` });
  const titre = titreDuFait(lieu, frise);
  lignes.push({ year: lieu.year, text: `${titre ? `${titre}. ` : ""}${puissanceDuLieu(lieu) ? CREUSE : g.vide}` });
  for (const a of c.artefacts) lignes.push({ year: a.year, text: `Y est resté : ${a.name}.` });
  lignes.push({ year: presentYear, text: OCCUPANT_FR[c.occupant] });
  return lignes;
}

/** L'étiquette qui dit à elle seule qu'une page est un lieu d'aventure : le serveur la lit sans ouvrir la carte. */
export const ETIQUETTE_DU_LIEU = "Lieu d'aventure";

/** L'infobox (réservée au MJ) : ce qu'était le lieu, sa ville, son âge, qui l'occupe. */
export function infoboxDuLieu(lieu: LieuDAventure, c: ContenuDuLieu, ville: string): InfoboxBlockData {
  return {
    __v: 1,
    entries: [
      { label: ETIQUETTE_DU_LIEU, value: GABARITS[lieu.genre].genre },
      { label: "Le plus près", value: `${ville}, à ${lieu.km} km` },
      { label: puissanceDuLieu(lieu) ? "Creusé depuis" : "Vide depuis", value: `L'an ${lieu.year}` },
      ...(c.batisseurs ? [{ label: "Bâti par", value: c.batisseurs }] : []),
      { label: "Depuis", value: OCCUPANT_FR[c.occupant] },
    ],
  };
}

/** Un paragraphe que la personne qui joue peut lire. */
function paragraphe(id: string, texte: string): TextBlockData {
  return { __v: 1, dropCap: false, segments: [{ id, blockType: "paragraph", visibility: { level: "public", scopeId: null }, align: "left", content: [{ t: "text", v: texte }] }] };
}

// ——— Ce qu'on en dit ———

const RUMEUR_EXACTE: Readonly<Record<Occupant, string>> = {
  personne: "on n'y a jamais vu âme qui vive",
  morts: "les morts y marchent la nuit",
  monstres: "une bête y a fait son trou",
  vases: "quelque chose y suinte et ronge le cuir des bottes",
  gardiens: "des gardiens qui ne dorment pas y veillent toujours",
  brigands: "des gens armés s'y cachent",
  adeptes: "on y chante des prières que personne ne reconnaît",
};

const GENRE_DIT: Readonly<Record<GenreDeLieu, string>> = {
  ville_morte: "une ville entière, vidée",
  tombeau: "on y a couché toute une lignée, avec ses biens",
  forteresse: "un château qu'on a pris et brûlé",
  lazaret: "on y enfermait les malades",
  mine: "une mine où l'on a creusé trop loin",
  temple: "un temple dont on ne dit plus le dieu",
  village: "un village dont personne n'est revenu",
  camp: "un camp de révoltés",
  antre: "ce qui régnait sur le pays y dormait",
};

export interface CeQuOnEnDit {
  texte: string;
  /** Faux : la rumeur se trompe quelque part ; le MJ le sait, la personne qui joue non. */
  exact: boolean;
}

/**
 * Ce qu'on raconte du lieu dans les villes voisines : son histoire, déformée
 * comme sa légende quand il en a une (`legendesOf`), sinon à graine fixe. Une
 * fois sur trois la rumeur dit vrai ; sinon elle se trompe de siècle, de
 * cause ou d'occupants. Le nom, la direction et la distance sont vrais.
 */
export function ceQuOnEnDit(lieu: LieuDAventure, c: ContenuDuLieu, p: { world: AbstractWorld; resume: HistorySummary; ville: string }): CeQuOnEnDit {
  const rng = new SeededRng(deriveSeed(p.world.seed, "history:rumeur", lieu.id));
  const legende = (p.resume.legends ?? []).map(legendeDuResume).find((l) => l.factId === lieu.factId);
  const age = Math.max(0, p.resume.presentYear - lieu.year);
  const exact = legende === undefined && rng.nextInt(3) === 0;
  const erreur = exact ? null : legende ? "legende" : tirer(rng, ["siecle", "occupant"] as const);
  const autre = tirer(rng, OCCUPANTS.filter((o) => o !== c.occupant));
  const decale = legende ? Math.max(1, age - legende.decalage) : erreur === "siecle" ? Math.max(1, Math.round(age * (rng.nextInt(2) === 0 ? 0.4 : 2.5))) : age;
  const dieu = legende?.religionId ? (p.world.religions ?? []).find((r) => r.id === legende.religionId)?.name : undefined;
  const cause = dieu ? ` ; on y voit la colère ${deNom(dieu)}` : legende && legende.grossi >= 3 ? " ; on parle de milliers de morts" : "";
  // V4-360 : d'un grand donjon, on dit d'abord ce qui y descend et ce qui en remonte.
  const grand = puissanceDuLieu(lieu) === null ? null : puissanceAuFond(lieu, p.resume) ? "personne n'en a vu le fond, et ce qu'on en remonte se vend en ville" : "ce qui le creusait n'y est plus";
  const morceaux = [
    `${lieu.name}, à ${lieu.km} km ${deNom(p.ville)}`,
    grand ? `on y creuse depuis plus longtemps qu'on ne s'en souvient${cause} ; ${grand}` : `${GENRE_DIT[lieu.genre]}, ${ilYA(decale)}${cause}`,
    `et ${RUMEUR_EXACTE[erreur === "occupant" ? autre : c.occupant]}`,
  ];
  return { texte: `${morceaux[0]} : ${morceaux[1]}, ${morceaux[2]}.`, exact };
}

export function ilYA(annees: number): string {
  if (annees < 5) return "il y a peu";
  if (annees < 60) return `il y a une ${annees < 15 ? "dizaine" : annees < 25 ? "vingtaine" : annees < 35 ? "trentaine" : annees < 45 ? "quarantaine" : "cinquantaine"} d'années`;
  if (annees < 150) return "il y a un siècle";
  return `il y a ${Math.round(annees / 100)} siècles`;
}

export const blocDeLaRumeur = (dit: CeQuOnEnDit): TextBlockData => paragraphe("on-dit", `On raconte : ${dit.texte}`);

// ——— Ce qu'on y voit ———

/** Ce qu'on voit du lieu en y entrant, et les inscriptions qu'on ne lit que si l'on connaît la langue. */
export function blocDeLaVue(lieu: LieuDAventure, c: ContenuDuLieu): TextBlockData {
  return paragraphe("vue", `${GABARITS[lieu.genre].vue}${c.inscriptions ? ` Les inscriptions sont ${dansSaLangue(c.inscriptions)}.` : ""}`);
}

/** V5-45 — la vue d'un lieu, avec ce qu'on y remarque en plus. */
export function avecUnePhrase(vue: TextBlockData, phrase: string): TextBlockData {
  return { ...vue, segments: [...vue.segments, ...paragraphe("vue-2", phrase).segments] };
}

/** L'identifiant d'une pièce, tiré de son nom. */
export const identifiant = (nom: string) => nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** Les pièces du lieu : leur plan se tire à la demande, d'après leur nom (ADR 0132). */
export function blocDesPieces(c: ContenuDuLieu): RoomsBlockData {
  return {
    __v: 1,
    main_exposure: "outdoor",
    rooms: c.pieces.map((p) => ({ id: identifiant(p.name), name: p.name, description: p.description, kind: p.kind, ...(p.kind === "cour-ruinee" ? { exposure: "outdoor" as const } : {}), ...(p.features ? { features: [...p.features] } : {}) })),
  };
}

/** La ligne du livre ancien dans ce qui est caché au lieu. */
export const LIVRE_DU_LIEU = "livre-ancien";

/** Les restes, cachés dans le lieu (une fouille les trouve) ; `pages` : les artefacts qui ont leur page. */
export function blocDesRestes(c: ContenuDuLieu, pages: ReadonlyMap<string, string>): InventoryBlockData {
  return {
    __v: 1,
    items: [
      ...c.restes.map((key) => ({ id: `reste-${key}`, qty: 1, concealed: true, ref: { kind: "rule" as const, key } })),
      ...c.artefacts.map((a, k) => {
        const page = pages.get(a.id);
        // V4-51 : `artefact` dit lequel c'est ; ce qu'il est (sa fiche) ne s'écrit que dans le sac de qui le prend.
        return { id: `artefact-${k + 1}`, qty: 1, concealed: true, label: a.name, artefact: { id: a.id, name: a.name, ...(page ? { page } : {}) } };
      }),
      ...(c.livre ? [{ id: LIVRE_DU_LIEU, qty: 1, concealed: true, label: nomDuLivre(c.livre), book: c.livre }] : []),
    ],
    containers: [],
    currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
  };
}

/** Le piège du lieu, à la tranche du niveau de qui entre le premier ; `null` : pas de piège, ou sa fiche ne couvre pas ce niveau. */
export function blocDuPiege(c: ContenuDuLieu, niveau: number): TrapsBlockData | null {
  if (!c.piege) return null;
  const fiche = piegeDeLInstance({ cle: c.piege.cle });
  const palier = fiche ? palierDuPiege(fiche, niveau) : null;
  if (!palier) return null;
  return { __v: 1, traps: [{ id: `${c.piege.cle}-1`, cle: c.piege.cle, palier: palier.niveaux[0], piece: c.piege.piece, objet: null, etat: "arme", declenchements: 0 }] };
}

/** Les types de créatures de chaque occupant, pour choisir leurs fiches dans le ruleset ; les brigands ont les leurs. */
const TYPES_DES_OCCUPANTS: Readonly<Record<Exclude<Occupant, "personne" | "brigands">, readonly TypeDeMenace[]>> = {
  morts: ["undead"],
  monstres: ["monstrosity", "giant"],
  vases: ["ooze", "swarm"],
  gardiens: ["construct"],
  adeptes: ["fiend"],
};

/** Les fiches du ruleset qui peuvent occuper ce lieu : jamais plus dangereuses que le niveau du personnage ; le budget de rencontre borne le nombre. */
export function creaturesDuLieu<F extends FicheDeMonstre>(occupant: Occupant, niveau: number, fiches: readonly F[]): F[] {
  if (occupant === "personne" || occupant === "brigands") return [];
  return fichesDesTypes(TYPES_DES_OCCUPANTS[occupant], Math.max(0.5, niveau), fiches, occupant === "adeptes");
}

// ——— Y aller ———

/**
 * La carte du voyage, avec les lieux dont le personnage a entendu parler :
 * chacun devient une étape au bout d'un sentier depuis sa ville. La carte
 * gardée n'est jamais changée.
 */
export function carteAvecLesLieux(world: AbstractWorld, lieux: readonly LieuDAventure[]): AbstractWorld {
  const parId = new Map(world.sites.map((s) => [s.id, s]));
  const connus = lieux.filter((l) => parId.has(l.anchorSiteId) && !parId.has(l.id));
  if (connus.length === 0) return world;
  const liens = connus.map((l) => ({ a: l.anchorSiteId, b: l.id, distanceKm: l.km, kind: "trail" as const }));
  return {
    ...world,
    sites: [
      ...world.sites,
      ...connus.map((l) => {
        const ville = parId.get(l.anchorSiteId)!;
        return { ...ville, id: l.id, name: l.name, stateId: null, notable: false, settlement: { ...ville.settlement, population: 0, peoples: [], trades: [] } };
      }),
    ],
    links: [...world.links, ...liens],
    ...(world.travelLinks ? { travelLinks: [...world.travelLinks, ...liens] } : {}),
  };
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’`]/g, "'");

const PARLER_DES_LIEUX = [
  /\b(?:(?:des|les|une) (?:ruines?|legendes?|vieilles histoires)|lieux? (?:abandonnes?|hantes?|maudits?|oublies?)|que raconte[- ]t[- ]on|histoires? (?:du|de ce) (?:coin|pays))\b/,
  /\b(?:chercher|trouver|y a[- ]t[- ]il|parler?|parles?|connais|connaissez|sais|savez|dit)\b[^.!?]{0,40}\b(?:tresors?|aventure|tombeau|necropole|crypte|lazaret|charnier|donjon|sanctuaire|retranchement|(?:fort|tour|mine|temple|village|hameau|bourg|camp) [a-z' -]{0,12}(?:ruine|brisee|perdue|noyee|oublie|desert|mort|revoltes)|(?:vieux|vieille) (?:donjon|lazaret|mine|temple|bourg|camp))\b/,
];

/** « Y a-t-il des ruines par ici ? », « parle-moi du Tombeau royal » : la personne qui joue demande ce qu'on raconte des environs. */
export function demandeLesLieux(phrase: string): boolean {
  const t = sansAccents(phrase);
  return PARLER_DES_LIEUX.some((re) => re.test(t));
}

/** « Je prends le livre », « on emporte tout », « j'empoche la bague » : un geste de prise. */
export function prendDansLeLieu(phrase: string): boolean {
  return /\b(?:(?:je|on|nous) (?:le |la |les |l')?(?:prends?|prenons|ramasse|ramassons|recupere|recuperons|emporte|emportons|empoche|empochons)|j'(?:emporte|empoche)|je m'empare)\b/.test(sansAccents(phrase));
}

/** « … tout », « … le trésor », « … ce que j'ai trouvé » : tout ce qui a été trouvé, sans rien nommer. */
export function prendTout(phrase: string): boolean {
  return /\b(?:tout|tresor|butin|trouvailles?|ce que (?:j'ai|on a|nous avons) trouve)\b/.test(sansAccents(phrase));
}
