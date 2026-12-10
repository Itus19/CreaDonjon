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
 * traduction le porte (V4-135 : les actions bonus, réactions et légendaires
 * ajoutées après coup) ; les autres par leurs nombres (dés, DD, bonus, recharge),
 * l'ordre des deux listes pouvant différer (le texte français du SRD range
 * parfois « Incantation » avant « Souffle ») ; ce qui reste, dans l'ordre.
 * Rend, pour chaque entrée de base, l'indice de sa traduction (ou -1).
 */
export function apparierTraduction(base: readonly Entree[], traduit: readonly Entree[]): number[] {
  const pour = base.map(() => -1);
  const prise = new Set<number>();
  // Une traduction qui porte un `id` ne va qu'à l'entrée de même `id`.
  traduit.forEach((t, j) => {
    if (typeof t.id !== "string") {
      return;
    }
    prise.add(j);
    const i = base.findIndex((b, k) => pour[k] === -1 && b.id === t.id);
    if (i >= 0) pour[i] = j;
  });
  // Les autres (une traduction plus ancienne, sans `id`) : parmi les entrées de base restantes.
  const libres = base.map((_, i) => i).filter((i) => pour[i] === -1);
  const sb = base.map(signature);
  const st = traduit.map(signature);
  const paires: { i: number; j: number; score: number }[] = [];
  libres.forEach((i) => st.forEach((b, j) => {
    if (prise.has(j)) return;
    const score = ressemblance(sb[i]!, b);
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
  libres.forEach((i) => {
    if (pour[i] === -1 && restantes.length > 0 && sb[i]!.size === 0) {
      const k = restantes.findIndex((j) => st[j]!.size === 0);
      if (k >= 0) pour[i] = restantes.splice(k, 1)[0]!;
    }
  });
  libres.forEach((i) => {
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


/** Une entrée traduite telle que `data/srd/monstres-actions-fr-2024.json` la donne : l'`id` de l'entrée anglaise, le nom et le texte français. */
export interface EntreeTraduite {
  id: string;
  name: string;
  desc: string;
}

/**
 * V4-135 — verse dans les blocs traduits d'une fiche de créature ses actions
 * bonus, réactions et actions légendaires traduites. Les actions bonus et les
 * réactions rejoignent `actions` (ADR 0160 §3), après les entrées déjà
 * traduites ; une entrée de même `id` est remplacée, si bien qu'un second
 * passage ne change rien. V4-139 : une créature ajoutée au bestiaire apporte
 * aussi ses traits et ses actions, qui remplacent les listes en place.
 */
export function ajouterActionsTraduites(
  blocks: Readonly<Record<string, unknown>>,
  ajout: {
    traits?: readonly EntreeTraduite[];
    actions?: readonly EntreeTraduite[];
    bonus_actions?: readonly EntreeTraduite[];
    reactions?: readonly EntreeTraduite[];
    legendary_actions?: readonly EntreeTraduite[];
  },
): Record<string, unknown> {
  const enEntree = (e: EntreeTraduite) => ({ id: e.id, name: e.name, description: e.desc });
  const out: Record<string, unknown> = { ...blocks };
  if (ajout.traits?.length) out.traits = { traits: ajout.traits.map(enEntree) };
  if (ajout.actions?.length) out.actions = { actions: ajout.actions.map(enEntree) };
  const nouvelles = [...(ajout.bonus_actions ?? []), ...(ajout.reactions ?? [])];
  if (nouvelles.length > 0) {
    const actions = out.actions && typeof out.actions === "object" ? (out.actions as Record<string, unknown>) : {};
    const avant = Array.isArray(actions.actions) ? (actions.actions as Entree[]) : [];
    const ids = new Set(nouvelles.map((e) => e.id));
    out.actions = { ...actions, actions: [...avant.filter((a) => !(typeof a.id === "string" && ids.has(a.id))), ...nouvelles.map(enEntree)] };
  }
  if (ajout.legendary_actions?.length) out.legendary_actions = { actions: ajout.legendary_actions.map(enEntree) };
  return out;
}
