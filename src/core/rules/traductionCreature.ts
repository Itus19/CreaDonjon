/**
 * V4-60 (ADR 0160) — la traduction d'une fiche de créature ne porte que les
 * mots. Module sans dépendance : il est lu par la relecture des blocs
 * (`blockVersions.ts`), sous le schéma de tous les blocs.
 */

type Entree = Record<string, unknown> & { name?: unknown; description?: unknown; id?: unknown; attack_bonus?: unknown };

/** Les nombres qui identifient une entrée dans les deux langues : ses dés, son DD, son bonus, sa recharge. */
function signature(e: Entree): Set<string> {
  const texte = `${typeof e.name === "string" ? e.name : ""} ${typeof e.description === "string" ? e.description : ""}`;
  const out = new Set<string>();
  for (const m of texte.matchAll(/(\d+)d(\d+)/g)) out.add(`${m[1]}d${m[2]}`);
  for (const m of texte.matchAll(/\b(?:DC|DD)\s*(\d+)/g)) out.add(`dd${m[1]}`);
  for (const m of texte.matchAll(/recharge\s*(\d)/gi)) out.add(`r${m[1]}`);
  for (const m of texte.matchAll(/(\d+)\s*\/\s*(?:day|jour)/gi)) out.add(`j${m[1]}`);
  if (typeof e.attack_bonus === "number") out.add(`+${e.attack_bonus}`);
  for (const m of texte.matchAll(/[:,]\s*\+(\d+)\b/g)) out.add(`+${m[1]}`);
  return out;
}

function ressemblance(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let commun = 0;
  for (const x of a) if (b.has(x)) commun++;
  return commun / Math.max(a.size, b.size);
}

/**
 * Apparie chaque entrée traduite à une entrée de base : par `id` quand la
 * traduction le porte ; sinon par leurs nombres (dés, DD, bonus, recharge),
 * l'ordre des deux listes pouvant différer (le texte français du SRD range
 * parfois « Incantation » avant « Souffle ») ; ce qui reste, dans l'ordre.
 * Rend, pour chaque entrée de base, l'indice de sa traduction (ou -1).
 */
export function apparierTraduction(base: readonly Entree[], traduit: readonly Entree[]): number[] {
  const pour = base.map(() => -1);
  const prise = new Set<number>();
  if (traduit.some((t) => typeof t.id === "string")) {
    base.forEach((b, i) => {
      const j = traduit.findIndex((t, k) => !prise.has(k) && typeof t.id === "string" && t.id === b.id);
      if (j >= 0) {
        pour[i] = j;
        prise.add(j);
      }
    });
    return pour;
  }
  const sb = base.map(signature);
  const st = traduit.map(signature);
  const paires: { i: number; j: number; score: number }[] = [];
  sb.forEach((a, i) => st.forEach((b, j) => {
    const score = ressemblance(a, b);
    if (score > 0) paires.push({ i, j, score });
  }));
  paires.sort((x, y) => y.score - x.score || Math.abs(x.i - x.j) - Math.abs(y.i - y.j));
  for (const p of paires) {
    if (pour[p.i] !== -1 || prise.has(p.j)) continue;
    pour[p.i] = p.j;
    prise.add(p.j);
  }
  // Les entrées sans nombre (Attaques multiples, la plupart des traits) : dans l'ordre, parmi celles qui restent.
  const restantes = traduit.map((_, j) => j).filter((j) => !prise.has(j));
  base.forEach((_, i) => {
    if (pour[i] === -1 && restantes.length > 0 && sb[i]!.size === 0) {
      const k = restantes.findIndex((j) => st[j]!.size === 0);
      if (k >= 0) pour[i] = restantes.splice(k, 1)[0]!;
    }
  });
  base.forEach((_, i) => {
    if (pour[i] === -1 && restantes.length > 0) pour[i] = restantes.shift()!;
  });
  return pour;
}

/**
 * `translatedBlockData` pour `actions`, `legendary_actions` et `traits` :
 * chaque entrée garde ce que la ligne de base joue (`id`, `play`, bonus,
 * dégâts, usage) et prend de la traduction son nom et sa description.
 */
export function fusionnerTraduction(blockType: string, base: unknown, traduit: unknown): unknown {
  const cle = blockType === "traits" ? "traits" : "actions";
  const listeDe = (d: unknown): Entree[] | null => {
    const l = d && typeof d === "object" ? (d as Record<string, unknown>)[cle] : undefined;
    return Array.isArray(l) ? (l.filter((x) => x && typeof x === "object") as Entree[]) : null;
  };
  const lb = listeDe(base);
  const lt = listeDe(traduit);
  if (!lb || !lt) return traduit ?? base;
  const pour = apparierTraduction(lb, lt);
  const fusion = lb.map((b, i) => {
    const t = pour[i]! >= 0 ? lt[pour[i]!] : undefined;
    if (!t) return b;
    return { ...b, ...(typeof t.name === "string" ? { name: t.name } : {}), ...(typeof t.description === "string" ? { description: t.description } : {}) };
  });
  return { ...(base as Record<string, unknown>), [cle]: fusion };
}

