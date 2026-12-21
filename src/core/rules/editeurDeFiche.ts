import { ENTRY_TYPES, REQUIRED_BLOCKS, type EntryType } from "../schemas/rule-blocks/entry-types";
import { dataSchemaForBlockType, isBlockType, type BlockType } from "../schemas/rule-blocks/blocks";
import { nextSlugCandidate } from "../slug/slug";
import { subclassFeatureEntryKey } from "./subclass";

/**
 * V4-63 — le constructeur pur de l'éditeur de fiche unique
 * (`specs/editeur-de-fiche.md` §4.3, ligne 3). Il remplace les
 * constructeurs par famille (l’ancien `homebrewSpell.ts`, retiré avec son formulaire) : l'éditeur envoie déjà
 * les blocs dans leur forme de base, il n'y a plus de texte à relire, donc
 * plus rien à construire par famille. Il reste à vérifier, une fois, pour
 * toutes les familles : le type, le nom, les blocs requis, chaque bloc contre
 * son schéma Zod. Les erreurs disent leur bloc, pour que l'écran les place
 * sous la bonne carte, et on les rend toutes d'un coup.
 *
 * `planDeSurcharge` dit ce qu'il faut écrire quand on modifie une fiche
 * héritée (une fiche du SRD dans la variante du monde) : une surcharge par
 * bloc qui change, jamais une copie de la fiche (§4.3, ligne 2).
 */

export interface BlocDeFiche {
  block_type: string;
  data: unknown;
}

export interface FicheConstruite {
  name: string;
  entry_type: EntryType;
  blocks: { block_type: BlockType; data: unknown }[];
}

/** `bloc` : le type du bloc en cause ; `null` pour l'identité de la fiche (nom, type). */
export interface ErreurDeFiche {
  bloc: string | null;
  message: string;
}

export type ResultatFiche = { ok: true; fiche: FicheConstruite } | { ok: false; erreurs: ErreurDeFiche[] };

const NOM_MAX = 200;

function estTypeDeFiche(valeur: string): valeur is EntryType {
  return (ENTRY_TYPES as readonly string[]).includes(valeur);
}

export function construireFiche(input: { entryType: string; name: string; blocks: readonly BlocDeFiche[] }): ResultatFiche {
  const erreurs: ErreurDeFiche[] = [];
  const name = input.name.trim();
  if (name === "") erreurs.push({ bloc: null, message: "Donne un nom à la fiche." });
  else if (name.length > NOM_MAX) erreurs.push({ bloc: null, message: `Nom trop long (${NOM_MAX} caractères au plus).` });
  if (!estTypeDeFiche(input.entryType)) {
    erreurs.push({ bloc: null, message: `Type de fiche inconnu : « ${input.entryType} ».` });
    return { ok: false, erreurs };
  }
  const entryType = input.entryType;

  const vus = new Set<string>();
  const blocks: FicheConstruite["blocks"] = [];
  for (const b of input.blocks) {
    if (vus.has(b.block_type)) {
      erreurs.push({ bloc: b.block_type, message: "Ce bloc est en double." });
      continue;
    }
    vus.add(b.block_type);
    if (!isBlockType(b.block_type)) {
      erreurs.push({ bloc: b.block_type, message: "Type de bloc inconnu." });
      continue;
    }
    const schema = dataSchemaForBlockType(b.block_type);
    const lu = schema?.safeParse(b.data);
    if (!lu || !lu.success) {
      for (const issue of lu?.error.issues ?? []) {
        const chemin = issue.path.join(".");
        erreurs.push({ bloc: b.block_type, message: chemin ? `${chemin} : ${issue.message}` : issue.message });
      }
      continue;
    }
    blocks.push({ block_type: b.block_type, data: lu.data });
  }

  for (const requis of REQUIRED_BLOCKS[entryType] ?? []) {
    if (!vus.has(requis)) erreurs.push({ bloc: requis, message: "Bloc requis manquant." });
  }

  if (erreurs.length > 0) return { ok: false, erreurs };
  return { ok: true, fiche: { name, entry_type: entryType, blocks } };
}

/** Une donnée JSON réécrite avec ses clés triées, sans les clés `undefined` : deux blocs égaux s'écrivent pareil. */
function normalise(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(normalise);
  if (v !== null && typeof v === "object") {
    const sortie: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (x !== undefined) sortie[k] = normalise(x);
    }
    return sortie;
  }
  return v;
}

/** Même donnée de bloc, quel que soit l'ordre des clés (la base rend un `jsonb` qui ne le garde pas). */
export function memeDonnee(a: unknown, b: unknown): boolean {
  return JSON.stringify(normalise(a)) === JSON.stringify(normalise(b));
}

export interface ActionDeSurcharge {
  blockType: string;
  action: "add_block" | "replace_block" | "remove_block";
  /** `null` pour un retrait. */
  data: unknown;
}

/**
 * Les surcharges à écrire dans la variante pour qu'une fiche héritée devienne
 * le brouillon. `dessous` : la fiche telle que le ruleset parent la résout ;
 * `propres` : les blocs que la variante surcharge déjà (une surcharge par bloc
 * et par fiche, `overrides_target_uniq`, réécrite par upsert).
 *
 * - un bloc identique à celui d'en dessous ne s'écrit pas, sauf si la variante
 *   le surchargeait : on le rétablit (le journal ne supprime jamais de ligne) ;
 * - un bloc qui change : `replace_block` ; un bloc nouveau : `add_block` ;
 * - un bloc d'en dessous absent du brouillon : `remove_block` ; un bloc que la
 *   variante seule ajoutait et qui disparaît : `remove_block` aussi.
 */
export function planDeSurcharge(params: { dessous: ReadonlyMap<string, unknown>; propres: ReadonlySet<string>; blocs: readonly BlocDeFiche[] }): ActionDeSurcharge[] {
  const plan: ActionDeSurcharge[] = [];
  const presents = new Set(params.blocs.map((b) => b.block_type));
  for (const b of params.blocs) {
    if (params.dessous.has(b.block_type)) {
      const identique = memeDonnee(params.dessous.get(b.block_type), b.data);
      if (!identique || params.propres.has(b.block_type)) plan.push({ blockType: b.block_type, action: "replace_block", data: b.data });
    } else {
      plan.push({ blockType: b.block_type, action: "add_block", data: b.data });
    }
  }
  for (const t of params.dessous.keys()) {
    if (!presents.has(t)) plan.push({ blockType: t, action: "remove_block", data: null });
  }
  for (const t of params.propres) {
    if (!presents.has(t) && !params.dessous.has(t)) plan.push({ blockType: t, action: "remove_block", data: null });
  }
  return plan;
}

// --- V4-63, PR 3, 4 et 7 : les aptitudes nouvelles d'une sous-classe, d'une espèce ou d'une classe ---

/**
 * Une aptitude qu'on écrit en même temps que sa sous-classe (ou un trait, en
 * même temps que son espèce) : son nom et son texte, citée par une référence
 * provisoire (`nouvelle:<n>`) dans `subclass_features.features[].feature`,
 * `species_traits.traits[].key` ou `class_progression.rows[].features[].feature`. Au moment d'écrire, elle devient une fiche
 * `feature` à part entière (ADR 0155, ADR 0156), de clé
 * `<fiche>-<identifiant du nom>` (la règle des clés de choix déjà stockées,
 * `subclassFeatureEntryKey`). Sa mécanique se saisit ensuite sur sa propre
 * fiche, dans le même éditeur.
 */
export interface NouvelleAptitude {
  ref: string;
  name: string;
  text: string;
}

export const PREFIXE_NOUVELLE = "nouvelle:";

function enregistrement(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

type Donnee = Record<string, unknown>;

/** Où un bloc cite des aptitudes : les clés qu'il cite, et le même bloc avec d'autres clés. */
interface Citation {
  cles(data: Donnee): string[];
  renommer(data: Donnee, nom: (cle: string) => string): Donnee;
}

/** Une liste d'objets dont un champ cite une aptitude (`features[].feature`, `traits[].key`). */
function citationDeListe(liste: string, cle: string): Citation {
  const elements = (data: Donnee): unknown[] => (Array.isArray(data[liste]) ? (data[liste] as unknown[]) : []);
  return {
    cles: (data) => elements(data).flatMap((f) => (enregistrement(f) && typeof f[cle] === "string" ? [f[cle] as string] : [])),
    renommer: (data, nom) =>
      Array.isArray(data[liste]) ? { ...data, [liste]: elements(data).map((f) => (enregistrement(f) && typeof f[cle] === "string" ? { ...f, [cle]: nom(f[cle] as string) } : f)) } : data,
  };
}

/** PR 7 : une classe cite ses aptitudes niveau par niveau, dans `rows[].features[].feature`. */
const parNiveau = citationDeListe("features", "feature");
const citationDesNiveaux: Citation = {
  cles: (data) => (Array.isArray(data.rows) ? data.rows.flatMap((r) => (enregistrement(r) ? parNiveau.cles(r) : [])) : []),
  renommer: (data, nom) => (Array.isArray(data.rows) ? { ...data, rows: data.rows.map((r) => (enregistrement(r) ? parNiveau.renommer(r, nom) : r)) } : data),
};

/** Les blocs qui citent des aptitudes, et où ils les citent. */
const CITATIONS: Readonly<Record<string, Citation>> = {
  subclass_features: citationDeListe("features", "feature"),
  species_traits: citationDeListe("traits", "key"),
  class_progression: citationDesNiveaux,
};

/** Les aptitudes nouvelles portées par le brouillon d'un bloc qui cite des aptitudes (champ `nouvelles`, jamais stocké). */
export function nouvellesAptitudesDe(blocks: readonly BlocDeFiche[]): NouvelleAptitude[] {
  return blocks.flatMap((b) => {
    if (!CITATIONS[b.block_type] || !enregistrement(b.data) || !Array.isArray(b.data.nouvelles)) return [];
    return b.data.nouvelles.flatMap((n): NouvelleAptitude[] =>
      enregistrement(n) && typeof n.ref === "string" && typeof n.name === "string" ? [{ ref: n.ref, name: n.name, text: typeof n.text === "string" ? n.text : "" }] : []
    );
  });
}

/**
 * La clé de chaque aptitude nouvelle : `<fiche>-<nom>`, puis `-2`, `-3`…
 * si elle est prise (dans la chaîne ou par une autre aptitude du même envoi).
 */
export function clesDesNouvellesAptitudes(cleDeLaFiche: string, nouvelles: readonly NouvelleAptitude[], prises: ReadonlySet<string>): Map<string, string> {
  const vues = new Set(prises);
  const cles = new Map<string, string>();
  for (const n of nouvelles) {
    const base = subclassFeatureEntryKey(cleDeLaFiche, n.name);
    let cle = base;
    for (let essai = 1; vues.has(cle); essai++) cle = nextSlugCandidate(base, essai);
    vues.add(cle);
    cles.set(n.ref, cle);
  }
  return cles;
}

/** Le brouillon avec les vraies clés à la place des références provisoires ; le champ `nouvelles` tombe. */
export function avecAptitudesNommees(blocks: readonly BlocDeFiche[], cles: ReadonlyMap<string, string>): BlocDeFiche[] {
  return blocks.map((b) => {
    const c = CITATIONS[b.block_type];
    if (!c || !enregistrement(b.data)) return b;
    const reste: Donnee = { ...b.data };
    delete reste.nouvelles;
    return { ...b, data: c.renommer(reste, (ref) => cles.get(ref) ?? ref) };
  });
}

/**
 * Ce qui empêche d'écrire les aptitudes citées : une aptitude nouvelle sans
 * nom, ou une aptitude citée qui n'existe pas (ni dans la chaîne, ni parmi
 * les nouvelles).
 */
export function erreursDesAptitudes(blocks: readonly BlocDeFiche[], nouvelles: readonly NouvelleAptitude[], existantes: ReadonlySet<string>): ErreurDeFiche[] {
  const erreurs: ErreurDeFiche[] = [];
  const neuves = new Set(nouvelles.map((n) => n.ref));
  for (const b of blocks) {
    const c = CITATIONS[b.block_type];
    if (!c || !enregistrement(b.data)) continue;
    // Une aptitude de classe peut revenir à plusieurs niveaux : une erreur par clé.
    const cles = [...new Set(c.cles(b.data))];
    if (nouvelles.some((n) => n.name.trim() === "" && cles.includes(n.ref))) erreurs.push({ bloc: b.block_type, message: "Donne un nom à chaque aptitude nouvelle." });
    for (const cle of cles) {
      if (!existantes.has(cle) && !neuves.has(cle)) erreurs.push({ bloc: b.block_type, message: `Aptitude introuvable : « ${cle} ».` });
    }
  }
  return erreurs;
}
