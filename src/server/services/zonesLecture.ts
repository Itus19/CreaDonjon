import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { Point } from "@/src/core/rules/geometry";
import { estObjetDeSort, objetDeSortDe } from "@/src/core/rules/targeting";
import { coutDuPas, liberationsPossibles, modificateursDesZones, toucheParLaZone, zonesPosees, type Liberation, type ZonePosee } from "@/src/core/rules/zones";
import type { ActiveEffect } from "@/src/core/rules/sheet";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-108 (D5, D6) — où sont les zones qui durent d'un combat : la lecture
 * seule, sans rien jouer (la perception et le décompte des pas la lisent ;
 * `zonesALaTable` joue les coups). Coût : une lecture des effets du combat.
 */

/** Le camp d'une ligne : les PJ et leurs alliés d'un côté, les autres de l'autre. */
export const campDeLaLigne = (l: CombatParticipantRow, pcEntityIds: ReadonlySet<string>) => (l.is_ally || (l.entity_id !== null && pcEntityIds.has(l.entity_id)) ? "allies" : "adversaires");

export const posOf = (p: CombatParticipantRow): Point | null => (p.pos_x !== null && p.pos_y !== null ? { x: Number(p.pos_x), y: Number(p.pos_y) } : null);

export interface ScèneDesZones {
  effets: ActiveDurableEffect[];
  zones: ZonePosee[];
  /** Le camp d'une clé de porteur (entité d'un PJ ou `participant:<id>`). */
  campDe: (cle: string) => string | null;
  ligneDe: (cle: string) => CombatParticipantRow | undefined;
}

/** Les zones posées, d'après les effets du combat déjà lus et les lignes (positions). */
export function zonesDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>): ScèneDesZones {
  const ligneDe = (cle: string) => lignes.find((l) => porteurDeLaLigne(l, pcEntityIds) === cle || l.id === cle);
  const zones = zonesPosees(effets, (e) => {
    const porteur = ligneDe(e.bearer);
    if (e.zone.anchor === "bearer") return porteur ? posOf(porteur) : null;
    // L'objet du sort : la ligne invoquée par le lanceur sous la clé du sort (la Toile, les Ténèbres).
    const lanceur = ligneDe(e.source) ?? porteur;
    const objet = lanceur && e.ruleKey ? objetDeSortDe(lignes, lanceur.id, e.ruleKey) : null;
    return objet ? posOf(objet) : null;
  });
  return { effets: [...effets], zones, campDe: (cle) => {
      const l = ligneDe(cle);
      return l ? campDeLaLigne(l, pcEntityIds) : null;
    },
    ligneDe, };
}

export async function lireLesZones(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean },
): Promise<ScèneDesZones> {
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: p.combatId, participants: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  return zonesDesLignes(effets, p.lignes, p.pcEntityIds);
}

/**
 * Les zones qui changent la vue (D6), pour la perception. Une zone de vue est
 * posée par un objet de sort (Ténèbres, Toile) : sans objet de sort sur le
 * plan, rien n'est lu (le cas courant reste sans lecture).
 */
export async function zonesDeLaVue(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean },
): Promise<ZonePosee[]> {
  if (!p.lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return [];
  const { zones } = await lireLesZones(supabase, p);
  return zones.filter((z) => z.zone.scene?.obscured || z.zone.scene?.darkness || z.zone.wall?.blocks_sight);
}

/** Les libérations offertes à une ligne (Toile : entravée dedans), d'après les zones déjà lues. */
export function liberationsDeLaLigne(scene: Pick<ScèneDesZones, "zones">, ligne: CombatParticipantRow): Liberation[] {
  const etats = Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [];
  return liberationsPossibles(scene.zones, { pos: posOf(ligne), conditions: etats });
}

/** V4-108 — une libération telle que l'écran la propose : qui, de quelle zone, quel test. */
export interface LiberationDuPlan {
  participantId: string;
  zoneId: string;
  label: string;
  ability: Liberation["ability"];
  skill?: string;
  dc: number;
}

/** Les libérations des lignes données (le MJ : toutes ; une joueuse : la sienne). */
export function liberationsDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): LiberationDuPlan[] {
  if (!effets.some((e) => e.zone?.hits?.some((h) => h.escape))) return [];
  const scene = zonesDesLignes(effets, lignes, pcEntityIds);
  return pour.flatMap((l) => liberationsDeLaLigne(scene, l).map((x) => ({ participantId: l.id, zoneId: x.zoneId, label: x.label, ability: x.ability, ...(x.skill ? { skill: x.skill } : {}), dc: x.dc })));
}

/**
 * Ce que coûte un pas de cette ligne (terrain difficile des zones qui la
 * touchent : le clerc ne se ralentit pas dans ses Esprits gardiens) ; la
 * distance, sans zone.
 */
export function coutDuPasPour(
  scene: ScèneDesZones,
  ligne: CombatParticipantRow,
  pcEntityIds: ReadonlySet<string>,
  avant: Point,
  apres: Point,
  /** V4-161 : le terrain difficile peint par le MJ (`terrainDifficilePeint`). */
  terrainPeint?: (p: Point) => boolean,
): number {
  const creature = { id: porteurDeLaLigne(ligne, pcEntityIds), team: campDeLaLigne(ligne, pcEntityIds) };
  return coutDuPas(scene.zones.filter((z) => toucheParLaZone(z, creature, scene.campDe)), avant, apres, terrainPeint);
}


/** V4-108 (esquisse A) — une zone telle que le plan la peint : sa forme, son nom, le jeton qui la porte (le centre suit ce jeton). */
export interface ZoneDuPlan {
  id: string;
  label: string;
  forme: "cercle" | "carre";
  /** Rayon d'un cercle, côté d'un carré (mètres). */
  taille: number;
  /** Le participant au centre : le porteur (zone qui suit) ou l'objet du sort (zone posée). */
  ancreId: string;
  /** Ténèbres (le plan ne montre rien dedans à une joueuse) ou visibilité nulle. */
  opaque: boolean;
  /** Les participants que la zone épargne (Esprits gardiens), ceux de la vue seulement : un anneau pointillé vert. */
  epargnes?: string[];
  /** Ce qui reste de la zone (MJ seulement : une joueuse ne reçoit pas la durée, règle 5). */
  duree?: DureeDeLaZone;
}

/** La durée d'une zone telle que l'écran du MJ l'affiche ; tout `null`/`false` : durée non chiffrée. */
export interface DureeDeLaZone {
  /** Rounds restants. */
  tours: number | null;
  /** Le participant dont la fin de tour l'arrête. */
  finDeTourDe: string | null;
  concentration: boolean;
  /** Jusqu'au prochain repos. */
  repos: boolean;
}

/** Le participant au centre d'une zone : le porteur, ou l'objet du sort de son lanceur. */
function ancreDe(e: ActiveDurableEffect & { zone: NonNullable<ActiveDurableEffect["zone"]> }, lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>): string | null {
  const ligneDe = (cle: string) => lignes.find((l) => porteurDeLaLigne(l, pcEntityIds) === cle || l.id === cle);
  const porteur = ligneDe(e.bearer);
  if (e.zone.anchor === "bearer") return porteur?.id ?? null;
  const lanceur = ligneDe(e.source) ?? porteur;
  return lanceur && e.ruleKey ? (objetDeSortDe(lignes, lanceur.id, e.ruleKey)?.id ?? null) : null;
}

/**
 * Les zones à peindre sur le plan. Une joueuse ne reçoit que celles dont le
 * jeton central est dans sa vue (un lanceur masqué ne trahit pas sa place).
 * Coût : les effets du combat (une lecture), seulement à l'ouverture du plan
 * et après un geste ou une bascule de tour.
 */
export function zonesDuPlan(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, visibles?: ReadonlySet<string>, avecDuree = false): ZoneDuPlan[] {
  const out: ZoneDuPlan[] = [];
  for (const e of effets) {
    if (!e.zone) continue;
    const ancreId = ancreDe({ ...e, zone: e.zone }, lignes, pcEntityIds);
    if (!ancreId || (visibles && !visibles.has(ancreId))) continue;
    const carre = e.zone.area.shape === "cube";
    const epargnes = (e.zone.spared ?? []).flatMap((cle) => {
      const l = lignes.find((x) => porteurDeLaLigne(x, pcEntityIds) === cle);
      return l && (!visibles || visibles.has(l.id)) ? [l.id] : [];
    });
    out.push({
      id: e.instanceId,
      label: e.label,
      forme: carre ? "carre" : "cercle",
      taille: e.zone.area.size,
      ancreId,
      opaque: e.zone.scene?.darkness !== undefined || e.zone.scene?.obscured === "heavy",
      ...(epargnes.length > 0 ? { epargnes } : {}),
      ...(avecDuree
        ? {
            duree: {
              tours: e.remainingRounds,
              finDeTourDe: e.untilTurnEnd ? (lignes.find((x) => porteurDeLaLigne(x, pcEntityIds) === e.untilTurnEnd!.actor || x.id === e.untilTurnEnd!.actor)?.id ?? null) : null,
              concentration: e.concentration,
              repos: e.untilRest !== false,
            },
          }
        : {}),
    });
  }
  return out;
}

/**
 * V4-167 (Sanctuaire de dame Nature) — ce que les zones posées donnent à cette
 * ligne là où elle se tient (Abri partiel, Résistance), en effets de couche 7
 * comme les auras reçues. Recalculé à chaque jet, jamais stocké (règle 16).
 *
 * Coût (QUOTAS) : rien sans objet de sort sur le plan (le cas courant) ; sinon
 * une lecture des effets du combat. Les zones qui donnent quelque chose sont
 * posées sur leur objet de sort.
 */
export async function effetsDesZonesPour(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; cible: CombatParticipantRow; callerIsGm: boolean },
): Promise<ActiveEffect[]> {
  const pos = posOf(p.cible);
  if (!pos || !p.lignes.some(estObjetDeSort)) return [];
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.cible.combat_id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  const creature = { id: porteurDeLaLigne(p.cible, p.pcEntityIds), team: campDeLaLigne(p.cible, p.pcEntityIds), pos };
  return modificateursDesZones(scene.zones, creature, scene.campDe).map((z) => ({
    key: z.key,
    label: z.label,
    modifiers: z.modifiers.map((m) => ({ target: m.target, op: m.op, ...(m.value === undefined ? {} : { value: m.value }), source: z.key, label: `${z.label} (zone)`, layer: 7 as const })),
  }));
}
