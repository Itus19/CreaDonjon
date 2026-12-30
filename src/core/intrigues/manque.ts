import { bandeQuiRecrute, conditionDe, estAdulte, graineDeLaCondition, pente, pression } from "../worldgen/condition";
import { cacheUnAmour, maturiteParDefaut, situationIntimeDe } from "../worldgen/intimeEnVille";
import { penchantsOf } from "../psyche/orientation";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { CastPerson } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { personStatesOf } from "./catchUp";
import type { IntrigueState } from "./progress";
import type { RoleCondition } from "./template";

/**
 * V4-221 (specs/vie-du-monde.md §16) — le lien entre les intrigues et la
 * condition matérielle des gens, dans les deux sens. Module PUR.
 */

export interface Manque {
  ruinee?: true;
  demunie?: true;
  /** V4-49 — prise pour l'amour qu'elle cache. */
  amourCache?: true;
}

/** Les rôles qui demandent telle condition, par gabarit. */
const rolesQui = (...kinds: RoleCondition["kind"][]) => new Map(INTRIGUE_TEMPLATES.map((t) => [t.key, t.roles.filter((r) => r.conditions.some((c) => kinds.includes(c.kind))).map((r) => r.key)]));
const ROLES_DU_BESOIN = rolesQui("in_need", "tempted_by_band");
const ROLES_DE_L_AMOUR_CACHE = rolesQui("hidden_love");

/**
 * Ce que les intrigues disent de la condition des gens, relu d'elles-mêmes
 * (règle 16) : qui a été ruiné, et qui a été pris parce qu'il n'avait plus
 * rien. Le second garde ce manque : sans cela, une personne calculée devenue
 * une page changerait de condition au moment où on la rencontre.
 */
export function manqueDesIntrigues(intrigues: readonly IntrigueState[]): Map<string, Manque> {
  const out = new Map<string, Manque>();
  const noter = (id: string, m: Manque) => out.set(id, { ...out.get(id), ...m });
  for (const [id, etat] of Object.entries(personStatesOf(intrigues))) if (etat === "ruined") noter(id, { ruinee: true });
  for (const i of intrigues) {
    for (const role of ROLES_DU_BESOIN.get(i.templateKey) ?? []) {
      const id = i.roles[role];
      if (id) noter(id, { demunie: true });
    }
    for (const role of ROLES_DE_L_AMOUR_CACHE.get(i.templateKey) ?? []) {
      const id = i.roles[role];
      if (id) noter(id, { amourCache: true });
    }
  }
  return out;
}

/** V4-49 — cette personne du vivier cache-t-elle un amour que sa ville n'admet pas ? Jamais sans un âge adulte connu. */
function amourCacheDe(p: CastPerson, ville: SettlementBlockData, villeId: string, manque: Manque | undefined): boolean {
  const s = situationIntimeDe({ seed: graineDeLaCondition(ville, p.id), age: p.age ?? null, adulte: maturiteParDefaut(ville), archetype: p.archetype, penchants: penchantsOf(p.id, null, []), ...(manque?.amourCache ? { amourCache: true } : {}) }, ville);
  return p.siteId === villeId && cacheUnAmour(s);
}

/** Le vivier d'une ville, chacun avec la pression de son manque, et qui une bande des environs tenterait. Les gens d'ailleurs et le personnage n'en ont pas : on ne sait rien de leur ville. */
export function avecLeManque(gens: readonly CastPerson[], ville: SettlementBlockData, villeId: string, manque: ReadonlyMap<string, Manque>): CastPerson[] {
  const recrute = bandeQuiRecrute(ville) !== null;
  return gens.map((p) => {
    if (p.isPlayer || p.siteId !== villeId) return p;
    const personne = { seed: graineDeLaCondition(ville, p.id), archetype: p.archetype, ...(p.age === undefined ? {} : { age: p.age }), ...manque.get(p.id) };
    const condition = conditionDe(personne, ville);
    const tentee = recrute && pente(condition, { poles: p.poles, valeurs: p.valeurs ?? {}, lignes: p.lignes ?? [] }, "join_gang", !estAdulte(personne));
    return { ...p, pression: pression(condition), ...(tentee ? { tenteeParUneBande: true as const } : {}), ...(amourCacheDe(p, ville, villeId, manque.get(p.id)) ? { amourCache: true } : {}) };
  });
}
