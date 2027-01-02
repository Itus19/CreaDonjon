import { normalizeForMatching } from "../linker/normalize";

/**
 * V5-83 — Qui tient son visage de qui, d'après les liens de famille du wiki.
 * Ce sont les parents de naissance : une adoption n'en est pas une. Deux
 * personnes écrites sœurs ou frères ont les mêmes ; quand aucune page ne les
 * nomme, ce sont des parents d'essai, les mêmes vus de chaque membre de la
 * fratrie, qu'aucune page ne montre. Module PUR.
 */
export interface LienDuSang {
  source_entity_id: string;
  target_entity_id: string;
  relation_type: string;
}

const ESSAI = "parent-sans-page:";
/** Un parent que le moteur suppose, sans page : il n'existe que le temps d'un calcul. */
export const estSansPage = (id: string): boolean => id.startsWith(ESSAI);

/** Ce qui se rejoint par des paires, sous le plus petit identifiant. */
function groupes(gens: Iterable<string>, paires: readonly (readonly [string, string])[]): Map<string, string[]> {
  const chef = new Map<string, string>([...gens].map((g) => [g, g]));
  const de = (id: string): string => {
    const c = chef.get(id) ?? id;
    return c === id ? id : de(c);
  };
  for (const [a, b] of paires) {
    const [x, y] = [de(a), de(b)].sort();
    chef.set(y!, x!);
  }
  const out = new Map<string, string[]>();
  for (const id of [...chef.keys()].sort()) out.set(de(id), [...(out.get(de(id)) ?? []), id]);
  return out;
}

/** Les parents de naissance de chacun, deux au plus, toujours dans le même ordre. Absent : on ne lui en connaît pas. */
export function parentsDeSang(liens: readonly LienDuSang[]): Map<string, string[]> {
  const parents = new Map<string, Set<string>>();
  const ajouter = (enfant: string, parent: string) => {
    const siens = parents.get(enfant) ?? new Set();
    if (siens.size < 2 && parent !== enfant) parents.set(enfant, siens.add(parent));
  };
  for (const l of liens.filter((x) => x.relation_type === "parent_of").sort((a, b) => a.source_entity_id.localeCompare(b.source_entity_id))) ajouter(l.target_entity_id, l.source_entity_id);

  // Qui fut adopté a pu l'être dans cette fratrie-là : elle ne dit rien de son visage.
  const adoptes = new Set(liens.filter((l) => l.relation_type === "adopted_by").map((l) => l.source_entity_id));
  const paires = (type: string) =>
    liens.filter((l) => l.relation_type === type && l.source_entity_id !== l.target_entity_id && !adoptes.has(l.source_entity_id) && !adoptes.has(l.target_entity_id)).map((l) => [l.source_entity_id, l.target_entity_id] as const);
  const [pleines, demies] = [paires("sibling_of"), paires("half_sibling_of")];

  const fratries = groupes(new Set([...pleines, ...demies].flat()), pleines);
  const chefDe = new Map([...fratries].flatMap(([chef, membres]) => membres.map((m) => [m, chef] as const)));
  // Ce qu'un membre sait de ses parents vaut pour toute la fratrie.
  const communs = new Map([...fratries].map(([chef, membres]) => [chef, new Set([...new Set(membres.flatMap((m) => [...(parents.get(m) ?? [])]))].sort().slice(0, 2))]));

  // Une demi-fratrie a UN parent en commun : l'un de ceux qu'on connaît, si chacun a la place de l'avoir ; sinon un parent sans page.
  for (const [chef, branches] of groupes(new Set(demies.flat().map((m) => chefDe.get(m)!)), demies.map(([a, b]) => [chefDe.get(a)!, chefDe.get(b)!] as const))) {
    if (branches.length < 2) continue;
    const connus = [...new Set(branches.flatMap((b) => [...communs.get(b)!]))].sort();
    const partage = connus.find((p) => branches.every((b) => communs.get(b)!.has(p) || communs.get(b)!.size < 2)) ?? (branches.every((b) => communs.get(b)!.size < 2) ? `${ESSAI}${chef}:demi` : null);
    if (partage) for (const b of branches) communs.get(b)!.add(partage);
  }
  for (const [chef, membres] of fratries) {
    const siens = [...communs.get(chef)!];
    // Seul·e de sa branche, rien à partager de plus : l'autre parent reste inconnu.
    if (membres.length > 1) for (let rang = 0; siens.length < 2; rang++) siens.push(`${ESSAI}${chef}:${rang}`);
    for (const m of membres) for (const p of siens) ajouter(m, p);
  }
  return new Map([...parents].map(([enfant, siens]) => [enfant, [...siens].sort()]));
}

const aplat = (texte: string): string => normalizeForMatching(texte).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * V5-83 — Les noms de deux pages, ou un témoignage noté sur l'une d'elles,
 * disent-ils ce lien ? « Enfant de Bran », « Bran est parent de Mira ». C'est
 * alors que le personnage le connaît, même si la relation est réservée au MJ.
 * Tout autre texte ne compte pas : au moindre doute, le lien reste tu.
 */
export function lienDit(lien: "parent" | "fratrie", a: string, b: string, temoignages: readonly string[] = []): boolean {
  // `a` est le parent de `b` ; une fratrie se dit dans les deux sens.
  const [x, y] = [aplat(a), aplat(b)];
  if (!x || !y) return false;
  const de = (nom: string) => ` (?:de|d) ${nom}$`;
  const dansUnNom = (nom: string, mots: string, autre: string) => new RegExp(`^(?:${mots})${de(autre)}`, "u").test(nom);
  const textes = temoignages.flatMap((t) => t.split(/[.!?»\n]/u)).map(aplat);
  const dansUnTexte = (motif: string) => textes.some((t) => new RegExp(`(?:^| )${motif}$`, "u").test(t));
  if (lien === "parent") {
    return (
      dansUnNom(y, "enfant|fille|fils", x) || dansUnNom(x, "parent|mere|pere", y) ||
      dansUnTexte(`${x} est (?:le |la |un )?(?:parent|mere|pere)${de(y).slice(0, -1)}`) || dansUnTexte(`${y} est (?:l |la |le )?(?:enfant|fille|fils)${de(x).slice(0, -1)}`)
    );
  }
  return [[x, y], [y, x]].some(
    ([un, autre]) =>
      dansUnNom(un!, "membre de la fratrie|soeur|frere|demi soeur|demi frere", autre!) ||
      dansUnTexte(`${un} et ${autre} (?:sont de la meme fratrie|ont un parent en commun)`) ||
      dansUnTexte(`${un} est (?:la |le )?(?:demi )?(?:soeur|frere)${de(autre!).slice(0, -1)}`)
  );
}
