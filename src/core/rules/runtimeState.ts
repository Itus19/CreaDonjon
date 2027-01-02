import type { Concentration, PendingRequest, RuntimeState } from "../schemas/runtimeState";

/**
 * Patch partiel (V1-B3, specs/wiki-blocs.md §4.5) : "une bascule ecrit le
 * plus petit fait possible". Les compteurs (hit_dice/resources/
 * spell_slots_used) et les sous-objets (hp/death_saves) se fusionnent cle
 * par cle ; les listes (conditions/attuned) se remplacent entierement —
 * une liste partielle n'a pas de sens ("juste ajouter une condition" se
 * fait en renvoyant la liste complete, calculee par l'appelant).
 */
export interface RuntimeStatePatch {
  hp?: Partial<RuntimeState["hp"]>;
  hit_dice?: Record<string, number>;
  exhaustion?: number;
  inspiration?: number;
  xp?: number;
  resources?: Record<string, number>;
  spell_slots_used?: Record<string, number>;
  pact_slots_used?: number;
  conditions?: string[];
  death_saves?: Partial<RuntimeState["death_saves"]>;
  attuned?: string[];
  /**
   * V3-B5 — `undefined` : champ non touché par ce patch (comportement de
   * tous les autres champs ci-dessus, via `??`). `null` : la demande est
   * explicitement EFFACÉE. Ces deux cas doivent rester distincts — un `??`
   * comme les autres champs confondrait "n'y touche pas" et "efface-la",
   * puisque `null ?? current` renverrait `current`, jamais `null`. C'est
   * pour ça que ce champ seul a besoin d'un test `!== undefined` dans
   * `mergeRuntimeState`, pas d'une exception dans la forme du patch.
   */
  pending_request?: PendingRequest | null;
  /** V3.1-24 — même distinction que `pending_request` : `undefined` n'y touche pas, `null` rompt la concentration. */
  concentration?: Concentration | null;
  /** V3.1-119 — liste remplacée entière, comme `conditions`. */
  choices_to_refresh?: string[];
  /** V4-111 — l'heure jusqu'où les aubes sont comptées ; remplacée entière. */
  dawn_checked_at?: RuntimeState["dawn_checked_at"];
  /** V4-183 — l'ordre des effets simultanés posé d'avance ; remplacé entier. */
  ordre_des_effets?: RuntimeState["ordre_des_effets"];
  /** V4-197 — les PV gardés du compagnon primitif ; `null` les efface (PV au maximum). */
  companion_hp?: number | null;
  /** V4-195 (Animation des morts, à la table) : la liste remplacée entière. */
  morts_animes?: RuntimeState["morts_animes"];
  /** V4-197 (Chaos maîtrisé) : `null` efface le double tirage en attente ; `undefined` n'y touche pas. */
  table_choice?: RuntimeState["table_choice"];
  /** V5-20 — la pratique, remplacée entière : `pratique.ts` rend la suivante. */
  practice?: RuntimeState["practice"];
  /** V5-34 — la foi et sa Faveur, remplacées entières : `foi.ts` rend la suivante. */
  faith?: RuntimeState["faith"];
  /** V5-35 — le pacte, remplacé entier : `pacte.ts` rend le suivant. */
  pact?: RuntimeState["pact"];
}

export function mergeRuntimeState(current: RuntimeState, patch: RuntimeStatePatch): RuntimeState {
  return {
    hp: { ...current.hp, ...patch.hp },
    hit_dice: { ...current.hit_dice, ...patch.hit_dice },
    exhaustion: patch.exhaustion ?? current.exhaustion,
    inspiration: patch.inspiration ?? current.inspiration,
    xp: patch.xp ?? current.xp,
    resources: { ...current.resources, ...patch.resources },
    spell_slots_used: { ...current.spell_slots_used, ...patch.spell_slots_used },
    pact_slots_used: patch.pact_slots_used ?? current.pact_slots_used,
    conditions: patch.conditions ?? current.conditions,
    death_saves: { ...current.death_saves, ...patch.death_saves },
    attuned: patch.attuned ?? current.attuned,
    pending_request: patch.pending_request !== undefined ? patch.pending_request : current.pending_request,
    concentration: patch.concentration !== undefined ? patch.concentration : current.concentration,
    choices_to_refresh: patch.choices_to_refresh ?? current.choices_to_refresh,
    ...(patch.dawn_checked_at !== undefined ? { dawn_checked_at: patch.dawn_checked_at } : current.dawn_checked_at !== undefined ? { dawn_checked_at: current.dawn_checked_at } : {}),
    ...(patch.ordre_des_effets !== undefined ? { ordre_des_effets: patch.ordre_des_effets } : current.ordre_des_effets !== undefined ? { ordre_des_effets: current.ordre_des_effets } : {}),
    ...(patch.companion_hp !== undefined ? { companion_hp: patch.companion_hp } : current.companion_hp !== undefined ? { companion_hp: current.companion_hp } : {}),
    ...(patch.morts_animes !== undefined ? { morts_animes: patch.morts_animes } : current.morts_animes !== undefined ? { morts_animes: current.morts_animes } : {}),
    ...(patch.table_choice !== undefined ? { table_choice: patch.table_choice } : current.table_choice !== undefined ? { table_choice: current.table_choice } : {}),
    ...((patch.practice ?? current.practice) ? { practice: patch.practice ?? current.practice } : {}),
    ...((patch.faith ?? current.faith) ? { faith: patch.faith ?? current.faith } : {}),
    ...((patch.pact ?? current.pact) ? { pact: patch.pact ?? current.pact } : {}),
  };
}
