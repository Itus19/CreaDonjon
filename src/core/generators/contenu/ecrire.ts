import type { CoinType } from "../../rules/currency";
import { buildFilteredTable } from "../../tables/roll";
import type { RandomTableData, TableEntry } from "../../tables/types";

/**
 * V4-259 — De quoi écrire une table fournie d'une main légère : une entrée par
 * ligne, « Texte » ou « Texte | 4 pc ». Le palier vient du groupe, les plages
 * et le dé se déduisent du nombre d'entrées. Une ligne mal écrite est une
 * erreur au chargement, vue par les tests, jamais une entrée muette.
 */

const PIECES: Readonly<Record<string, CoinType>> = { pc: "cp", pa: "sp", pe: "ep", po: "gp", pp: "pp" };

function lireLigne(ligne: string, tier?: string): TableEntry {
  const [text = "", prix] = ligne.split("|").map((s) => s.trim());
  const entree: TableEntry = { range: { min: 1, max: 1 }, weight: 1, text, ...(tier ? { tier } : {}) };
  if (prix === undefined) return entree;
  const [, montant, piece] = /^(\d+) (pc|pa|pe|po|pp)$/.exec(prix) ?? [];
  const coin = piece ? PIECES[piece] : undefined;
  if (!coin) throw new Error(`Prix illisible dans une table fournie : « ${ligne} »`);
  return { ...entree, price: { amount: Number(montant), coin } };
}

const lignesDe = (texte: string) =>
  texte
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");

/** Une table à partir d'entrées déjà formées ; `buildFilteredTable` pose les plages et le dé. */
export function tableDEntrees(key: string, entries: readonly TableEntry[]): RandomTableData {
  return buildFilteredTable<RandomTableData>({ key, die: "d1", entries: [], unique_draws: true }, entries);
}

/** Une table sans palier : une entrée par ligne. */
export function table(key: string, texte: string): RandomTableData {
  return tableDEntrees(
    key,
    lignesDe(texte).map((l) => lireLigne(l)),
  );
}

/** Une table à paliers : un groupe de lignes par palier (richesse, genre…). */
export function tableParPalier(key: string, groupes: Readonly<Record<string, string>>): RandomTableData {
  return tableDEntrees(
    key,
    Object.entries(groupes).flatMap(([tier, texte]) => lignesDe(texte).map((l) => lireLigne(l, tier))),
  );
}

/**
 * Des adjectifs accordés au mot tiré avant eux : « écarlate » sert aux deux
 * genres, « doré / dorée » donne une entrée par genre.
 */
export function tableDAdjectifs(key: string, texte: string): RandomTableData {
  return tableDEntrees(
    key,
    lignesDe(texte).flatMap((l) => {
      const [m = "", f = m] = l.split("/").map((s) => s.trim());
      return [lireLigne(m, "m"), lireLigne(f, "f")];
    }),
  );
}
