import type { ClassProgressionBlockData } from "@/src/core/schemas/rule-blocks";
import { cleDepuisLibelle } from "@/lib/ui/briquesRegle";

/**
 * V4-63, PR 7 — ce que l'éditeur d'une classe calcule sans réseau : la table
 * de progression (`class_progression`, ADR 0155) lue comme une liste
 * d'aptitudes avec leurs niveaux, et réécrite niveau par niveau ; les
 * colonnes de valeurs (dés, nombres d'usages, emplacements de sorts).
 */

type Ligne = ClassProgressionBlockData["rows"][number];
type Colonne = ClassProgressionBlockData["columns"][number];

/** Le bonus de maîtrise d'un niveau de personnage : +2 au niveau 1, +1 tous les quatre niveaux. */
export function bonusDeMaitrise(niveau: number): number {
  return 2 + Math.floor((niveau - 1) / 4);
}

/** Les trois colonnes que toute classe porte : niveau, bonus de maîtrise, aptitudes. */
export const COLONNES_DE_BASE: readonly Colonne[] = [
  { key: "level", label: { fr: "Niveau", en: "Level" }, kind: "level" },
  { key: "prof_bonus", label: { fr: "Bonus de maitrise", en: "Proficiency bonus" }, kind: "value" },
  { key: "features", label: { fr: "Aptitudes", en: "Features" }, kind: "grants" },
];
const CLES_DE_BASE = new Set(COLONNES_DE_BASE.map((c) => c.key));

/** Une ligne vide d'un niveau. */
function ligneNeuve(niveau: number): Ligne {
  return { level: niveau, prof_bonus: bonusDeMaitrise(niveau), features: [] };
}

/** La table d'une classe neuve : vingt niveaux, rien d'accordé. */
export function progressionNeuve(max = 20): ClassProgressionBlockData {
  return { max_level: max, columns: [...COLONNES_DE_BASE], rows: Array.from({ length: max }, (_, i) => ligneNeuve(i + 1)) };
}

/** Les lignes triées par niveau, une par niveau de 1 au maximum (une ligne manquante est créée vide). */
export function lignesCompletes(data: ClassProgressionBlockData): Ligne[] {
  const parNiveau = new Map(data.rows.map((r) => [Number(r.level), r]));
  return Array.from({ length: data.max_level }, (_, i) => parNiveau.get(i + 1) ?? ligneNeuve(i + 1));
}

/** Le niveau maximum change : les lignes au-delà tombent, celles qui manquent s'ajoutent. */
export function avecNiveauMax(data: ClassProgressionBlockData, max: number): ClassProgressionBlockData {
  const m = Math.min(20, Math.max(1, Math.round(max)));
  return { ...data, max_level: m, rows: lignesCompletes({ ...data, max_level: m }) };
}

export interface AptitudeDeClasse {
  feature: string;
  niveaux: number[];
}

function citees(r: Ligne): string[] {
  return Array.isArray(r.features) ? r.features.flatMap((f) => (f && typeof f === "object" && typeof (f as { feature?: unknown }).feature === "string" ? [(f as { feature: string }).feature] : [])) : [];
}

/** La table lue comme une liste d'aptitudes, dans l'ordre de leur premier niveau, chacune avec tous ses niveaux. */
export function aptitudesDeLaClasse(data: ClassProgressionBlockData): AptitudeDeClasse[] {
  const liste: AptitudeDeClasse[] = [];
  for (const r of [...data.rows].sort((a, b) => Number(a.level) - Number(b.level))) {
    for (const f of citees(r)) {
      const deja = liste.find((a) => a.feature === f);
      if (deja) {
        if (!deja.niveaux.includes(Number(r.level))) deja.niveaux.push(Number(r.level));
      } else liste.push({ feature: f, niveaux: [Number(r.level)] });
    }
  }
  return liste;
}

/**
 * La table réécrite d'après la liste. Chaque niveau garde ses aptitudes dans
 * leur ordre d'avant (une fiche du SRD enregistrée sans changement ne
 * s'écrit pas en surcharge), puis ajoute les nouvelles dans l'ordre de la
 * liste. Un élément qui n'est pas une aptitude citée (un choix libre) reste.
 */
export function avecAptitudes(data: ClassProgressionBlockData, liste: readonly AptitudeDeClasse[]): ClassProgressionBlockData {
  const rows = lignesCompletes(data).map((r) => {
    const niveau = Number(r.level);
    const ici = new Set(liste.filter((a) => a.niveaux.includes(niveau)).map((a) => a.feature));
    const avant = Array.isArray(r.features) ? (r.features as unknown[]) : [];
    const gardes = avant.filter((f) => {
      const cle = f && typeof f === "object" ? (f as { feature?: unknown }).feature : undefined;
      return typeof cle !== "string" || ici.has(cle);
    });
    const presentes = new Set(citees({ ...r, features: gardes }));
    const ajoutees = liste.filter((a) => ici.has(a.feature) && !presentes.has(a.feature)).map((a) => ({ feature: a.feature }));
    return { ...r, features: [...gardes, ...ajoutees] };
  });
  return { ...data, rows };
}

/** « 4, 8, 12 » : des niveaux entre 1 et le maximum, triés, sans doublon ; `null` si un morceau n'en est pas un. */
export function niveauxLus(texte: string, max: number): number[] | null {
  const morceaux = texte.split(/[,;\s]+/).filter(Boolean);
  if (morceaux.length === 0) return null;
  const n = morceaux.map(Number);
  if (n.some((x) => !Number.isInteger(x) || x < 1 || x > max)) return null;
  return [...new Set(n)].sort((a, b) => a - b);
}

export function niveauxEcrits(niveaux: readonly number[]): string {
  return niveaux.join(", ");
}

// --- Les colonnes de valeurs -------------------------------------------------

/** Les colonnes que le moteur lit pour les sorts (budgetSorts, srdMapping), sous leur clé exacte. */
export const COLONNES_DE_SORTS: readonly { key: string; fr: string }[] = [
  { key: "spellcasting_cantrips_known", fr: "Sorts mineurs" },
  { key: "spellcasting_prepared_spells", fr: "Sorts préparés" },
  { key: "spellcasting_spells_known", fr: "Sorts connus" },
  ...Array.from({ length: 9 }, (_, i) => ({ key: `spellcasting_spell_slots_level_${i + 1}`, fr: `Emplacements niv. ${i + 1}` })),
];

/** Les colonnes qu'on saisit dans la table des valeurs : tout sauf le niveau et les aptitudes. */
export function colonnesDeValeur(data: ClassProgressionBlockData): Colonne[] {
  return data.columns.filter((c) => c.kind === "value" || c.kind === "formula");
}

/** Une colonne de classe ne s'enlève pas si elle est de base (niveau, bonus de maîtrise, aptitudes). */
export function colonneDeBase(cle: string): boolean {
  return CLES_DE_BASE.has(cle);
}

/** La clé d'une colonne propre à la classe, tirée de son libellé (`Points de focus` -> `class_specific_points_de_focus`). */
export function cleDeColonneDeClasse(libelle: string, prises: ReadonlySet<string>): string {
  const base = `class_specific_${cleDepuisLibelle(libelle).replace(/-/g, "_") || "colonne"}`;
  let cle = base;
  for (let n = 2; prises.has(cle); n++) cle = `${base}_${n}`;
  return cle;
}

export function avecColonne(data: ClassProgressionBlockData, colonne: Colonne): ClassProgressionBlockData {
  if (data.columns.some((c) => c.key === colonne.key)) return data;
  return { ...data, columns: [...data.columns, colonne] };
}

/** La colonne retirée, et ses valeurs avec elle. */
export function sansColonne(data: ClassProgressionBlockData, cle: string): ClassProgressionBlockData {
  if (colonneDeBase(cle)) return data;
  return {
    ...data,
    columns: data.columns.filter((c) => c.key !== cle),
    rows: data.rows.map((r) => {
      const suivante = { ...r };
      delete suivante[cle];
      return suivante;
    }),
  };
}

/** Une colonne renommée ; `nouvelleCle` (colonne neuve) déplace aussi ses valeurs. */
export function colonneRenommee(data: ClassProgressionBlockData, cle: string, libelle: string, nouvelleCle = cle): ClassProgressionBlockData {
  return {
    ...data,
    columns: data.columns.map((c) => (c.key === cle ? { ...c, key: nouvelleCle, label: { ...c.label, fr: libelle } } : c)),
    rows:
      nouvelleCle === cle
        ? data.rows
        : data.rows.map((r) => {
            const suivante: Ligne = { ...r };
            if (cle in suivante) {
              suivante[nouvelleCle] = suivante[cle];
              delete suivante[cle];
            }
            return suivante;
          }),
  };
}

/** Une cellule telle qu'on l'écrit : un nombre, un dé (« 3d6 », l'Attaque sournoise du SRD), un texte. Un booleen se coche à part. */
export function celluleEcrite(valeur: unknown): string {
  if (valeur === null || valeur === undefined) return "";
  if (typeof valeur === "number" || typeof valeur === "string") return String(valeur);
  if (valeur && typeof valeur === "object") {
    const d = valeur as { dice_count?: unknown; dice_value?: unknown };
    if (typeof d.dice_count === "number" && typeof d.dice_value === "number") return `${d.dice_count}d${d.dice_value}`;
  }
  return JSON.stringify(valeur);
}

/** La cellule relue : vide -> absente (`undefined`), un entier -> nombre, `NdM` -> dé, le reste -> texte. */
export function celluleLue(texte: string): unknown {
  const t = texte.trim();
  if (t === "") return undefined;
  if (/^-?\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(",", "."));
  const de = /^(\d+)\s*d\s*(\d+)$/i.exec(t);
  if (de) return { dice_count: Number(de[1]), dice_value: Number(de[2]) };
  return t;
}

/** La table avec une cellule changée. */
export function avecCellule(data: ClassProgressionBlockData, niveau: number, cle: string, valeur: unknown): ClassProgressionBlockData {
  return {
    ...data,
    rows: lignesCompletes(data).map((r) => {
      if (Number(r.level) !== niveau) return r;
      const suivante: Ligne = { ...r };
      if (valeur === undefined) delete suivante[cle];
      else suivante[cle] = valeur;
      return suivante;
    }),
  };
}
