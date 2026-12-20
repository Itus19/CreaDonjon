import { ENTRY_TYPES, REQUIRED_BLOCKS, type EntryType } from "../schemas/rule-blocks/entry-types";
import { dataSchemaForBlockType, isBlockType, type BlockType } from "../schemas/rule-blocks/blocks";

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
