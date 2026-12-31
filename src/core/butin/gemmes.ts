import { SeededRng, type Rng } from "../dice/rng";
import type { EtalEntame } from "../economie/memoire";
import { moisDuJour } from "../economie/connaisseurs";
import { facteurPourQuiVend, FACTEUR_MAX, FACTEUR_MIN, horsDesEtals, type DenreeAuMarche, type Marche } from "../economie/prix";
import { motsDe, trouverParLeNom } from "../rules/fabrication";
import type { WeaponData } from "../rules/srdMapping";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { deriveSeed } from "../worldgen/seed";
import { niveauDeLAtelier } from "./commande";
import type { MetierDAtelier } from "./etals";
import { baseDe, factureDuJet, valeurDeGemme } from "./objetAssemble";
import { elementDe, lirePropriete, poidsDe, reglagesPossibles } from "./proprietes";
import { auPoids } from "./provenance";
import type { Provenance } from "./provenance";
import { memeGemme, type Gemme, type ObjetFait, type TailleDeGemme } from "./recette";
import { refusDeLaRecette } from "./refus";
import { SORTES_DE_GEMMES, TABLES_DU_BUTIN, type SorteDeGemme, type TablesDuButin } from "./tables";

/**
 * V4-430 (specs/butin-procedural.md §17, ADR 0218) — une gemme, du sol au chaton : où on en trouve, ce que la taille en
 * fait, ce qu'elle vaut ici, et ce qu'elle donne à l'objet qui la porte. Module PUR : ni prix ni rareté n'en est gardé
 * (règle 16), et un chiffre ne vient que d'un dé que le serveur a jeté (règle 8).
 */

// ——— La pierre ———

const DITE: Readonly<Record<TailleDeGemme, (e: string) => string>> = {
  cracked: (e) => `fêlé${e}`,
  rough: (e) => (e ? "brute" : "brut"),
  cut: (e) => `taillé${e}`,
  fine: () => "de taille fine",
  perfect: () => "de taille parfaite",
};
const sorteDe = (g: Pick<Gemme, "kind">, tables: TablesDuButin): SorteDeGemme | undefined => tables.gemmes.get(g.kind);

/** « Rubis brut », « Perle taillée (nuit) » : sa magie se voit dans la pierre. Une sorte que la table ne connaît plus reste une pierre. */
export function nomDeGemme(g: Gemme, tables: TablesDuButin = TABLES_DU_BUTIN): string {
  const s = sorteDe(g, tables);
  const nom = s?.name ?? "pierre";
  return `${nom.charAt(0).toLocaleUpperCase("fr")}${nom.slice(1)} ${DITE[g.cut](!s || s.feminine ? "e" : "")}${g.prop ? ` (${tables.proprietes.get(g.prop.key)?.name ?? "magie"})` : ""}`;
}

export const ligneDeGemme = (id: string, gem: Gemme, qty = 1): InventoryItem => ({ id, qty, label: nomDeGemme(gem), gem });

/** La gemme entre dans le sac : sur la pile de ses pareilles, sinon sur une ligne à elle. */
export function ajouterUneGemme(inv: InventoryBlockData, gem: Gemme, nouvelId: () => string): InventoryBlockData {
  const pile = inv.items.find((i) => memeGemme(i.gem, gem));
  return { ...inv, items: pile ? inv.items.map((i) => (i === pile ? { ...i, qty: i.qty + 1 } : i)) : [...inv.items, ligneDeGemme(nouvelId(), gem)] };
}

/** Une pierre de moins : la pile baisse, ou la ligne s'en va. */
function oterUneGemme(inv: InventoryBlockData, id: string): InventoryBlockData {
  const l = inv.items.find((i) => i.id === id);
  if (l && l.qty > 1) return { ...inv, items: inv.items.map((i) => (i === l ? { ...i, qty: i.qty - 1 } : i)) };
  return { ...inv, items: inv.items.filter((i) => i.id !== id), containers: inv.containers.map((c) => ({ ...c, contains: c.contains.filter((x) => x !== id) })) };
}

/** Ce que fait la magie de cette pierre, en une ligne ; `null` : elle n'en a pas. */
export function magieDeGemme(g: Gemme, tables: TablesDuButin = TABLES_DU_BUTIN): string | null {
  const p = g.prop && tables.proprietes.get(g.prop.key);
  return p ? lirePropriete(p, g.prop!.set).texte : null;
}

// ——— Le gisement ———

type Ville = Pick<SettlementBlockData, "seed" | "biome" | "resources">;
const SORTES_PAR_GISEMENT = 3;

/** Les sortes que la terre d'ici donne : une à trois, à graine fixe, parmi celles de sa contrée. Rien si la ville n'en tire pas. */
export function gisementDe(ville: Ville, tables: TablesDuButin = TABLES_DU_BUTIN): string[] {
  if (!ville.resources?.includes("precious")) return [];
  const rng = new SeededRng(deriveSeed(ville.seed >>> 0, "gisement"));
  const reste = [...tables.gemmes.values()].filter((s) => s.lands.includes(ville.biome));
  const combien = 1 + rng.nextInt(SORTES_PAR_GISEMENT);
  const prises: string[] = [];
  while (prises.length < combien && reste.length > 0) {
    const s = auPoids(reste.map((x) => [x, x.frequency] as const), rng)!;
    reste.splice(reste.indexOf(s), 1);
    prises.push(s.key);
  }
  return prises;
}

// ——— Le prix ———

/** Au bord du gisement, une pierre se paie sept dixièmes de ce qu'elle vaut plus loin. */
const PRES_DU_GISEMENT = 0.7;
/** Ce que garde qui en vit : il vend un dixième au-dessus, il reprend un dixième en dessous. */
const PART_DU_JOAILLIER = 0.1;
const borner = (f: number): number => Math.min(FACTEUR_MAX, Math.max(FACTEUR_MIN, f));
const auGisement = (kind: string, ville: Ville | null, tables: TablesDuButin): number => (ville && gisementDe(ville, tables).includes(kind) ? PRES_DU_GISEMENT : 1);

/** Le cours d'une sorte ici : celui des métaux précieux et des gemmes, moins cher près du gisement. */
export const facteurDeGemme = (kind: string, ville: Ville | null, cote: Pick<DenreeAuMarche, "facteur"> | null, tables: TablesDuButin = TABLES_DU_BUTIN): number =>
  borner(cote?.facteur ?? 1) * auGisement(kind, ville, tables);

/** Ce qu'un joaillier en demande. Le marchandage ne descend jamais sous le cours : la racheter pour la revendre ne rapporte rien. */
export function prixChezLeJoaillier(g: Gemme, ville: Ville | null, cote: DenreeAuMarche | null, marchandage = 1): number {
  const cours = valeurDeGemme(g) * facteurDeGemme(g.kind, ville, cote);
  return Math.max(1, Math.ceil(cours), Math.round(cours * (1 + PART_DU_JOAILLIER) * marchandage));
}

/** Ce qu'on en tire ici : un connaisseur la prend au cours, comme une monnaie ; un joaillier garde sa part. */
export function repriseDUneGemme(g: Gemme, ville: Ville | null, cote: DenreeAuMarche | null, aQui: "joaillier" | "connaisseur", marchandage = 1): number {
  const pourQuiVend = cote ? Math.min(borner(cote.facteur), facteurPourQuiVend(cote)) : 1;
  const cours = valeurDeGemme(g) * pourQuiVend * auGisement(g.kind, ville, TABLES_DU_BUTIN);
  const part = aQui === "connaisseur" ? 1 : Math.min(1, (1 - PART_DU_JOAILLIER) * marchandage);
  return Math.floor(cours * part);
}

// ——— Le tirage ———

export interface SourceDeGemme {
  /** Le niveau de qui l'a taillée. */
  niveau: number;
  /** Ce que chaque sorte pèse au tirage ; absent : le poids de sa sorte. */
  poids?: (s: SorteDeGemme) => number;
  /** Une pierre sortie du sol, qui attend sa taille. */
  brute?: boolean;
  /** Combien sur mille portent une propriété. */
  magie: number;
  /** Elle ne vaut pas plus. */
  plafondCp?: number;
}

/** Une propriété que cette pierre contient ; ce qui est de son élément y vient plus souvent. */
function magieDeLaPierre(s: SorteDeGemme, rng: Rng, tables: TablesDuButin): Gemme["prop"] | null {
  const possibles = [...tables.proprietes.values()].flatMap((p) => {
    const reglages = reglagesPossibles(p.settings).filter((set) => { const n = poidsDe(p, set); return n > 0 && n <= s.capacity; });
    return reglages.map((set) => [{ key: p.key, ...(Object.keys(set).length > 0 ? { set: { ...set } } : {}) }, (elementDe(p, set) === s.element ? 12 : 1) / reglages.length] as const);
  });
  return auPoids(possibles, rng);
}

const ESSAIS = 8;
/** Une gemme de cette source ; `null` : la somme n'en achète aucune. */
export function tirerUneGemme(p: SourceDeGemme, graine: number, tables: TablesDuButin = TABLES_DU_BUTIN): Gemme | null {
  const plafond = p.plafondCp ?? Infinity;
  const rng = new SeededRng(deriveSeed(graine >>> 0, "gemme"));
  const sortes = [...tables.gemmes.values()].map((s) => [s, p.poids ? p.poids(s) : s.frequency] as const).filter(([s, n]) => n > 0 && s.value_cp / 2 <= plafond);
  for (let i = 0; i < ESSAIS; i++) {
    const s = auPoids(sortes, rng);
    if (!s) return null;
    // Chez qui en vit, une pierre fêlée se retaille ou se jette : elle ne se vend pas pour ce qu'elle n'est plus.
    const taillee = tailler({ kind: s.key, cut: "rough" }, 1 + rng.nextInt(20), Math.max(p.niveau, s.craft_min));
    const cut = p.brute || taillee.cut === "cracked" ? "rough" : taillee.cut;
    const prop = cut !== "rough" && rng.nextInt(1000) < p.magie ? magieDeLaPierre(s, rng, tables) : null;
    const g: Gemme = { kind: s.key, cut, ...(prop ? { prop } : {}) };
    if (valeurDeGemme(g, tables) <= plafond) return g;
  }
  return null;
}

// ——— L'étal ———

/** Les rangs des pierres, après ceux des pièces assemblées (`etals.ts`) : la scène retient les deux dans la même liste. */
const PREMIER_RANG = 50;
const CHEZ_LE_JOAILLIER = 3;
/** Une pierre venue de loin ne se propose que là où quelqu'un peut la payer : tant de pièces de cuivre par personne. */
const BOURSE_PAR_TETE_CP = 100;

export interface GemmeDEtal {
  rang: number;
  gem: Gemme;
}

/** Les pierres du mois : trois chez un joaillier, une au marché d'une ville, et deux brutes de plus au bord du gisement. */
export function gemmesDuMois(p: { ville: SettlementBlockData; lieu: string; jour: number; metier?: MetierDAtelier; marche?: Marche | null; ici?: Pick<Provenance, "enchantes" | "niveau" | "maitres">; entames?: readonly EtalEntame[] }): GemmeDEtal[] {
  const { ville } = p;
  if (p.metier !== undefined && p.metier !== "bijou") return [];
  if (p.marche && horsDesEtals(p.marche.precious)) return [];
  const mois = moisDuJour(p.jour);
  const pris = new Set(p.entames?.find((e) => e.lieu === p.lieu && e.mois === mois)?.pris ?? []);
  const local = new Set(gisementDe(ville));
  const venues = p.metier ? CHEZ_LE_JOAILLIER : ville.population >= 800 ? 1 : 0;
  const brutes = local.size > 0 ? 2 : 0;
  const niveau = p.ici ? niveauDeLAtelier(ville.seed, "jewel", p.ici) : 6;
  return Array.from({ length: venues + brutes }, (_, i) => i).flatMap((i) => {
    const rang = PREMIER_RANG + i;
    const brute = i >= venues;
    const gem = tirerUneGemme(
      { niveau, brute, magie: Math.min(250, p.ici?.enchantes ?? 0), poids: (s) => (local.has(s.key) ? s.frequency * 4 : brute || s.value_cp > ville.population * BOURSE_PAR_TETE_CP ? 0 : s.frequency) },
      deriveSeed(ville.seed >>> 0, "etal-des-gemmes", p.lieu, mois, i),
    );
    return gem && !pris.has(rang) ? [{ rang, gem }] : [];
  });
}

// ——— La taille ———

/** Pourquoi cette pierre ne se taille pas, en mots ; `null` : elle se taille. */
export function refusDeTailler(g: Gemme, niveau: number, tables: TablesDuButin = TABLES_DU_BUTIN): string | null {
  const s = sorteDe(g, tables);
  const [nom, e] = [nomDeGemme(g, tables), !s || s.feminine ? "e" : ""];
  if (g.cut === "cracked") return `${nom} : une pierre fêlée ne se taille plus.`;
  if (g.cut !== "rough") return `${nom} est déjà taillé${e}.`;
  return s && niveau < s.craft_min ? `${nom} demande un niveau de métier de ${s.craft_min}, et le personnage n'a que ${niveau}.` : null;
}

/** La taille, d'après le dé et le niveau de métier (spec §4.1) ; ratée, elle fêle la pierre. */
export function tailler(g: Gemme, de: number, niveau: number): Gemme {
  const f = factureDuJet(de + niveau);
  const cut: TailleDeGemme = f === null ? "cracked" : f === "crude" || f === "common" ? "cut" : f === "careful" || f === "fine" ? "fine" : "perfect";
  return { ...g, cut };
}

/** La pierre brute d'une ligne devient ce que le dé en a fait. */
export function taillerDansLeSac(inv: InventoryBlockData, id: string, faite: Gemme, nouvelId: () => string): InventoryBlockData {
  return ajouterUneGemme(oterUneGemme(inv, id), faite, nouvelId);
}

// ——— Le chaton ———

/** Combien de gemmes l'objet peut recevoir. */
export const chatonsDe = (made: ObjetFait | undefined, tables: TablesDuButin = TABLES_DU_BUTIN): number =>
  (made?.traits ?? []).reduce((n, t) => n + (tables.traits.get(t.split(":")[0]!)?.sockets ?? 0), 0);

export type IssueDuChaton = { inventaire: InventoryBlockData } | { refus: string };

/** Sertir la gemme dans l'objet ; un refus se dit en mots. */
export function sertir(inv: InventoryBlockData, p: { objet: string; gemme: string; arme: Pick<WeaponData, "isRanged"> | null; armure: boolean; nomDeLObjet?: string }, tables: TablesDuButin = TABLES_DU_BUTIN): IssueDuChaton {
  const [item, ligne] = [inv.items.find((i) => i.id === p.objet), inv.items.find((i) => i.id === p.gemme)];
  const base = item ? baseDe(item) : null;
  if (!ligne?.gem || !item || base === null) return { refus: "La gemme ou l'objet n'est plus dans le sac." };
  const [nom, pierre] = [p.nomDeLObjet ?? "Cet objet", nomDeGemme(ligne.gem, tables)];
  if (!item.made || chatonsDe(item.made, tables) === 0) return { refus: `${nom} n'a pas de chaton où sertir une gemme.` };
  if (item.made.gem) return { refus: `Le chaton est déjà pris : ${nomDeGemme(item.made.gem, tables)}.` };
  if (ligne.gem.cut === "rough") return { refus: `${pierre} : une pierre brute ne tient dans aucun chaton. Il faut d'abord la tailler.` };
  if (item.qty > 1) return { refus: `${nom} : il y en a plusieurs sur la même ligne, il faut en séparer un.` };
  const made: ObjetFait = { ...item.made, gem: ligne.gem };
  const refus = refusDeLaRecette(made, { base, arme: p.arme, armure: p.armure }, tables);
  // Un objet de l'histoire passe outre sa capacité ; sa gemme, non.
  if (refus?.cause === "over_capacity" && ligne.gem.prop) return { refus: `${nom} ne peut pas porter plus de magie : ${refus.employee} points avec cette gemme, pour une capacité de ${refus.capacite}.` };
  if (refus && refus.cause !== "over_capacity" && ligne.gem.prop) {
    const propre = tables.proprietes.get(ligne.gem.prop.key)?.name ?? ligne.gem.prop.key;
    return { refus: refus.cause === "same_family" ? `${nom} a déjà une magie de cette sorte (${propre}).` : `La magie de cette gemme (${propre}) n'agit pas sur un objet de ce genre.` };
  }
  const sans = oterUneGemme(inv, p.gemme);
  return { inventaire: { ...sans, items: sans.items.map((i) => (i.id === p.objet ? { ...i, made } : i)) } };
}

/** Retirer la gemme, sans perte. */
export function dessertir(inv: InventoryBlockData, objet: string, nouvelId: () => string): IssueDuChaton {
  const item = inv.items.find((i) => i.id === objet);
  if (!item?.made?.gem) return { refus: "Aucune gemme n'est sertie dans cet objet." };
  const { gem, ...made } = item.made;
  return { inventaire: ajouterUneGemme({ ...inv, items: inv.items.map((i) => (i.id === objet ? { ...i, made } : i)) }, gem, nouvelId) };
}

// ——— La phrase ———

export type GesteDeGemme = { kind: "tailler"; gemId: string } | { kind: "sertir"; gemId: string; itemId: string } | { kind: "dessertir"; itemId: string };

/** « Une pierre de bonne taille » n'est pas un geste. */
const TAILLER = / (?:je|on|nous|vais|veux|peux|et) taill(?:e|er|ons) /;
const SERTIR = / (?:serti(?:s|r|ssons)|enchass(?:e|er|ons)) /;
const RETIRER = / (?:desserti(?:s|r|ssons)|retir(?:e|er|ons)|ot(?:e|er|ons)|enlev(?:e|er|ons)) /;
const NOMS_DE_GEMMES = ["gemme", "joyau", ...SORTES_DE_GEMMES.map((s) => motsDe(s.name).trim())];

/** La phrase parle-t-elle de tailler, de sertir ou de dessertir une gemme ? Sans le sac : le moteur s'en charge, aucun test à demander. */
export function parleDeGemme(texte: string): boolean {
  const t = motsDe(texte);
  if (SERTIR.test(t) || / desserti/.test(t)) return true;
  return (TAILLER.test(t) || RETIRER.test(t)) && NOMS_DE_GEMMES.some((n) => t.includes(` ${n} `));
}

/** « Je taille le rubis », « je sertis la perle dans l'épée », « je retire la gemme de l'épée ». `null` : la phrase n'en parle pas. */
export function lireUnGesteDeGemme(
  texte: string,
  sac: { gemmes: readonly { id: string; nom: string; kind: string }[]; objets: readonly { id: string; noms: string[] }[] },
  tables: TablesDuButin = TABLES_DU_BUTIN,
): GesteDeGemme | null {
  const t = motsDe(texte);
  const geste = TAILLER.test(t) ? "tailler" : SERTIR.test(t) ? "sertir" : RETIRER.test(t) ? "dessertir" : null;
  if (!geste) return null;
  const nommee = trouverParLeNom(texte, sac.gemmes.map((g) => ({ g, noms: [g.nom] })))?.g ?? trouverParLeNom(texte, sac.gemmes.map((g) => ({ g, noms: [tables.gemmes.get(g.kind)?.name ?? "pierre"] })))?.g;
  const seule = / (?:gemme|pierre) /.test(t) && sac.gemmes.length === 1 ? sac.gemmes[0] : undefined;
  const gemme = nommee ?? seule;
  if (geste === "tailler") return gemme ? { kind: "tailler", gemId: gemme.id } : null;
  const objet = trouverParLeNom(texte, sac.objets);
  if (!objet) return null;
  if (geste === "sertir") return gemme ? { kind: "sertir", gemId: gemme.id, itemId: objet.id } : null;
  // « Je retire mon casque » n'est pas dessertir : il faut nommer la pierre.
  const dite = / pierre /.test(t) || NOMS_DE_GEMMES.some((n) => t.includes(` ${n} `));
  return dite || / desserti/.test(t) ? { kind: "dessertir", itemId: objet.id } : null;
}

/** Les phrases des boutons ; `lireUnGesteDeGemme` les relit. */
export const PHRASES_DE_GEMME = {
  tailler: (gemme: string) => `Je taille la gemme : ${gemme}.`,
  sertir: (gemme: string, objet: string) => `Je sertis la gemme ${gemme} dans : ${objet}.`,
  dessertir: (objet: string) => `Je retire la gemme de : ${objet}.`,
};
