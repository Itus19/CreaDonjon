import { SeededRng, type Rng } from "../dice/rng";
import { nomPropre } from "../plume/nomDObjet";
import { deriveSeed } from "../worldgen/seed";
import { BASES, type BaseDeButin } from "./bases";
import { traitConvient, traitsDeLaFacture, valeurDe } from "./objetAssemble";
import { poidsDe, reglagesPossibles, type Reglages } from "./proprietes";
import { auPoids, penchantPour, tirerUneFacture, tirerUneMatiere, tirerUnArtisan, tirerUnEnchanteur, type Provenance } from "./provenance";
import { poidsDeMagie } from "./rarete";
import { FACTURES, type Facture, type ObjetFait } from "./recette";
import { tirerUneGemme } from "./gemmes";
import { posesDeBase, refusDeLaRecette } from "./refus";
import { TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/**
 * V4-404 (specs/butin-procedural.md §8, ADR 0218) — tirer un objet, étape par étape : base, matière, facture,
 * enchantements, défauts, nom. Module PUR : même source, même graine, même objet. Le niveau d'un objet est celui de qui
 * l'a fait ou de qui le porte, jamais celui du personnage : rien ici ne le reçoit.
 */
export interface SourceDeButin {
  /** Les bases possibles ; une clé que `BASES` ignore ne se tire pas. */
  bases: readonly string[];
  provenance: Provenance;
  /** Le niveau de qui possède l'objet, ou le rang de ce qu'il paie : on ne porte pas l'ouvrage d'un apprenti au niveau 12. */
  niveau?: number;
  /** Sa fortune, de −2 (sans le sou) à 3 (noble) : elle choisit son artisan. */
  fortune?: number;
  /** `town:<id>@<année>` ou `figure:<id>` : gardé seulement sur un objet qui a de la magie. */
  origine?: string;
  /** Qui donne l'objet sait ce qu'il est (une récompense annoncée). */
  connu?: true;
  /** Combien de points de magie y mettre, quand c'est la rareté qu'on demande ; sinon, au hasard sous ce que l'enchanteur sait faire. */
  points?: number;
}

export interface ObjetTire {
  base: BaseDeButin;
  made: ObjetFait;
  /** Sa valeur neuve, en pièces de cuivre (recalculable : `valeurDe`). */
  valeurCp: number;
}

const PAR_CRAN_DE_FORTUNE = 2;
/** Un défaut sur sept objets enchantés : il rend de la place à la magie. */
const UN_DEFAUT_SUR = 7;
const PROPRIETES_MAX = 4;
/** La pierre qu'un artisan met à son ouvrage : 45 po au plus au niveau 3, 720 au niveau 12. */
const PIERRE_PAR_NIVEAU_CARRE_CP = 500;

/** L'artisan de cette source : celui de la ville, ou mieux si le niveau et la bourse le demandent. */
function artisansDe(s: SourceDeButin): Provenance {
  const [niveau, fortune] = [s.niveau ?? 0, s.fortune ?? 0];
  const p = s.provenance;
  return {
    ...p,
    niveau: Math.max(1, Math.max(p.niveau, niveau) + fortune * PAR_CRAN_DE_FORTUNE),
    // Qui a vécu des aventures en a gardé quelque chose ; une ville sans magie n'en donne à personne.
    enchantes: Math.min(900, Math.round(p.enchantes * (1 + niveau / 4 + Math.max(0, fortune) / 2))),
    niveauEnchanteur: p.enchantes > 0 ? Math.max(p.niveauEnchanteur, niveau) : 0,
  };
}

/** Le plus de points de magie qu'on sache mettre dans un objet, à ce niveau : 15 (légendaire) au niveau 20. */
const pointsDuNiveau = (niveau: number): number => Math.max(1, Math.round(niveau * 0.75));

const avec = (key: string, set: Reglages, connu: boolean) => ({ key, ...(Object.keys(set).length > 0 ? { set: { ...set } } : {}), ...(connu ? { known: true as const } : {}) });

/** Un choix au hasard parmi les traits de facture qui vont à cette base ; jamais deux fois le même. */
function tirerDesTraits(base: BaseDeButin, facture: Facture, rng: Rng, tables: TablesDuButin): string[] {
  // « Orné » grave un événement du monde : il attend qu'on sache lequel (V4-410).
  const libres = [...tables.traits.values()].filter((t) => t.key !== "ornate" && traitConvient(t, base.key, base.arme, base.armure));
  const pris: typeof libres = [];
  while (pris.length < traitsDeLaFacture(facture) && libres.length > 0) {
    const t = libres.splice(rng.nextInt(libres.length), 1)[0]!;
    // Allégé et lesté à la fois : non.
    if (t.weight_mult === undefined || !pris.some((x) => x.weight_mult !== undefined)) pris.push(t);
  }
  return pris.map((t) => t.key);
}

/** Les propriétés, l'une après l'autre, tant qu'il reste des points et de la place ; ce que la ville aime vient plus souvent. */
function enchanter(brut: ObjetFait, base: BaseDeButin, s: SourceDeButin, niveau: number, rng: Rng, tables: TablesDuButin): ObjetFait {
  const lu = { base: base.key, arme: base.arme, armure: base.armure };
  const connu = s.connu === true;
  let made = brut;
  if (rng.nextInt(UN_DEFAUT_SUR) === 0) {
    const defauts = [...tables.defauts.values()].flatMap((d) => reglagesPossibles(d.settings).map((set) => ({ ...made, flaws: [avec(d.key, set, connu)] }))).filter((m) => refusDeLaRecette(m, lu, tables) === null);
    if (defauts.length > 0) made = defauts[rng.nextInt(defauts.length)]!;
  }
  const poses = posesDeBase(base.key, base.arme, base.armure);
  let reste = s.points ?? 1 + rng.nextInt(pointsDuNiveau(niveau));
  while (reste > 0 && (made.props?.length ?? 0) < PROPRIETES_MAX) {
    const possibles = [...tables.proprietes.values()].flatMap((p) => {
      if (!p.tags.some((t) => poses.includes(t))) return [];
      const reglages = reglagesPossibles(p.settings).filter((set) => {
        const poids = poidsDe(p, set);
        return poids > 0 && poids <= reste && refusDeLaRecette({ ...made, props: [...(made.props ?? []), avec(p.key, set, connu)] }, lu, tables) === null;
      });
      // Une propriété à dix réglages ne compte pas dix fois ; ce qui pèse vient plus souvent que ce qui amuse.
      return reglages.map((set) => [{ p, set }, (penchantPour(s.provenance, p, set) * poidsDe(p, set)) / reglages.length] as const);
    });
    const choix = auPoids(possibles, rng);
    if (!choix) break;
    made = { ...made, props: [...(made.props ?? []), avec(choix.p.key, choix.set, connu)] };
    reste -= poidsDe(choix.p, choix.set);
  }
  // Rien n'y tenait : un objet ordinaire n'a pas de défaut magique.
  return made.props?.length ? made : brut;
}

/** Tire un objet ; `null` : aucune des bases n'est connue. */
export function tirerUnObjet(source: SourceDeButin, graine: number, tables: TablesDuButin = TABLES_DU_BUTIN): ObjetTire | null {
  const bases = source.bases.flatMap((k) => BASES.get(k) ?? []);
  if (bases.length === 0) return null;
  // Un tirage par étape : une matière de plus dans les tables ne change pas la facture des objets d'hier.
  const de = (etape: string) => new SeededRng(deriveSeed(graine >>> 0, "objet", etape));
  const base = bases[de("base").nextInt(bases.length)]!;
  const p = artisansDe(source);

  const artisan = tirerUnArtisan(p, de("artisan"));
  const matiere = tirerUneMatiere(p, base.key, artisan, de("matiere"), tables);
  const enchanteur = tirerUnEnchanteur(p, de("enchanteur"));
  const rng = de("facture");
  const factures = [tirerUneFacture(artisan, rng), tirerUneFacture(artisan, rng), tirerUneFacture(artisan, rng)];
  // On n'enchante pas n'importe quoi : la plus belle pièce de trois, courante au moins.
  const craft = enchanteur === null ? factures[0]! : FACTURES[Math.max(1, ...factures.map((f) => FACTURES.indexOf(f)))]!;

  const traits = tirerDesTraits(base, craft, de("traits"), tables);
  const brut: ObjetFait = { material: matiere.key, craft, ...(traits.length > 0 ? { traits } : {}), seed: graine >>> 0 };
  const fait = enchanteur === null ? brut : enchanter(brut, base, source, enchanteur, de("enchantements"), tables);
  // V4-430 : un chaton sur trois porte déjà sa pierre, à la mesure de qui a fait l'objet ; elle est sans magie.
  const auChaton = de("chaton");
  const gem = (fait.traits ?? []).includes("socketed") && auChaton.nextInt(3) === 0 ? tirerUneGemme({ niveau: artisan, magie: 0, plafondCp: artisan * artisan * PIERRE_PAR_NIVEAU_CARRE_CP }, auChaton.nextInt(0x7fffffff), tables) : null;
  const nom = nomPropre(fait, p.langue, tables);
  const made: ObjetFait = { ...fait, ...(gem && gem.cut !== "rough" ? { gem } : {}), ...(source.origine && fait.props ? { origin: source.origine } : {}), ...(nom ? { name: nom } : {}), ...(source.connu && fait.props ? { read: true } : {}) };
  return { base, made, valeurCp: valeurDe({ id: "tirage", qty: 1, ref: { kind: "rule", key: base.key }, made }, base.prixCp, tables) };
}

/** Le meilleur objet qui ne dépasse pas cette somme, parmi quelques tirages ; `null` : la somme n'achète rien. */
export function tirerSousLaValeur(source: SourceDeButin, plafondCp: number, graine: number, tables: TablesDuButin = TABLES_DU_BUTIN, essais = 12): ObjetTire | null {
  const abordables = source.bases.filter((k) => (BASES.get(k)?.prixCp ?? Infinity) <= plafondCp * 2);
  let meilleur: ObjetTire | null = null;
  for (let i = 0; i < essais; i++) {
    const o = tirerUnObjet({ ...source, bases: abordables }, deriveSeed(graine >>> 0, "sous-la-valeur", i), tables);
    if (o && o.valeurCp <= plafondCp && (!meilleur || o.valeurCp > meilleur.valeurCp)) meilleur = o;
  }
  return meilleur;
}

/** L'objet a-t-il de la magie ? Un objet qui en a, et qu'on n'a pas reconnu, entre dans un sac sans la dire (V4-95). */
export const estEnchante = (made: Pick<ObjetFait, "props" | "flaws">): boolean => poidsDeMagie(made) > 0;
