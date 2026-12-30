import "server-only";
import type { BriquesDEffet } from "@/src/core/rules/etats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { reveilleParUneAction, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { EN_FEU } from "@/src/core/rules/objetsJetes";
import { CONTACT_METRES, distance, type Point } from "@/src/core/rules/geometry";
import { estObjetDeSort, objetDeSortDe } from "@/src/core/rules/targeting";
import { estFeuGregeois, OBJETS_POSES, ramassagesPossibles, type Ramassage } from "@/src/core/rules/objetsJetes";
import { abriDesMurs, brechesDuMur, briquesDesZones, liberationsDesEffets, couchesTombees, coutDuPas, degatsDesCouches, degatsDesPans, enPleinSoleilDansLesZones, etatsDeLaScene, liberationsPossibles, retensionsPossibles, type Retension, modificateursDesZones, murQuiDevie, quadrillageDe, nombreDePans, pointADistance, tailleDuMur, zonesAllumees, zonesDuPas, zonesDAuraDites, zonesPosees, type Liberation, type ZonePosee } from "@/src/core/rules/zones";
import { zoneSansSurface } from "@/src/core/rules/pouvoirsDuConvoque";
import type { ActiveEffect } from "@/src/core/rules/sheet";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { haloDe } from "@/src/core/rules/lumieres";
import { reussiteSansDegatsEnSituation, type FaitsDuJet } from "@/src/core/rules/situation";
import { caseLaPlusProche, casesBrulees, casesParCote, PORTEE_DE_LA_FLAMME } from "@/src/core/rules/toileQuiBrule";
import { flammesNuesPortees } from "@/src/core/rules/lumieres";
import { couverturesPossibles, estCouvert, estLumiereDeSort, lumiereDeSortCouverte, SORTS_A_COUVRIR, type CouvertureOfferte } from "@/src/core/rules/objetCouvert";

const etatsDeLaLigne = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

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

/** V4-149 : les états du porteur d'une zone, lus sur sa ligne (une zone d'aura s'éteint quand il est Neutralisé). */
const etatsDuPorteurDesLignes = (ligneDe: (cle: string) => CombatParticipantRow | undefined) => (cle: string): string[] => {
  const c = ligneDe(cle)?.conditions;
  return Array.isArray(c) ? c.filter((x): x is string => typeof x === "string") : [];
};

/**
 * V4-149 (esquisse A de V4-146) — sans plan, les zones d'aura (le Nimbe sacré)
 * où le MJ a dit cette ligne, à la main (« Dans l'aura de… », `in_aura_of`).
 * Une source posée avec la ligne se lit sur le plan, pas ici. La ligne s'y
 * tient en `pointADistance(0)`. Aucune lecture : les effets sont déjà lus.
 */
export function zonesDitesPour(scene: Pick<ScèneDesZones, "effets" | "ligneDe">, ligne: CombatParticipantRow, lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>): ZonePosee[] {
  const dites = Array.isArray(ligne.in_aura_of) ? ligne.in_aura_of : [];
  const porteurs = dites.flatMap((id) => {
    const source = lignes.find((l) => l.id === id);
    if (!source || (posOf(source) && posOf(ligne))) return [];
    return [porteurDeLaLigne(source, pcEntityIds)];
  });
  return porteurs.length === 0 ? [] : zonesAllumees(zonesDAuraDites(scene.effets, porteurs), etatsDuPorteurDesLignes(scene.ligneDe));
}

/** Les zones posées, d'après les effets du combat déjà lus et les lignes (positions). */
export function zonesDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>): ScèneDesZones {
  const ligneDe = (cle: string) => lignes.find((l) => porteurDeLaLigne(l, pcEntityIds) === cle || l.id === cle);
  // L'objet du sort : la ligne invoquée par le lanceur sous la clé du sort (la Toile, les Ténèbres).
  const objetDe = (e: { source: string; bearer: string; ruleKey?: string }) => {
    const lanceur = ligneDe(e.source) ?? ligneDe(e.bearer);
    return lanceur && e.ruleKey ? objetDeSortDe(lignes, lanceur.id, e.ruleKey) : null;
  };
  const zones = zonesPosees(
    effets,
    (e) => {
      if (e.zone.anchor === "bearer") {
        const porteur = ligneDe(e.bearer);
        return porteur ? posOf(porteur) : null;
      }
      const objet = objetDe(e);
      // V4-195 : l'objet des Ténèbres, de la Lumière du jour, recouvert : l'effet est bloqué.
      if (objet && e.ruleKey && SORTS_A_COUVRIR.has(e.ruleKey) && estCouvert(etatsDeLaLigne(objet))) return null;
      return objet ? posOf(objet) : null;
    },
    // V4-179 : les pans brisés d'un mur sont marqués sur son objet de sort.
    (e) => {
      const objet = objetDe(e);
      return objet ? brechesDuMur(e.zone, etatsDeLaLigne(objet)) : [];
    },
    // V4-181 : les couches tombées d'un mur en couches, marquées de même.
    (e) => {
      const objet = objetDe(e);
      return objet && e.zone.wall ? couchesTombees(e.zone.wall, etatsDeLaLigne(objet)) : [];
    },
    // V4-195 (Toile d'araignée) : les cases brûlées ou en feu, marquées de même.
    (e) => {
      const objet = objetDe(e);
      return objet ? casesBrulees(etatsDeLaLigne(objet)) : [];
    },
  );
  return { effets: [...effets], zones: zonesAllumees(zones, etatsDuPorteurDesLignes(ligneDe)), campDe: (cle) => {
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
  return zones.filter((z) => z.zone.scene?.obscured || z.zone.scene?.darkness || z.zone.scene?.light || z.zone.wall?.blocks_sight);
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
  /** V4-193 (Frappe piégeuse) : l'allié que cette créature peut libérer (son nom) ; `zone` est alors le nom de l'effet seul. */
  allie?: string;
  zone?: string;
}

/** Les libérations des lignes données (le MJ : toutes ; une joueuse : la sienne). */
export function liberationsDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): LiberationDuPlan[] {
  const parZone = effets.some((e) => e.zone?.hits?.some((h) => h.escape));
  // V4-193 : et les effets qui durent dont on se libère (Frappe piégeuse).
  const parEffet = effets.some((e) => e.escape);
  if (!parZone && !parEffet) return [];
  const scene = parZone ? zonesDesLignes(effets, lignes, pcEntityIds) : { zones: [] };
  const ligneDuPorteur = (cle: string) => lignes.find((x) => porteurDeLaLigne(x, pcEntityIds) === cle);
  return pour.flatMap((l) => {
    const ici = posOf(l);
    // V4-193 : et les prises d'un autre à sa portée qu'elle peut défaire (« une créature à portée de la cible »).
    const autres = {
      distanceA: (cle: string) => {
        const la = ligneDuPorteur(cle);
        const pos = la ? posOf(la) : null;
        return ici && pos ? Math.hypot(pos.x - ici.x, pos.y - ici.y) : null;
      },
      nomDe: (cle: string) => ligneDuPorteur(cle)?.label ?? "une autre créature",
    };
    return [...liberationsDeLaLigne(scene, l), ...liberationsDesEffets(effets, porteurDeLaLigne(l, pcEntityIds), autres)].map((x) => {
      const allie = x.porteur ? ligneDuPorteur(x.porteur)?.label : undefined;
      const zone = x.porteur ? effets.find((e) => e.instanceId === x.zoneId)?.label : undefined;
      return { participantId: l.id, zoneId: x.zoneId, label: x.label, ability: x.ability, ...(x.skill ? { skill: x.skill } : {}), dc: x.dc, ...(allie ? { allie } : {}), ...(zone ? { zone } : {}) };
    });
  });
}

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/** V4-132 — les pièges refermés que cette ligne peut retendre (à portée de main, plus personne dedans), d'après les zones déjà lues. */
export function retensionsDeLaLigne(scene: Pick<ScèneDesZones, "zones">, lignes: readonly CombatParticipantRow[], ligne: CombatParticipantRow): Retension[] {
  if (!scene.zones.some((z) => z.zone.sprung)) return [];
  const autres = lignes.filter((l) => l.id !== ligne.id && !estObjetDeSort(l)).map((l) => ({ pos: posOf(l), conditions: etatsDe(l) }));
  return retensionsPossibles(scene.zones, { pos: posOf(ligne), conditions: etatsDe(ligne) }, autres);
}

/** V4-132 — un piège à retendre tel que l'écran le propose : qui, et quel piège. */
export interface RetensionDuPlan {
  participantId: string;
  zoneId: string;
  label: string;
}

/** Les retensions des lignes données (le MJ : toutes ; une joueuse : la sienne), sans lecture de plus. */
export function retensionsDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): RetensionDuPlan[] {
  if (!effets.some((e) => e.zone?.sprung)) return [];
  const scene = zonesDesLignes(effets, lignes, pcEntityIds);
  return pour.filter((l) => !estObjetDeSort(l)).flatMap((l) => retensionsDeLaLigne(scene, lignes, l).map((r) => ({ participantId: l.id, zoneId: r.zoneId, label: r.label })));
}

const POSES = new Set<string>(OBJETS_POSES);
/** V4-132 — l'effet d'un objet posé (chausse-trappes, billes, piège à mâchoires). */
export const estObjetPose = (e: Pick<ActiveDurableEffect, "ruleKey" | "zone">): boolean => e.zone !== undefined && e.ruleKey !== undefined && POSES.has(e.ruleKey);

/** V4-132 — les objets posés que cette ligne peut ramasser (à portée de main, personne de pris dedans), d'après les zones déjà lues. */
export function ramassagesDeLaLigne(scene: Pick<ScèneDesZones, "zones">, lignes: readonly CombatParticipantRow[], ligne: CombatParticipantRow): Ramassage[] {
  if (!scene.zones.some((z) => z.ruleKey && POSES.has(z.ruleKey))) return [];
  const autres = lignes.filter((l) => l.id !== ligne.id && !estObjetDeSort(l)).map((l) => ({ pos: posOf(l), conditions: etatsDe(l) }));
  return ramassagesPossibles(scene.zones, { pos: posOf(ligne), conditions: etatsDe(ligne) }, autres);
}

/** V4-132 — un objet à ramasser tel que l'écran le propose : qui, et quel objet. */
export interface RamassageDuPlan {
  participantId: string;
  zoneId: string;
  label: string;
}

/** Les ramassages des lignes données (le MJ : toutes ; une joueuse : la sienne), sans lecture de plus. */
export function ramassagesDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): RamassageDuPlan[] {
  if (!effets.some(estObjetPose)) return [];
  const scene = zonesDesLignes(effets, lignes, pcEntityIds);
  return pour.filter((l) => !estObjetDeSort(l)).flatMap((l) => ramassagesDeLaLigne(scene, lignes, l).map((r) => ({ participantId: l.id, zoneId: r.zoneId, label: r.label })));
}

/** V4-132 (esquisse A) — « Éteindre les flammes » offert à une ligne en feu (feu grégeois) : qui, et l'effet à retirer. */
export interface ExtinctionDuPlan {
  participantId: string;
  effetId: string;
  label: string;
}

/** Les lignes en feu parmi `pour` (le MJ : toutes ; une joueuse : la sienne), d'après les effets déjà lus : aucune lecture de plus. */
export function extinctionsDesLignes(effets: readonly ActiveDurableEffect[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): ExtinctionDuPlan[] {
  const enFeu = effets.filter(estEnFeu);
  if (enFeu.length === 0) return [];
  return pour.flatMap((l) => {
    const cle = porteurDeLaLigne(l, pcEntityIds);
    return enFeu.filter((e) => e.bearer === cle).map((e) => ({ participantId: l.id, effetId: e.instanceId, label: e.label }));
  });
}

/** V4-195 — « Secouer {allié} » : un allié debout de la ligne, à son contact, tenu par un effet qu'une action secoue. */
export interface ReveilDuPlan {
  participantId: string;
  allieId: string;
  allie: string;
  /** Il dort (Souffle de sommeil) ou il est hébété (Motif hypnotique). */
  dort: boolean;
}

/**
 * V4-195 (Motif hypnotique, Souffle de sommeil) — les alliés que chaque ligne de `pour` peut secouer d'une action :
 * même camp, à 1,50 m sur le plan (sans positions : toujours), tenus par un effet `reveilleParUneAction`.
 */
export function reveilsDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): ReveilDuPlan[] {
  const secouables = effets.filter(reveilleParUneAction);
  if (secouables.length === 0) return [];
  return pour.flatMap((l) =>
    lignes.flatMap((x) => {
      if (x.id === l.id || campDeLaLigne(x, pcEntityIds) !== campDeLaLigne(l, pcEntityIds)) return [];
      const a = posOf(l);
      const b = posOf(x);
      if (a && b && distance(a, b) > CONTACT_METRES + 0.01) return [];
      const cle = porteurDeLaLigne(x, pcEntityIds);
      const siens = secouables.filter((e) => e.bearer === cle);
      return siens.length > 0 ? [{ participantId: l.id, allieId: x.id, allie: x.label, dort: siens.some((e) => e.conditions.includes("unconscious")) }] : [];
    }),
  );
}

/** V4-195 (Toile d'araignée) — une toile où cette ligne peut porter sa flamme nue (rangée « Mettre le feu à… »). */
export interface IncendieDuPlan {
  participantId: string;
  zoneId: string;
  toile: string;
}

/**
 * Les toiles où chaque ligne de `pour` peut mettre le feu : elle porte une flamme nue (torche, lampe) et une case de
 * toile qui n'a pas brûlé est à portée de main. Aucune lecture : les effets sont déjà lus.
 */
export function incendiesDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): IncendieDuPlan[] {
  if (!effets.some((e) => e.zone?.flammable)) return [];
  const { zones } = zonesDesLignes(effets, lignes, pcEntityIds);
  return pour.flatMap((l) => {
    const pos = posOf(l);
    const cle = porteurDeLaLigne(l, pcEntityIds);
    if (!pos || flammesNuesPortees(effets.filter((e) => e.bearer === cle)).length === 0) return [];
    return zones.flatMap((z) => {
      const q = quadrillageDe(z);
      const c = q ? caseLaPlusProche(q, z.brulees ?? [], pos) : null;
      return c && c.distance <= PORTEE_DE_LA_FLAMME ? [{ participantId: l.id, zoneId: z.instanceId, toile: z.label }] : [];
    });
  });
}

/** V4-195 — « Couvrir {objet} » ou « Découvrir {objet} » : l'objet des Ténèbres, de la Lumière du jour, au contact de la ligne, ou celui de la Lumière qu'elle tient (`objetId` : sa propre ligne). */
export function couverturesDesLignes(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, pour: readonly CombatParticipantRow[]): (CouvertureOfferte & { participantId: string })[] {
  // La lumière d'un sort que la ligne porte (Lumière, Flamme éternelle) : l'objet qu'elle tient se recouvre aussi.
  const portees = pour.flatMap((l) => {
    const cle = porteurDeLaLigne(l, pcEntityIds);
    return effets.filter((e) => e.bearer === cle && estLumiereDeSort(e)).map((e) => ({ zoneId: e.instanceId, objetId: l.id, objet: e.label, couvert: lumiereDeSortCouverte(e), participantId: l.id }));
  });
  if (!effets.some((e) => e.ruleKey && SORTS_A_COUVRIR.has(e.ruleKey) && e.zone)) return portees;
  const ligneDe = (cle: string) => lignes.find((l) => porteurDeLaLigne(l, pcEntityIds) === cle || l.id === cle);
  const objetDe = (e: { source: string; bearer: string; ruleKey?: string }) => {
    const lanceur = ligneDe(e.source) ?? ligneDe(e.bearer);
    const o = lanceur && e.ruleKey ? objetDeSortDe(lignes, lanceur.id, e.ruleKey) : null;
    return o ? { id: o.id, pos: posOf(o), conditions: etatsDeLaLigne(o) } : null;
  };
  const deSort = effets.filter((e) => e.zone);
  return [...portees, ...pour.flatMap((l) =>
    couverturesPossibles(
      deSort.map((e) => ({ instanceId: e.instanceId, label: e.label, ...(e.ruleKey ? { ruleKey: e.ruleKey } : {}), zone: e.zone ?? null })),
      (x) => {
        const e = deSort.find((d) => d.instanceId === x.instanceId);
        return e ? objetDe({ source: e.source, bearer: e.bearer, ...(e.ruleKey ? { ruleKey: e.ruleKey } : {}) }) : null;
      },
      { id: l.id, pos: posOf(l) },
    ).map((c) => ({ ...c, participantId: l.id })),
  )];
}

/** V4-132 — l'effet « En feu » du feu grégeois (fiche de 2024 ou flasque de 2014). */
export function estEnFeu(e: Pick<ActiveDurableEffect, "ruleKey" | "effectId">): boolean {
  return estFeuGregeois(e.ruleKey) && e.effectId === EN_FEU;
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
  // V4-186 : un mur qu'on traverse lentement (Mur d'épines) ralentit tout le monde, même son lanceur.
  return coutDuPas(zonesDuPas(scene.zones, creature, scene.campDe), avant, apres, terrainPeint);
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
  /** V4-143 : la zone est un mur, centré sur son jeton. */
  mur?: MurDuPlan;
  /** V4-187 (esquisse A) : une ligne dirigée depuis son porteur (Bourrasque). */
  ligne?: LigneDuPlan;
  /** V4-187 (esquisse A) : le cône d'une lanterne sourde allumée, tourné d'une touche. */
  faisceau?: FaisceauDuPlan;
  /** V4-187 (esquisse A du halo) : la lumière en rond que porte le jeton (portées vive et faible, en mètres). */
  halo?: { vive: number; faible: number };
  /** V4-195 (Toile d'araignée) : le quadrillage d'une zone qui brûle, ses cases brûlées (`enFeu` : elles brûlent encore). */
  toile?: ToileDuPlan;
}

/** V4-195 — les cases d'une toile sur le plan : `cases` par côté, et celles que le feu a prises. */
export interface ToileDuPlan {
  cases: number;
  brulees: { i: number; j: number; enFeu: boolean }[];
}

/** V4-187 (esquisse A) — une lanterne sourde sur le plan : sa direction (`null` : pas encore tournée, elle éclaire en rond), sa portée. */
export interface FaisceauDuPlan {
  angle: number | null;
  vive: number;
  faible: number;
  /** La fiche qui la porte : la route du geste est la sienne. */
  entityId: string;
  /** Celle ou celui qui regarde peut la tourner (le MJ ; la joueuse qui la porte). */
  tournable: boolean;
}

/** V4-187 (esquisse A) — une ligne de vent sur le plan : sa direction (`null` tant qu'elle attend la touche), sa taille. */
export interface LigneDuPlan {
  angle: number | null;
  longueur: number;
  largeur: number;
  /** Celle ou celui qui regarde peut la diriger (le MJ ; la joueuse dont le personnage l'a lancée). */
  dirigeable: boolean;
}

/** V4-143 (esquisse A) — un mur tel que le plan le peint, et ce qu'on peut en faire. */
export interface MurDuPlan {
  forme: "ligne" | "anneau";
  /** Degrés, 0 : vers la droite du plan. */
  angle: number;
  /** Longueur d'une ligne ou rayon d'un anneau, posés (mètres). */
  taille: number;
  /** La plus grande taille que permet la fiche. */
  tailleMax: number;
  epaisseur: number;
  /** Le côté actif (Mur de feu) et sa portée ; `null` : aucun. */
  cote: "left" | "right" | "inside" | "outside" | null;
  portee: number | null;
  bloquePassage: boolean;
  bloqueVue: boolean;
  /** Celle ou celui qui regarde peut le poser ou retourner son côté (le MJ ; la joueuse dont le personnage l'a lancé). */
  posable: boolean;
  /** V4-179 (esquisse A) : un mur qu'on brise, pan par pan ; `degats` : [rang, dégâts subis] des pans abîmés. */
  pans?: PansDuPlan;
  /** V4-179 : un sort le fait tomber d'un coup (Désintégration contre un Mur de force) : son jeton se vise, rang 0. */
  tombeSous?: string[];
  /** V4-181 : sa première pose repousse qui est pris dedans, du côté que le lanceur choisit (Mur de pierre, de glace, de force). */
  repousseALaPose?: boolean;
  /** V4-181 (esquisse A) : un mur à forme libre, posé par coudes (Mur de vent). */
  formeLibre?: boolean;
  /** V4-181 : son tracé à coudes, en points relatifs à son jeton. */
  trace?: { x: number; y: number }[];
  /** V4-181 (esquisse A) : un mur en couches (Mur prismatique) : sa CA, et chaque couche dans l'ordre, tombée ou non. */
  couches?: CouchesDuPlan;
}

export interface CouchesDuPlan {
  ca: number;
  liste: { id: string; label: string; tombee: boolean; degats: number; seuil: number | null; typeDeDegats: string | null; sorts: string[] }[];
}

export interface PansDuPlan {
  nombre: number;
  longueur: number;
  ca: number;
  pv: number;
  degats: [number, number][];
  breches: number[];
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
export function ancreDeLaZone(e: ActiveDurableEffect & { zone: NonNullable<ActiveDurableEffect["zone"]> }, lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>): string | null {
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
export function zonesDuPlan(
  effets: readonly ActiveDurableEffect[],
  lignes: readonly CombatParticipantRow[],
  pcEntityIds: ReadonlySet<string>,
  visibles?: ReadonlySet<string>,
  avecDuree = false,
  /** V4-143 : qui peut poser un mur ; absent, personne. */
  peutPoser?: (e: ActiveDurableEffect) => boolean,
): ZoneDuPlan[] {
  const out: ZoneDuPlan[] = [];
  for (const e of effets) {
    if (!e.zone) {
      // V4-187 : la lanterne sourde de qui la porte, posé sur le plan.
      const l = e.faisceau ? lignes.find((x) => porteurDeLaLigne(x, pcEntityIds) === e.bearer && x.entity_id !== null) : undefined;
      if (e.faisceau && l && l.entity_id && (!visibles || visibles.has(l.id))) {
        out.push({
          id: e.instanceId,
          label: e.label,
          forme: "cercle",
          taille: e.faisceau.bright + e.faisceau.dim,
          ancreId: l.id,
          opaque: false,
          faisceau: { angle: e.faisceau.vers ?? null, vive: e.faisceau.bright, faible: e.faisceau.dim, entityId: l.entity_id, tournable: peutPoser ? peutPoser(e) : false },
        });
      }
      continue;
    }
    // V4-258 : ce qui ne frappe qu'à la touche ou à la chute de son porteur n'est pas une surface à peindre.
    const ancreId = zoneSansSurface(e.zone) ? null : ancreDeLaZone({ ...e, zone: e.zone }, lignes, pcEntityIds);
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
      ...(() => {
        // V4-195 : une toile qui brûle montre ses cases prises par le feu (les marques de son objet de sort).
        if (!e.zone.flammable || !carre) return {};
        const objet = lignes.find((l) => l.id === ancreId);
        const brulees = objet ? casesBrulees(etatsDeLaLigne(objet)) : [];
        return { toile: { cases: casesParCote({ centre: { x: 0, y: 0 }, size: e.zone.area.size, cell: e.zone.flammable.cell_m }), brulees: brulees.map((b) => ({ i: b.i, j: b.j, enFeu: b.exposant != null })) } };
      })(),
      ...(e.zone.aimed ? { ligne: { angle: e.zone.aim ?? null, longueur: e.zone.area.size, largeur: e.zone.area.width ?? 3, dirigeable: peutPoser ? peutPoser(e) : false } } : {}),
      ...(e.zone.wall
        ? {
            mur: {
              forme: e.zone.area.shape === "line" ? ("ligne" as const) : ("anneau" as const),
              angle: e.zone.wall.angle,
              taille: tailleDuMur({ zone: e.zone }),
              tailleMax: e.zone.area.size,
              epaisseur: e.zone.area.width ?? 0.3,
              cote: e.zone.wall.active_side ?? null,
              portee: e.zone.wall.active_side ? (e.zone.wall.side_reach ?? null) : null,
              bloquePassage: e.zone.wall.blocks_movement === true,
              bloqueVue: e.zone.wall.blocks_sight === true,
              posable: peutPoser ? peutPoser(e) : false,
              ...(e.zone.wall.free_shape && e.zone.area.shape === "line" ? { formeLibre: true } : {}),
              ...(e.zone.wall.trace ? { trace: e.zone.wall.trace.map((p) => ({ x: p.x, y: p.y })) } : {}),
              ...(() => {
                const pans = e.zone.wall.panels;
                const objet = lignes.find((l) => l.id === ancreId);
                const etats = objet ? etatsDeLaLigne(objet) : [];
                return {
                  ...(pans
                    ? { pans: { nombre: nombreDePans({ zone: e.zone }), longueur: pans.length, ca: pans.ac, pv: pans.hp, degats: [...degatsDesPans(etats)], breches: brechesDuMur(e.zone, etats) } }
                    : {}),
                  ...(e.zone.wall.destroyed_by ? { tombeSous: [...e.zone.wall.destroyed_by] } : {}),
                  ...(e.zone.wall.pushes_out && e.zone.wall.size === undefined ? { repousseALaPose: true } : {}),
                  ...(e.zone.wall.layers
                    ? (() => {
                        const tombees = couchesTombees(e.zone.wall, etats);
                        const subis = degatsDesCouches(etats);
                        return {
                          couches: {
                            ca: e.zone.wall.layers_ac ?? 10,
                            liste: e.zone.wall.layers.map((c) => ({
                              id: c.id,
                              label: c.label,
                              tombee: tombees.includes(c.id),
                              degats: Number.isFinite(subis.get(c.id) ?? 0) ? (subis.get(c.id) ?? 0) : (c.damage?.amount ?? 0),
                              seuil: c.damage?.amount ?? null,
                              typeDeDegats: c.damage?.type ?? null,
                              sorts: [...(c.spells ?? [])],
                            })),
                          },
                        };
                      })()
                    : {}),
                };
              })(),
            },
          }
        : {}),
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
  // V4-187 (esquisse A du halo) : la lumière en rond de chaque ligne posée, sous les autres zones ; le plan ne la peint que dans la pénombre ou le noir.
  const halos: ZoneDuPlan[] = lignes.flatMap((l) => {
    if (l.pos_x === null || l.pos_y === null || (visibles && !visibles.has(l.id))) return [];
    const porteur = porteurDeLaLigne(l, pcEntityIds);
    const halo = haloDe(l.conditions, effets.filter((e) => e.bearer === porteur && !e.zone));
    return halo ? [{ id: `halo:${l.id}`, label: "", forme: "cercle" as const, taille: halo.vive + halo.faible, ancreId: l.id, opaque: false, halo }] : [];
  });
  return [...halos, ...out];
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
    // V4-247 (Cercle de pouvoir) : la situation du modificateur suit (l'Avantage contre la magie seulement).
    modifiers: z.modifiers.map((m) => ({ target: m.target, op: m.op, ...(m.value === undefined ? {} : { value: m.value }), ...(m.if ? { if: m.if } : {}), source: z.key, label: `${z.label} (zone)`, layer: 7 as const })),
  }));
}

/**
 * V4-193 (Cercle magique) — les briques d'état que les zones posées donnent à cette ligne là où elle se tient : le
 * Désavantage des attaques des types retenus, l'immunité d'état selon la source. Coût (QUOTAS) : comme
 * `effetsDesZonesPour`, rien sans objet de sort sur le plan ; sinon une lecture des effets du combat.
 */
export async function briquesDesZonesPour(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; cible: CombatParticipantRow; callerIsGm: boolean },
): Promise<BriquesDEffet[]> {
  const pos = posOf(p.cible);
  if (!pos || !p.lignes.some(estObjetDeSort)) return [];
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.cible.combat_id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  return briquesDesZones(scene.zones, { id: porteurDeLaLigne(p.cible, p.pcEntityIds), team: campDeLaLigne(p.cible, p.pcEntityIds), pos }, scene.campDe);
}

/**
 * V4-149 — la ligne est-elle en plein soleil par une zone (l'aura du Nimbe
 * sacré) ? Pour la situation `in_sunlight` (Sensibilité au soleil). Sans
 * position : seulement dans une aura où le MJ l'a dite à la main. Coût (QUOTAS) : une lecture des effets du combat ;
 * l'appelant ne la demande que si une règle lit le soleil.
 */
export async function enPleinSoleilParUneZone(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; ligne: CombatParticipantRow; callerIsGm: boolean },
): Promise<boolean> {
  const pos = posOf(p.ligne);
  const dites = Array.isArray(p.ligne.in_aura_of) && p.ligne.in_aura_of.length > 0;
  if (!pos && !dites) return false;
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.ligne.combat_id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  // Sans plan, l'aura où le MJ l'a dite (V4-149).
  return enPleinSoleilDansLesZones(scene.zones, pos) || enPleinSoleilDansLesZones(zonesDitesPour(scene, p.ligne, p.lignes, p.pcEntityIds), pointADistance(0));
}

/**
 * V4-143 — un mur qui bloque le passage (Mur de force, Mur de pierre) entre
 * deux points : son nom, ou `null`. L'attaque n'atteint pas ce qui est derrière
 * (abri total, `bonus` `null`) ; V4-179 : ou l'abri qu'un mur donne (Barrière de lames, +5). Coût (QUOTAS) : rien sans objet de sort posé (le cas courant) ;
 * sinon une lecture des effets du combat.
 */
export async function murEntreLesLignes(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; de: Point; vers: Point; /** V4-181 : un sort (le Mur prismatique l'arrête) ; `attaque` : une attaque de sort (la couche orange l'arrête aussi). */ sort?: boolean; attaque?: boolean },
): Promise<{ label: string; bonus: number | null } | null> {
  if (!p.lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return null;
  const { zones } = await lireLesZones(supabase, p);
  return abriDesMurs(zones, p.de, p.vers, { sort: p.sort === true, attaque: p.attaque === true });
}

/** V4-181 — le mur qui dévie un projectile tiré de `de` vers `vers` (Mur de vent) : son nom, ou `null`. Même coût que `murEntreLesLignes`. */
export async function murQuiDevieEntreLesLignes(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; de: Point; vers: Point; tir?: { projectile: boolean; magique: boolean } },
): Promise<string | null> {
  if (!p.lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return null;
  const { zones } = await lireLesZones(supabase, p);
  return murQuiDevie(zones, p.de, p.vers, p.tir)?.label ?? null;
}

/**
 * V4-143 (Silence) — les états que la scène donne à cette ligne là où elle se
 * tient (Assourdi, `silenced`). Même coût que `murEntreLesLignes`.
 */
export async function etatsDeLaSceneDeLaLigne(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; ligne: CombatParticipantRow },
): Promise<string[]> {
  const pos = posOf(p.ligne);
  if (!pos || !p.lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return [];
  const { zones } = await lireLesZones(supabase, p);
  return etatsDeLaScene(zones, pos);
}

/**
 * V4-247 (Cercle de pouvoir) — contre cette source magique, une sauvegarde réussie pour moitié n'inflige-t-elle rien à
 * cette ligne, d'après les zones où elle se tient (l'émanation du lanceur, elle-même comprise) ? Sans jeton, les zones
 * d'aura où le MJ l'a dite. Coût (QUOTAS) : une lecture des effets du combat, seulement pour une sauvegarde réussie
 * contre la magie qui inflige des dégâts : l'appelant la demande dans ce cas-là.
 */
export async function reussiteSansDegatsParLesZones(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; cibles: readonly CombatParticipantRow[]; callerIsGm: boolean; faits: FaitsDuJet },
): Promise<Set<string>> {
  const out = new Set<string>();
  const premiere = p.cibles[0];
  if (!premiere) return out;
  // Une seule lecture des effets pour toutes les cibles du même jet.
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: premiere.combat_id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  for (const cible of p.cibles) {
    const pos = posOf(cible);
    const zones = pos ? scene.zones : zonesDitesPour(scene, cible, p.lignes, p.pcEntityIds);
    const creature = { id: porteurDeLaLigne(cible, p.pcEntityIds), team: campDeLaLigne(cible, p.pcEntityIds), pos: pos ?? pointADistance(0) };
    if (modificateursDesZones(zones, creature, scene.campDe).some((z) => reussiteSansDegatsEnSituation(z.modifiers, p.faits))) out.add(cible.id);
  }
  return out;
}
