import type { Ability } from "./abilities";
import type { ButDeCombat } from "./combatMinds";

/**
 * V3.2-159 — Les sorts d'un PNJ à fiche allégée (bloc `statblock`), lus dans
 * l'action « Spellcasting » telle que le SRD 2024 l'écrit :
 * « The mage casts one of the following spells, using Intelligence as the
 * spellcasting ability (spell save DC 14): At Will: Light, Mage Hand
 * 2/Day Each: Fireball (level 4 version), Invisibility 1/Day Each: Fly ».
 *
 * Le DD, le bonus et les usages viennent de la fiche ; la mécanique de
 * chaque sort vient de sa fiche de règle (le serveur la lit) ; les dés se
 * lancent côté serveur (règle 8). Ici, seulement la lecture et le choix.
 *
 * Module PUR.
 */

export interface SortDePnj {
  /** La clé de la fiche de règle (`fireball`), tirée du nom anglais. */
  key: string;
  nom: string;
  /** `null` : à volonté. */
  usages: number | null;
  /** « (level 4 version) » : le niveau auquel il le lance, au-dessus du sien. */
  niveauLance: number | null;
}

export interface IncantationPnj {
  caracteristique: Ability;
  dd: number | null;
  bonusAttaque: number | null;
  sorts: SortDePnj[];
}

const CARACS: Record<string, Ability> = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
const GROUPE = /(At Will|\d+\/Day(?: Each)?)\s*:/gi;

/** La clé de règle d'un nom de sort du SRD : « Cone of Cold » → `cone-of-cold` ; « Long- strider » (coupure du PDF) → `longstrider`. */
export function cleDeSort(nom: string): string {
  return nom
    .replace(/-\s+/g, "")
    .replace(/\([^)]*\)/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** L'action d'incantation d'une fiche du SRD (« Spellcasting »). */
export function estIncantation(nom: string): boolean {
  return /^spellcasting\b/i.test(nom.trim());
}

export function incantationDuPnj(actions: readonly { name: string; text: string }[]): IncantationPnj | null {
  const action = actions.find((a) => estIncantation(a.name));
  if (!action) return null;
  const texte = action.text;
  const carac = /using (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)/i.exec(texte);
  const dd = /spell save DC (\d+)/i.exec(texte);
  const bonus = /([+\-−]\s*\d+) to hit with spell attacks/i.exec(texte);
  const reperes = [...texte.matchAll(GROUPE)];
  const sorts: SortDePnj[] = [];
  reperes.forEach((m, i) => {
    const debut = m.index! + m[0].length;
    const fin = i + 1 < reperes.length ? reperes[i + 1]!.index! : texte.length;
    const usages = /^at will$/i.test(m[1]!) ? null : Number(/^\d+/.exec(m[1]!)![0]);
    for (const brut of texte.slice(debut, fin).split(",")) {
      const nom = brut.replace(/\([^)]*\)/g, "").replace(/-\s+/g, "").trim();
      const key = cleDeSort(brut);
      if (!key) continue;
      const niveau = /\(level (\d+) version\)/i.exec(brut);
      sorts.push({ key, nom, usages, niveauLance: niveau ? Number(niveau[1]) : null });
    }
  });
  return {
    caracteristique: CARACS[(carac?.[1] ?? "intelligence").toLowerCase()]!,
    dd: dd ? Number(dd[1]) : null,
    bonusAttaque: bonus ? Number(bonus[1]!.replace(/\s/g, "").replace("−", "-")) : null,
    sorts,
  };
}

/** La moyenne d'une formule de dégâts écrite (« 8d6 », « 2d8 + 3 ») ; 0 sans dé ni nombre. */
export function moyenneFormule(texte: string): number {
  let somme = 0;
  for (const m of texte.matchAll(/(\d+)d(\d+)/g)) somme += (Number(m[1]) * (Number(m[2]) + 1)) / 2;
  const sansDes = texte.replace(/\d+d\d+/g, "");
  for (const m of sansDes.matchAll(/([+\-])\s*(\d+)/g)) somme += (m[1] === "-" ? -1 : 1) * Number(m[2]);
  return somme;
}

/** Un sort tel que le moteur sait le jouer pour ce PNJ, ce tour. */
export interface SortJouable {
  key: string;
  usages: number | null;
  utilises: number;
  /** La moyenne de ses dégâts au niveau où le PNJ le lance ; 0 sans dégâts. */
  moyenne: number;
  /** Il impose un état (Immobilisation de personne) : pas encore joué par le moteur pour un PNJ. */
  impose: boolean;
}

/**
 * La tactique fixe (ADR 0121, V3.2-73), étendue aux sorts : le PNJ lance le
 * sort de dégâts le plus fort qui lui reste quand il frappe plus fort que sa
 * meilleure arme à portée (`moyenneArme`, `null` sans arme utilisable). Un
 * sort à volonté ne remplace pas une arme ; qui veut survivre ne gaspille
 * pas ses sorts. Un sort sans dégâts ou qui impose un état n'est pas joué.
 */
export function sortDuTour(p: { sorts: readonly SortJouable[]; moyenneArme: number | null; but?: ButDeCombat }): string | null {
  if (p.but === "survivre") return null;
  const jouables = p.sorts
    .filter((s) => s.moyenne > 0 && !s.impose && (s.usages === null ? p.moyenneArme === null : s.utilises < s.usages))
    .sort((a, b) => b.moyenne - a.moyenne);
  const choisi = jouables[0];
  if (!choisi) return null;
  return p.moyenneArme === null || choisi.moyenne > p.moyenneArme ? choisi.key : null;
}

/**
 * V3.2-147 — Ce que le personnage sait de la magie d'un PNJ, en facettes
 * (`entity_facet_discoveries`, liées au tour) :
 * - `magic` : il l'a vu lancer un sort, il « sait lancer des sorts » ;
 * - `spell_seen:<clé>` : CE sort a été vu, sans être reconnu. Jamais montré
 *   tel quel (la clé dit le nom) : il sert au moteur à fixer le DD ;
 * - `spell:<clé>` : reconnu par un jet d'Arcanes, son nom se montre.
 */
export const FACETTE_MAGIE = "magic";
export const facetteSortVu = (key: string) => `spell_seen:${key}`;
export const facetteSortReconnu = (key: string) => `spell:${key}`;

/** Les clés des sorts reconnus. */
export function sortsReconnus(known: ReadonlySet<string>): string[] {
  return [...known].filter((f) => f.startsWith("spell:")).map((f) => f.slice("spell:".length));
}

/**
 * Le sort qu'un jet d'Arcanes cherche à reconnaître : parmi ceux vus et pas
 * encore reconnus, le plus bas (puis par clé), pour que la proposition du jet
 * et sa lecture désignent le même. DD 15 + son niveau (règles 2024).
 * `niveaux` : le niveau auquel le PNJ le lance.
 */
export function sortAReconnaitre(p: { known: ReadonlySet<string>; niveaux: ReadonlyMap<string, number> }): { key: string; niveau: number; dd: number } | null {
  const candidats = [...p.known]
    .filter((f) => f.startsWith("spell_seen:"))
    .map((f) => f.slice("spell_seen:".length))
    .filter((key) => !p.known.has(facetteSortReconnu(key)) && p.niveaux.has(key))
    .map((key) => ({ key, niveau: p.niveaux.get(key)! }))
    .sort((a, b) => a.niveau - b.niveau || a.key.localeCompare(b.key));
  const choisi = candidats[0];
  return choisi ? { ...choisi, dd: 15 + choisi.niveau } : null;
}
