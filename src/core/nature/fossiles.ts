import { SeededRng } from "../dice/rng";
import { reliefDe } from "../economie/familles";
import { deNom } from "../plume/accord";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { PlaceFossils } from "../schemas/blocks/nature";
import { deriveSeed } from "../worldgen/seed";
import { liensPossibles } from "../worldgen/liens";
import type { WorldSite } from "../worldgen/world";
import { especeDeBete } from "./betes";
import { voisinesDe } from "./sourcesMagiques";
import { normaliser } from "./lexique";
import { FOSSILES_SUIVIS_MAX, type FossilesConnus } from "./memoire";
import { TAILLES_DE_FOSSILE, type LieuDeFossiles, type TailleDeFossile } from "./restes";
import { connaitLaMagie } from "./terreMarquee";
import { rumeursDesTerresPerdues, terresPerdues, type MondeDesOs } from "./terresPerdues";

/**
 * V4-101 (specs/faune-et-flore.md §3.9) — les fossiles : où ils affleurent, ce
 * que les gens d'à côté en racontent, et ce que le personnage en tire. Pur,
 * tiré de la graine du monde et du relief ; les dés viennent du serveur (règle
 * 8), et l'espèce ne sort d'ici que comprise (règle 5).
 */

// ——— Où ———

export interface SiteDeFossiles {
  siteId: string;
  lieu: LieuDeFossiles;
  espece: string;
  /** Ce qu'on peut en sortir en tout. */
  pieces: number;
}

const SITES = { min: 2, max: 14, contreesParSite: 12 };
const DE_TERRE = ["allosaurus", "ankylosaurus", "triceratops", "tyrannosaurus-rex", "pteranodon"] as const;
const DE_MER = ["plesiosaurus", "archelon", "pteranodon"] as const;

/** Les endroits d'une contrée où la pierre s'ouvre, d'après son relief ; vide : rien n'affleure. */
function endroits(s: WorldSite): LieuDeFossiles[] {
  const { biome, climate } = s.settlement;
  const lieux: LieuDeFossiles[] = [];
  if (climate?.coastal) lieux.push("cliff");
  if (biome === "hot_desert" || biome === "cold_desert") lieux.push("badlands", "badlands");
  if (reliefDe(climate?.elevation_m) !== "plaine") lieux.push("quarry", "quarry");
  if (s.river) lieux.push("riverbank");
  return lieux;
}

/** Les sites de fossiles d'un monde : quelques-uns, jamais dans une terre perdue (les bêtes y sont encore). */
export function sitesDeFossiles(monde: MondeDesOs): SiteDeFossiles[] {
  const perdues = new Set(terresPerdues(monde).map((t) => t.siteId));
  const tous = [...monde.sites].filter((s) => !perdues.has(s.id)).sort((a, b) => a.id.localeCompare(b.id)).map((s) => ({ id: s.id, lieux: endroits(s) }));
  const ouverts = tous.filter((s) => s.lieux.length > 0);
  // Une carte sans relief : on y a tout de même creusé des carrières.
  let restants = ouverts.length >= SITES.min ? ouverts : tous.map((s) => (s.lieux.length > 0 ? s : { ...s, lieux: ["quarry" as const] }));
  const rng = new SeededRng(deriveSeed(monde.seed, "nature:fossiles"));
  const voulus = Math.min(SITES.max, Math.max(SITES.min, Math.round(monde.sites.length / SITES.contreesParSite)));
  const sites: SiteDeFossiles[] = [];
  while (sites.length < voulus && restants.length > 0) {
    const choisi = restants[rng.nextInt(restants.length)]!;
    const lieu = choisi.lieux[rng.nextInt(choisi.lieux.length)]!;
    const especes = lieu === "cliff" ? DE_MER : DE_TERRE;
    sites.push({ siteId: choisi.id, lieu, espece: especes[rng.nextInt(especes.length)]!, pieces: 2 + rng.nextInt(3) });
    restants = restants.filter((s) => s.id !== choisi.id);
  }
  return sites;
}

export const siteDeFossilesIci = (monde: MondeDesOs, siteId: string): SiteDeFossiles | null => sitesDeFossiles(monde).find((s) => s.siteId === siteId) ?? null;

// ——— Ce que les gens en racontent ———

export type ExplicationDesOs = "dragon" | "giant";
export interface LegendeDesOs {
  siteId: string;
  /** La ville de la contrée où les os affleurent. */
  pays: string;
  lieu: LieuDeFossiles;
  explication: ExplicationDesOs;
  /** Le nom que ce peuple donne à l'endroit ; `null` : il n'en a pas. */
  nom: string | null;
}

const NOMS: Record<LieuDeFossiles, Record<ExplicationDesOs, string>> = {
  cliff: { dragon: "la Falaise du Dragon", giant: "la Falaise des Géants" },
  quarry: { dragon: "la Carrière du Dragon", giant: "la Carrière des Géants" },
  badlands: { dragon: "les Ravines du Dragon", giant: "les Ravines des Géants" },
  riverbank: { dragon: "la Berge du Dragon", giant: "la Berge des Géants" },
};
const RECIT: Record<ExplicationDesOs, string> = {
  dragon: "un dragon est tombé là du ciel, et la terre n'a gardé que ses os",
  giant: "des géants s'y sont battus, et leurs morts sont devenus pierre",
};
const OU: Record<LieuDeFossiles, string> = { cliff: "une falaise", quarry: "une vieille carrière", badlands: "des ravines sèches", riverbank: "une berge que l'eau ronge" };

/** Les légendes que raconte une ville : les os de son pays et des pays voisins, chaque peuple à sa façon. */
export function legendesDesOs(monde: MondeDesOs, siteId: string): LegendeDesOs[] {
  const ville = monde.sites.find((s) => s.id === siteId);
  if (!ville) return [];
  const portee = new Set([siteId, ...voisinesDe(liensPossibles(monde), siteId)]);
  return sitesDeFossiles(monde).filter((s) => portee.has(s.siteId)).map((s) => {
    const rng = new SeededRng(deriveSeed(monde.seed, "nature:legende-des-os", s.siteId, ville.cultureId ?? ville.id));
    const explication: ExplicationDesOs = rng.nextInt(2) === 0 ? "dragon" : "giant";
    return { siteId: s.siteId, pays: monde.sites.find((x) => x.id === s.siteId)!.name, lieu: s.lieu, explication, nom: rng.nextInt(2) === 0 ? NOMS[s.lieu][explication] : null };
  });
}

export const recitDeLaLegende = (l: Pick<LegendeDesOs, "explication">): string => RECIT[l.explication];

// ——— La phrase ———

const OS = "(?:fossiles?|(?:os|ossements?|squelettes?|cranes?) (?:geants?|enormes?|immenses?|anciens?|petrifies?|fossilises?|de pierre|de dragons?|de geants?)|os(?:sements)? (?:dans|de) la (?:roche|pierre|falaise))";
const SUJET = "(?:je|j'|on|nous)";
const FOUILLER = new RegExp(`\\b${SUJET}\\b[^.!?;]{0,24}\\b(?:cherche|cherchons|chercher|fouille|fouillons|fouiller|creuse|creusons|creuser|deterre|deterrer|degage|degager|prospecte|prospecter|extrais|extraire)\\b[^.!?;]*\\b${OS}`);
const DEMANDER = new RegExp(`\\b${SUJET}\\b[^.!?;]{0,24}\\b(?:demande|demandons|demander|interroge|interroger|questionne|questionner|renseigne|renseigner|ecoute|ecouter)\\b[^.!?;]*\\b(?:${OS}|(?:vieilles? )?(?:legendes?|vieilles histoires|contes?)\\b)`);
const EXAMINER = new RegExp(`\\b${SUJET}\\b[^.!?;]{0,24}\\b(?:etudie|etudier|examine|examiner|analyse|analyser|identifie|identifier)\\b[^.!?;]*\\b(?:${OS}|os|cranes?)\\b`);
const MONTRER = new RegExp(`\\b${SUJET}\\b[^.!?;]{0,24}\\b(?:montre|montrer|presente|presenter|fais voir)\\b[^.!?;]*\\b(?:${OS}|os|cranes?)\\b`);
/** Chercher à qui vendre un fossile n'est pas creuser (V4-102). */
const UN_ACHETEUR = /\b(?:quelqu'un|collectionneu\w*|connaisseu\w*|acheteu\w*|antiquaire\w*|marchand\w*|expert\w*|vend\w*|achet\w*)\b/;
/** Ces mots mènent hors des murs, comme « la falaise » (`ditLaNature`). */
const CARRIERE = /\b(?:carriere|ravines?|berges?|eboulis)\b/;

export type GesteSurLesOs = "fouiller" | "demander" | "etudier" | "montrer";

/** « Je cherche des fossiles », « je demande les légendes du pays », « j'étudie le fossile » ; `null` pour toute autre phrase. */
export function gesteSurLesOs(texte: string): GesteSurLesOs | null {
  const t = normaliser(texte);
  if (MONTRER.test(t)) return "montrer";
  if (DEMANDER.test(t)) return "demander";
  if (EXAMINER.test(t)) return "etudier";
  return FOUILLER.test(t) && !UN_ACHETEUR.test(t) ? "fouiller" : null;
}
export const vaALaCarriere = (texte: string): boolean => CARRIERE.test(normaliser(texte));

const SAVENT_LES_OS = /\b(sage|antiquaire|collectionneu|naturalist|geologue|medecin|chirurgien|anatomist|mineur|carrier)/;
/** Ce métier sait-il de quelle bête vient un os ? */
export const connaitLesOs = (metier: string): boolean => connaitLaMagie(metier) || SAVENT_LES_OS.test(normaliser(metier));

// ——— Fouiller ———

export const MINUTES_DE_FOUILLE_D_OS = 120;
/** Trouver un os sans savoir où creuser, puis en le sachant (moyen, facile : SRD). */
const DD_DE_FOUILLE = { alAveugle: 15, sachantOu: 10 };
/** Dire de quelle bête vient un os. */
export const DD_POUR_COMPRENDRE = 15;
/** Une heure ou plus à battre un pays où des os affleurent : qui s'en sort bien en voit un. */
export const SURVIE_POUR_UN_OS = 15;

/** Le même mot pour un pays sans os et pour un jet raté (spec §2.6). */
export const PHRASE_SANS_OS = "Deux heures à retourner la pierre et la terre : tu n'as rien trouvé.";

export type Fossile = Extract<NonNullable<InventoryItem["remains"]>, { kind: "fossil" }>;

function tailleDe(espece: string, rang: number): TailleDeFossile {
  const xp = especeDeBete(espece)?.xp ?? 0;
  const pleine = xp <= 100 ? 0 : xp <= 1_100 ? 1 : 2;
  // La plus belle pièce sort la première.
  return TAILLES_DE_FOSSILE[Math.max(0, pleine - (rang === 0 ? 0 : 1))]!;
}

const POIDS_LB: Record<TailleDeFossile, number> = { small: 15, large: 60, giant: 150 };
const SANS_NOM: Record<TailleDeFossile, string> = { small: "Petits os de pierre", large: "Grand os de pierre", giant: "Crâne de pierre énorme" };
const NOMME: Record<TailleDeFossile, string> = { small: "Petits os fossiles", large: "Grand os fossile", giant: "Crâne fossile" };
export const labelDuFossile = (f: Pick<Fossile, "size" | "species">): string => (f.species ? `${NOMME[f.size]} ${nomDeLEspece(f.species)}` : SANS_NOM[f.size]);
const nomDeLEspece = (cle: string) => deNom((especeDeBete(cle)?.name ?? cle).toLowerCase());

export interface Fouille {
  fait: string;
  /** Ce qui entre au sac ; `null` : rien trouvé, ou trop lourd. */
  fossile: Fossile | null;
  /** Le site s'est révélé, même si l'os reste sur place. */
  trouve: boolean;
}

/** Deux heures de fouille : le meilleur d'Investigation ou de Nature pour trouver, Nature pour comprendre. */
export function fouiller(p: { site: SiteDeFossiles | null; connu: FossilesConnus | undefined; total: number; nature: () => number; placeLb: number | null }): Fouille {
  const pris = p.connu?.pris ?? 0;
  if (!p.site || pris >= p.site.pieces || p.total < (p.connu ? DD_DE_FOUILLE.sachantOu : DD_DE_FOUILLE.alAveugle)) return { fait: PHRASE_SANS_OS, fossile: null, trouve: false };
  const { siteId, lieu, espece } = p.site;
  const size = tailleDe(espece, pris);
  const nature = p.nature();
  const f: Fossile = { kind: "fossil", from: siteId, size, ...(nature >= DD_POUR_COMPRENDRE ? { species: espece } : {}) };
  const quoi = labelDuFossile(f).toLowerCase();
  const debut = `Deux heures de fouille (${p.total}) dans ${OU[lieu]} : ${quoi}`;
  if (POIDS_LB[size] > (p.placeLb ?? Infinity)) return { fait: `${debut}. Trop lourd pour le sac : il faudrait s'alléger, ou une bête de somme.`, fossile: null, trouve: true };
  return { fait: `${debut}.${f.species ? "" : " De quelle bête, impossible à dire pour l'instant."}`, fossile: f, trouve: true };
}

/** Le fossile au sac, avec les autres du même genre. */
export function ajouterUnFossile(inv: InventoryBlockData, f: Fossile, id: string): InventoryBlockData {
  const k = inv.items.findIndex((i) => i.remains?.kind === "fossil" && i.remains.from === f.from && i.remains.size === f.size && i.remains.species === f.species);
  if (k >= 0) return { ...inv, items: inv.items.map((i, j) => (j === k ? { ...i, qty: i.qty + 1 } : i)) };
  return { ...inv, items: [...inv.items, { id, label: labelDuFossile(f), qty: 1, weight: { value: POIDS_LB[f.size], unit: "lb" }, remains: f } as InventoryItem] };
}

/** Les os du sac dont la bête reste à dire. */
export const osADire = (items: readonly InventoryItem[]): Fossile[] => items.flatMap((i) => (i.remains?.kind === "fossil" && !i.remains.species && i.qty > 0 ? [i.remains] : []));

/** Ces os-là disent leur bête : chaque ligne venue de ce site prend son nom. */
export function nommerLesOs(inv: InventoryBlockData, siteId: string, espece: string): InventoryBlockData {
  return {
    ...inv,
    items: inv.items.map((i) => {
      if (i.remains?.kind !== "fossil" || i.remains.from !== siteId || i.remains.species) return i;
      const remains: Fossile = { ...i.remains, species: espece };
      return { ...i, label: labelDuFossile(remains), remains } as InventoryItem;
    }),
  };
}

// ——— Ce qu'on en retient ———

/** Le site est connu (vu, raconté ou creusé) ; `pris` compte ce qu'on en a sorti. */
export function noterLeSite(connus: readonly FossilesConnus[], contree: string, pris: number): FossilesConnus[] {
  const avant = connus.find((c) => c.contree === contree);
  return [...connus.filter((c) => c.contree !== contree), { contree, pris: (avant?.pris ?? 0) + pris }].slice(-FOSSILES_SUIVIS_MAX);
}

type Neuf = Omit<PlaceFossils, "day" | "date">;
export const siteVu = (pays: string, s: SiteDeFossiles, species: string | null = null): Neuf => ({ country: pays, spot: s.lieu, place: null, legend: null, from: null, species: species ? (especeDeBete(species)?.name ?? null) : null });

/** La page garde le plus récent de chaque chose, sans rien perdre de ce qu'elle savait. */
export function apprendreDesOs(avant: readonly PlaceFossils[], neuf: PlaceFossils): PlaceFossils[] | null {
  const a = avant.find((x) => x.country === neuf.country && x.spot === neuf.spot);
  const fondu: PlaceFossils = a ? { ...neuf, place: neuf.place ?? a.place, legend: neuf.legend ?? a.legend, from: neuf.legend ? neuf.from : a.from, species: neuf.species ?? a.species } : neuf;
  if (a && a.place === fondu.place && a.legend === fondu.legend && a.species === fondu.species) return null;
  return [...avant.filter((x) => x !== a), fondu].slice(-6);
}

export interface CeQuOnRaconte {
  fait: string;
  /** Les contrées dont on sait maintenant où creuser. */
  sites: string[];
  appris: Neuf[];
}

/** Quelqu'un d'ici raconte : les os du pays, les pays voisins, et ce qu'on murmure d'une terre perdue. */
export function raconterLesOs(monde: MondeDesOs, siteId: string, qui: string): CeQuOnRaconte {
  const legendes = legendesDesOs(monde, siteId).slice(0, 2);
  const rumeurs = rumeursDesTerresPerdues(monde, siteId).slice(0, 1);
  if (legendes.length + rumeurs.length === 0) return { fait: `${qui} ne connaît aucune vieille histoire d'os ni de géants dans le pays.`, sites: [], appris: [] };
  const phrases = [
    ...legendes.map((l) => `des os de pierre sortent de ${OU[l.lieu]} près de ${l.pays}${l.nom ? `, qu'on appelle ${l.nom}` : ""} : ${RECIT[l.explication]}`),
    ...rumeurs.map((r) => r.recit),
  ];
  return {
    fait: `${qui} raconte : ${phrases.join(" ; ")}.`,
    sites: legendes.map((l) => l.siteId),
    appris: [
      ...legendes.map((l): Neuf => ({ country: l.pays, spot: l.lieu, place: l.nom, legend: RECIT[l.explication], from: qui, species: null })),
      ...rumeurs.map((r): Neuf => ({ country: r.nom, spot: "lost_land", place: null, legend: r.recit, from: qui, species: null })),
    ],
  };
}
