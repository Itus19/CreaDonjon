import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { cranDeLaReprobation, jugementPropre, MANIERES, PRATIQUES, reprobation, type Cran, type Manieres, type Pratique, type PratiqueDef } from "./coutumes";
import { loiDeLaVille, type LoiDeLaVille } from "./loi";
import { deriveSeed } from "./seed";
import { ADMISE, statutDeForme, TOLEREE } from "./servitude";
import { valeurDe } from "./valeurs";

/**
 * V4-270 (`specs/societes.md` §1.3, §1.11) — le jugement d'une pratique par une
 * ville, y compris celles qu'un autre système juge déjà : les neuf délits de
 * la loi (V4-47) se lisent sur la loi, la servitude sur sa loi (V4-219), et les
 * quatre manières de traiter ses morts sur celle que le peuple tient pour due.
 * Une pratique n'a jamais deux calculs. Rien n'est gardé. Module PUR.
 */

/** Le plus nombreux des peuples de la ville : celui dont les coutumes font la règle. */
function premierPeuple(ville: SettlementBlockData): string | null {
  return [...(ville.history_present?.ancestry?.peoples ?? [])].sort((a, b) => b.share - a.share || a.key.localeCompare(b.key))[0]?.key ?? null;
}

const SANS_BOIS = new Set(["hot_desert", "cold_desert", "tundra", "glacier"]);
const SOL_GELE = new Set(["tundra", "glacier"]);

/**
 * La manière due de traiter ses morts (§1.11), tirée par peuple et penchée par
 * le milieu : peu de bois ou un sol gelé écartent le bûcher et la fosse, la
 * côte donne la mer, des morts présents (`ancestors` haute) les gardent chez
 * soi. Sans peuple connu, la graine de la ville.
 */
export function maniereDue(ville: SettlementBlockData): Manieres {
  const peuple = premierPeuple(ville);
  const graine = peuple ? deriveSeed(ville.history_present?.ancestry?.seed ?? 0, "morts", peuple) : deriveSeed(ville.seed, "morts");
  const ancetres = valeurDe(ville.history_present, "ancestors") ?? 0;
  const poids: Record<Manieres, number> = {
    bury: SOL_GELE.has(ville.biome) ? 0.2 : 1,
    burn: SANS_BOIS.has(ville.biome) ? 0.2 : 1,
    expose: 0.4 + (ville.townFeatures?.port ? 0.6 : 0),
    keep_home: Math.max(0.05, 0.3 + 1.2 * ancetres),
  };
  const total = MANIERES.reduce((s, m) => s + poids[m], 0);
  let reste = ((graine % 10_000) / 10_000) * total;
  for (const m of MANIERES) {
    reste -= poids[m];
    if (reste < 0) return m;
  }
  return "bury";
}

/** Ce que la loi fait d'un délit, en cran : toute peine rend « puni » ; toléré, « admis » ou « mal vu » selon la liberté de la ville. */
function cranDeLaLoi(loi: LoiDeLaVille, delit: keyof LoiDeLaVille["peines"], ville: SettlementBlockData): Cran {
  if (loi.peines[delit] !== "tolerated") return "punished";
  return (valeurDe(ville.history_present, "freedom") ?? 0) >= 0.3 ? "accepted" : "frowned";
}

/** Tenir quelqu'un en servitude, d'après la loi de l'État sur la forme la plus dure ; sans cette couche, d'après la liberté. */
function cranDeLaServitude(ville: SettlementBlockData): Cran {
  const loi = ville.history_present?.bondage?.law;
  if (!loi) return (valeurDe(ville.history_present, "freedom") ?? 0) >= 0 ? "punished" : "frowned";
  const statut = statutDeForme(loi, "chattel");
  return statut === ADMISE ? "accepted" : statut === TOLEREE ? "frowned" : "punished";
}

/**
 * Le jugement d'une pratique dans cette ville, sur sept crans. `loi` : celle de
 * la ville quand l'appelant l'a déjà (elle se recalcule sinon).
 */
export function jugementDeLaPratique(pratique: Pratique, ville: SettlementBlockData, loi?: LoiDeLaVille): Cran {
  const def: PratiqueDef = PRATIQUES[pratique];
  const ailleurs = def.ailleurs;
  if (!ailleurs) return jugementPropre(pratique, ville);
  if ("loi" in ailleurs) return cranDeLaLoi(loi ?? loiDeLaVille(ville), ailleurs.loi, ville);
  if ("servitude" in ailleurs) return cranDeLaServitude(ville);
  // La manière due l'est ; les trois autres se jugent d'après elle et la pureté, jamais plus haut que « mis au ban ».
  if (maniereDue(ville) === ailleurs.mort) return "due";
  return cranDeLaReprobation(reprobation(pratique, ville), ["accepted", "private", "frowned", "shunned"]);
}

/** Les cinquante jugements d'une ville, pour qui doit tous les lire (un portrait, l'écart entre deux sociétés). */
export function jugementsDeLaVille(ville: SettlementBlockData, loi?: LoiDeLaVille): Record<Pratique, Cran> {
  const l = loi ?? loiDeLaVille(ville);
  return Object.fromEntries((Object.keys(PRATIQUES) as Pratique[]).map((p) => [p, jugementDeLaPratique(p, ville, l)])) as Record<Pratique, Cran>;
}
