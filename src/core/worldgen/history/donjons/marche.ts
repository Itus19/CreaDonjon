import { normalizeForMatching } from "../../../linker/normalize";
import { lireDeplacement, verbeDeDeplacement, type LexiqueDeDeplacement } from "../../../rules/deplacementLu";
import type { Lien, Niveau } from "./niveau";

/**
 * V4-359 (`specs/histoire-du-monde.md` §32.8) — marcher dans un niveau : par où
 * l'on passe, ce que l'on voit des salles d'à côté, et ce que la phrase
 * demande. On ne nomme jamais une salle qu'on n'a pas pu voir (règle absolue
 * 5) : une porte fermée, un passage ou une descente cachés ne disent pas ce
 * qu'il y a derrière. Module PUR.
 */

/** Ce que le jeu fait d'une phrase dans un niveau. `salle` est un rang de `niveau.salles`. */
export type PasLu =
  | { kind: "salle"; salle: number }
  | { kind: "descendre" }
  | { kind: "remonter" }
  | { kind: "dehors" }
  | { kind: "ambigu"; salles: number[] }
  /** « J'avance », et tout ce qu'on voit d'ici est connu. */
  | { kind: "rien_de_neuf" }
  | null;

/** Les mots de la marche dans un niveau, sans accents. */
export interface LexiqueDeMarche extends LexiqueDeDeplacement {
  descendre: readonly string[];
  remonter: readonly string[];
  avancer: readonly string[];
}

const autreBout = (l: Lien, k: number): number | null => (l.salles[0] === k ? l.salles[1] : l.salles[1] === k ? l.salles[0] : null);
const joints = (n: Niveau, k: number, acces: Lien["acces"]): number[] => n.liens.flatMap((l) => (l.acces === acces ? (autreBout(l, k) ?? []) : []));
const vue = (n: Niveau, visitees: ReadonlySet<string>, k: number): boolean => visitees.has(n.salles[k]!.id);

/** Les salles où l'on peut aller d'ici : celles qu'on connaît, par des salles connues, et celles qu'on en voit par une ouverture. */
export function sallesAPortee(n: Niveau, ici: number, visitees: ReadonlySet<string>): number[] {
  const vues = new Set([ici]);
  for (const k of vues) if (k === ici || vue(n, visitees, k)) for (const j of joints(n, k, "open")) vues.add(j);
  vues.delete(ici);
  return [...vues];
}

/** Les salles qu'on traverse pour aller à `but`, lui compris ; vide si l'on ne sait pas y aller. */
export function chemin(n: Niveau, ici: number, but: number, visitees: ReadonlySet<string>): number[] {
  const venu = new Map<number, number | null>([[ici, null]]);
  for (const k of venu.keys()) if (k === ici || vue(n, visitees, k)) for (const j of joints(n, k, "open")) if (!venu.has(j)) venu.set(j, k);
  if (!venu.has(but)) return [];
  const pas: number[] = [];
  for (let k: number | null = but; k !== null && k !== ici; k = venu.get(k) ?? null) pas.unshift(k);
  return pas;
}

/** Les salles jamais visitées qu'on voit d'ici même. */
export const sallesNeuvesIci = (n: Niveau, ici: number, visitees: ReadonlySet<string>): number[] => joints(n, ici, "open").filter((k) => !vue(n, visitees, k));

/** Les portes fermées d'ici ; ce qu'il y a derrière ne se dit que si l'on y est déjà allé. */
export const portesFermees = (n: Niveau, ici: number): Lien[] => n.liens.filter((l) => l.acces === "closed" && l.salles.includes(ici));

/** La descente de cette salle, si on la voit. */
export const descenteIci = (n: Niveau, ici: number) => n.descentes.find((d) => d.salle === ici && d.acces !== "hidden") ?? null;

/** Les descentes qu'on a vues, et qu'on peut rejoindre d'ici ; celle d'ici d'abord. */
export function descentesConnues(n: Niveau, ici: number, visitees: ReadonlySet<string>) {
  const portee = new Set([ici, ...sallesAPortee(n, ici, visitees)]);
  return n.descentes.filter((d) => d.acces !== "hidden" && portee.has(d.salle) && (d.salle === ici || vue(n, visitees, d.salle))).sort((a, b) => Number(b.salle === ici) - Number(a.salle === ici));
}

/** Rejoint-on l'entrée d'ici ? Une chute ou un sort peut avoir mené derrière une porte fermée. */
export const entreeAPortee = (n: Niveau, ici: number, visitees: ReadonlySet<string>): boolean => ici === 0 || sallesAPortee(n, ici, visitees).includes(0);

const dit = (texte: string, mots: readonly string[]): boolean => {
  const t = ` ${normalizeForMatching(texte).replace(/’/g, "'").replace(/[^a-z0-9']+/g, " ")} `;
  return mots.some((m) => t.includes(` ${m} `));
};

/** Le tri rapide, avant toute lecture : la phrase dit-elle un pas ? */
export const estUnPas = (texte: string, lex: LexiqueDeMarche): boolean => dit(texte, lex.descendre) || dit(texte, lex.remonter) || dit(texte, lex.avancer) || verbeDeDeplacement(texte, lex);

/** Ce que la phrase demande. `noms` : le nom de chaque salle, dans l'ordre du niveau ; on n'en lit que celles à portée. */
export function lireLePas(p: { texte: string; niveau: Niveau; ici: number; visitees: ReadonlySet<string>; noms: readonly string[]; lex: LexiqueDeMarche }): PasLu {
  const { texte, niveau, ici, visitees, noms, lex } = p;
  if (dit(texte, lex.descendre)) return { kind: "descendre" };
  if (dit(texte, lex.remonter)) return { kind: "remonter" };
  const portee = sallesAPortee(niveau, ici, visitees);
  const rangDe = new Map(portee.map((k) => [noms[k]!, k]));
  const lu = lireDeplacement(
    texte,
    { ici: { id: "ici", name: "" }, lieux: [], parentId: null, pieces: portee.map((k) => ({ name: noms[k]! })), piecesDuPlan: [], pieceCourante: null },
    lex,
  );
  if (lu?.kind === "piece") return { kind: "salle", salle: rangDe.get(lu.name)! };
  if (lu?.kind === "ambigu") {
    // Le nom entier l'emporte : « la réserve » n'est pas « la réserve du fond », et l'inverse non plus.
    const entiers = lu.noms.filter((nom) => dit(texte, [normalizeForMatching(nom).replace(/^(?:l[ea]s?|l') ?/, "").replace(/[^a-z0-9']+/g, " ").trim()])).sort((a, b) => b.length - a.length);
    if (entiers[0] && entiers[0].length !== entiers[1]?.length) return { kind: "salle", salle: rangDe.get(entiers[0])! };
  }
  if (lu?.kind === "ambigu") return { kind: "ambigu", salles: lu.noms.map((nom) => rangDe.get(nom)!) };
  if (dit(texte, lex.avancer)) {
    const neuves = sallesNeuvesIci(niveau, ici, visitees);
    return neuves.length === 0 ? { kind: "rien_de_neuf" } : neuves.length === 1 ? { kind: "salle", salle: neuves[0]! } : { kind: "ambigu", salles: neuves };
  }
  if (verbeDeDeplacement(texte, lex) && (dit(texte, lex.sortir) || dit(texte, lex.dehors))) return { kind: "dehors" };
  return null;
}

/** Ce qu'une bonne fouille d'ici découvre : un passage, puis une descente. */
export function caches(n: Niveau, ici: number): { passages: Lien[]; descente: boolean } {
  return { passages: n.liens.filter((l) => l.acces === "hidden" && l.salles.includes(ici)), descente: n.descentes.some((d) => d.salle === ici && d.acces === "hidden") };
}
