import { SeededRng } from "../../dice/rng";
import { lireRarete } from "../../rules/fabrication";
import { figureDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import type { InfoboxBlockData } from "../../schemas/blocks/infobox";
import type { InventoryItem } from "../../schemas/blocks/inventory";
import type { BlockReference } from "../../schemas/blocks/reference";
import type { TextBlockData } from "../../schemas/blocks/text";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import { artefactDuResume, auFeminin, avecArticle, pratiquaitLaMagie, type Artefact, type GenreDArtefact } from "./artefacts";
import { legendeDuResume } from "./legendes";

/**
 * V4-51 (spec `histoire-du-monde.md` §21) — ce qu'un artefact EST et ce qu'on
 * en DIT : deux valeurs séparées. Sa puissance vient de qui l'a porté, de ce
 * pour quoi il servait et de son âge ; sa renommée, des légendes et des récits
 * que chaque peuple garde. Une épée ordinaire peut valoir une guerre, un objet
 * puissant dormir oublié.
 *
 * Aucun chiffre de règle ici (règle 8) : la puissance choisit une fiche
 * d'objet magique du ruleset de la partie, par sa rareté, et cette fiche dit
 * seule ce que l'objet fait. Rien n'est stocké (règle 16) : tout se redéduit,
 * à graine fixe, du résumé de l'histoire. Module PUR.
 */

// ——— Ce qu'il est, ce qu'on en dit ———

/** Pourquoi l'objet a été fait. */
export const BUTS = ["vaincre", "proteger", "regner", "guerir", "sceller"] as const;
export type But = (typeof BUTS)[number];

/** 0 : aucune magie ; puis les raretés du SRD, de peu commun (1) à légendaire (4). */
export type Puissance = 0 | 1 | 2 | 3 | 4;
/** 0 : oublié ; 1 : connu de sa ville ; 2 : de son pays ; 3 : de tout un peuple ; 4 : de tous. */
export type Renommee = 0 | 1 | 2 | 3 | 4;

export interface NatureDArtefact {
  /** Qui l'a porté pratiquait la magie. */
  mage: boolean;
  but: But;
  puissance: Puissance;
  renommee: Renommee;
}

/** Ce que la nature d'un artefact lit du résumé ; un résumé ancien n'a pas tout. */
export type HistoireDesArtefacts = Pick<HistorySummary, "artefacts" | "figures" | "legends" | "accounts" | "erased" | "present" | "mages"> & { presentYear?: number };

/** À quoi sert un objet de ce genre : le premier but, sept fois sur dix. */
const BUTS_DU_GENRE: Readonly<Record<GenreDArtefact, readonly [But, But]>> = {
  epee: ["vaincre", "proteger"],
  relique: ["guerir", "sceller"],
  couronne: ["regner", "proteger"],
  baton: ["proteger", "vaincre"],
  armure: ["proteger", "vaincre"],
  livre: ["guerir", "sceller"],
  instrument: ["vaincre", "regner"],
  sceau: ["regner", "sceller"],
};

/** Sur cent artefacts, combien ont une magie : selon que leur figure la pratiquait, et ce que l'âge et le renom du fait y ajoutent. */
const MAGIQUES_POUR_CENT = { ordinaire: 25, mage: 90, faitMajeur: 10, millenaire: 10 } as const;
/** La force de cette magie, en parts : peu commun, rare, très rare, légendaire. */
const RANGS_ORDINAIRES = [55, 33, 10, 2] as const;
const RANGS_D_UN_MAGE = [15, 40, 30, 15] as const;
/** Un fait majeur : l'importance à partir de laquelle il fait une légende (`IMPORTANCE_DE_LA_LEGENDE`). */
const FAIT_MAJEUR = 8;

interface Contexte {
  figures: ReadonlyMap<string, ReturnType<typeof figureDuResume>>;
  /** Par figure, et par fait : combien la légende grossit. */
  legendes: ReadonlyMap<string, number>;
  recits: ReadonlySet<string>;
  effaces: ReadonlySet<string>;
}
const contextes = new WeakMap<object, Contexte>();

function contexteDe(h: HistoireDesArtefacts): Contexte {
  const connu = contextes.get(h);
  if (connu) return connu;
  const legendes = (h.legends ?? []).map(legendeDuResume);
  const c: Contexte = {
    figures: new Map((h.figures ?? []).map(figureDuResume).map((f) => [f.id, f])),
    legendes: new Map(legendes.flatMap((l) => [[l.factId, l.grossi] as const, ...(l.figureId ? [[l.figureId, l.grossi] as const] : [])])),
    recits: new Set((h.accounts ?? []).map((r) => r[0])),
    effaces: new Set((h.erased ?? []).filter((e) => e[0] === 0).map((e) => e[1])),
  };
  contextes.set(h, c);
  return c;
}

/** La nature d'un artefact. Les tirages se font toujours tous, dans le même ordre : régler une chance ne déplace pas les autres. */
export function natureDe(a: Artefact, seed: number, h: HistoireDesArtefacts): NatureDArtefact {
  const c = contexteDe(h);
  const rng = new SeededRng(deriveSeed(seed, "history:artefact", a.id));
  const [dBut, dMagie, dRang, dRenom] = [rng.nextInt(10), rng.nextInt(100), rng.nextInt(100), rng.nextInt(4)];
  const figure = a.figureId ? c.figures.get(a.figureId) : undefined;
  // V4-42 : l'histoire dit qui était mage ; un résumé plus ancien le tire encore.
  const estMage = (id: string, role: Parameters<typeof pratiquaitLaMagie>[2]) => (h.mages ? h.mages.includes(id) : pratiquaitLaMagie(seed, id, role));
  const mage = figure ? estMage(figure.id, figure.role) : a.genre === "couronne" && a.stateId !== null && estMage(a.stateId, "royaume");
  const majeur = (figure?.importance ?? 0) >= FAIT_MAJEUR;
  const age = (h.presentYear ?? a.year) - a.year;

  const chance = (mage ? MAGIQUES_POUR_CENT.mage : MAGIQUES_POUR_CENT.ordinaire) + (majeur ? MAGIQUES_POUR_CENT.faitMajeur : 0) + (age >= 1_000 ? MAGIQUES_POUR_CENT.millenaire : 0);
  let puissance: Puissance = 0;
  if (dMagie < chance) {
    let reste = dRang;
    puissance = (1 + (mage ? RANGS_D_UN_MAGE : RANGS_ORDINAIRES).findIndex((part) => (reste -= part) < 0)) as Puissance;
  }

  // Ce qu'on en dit ne regarde jamais ce qu'il est.
  const faits = figure?.events ?? (a.genre === "couronne" ? [`state_fall:${a.year}:${a.stateId ?? ""}`] : []);
  const legende = Math.max(a.figureId ? (c.legendes.get(a.figureId) ?? 0) : 0, ...faits.map((f) => c.legendes.get(f) ?? 0));
  let renom = (a.genre === "couronne" ? 1 : 0) + (majeur ? 1 : 0) + (faits.some((f) => c.recits.has(f)) ? 1 : 0) + (legende > 0 ? 1 : 0) + (legende >= 2 ? 1 : 0) + [-1, 0, 0, 1][dRenom]!;
  // La maison effacée emporte ses objets dans l'oubli (V4-45).
  if (figure?.houseId && c.effaces.has(figure.houseId)) renom -= 2;
  return { mage, but: BUTS_DU_GENRE[a.genre][dBut < 7 ? 0 : 1], puissance, renommee: Math.min(4, Math.max(0, renom)) as Renommee };
}

/** Les artefacts qui portent une vraie magie : eux seuls marquent la terre (V4-99) et maudissent un lieu (V4-240). */
export function artefactsMagiques(seed: number, h: HistoireDesArtefacts): Artefact[] {
  return (h.artefacts ?? []).map(artefactDuResume).filter((a) => natureDe(a, seed, h).puissance > 0);
}

// ——— De l'origine aux propriétés du ruleset ———

/** Une fiche du ruleset qui convient : sa clé, ses buts et, pour une arme ou une armure, l'objet qui la porte. */
type Convient = readonly [cle: string, buts: readonly But[], base?: string];

/**
 * La table (spec §21.3) : ce que peut être un artefact de ce genre. Des clés
 * du SRD, jamais une valeur ; la rareté se lit sur la fiche de la partie, et
 * une clé que son ruleset n'a pas est ignorée.
 */
export const PROPRIETES: Readonly<Record<GenreDArtefact, readonly Convient[]>> = {
  epee: [
    ["weapon-1", ["vaincre"]], ["weapon-of-warning", ["proteger"]],
    ["weapon-2", ["vaincre"]], ["flame-tongue", ["vaincre"]], ["dragon-slayer", ["vaincre"]], ["giant-slayer", ["vaincre"]], ["sword-of-wounding", ["vaincre"]], ["sun-blade", ["proteger"], "longsword"],
    ["weapon-3", ["vaincre"]], ["frost-brand", ["proteger"]], ["dancing-sword", ["vaincre"]], ["nine-lives-stealer", ["vaincre"]], ["sword-of-sharpness", ["vaincre"]],
    ["holy-avenger", ["proteger"]], ["defender", ["proteger"]], ["luck-blade", ["proteger"]], ["vorpal-sword", ["vaincre"]],
  ],
  armure: [
    ["mithral-armor", ["proteger"]], ["adamantine-armor", ["proteger", "vaincre"]],
    ["armor-1", ["proteger"]], ["armor-of-resistance", ["proteger"]], ["armor-of-vulnerability", ["vaincre"]], ["elven-chain", ["proteger"], "chain-mail"],
    ["armor-2", ["proteger"]], ["demon-armor", ["vaincre"]], ["dwarven-plate", ["proteger"], "plate-armor"], ["dragon-scale-mail", ["proteger"], "scale-mail"],
    ["armor-3", ["proteger"]], ["armor-of-invulnerability", ["proteger"], "plate-armor"], ["plate-armor-of-etherealness", ["vaincre"], "plate-armor"],
  ],
  baton: [
    ["staff-of-the-python", ["proteger", "vaincre"], "quarterstaff"],
    ["staff-of-charming", ["proteger"], "quarterstaff"], ["staff-of-healing", ["proteger"], "quarterstaff"], ["staff-of-the-woodlands", ["proteger"], "quarterstaff"], ["staff-of-swarming-insects", ["vaincre"], "quarterstaff"], ["staff-of-withering", ["vaincre"], "quarterstaff"],
    ["staff-of-power", ["proteger", "vaincre"], "quarterstaff"], ["staff-of-fire", ["vaincre"], "quarterstaff"], ["staff-of-frost", ["vaincre"], "quarterstaff"], ["staff-of-striking", ["vaincre"], "quarterstaff"], ["staff-of-thunder-and-lightning", ["vaincre"], "quarterstaff"],
    ["staff-of-the-magi", ["proteger", "vaincre"], "quarterstaff"],
  ],
  couronne: [
    ["circlet-of-blasting", ["proteger"]], ["headband-of-intellect", ["regner"]], ["helm-of-telepathy", ["regner"]], ["helm-of-comprehending-languages", ["regner"]],
    ["helm-of-teleportation", ["regner", "proteger"]],
    ["helm-of-brilliance", ["regner", "proteger"]],
  ],
  relique: [
    ["periapt-of-health", ["guerir"]], ["periapt-of-wound-closure", ["guerir"]], ["brooch-of-shielding", ["sceller"]],
    ["amulet-of-health", ["guerir"]], ["periapt-of-proof-against-poison", ["guerir"]], ["necklace-of-prayer-beads", ["guerir", "sceller"]],
    ["amulet-of-the-planes", ["sceller"]], ["candle-of-invocation", ["guerir", "sceller"]],
    ["scarab-of-protection", ["guerir", "sceller"]], ["talisman-of-pure-good", ["guerir"]], ["talisman-of-ultimate-evil", ["sceller"]],
  ],
  livre: [
    ["manual-of-bodily-health", ["guerir"]], ["manual-of-gainful-exercise", ["guerir"]], ["manual-of-quickness-of-action", ["guerir"]], ["manual-of-golems", ["sceller"]],
    ["tome-of-clear-thought", ["sceller"]], ["tome-of-leadership-and-influence", ["sceller"]], ["tome-of-understanding", ["guerir", "sceller"]],
  ],
  instrument: [
    ["pipes-of-haunting", ["vaincre"]], ["pipes-of-the-sewers", ["regner"]],
    ["horn-of-blasting", ["vaincre"]], ["horn-of-valhalla-1", ["regner"]], ["horn-of-valhalla-2", ["regner"]],
    ["horn-of-valhalla-3", ["vaincre", "regner"]],
    ["horn-of-valhalla-4", ["vaincre", "regner"]],
  ],
  sceau: [
    ["ring-of-mind-shielding", ["regner"]], ["ring-of-warmth", ["sceller"]],
    ["ring-of-protection", ["regner"]], ["ring-of-spell-storing", ["sceller"]], ["ring-of-free-action", ["regner"]],
    ["ring-of-telekinesis", ["regner"]], ["ring-of-regeneration", ["sceller"]],
    ["ring-of-spell-turning", ["regner", "sceller"]], ["ring-of-djinni-summoning", ["sceller"]],
  ],
};

/** L'objet sous l'artefact, tel qu'on le voit : une fiche d'équipement du SRD, ou un simple nom. */
const ORDINAIRE: Readonly<Record<GenreDArtefact, readonly string[] | { label: string }>> = {
  epee: ["longsword", "greatsword"],
  armure: ["chain-mail", "scale-mail", "plate-armor"],
  baton: ["quarterstaff"],
  livre: ["book"],
  instrument: ["horn"],
  relique: ["reliquary"],
  couronne: { label: "Couronne" },
  sceau: { label: "Sceau" },
};

const RANG_DE_RARETE: Readonly<Record<string, Puissance>> = { uncommon: 1, rare: 2, very_rare: 3, legendary: 4 };

/** Ce que le serveur donne : la rareté écrite sur chaque fiche d'objet magique du ruleset de la partie. */
export type RaretesDuRuleset = ReadonlyMap<string, string | null>;

/** Toutes les fiches de la table, pour les lire en une fois. */
export const CLES_DES_PROPRIETES: readonly string[] = [...new Set(Object.values(PROPRIETES).flatMap((l) => l.map(([cle]) => cle)))];

/** Les fiches qu'un artefact de ce genre peut recevoir. */
export const clesDuGenre = (genre: GenreDArtefact): string[] => PROPRIETES[genre].map(([cle]) => cle);

/** La forme de jeu d'un artefact : ce qu'on en voit, et sa fiche magique s'il en a une. */
export interface FormeDeJeu {
  /** L'objet tel qu'on le voit, sans rien savoir. */
  vue: { ref: BlockReference } | { label: string };
  /** L'objet tel qu'il est. Sans magie, c'est ce qu'on voit. */
  vraie: { ref: BlockReference; magic?: BlockReference } | { label: string };
  /** La fiche magique ; `null` : un objet ordinaire. */
  propriete: string | null;
}

/**
 * La forme de jeu : la fiche de la rareté que demande sa puissance, qui sert
 * son but si possible. Sans fiche de cette rareté dans le ruleset, une plus
 * modeste ; sans aucune, l'objet est ordinaire. Jamais une plus forte.
 */
export function formeDeJeu(a: Artefact, nature: NatureDArtefact, seed: number, raretes: RaretesDuRuleset): FormeDeJeu {
  const rng = new SeededRng(deriveSeed(seed, "history:artefact-forme", a.id));
  const [dBase, dFiche] = [rng.nextInt(1_000), rng.nextInt(1_000)];
  const regle = (key: string): BlockReference => ({ kind: "rule", key });
  const ordinaire = ORDINAIRE[a.genre];
  const base = "label" in ordinaire ? null : ordinaire[dBase % ordinaire.length]!;
  const rangDe = (cle: string) => RANG_DE_RARETE[lireRarete(raretes.get(cle)) ?? ""] ?? 0;
  for (let rang: number = nature.puissance; rang > 0; rang--) {
    const duRang = PROPRIETES[a.genre].filter(([cle]) => rangDe(cle) === rang);
    const duBut = duRang.filter(([, buts]) => buts.includes(nature.but));
    const choix = duBut.length > 0 ? duBut : duRang;
    if (choix.length === 0) continue;
    const [cle, , exige] = choix[dFiche % choix.length]!;
    const porte = a.genre === "epee" || a.genre === "armure" || a.genre === "baton" ? (exige ?? base) : null;
    if (porte !== null) return { vue: { ref: regle(porte) }, vraie: { ref: regle(porte), magic: regle(cle) }, propriete: cle };
    return { vue: vueOrdinaire(ordinaire, base), vraie: { ref: regle(cle) }, propriete: cle };
  }
  const vue = vueOrdinaire(ordinaire, base);
  return { vue, vraie: vue, propriete: null };
}

function vueOrdinaire(ordinaire: (typeof ORDINAIRE)[GenreDArtefact], base: string | null): FormeDeJeu["vue"] {
  return "label" in ordinaire ? { label: ordinaire.label } : { ref: { kind: "rule", key: base! } };
}

/**
 * La ligne du sac et son secret (V4-95) : on tient l'objet et l'on sait son
 * nom ; ce qu'il est reste à découvrir. Un objet sans magie a aussi son
 * secret : sans quoi l'absence de secret dirait qu'il est ordinaire (règle 5).
 */
export function ligneEtSecret(a: Artefact, forme: FormeDeJeu, p: { id: string; page: string | null }): { ligne: InventoryItem; secret: FormeDeJeu["vraie"] } {
  return {
    ligne: { id: p.id, qty: 1, identified: false, artefact: { id: a.id, name: a.name, ...(p.page ? { page: p.page } : {}) }, ...forme.vue },
    secret: forme.vraie,
  };
}

// ——— Qui le veut ———

export type GenreDePretendant = "maison" | "clerge" | "etat" | "collection";
export interface Pretendant {
  genre: GenreDePretendant;
  /** La maison, la religion, l'État ou la ville. */
  id: string;
  nom: string;
  /** Les villes où l'on a de ses gens. */
  siteIds: string[];
}

/** À partir de cette renommée, qui porte l'objet se fait remarquer. */
export const RENOMMEE_CONVOITEE: Renommee = 2;

/**
 * Les prétendant·es d'un artefact, d'après sa RENOMMÉE et jamais d'après sa
 * puissance : personne pour un objet oublié, trois au plus. Pour une lignée,
 * la couronne sans magie vaut un trône.
 */
export function pretendantsDe(a: Artefact, nature: NatureDArtefact, world: Pick<AbstractWorld, "seed" | "sites" | "states"> & Partial<Pick<AbstractWorld, "religions">>, h: HistoireDesArtefacts): Pretendant[] {
  if (nature.renommee === 0) return [];
  const figures = contexteDe(h).figures;
  const figure = a.figureId ? figures.get(a.figureId) : undefined;
  const site = world.sites.find((s) => s.id === a.siteId);
  const etat = world.states.find((s) => s.id === a.stateId) ?? world.states.find((s) => s.id === site?.stateId);
  const villesDe = (stateId: string | null | undefined) => world.sites.filter((s) => stateId != null && s.stateId === stateId).map((s) => s.id);
  // La maison de la figure ; pour une couronne, celle d'une figure de ce royaume.
  const heritiere = figure?.houseId ? figure : [...figures.values()].find((f) => a.genre === "couronne" && f.stateId === a.stateId && f.houseId !== null);
  const religion = world.religions?.find((r) => r.id === site?.religionId);
  const sacre = a.genre === "relique" || a.genre === "livre" || nature.but === "guerir" || nature.but === "sceller";

  const candidats: Pretendant[] = [];
  if (heritiere?.houseId && heritiere.houseName && etat) candidats.push({ genre: "maison", id: heritiere.houseId, nom: `la maison ${heritiere.houseName}`, siteIds: villesDe(etat.id) });
  if (religion && sacre) candidats.push({ genre: "clerge", id: religion.id, nom: `le clergé (${religion.name})`, siteIds: world.sites.filter((s) => s.religionId === religion.id).map((s) => s.id) });
  if (etat) candidats.push({ genre: "etat", id: etat.id, nom: etat.name, siteIds: villesDe(etat.id) });
  // Une personne qui collectionne, dans l'une des plus grandes villes.
  const grandes = [...world.sites].sort((x, y) => y.settlement.population - x.settlement.population || x.id.localeCompare(y.id)).slice(0, 12);
  if (grandes.length > 0) {
    const ville = grandes[new SeededRng(deriveSeed(world.seed, "history:collection", a.id)).nextInt(grandes.length)]!;
    candidats.push({ genre: "collection", id: `collection:${ville.id}`, nom: `une personne qui collectionne, à ${ville.name}`, siteIds: [ville.id] });
  }
  return candidats.slice(0, Math.min(3, nature.renommee));
}

// ——— Ce qu'en dit la page ———

const RUMEUR_DU_BUT: Readonly<Record<But, (elle: boolean) => string>> = {
  vaincre: () => "qui l'a en main ne perd pas",
  proteger: () => "aucun coup n'atteint qui l'a avec soi",
  regner: () => "on ne désobéit pas à qui l'a en sa possession",
  guerir: () => "son seul contact guérit",
  sceller: (elle) => `${elle ? "elle" : "il"} tient enfermé ce qui ne doit pas sortir`,
};

/** Ce qu'on en dit, vrai ou faux : la rumeur grossit avec la renommée, jamais avec la magie de l'objet. */
export function ceQuOnDitDeLArtefact(a: Artefact, nature: NatureDArtefact): string {
  const elle = auFeminin(a.genre);
  switch (nature.renommee) {
    case 0:
      return `On ne raconte rien ${dArticle(a)} : l'objet est tombé dans l'oubli.`;
    case 1:
      return `On se souvient encore ${dArticle(a)} dans sa ville, sans en dire grand-chose.`;
    case 2:
      return `On parle ${dArticle(a)} dans tout le pays. Certains disent que ${RUMEUR_DU_BUT[nature.but](elle)}.`;
    default:
      return `Tout le monde connaît ${avecArticle(a)}. On jure que ${RUMEUR_DU_BUT[nature.but](elle)}${nature.renommee === 4 ? ", et que des guerres ont commencé pour moins que cela" : ""}.`;
  }
}

/** « de l'épée… », « de la couronne… », « du sceau… ». */
const dArticle = (a: Artefact): string => `de ${avecArticle(a)}`.replace(/^de le /, "du ");

const phrase = (texte: string, id: string, niveau: "public" | "gm"): TextBlockData["segments"][number] => ({ id, blockType: "paragraph", visibility: { level: niveau, scopeId: null }, align: "left", content: [{ t: "text", v: texte }] });
const bloc = (segments: TextBlockData["segments"]): TextBlockData => ({ __v: 1, dropCap: false, segments }) as TextBlockData;

/** Le bloc lisible de la page : ce qu'on en dit. */
export const blocDeCeQuOnDit = (a: Artefact, nature: NatureDArtefact): TextBlockData => bloc([phrase(ceQuOnDitDeLArtefact(a, nature), "dit", "public")]);

const RENOMMEE_FR: Readonly<Record<Renommee, string>> = { 0: "Oublié", 1: "Connu de sa ville", 2: "Connu de son pays", 3: "Connu de tout un peuple", 4: "Connu de tous" };
const BUT_FR: Readonly<Record<But, string>> = { vaincre: "Vaincre", proteger: "Protéger", regner: "Régner", guerir: "Guérir", sceller: "Sceller" };

/** Ce que l'infobox réservée au MJ dit de plus : ce que l'objet est, et qui le veut. `proprietes` : le nom de sa fiche magique. */
export function entreesDeLaNature(nature: NatureDArtefact, pretendants: readonly Pretendant[], propriete: string | null): InfoboxBlockData["entries"] {
  return [
    { label: "Ce qu'il est", value: propriete ?? "Un objet ordinaire, sans magie" },
    ...(nature.mage ? [{ label: "Origine", value: "Une figure qui pratiquait la magie" }] : []),
    { label: "Fait pour", value: BUT_FR[nature.but] },
    { label: "Renommée", value: RENOMMEE_FR[nature.renommee] },
    ...(pretendants.length > 0 ? [{ label: "Qui le veut", value: pretendants.map((p) => p.nom).join(" ; ") }] : []),
  ];
}

/** Ce que la page apprend quand le personnage découvre la vraie nature de l'objet, à la suite de ce qu'on en disait. */
export function paragrapheDeLaNature(nom: string, propriete: string | null): TextBlockData["segments"][number] {
  return phrase(propriete ? `Ce qu'il est vraiment : ${nom}, ${propriete}.` : `Ce qu'il est vraiment : ${nom} n'a aucune magie. Sa valeur est dans son histoire.`, "nature", "public");
}
