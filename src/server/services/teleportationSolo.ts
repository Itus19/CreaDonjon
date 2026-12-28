import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Point } from "@/src/core/rules/geometry";
import type { SceneState } from "@/src/core/rules/scene";
import type { ZoneDeCombat } from "@/src/core/rules/deplacementForce";
import { arriveeDansLaPiece, butDeTeleportation, compagnonsDuVoyage, compagnonsNommes, lireTeleportation, placesDesCompagnons, zonesApresTeleportation, type ButDeTeleportation } from "@/src/core/rules/teleportation";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { FAVEUR_DEPLACEMENT_DIMENSIONNEL } from "@/src/core/rules/faveursEpiques";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { planDeLaPiece, positionsDuCombat, zonesDepuis } from "@/src/server/services/scenePlan";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { getCombatById, type CombatParticipantRow } from "@/src/server/repos/combats";
import { noterLaTeleportSansPlan, teleporterSurLePlan } from "@/src/server/services/combatPositions";

type TypedClient = SupabaseClient<Database>;

/**
 * Les activations de téléportation que la phrase du solo sait jouer, et leur
 * portée (celle de l'effet `teleport` de leur fiche). Une seule aujourd'hui :
 * on généralisera (lecture des blocs d'activation) au troisième cas concret.
 */
const TELEPORTS_SOLO = [{ ruleKey: FAVEUR_DEPLACEMENT_DIMENSIONNEL, activationId: "dimensional-step", porteeM: 9 }] as const;

/**
 * V4-113 (brique C12) — en combat solo, « je me téléporte près d'Ysolde »,
 * « loin d'eux » : le moteur choisit la place (la plus proche de la personne
 * visée, ou la plus loin des menaces, parmi les espaces libres que le
 * personnage voit à portée), puis l'activation de la fiche la vérifie et
 * l'écrit, sans mouvement ni attaque d'opportunité. Sans plan, les zones
 * vis-à-vis du personnage changent (`zones`, que la boucle de tour reporte
 * dans la scène, comme une poussée).
 *
 * Coût (QUOTAS) : rien sans l'aptitude ni la phrase ; sinon le combat et ses
 * lignes, le plan de la pièce (une lecture), l'activation, le tour relu.
 */
export async function teleportationSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; scene: SceneState },
): Promise<(ActionCommuneJouee & { zones: Record<string, ZoneDeCombat> }) | null> {
  const tp = TELEPORTS_SOLO.find((t) => p.ctx.sheet.features.some((f) => f.key === t.ruleKey));
  if (!tp) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const autres = lu.lignes.filter((l) => l.id !== lu.ligne.id && (l.hp_current ?? 1) > 0);
  const but = lireTeleportation(p.text, autres.map((l) => ({ id: l.id, nom: l.label })));
  if (!but) return null;
  const geste = (over: boolean) => ({ budget: lu.budget, over, neuf: !suiteDuTour(lu.budget, lu.stamp), lu });
  const nom = lu.ligne.label;

  const choix = await choisirArriveeSolo(supabase, { lu, scene: p.scene, but, text: p.text, porteeM: tp.porteeM, compagnonsMax: 0 });
  if ("refus" in choix) return { geste: geste(false), fait: `${nom} ne voit aucun espace libre à ${tp.porteeM} m : pas de téléportation.`, aide: null, zones: {} };

  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: tp.ruleKey,
    activationId: tp.activationId,
    variantId: null,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
    ...(choix.destination ? { destination: choix.destination } : {}),
  });
  if (!r.ok) {
    const pourquoi = r.reason === "limit_reached" ? "déjà jouée ce tour-ci" : r.reason === "requires_not_met" ? "seulement aussitôt après une attaque ou un sort" : r.reason;
    return { geste: geste(false), fait: `La téléportation de ${nom} n'a pas pu être jouée (${pourquoi}).`, aide: null, zones: {} };
  }
  return { geste: geste(r.overBudget), fait: `${nom} se téléporte${choix.vers} (${tp.porteeM} m au plus, sans action ni attaque d'opportunité).`, aide: null, zones: choix.zones };
}

/** La place choisie par le moteur, les compagnons qui suivent, et les zones vis-à-vis du personnage après coup. */
export type ArriveeSolo =
  | { refus: true }
  | { destination?: Point; compagnons: { ligne: CombatParticipantRow; vers?: Point }[]; restes: string[]; zones: Record<string, ZoneDeCombat>; vers: string };

/**
 * V4-113 (brique C12) — en combat solo, où arrive la téléportation : sur le
 * plan de la pièce, la place libre vue la plus proche de la personne visée
 * (ou la plus loin des menaces) ; les compagnons nommés (« avec Ysolde »), au
 * contact du personnage, prennent chacun un espace libre au contact de
 * l'arrivée. Sans plan, les zones se déduisent du but. Pure lecture : rien
 * n'est écrit ici.
 */
export async function choisirArriveeSolo(
  supabase: TypedClient,
  p: {
    lu: NonNullable<Awaited<ReturnType<typeof lireTourDuPj>>>;
    scene: SceneState;
    but: ButDeTeleportation;
    text: string;
    porteeM: number;
    compagnonsMax: number;
    /** V4-197 (Foulée d'ombre) : seulement ces places (la lumière que la règle demande à l'arrivée). */
    admise?: (q: Point) => boolean;
  },
): Promise<ArriveeSolo> {
  const { lu, but } = p;
  const autres = lu.lignes.filter((l) => l.id !== lu.ligne.id && (l.hp_current ?? 1) > 0);
  const menaces = autres.filter((l) => l.is_ally !== lu.ligne.is_ally);
  const allies = autres.filter((l) => l.is_ally === lu.ligne.is_ally);
  const nommes = p.compagnonsMax > 0 ? compagnonsNommes(p.text, allies.map((l) => ({ id: l.id, nom: l.label }))) : [];
  const at = positionsDuCombat(lu.lignes);
  const zoneDe = (l: CombatParticipantRow) => p.scene.present.find((x) => x.entityId === l.entity_id)?.zone;
  // Au contact du personnage : sur le plan par les places, sinon par la zone « engagé ».
  const auContact = at[lu.ligne.id] ? compagnonsDuVoyage(at, lu.ligne.id, nommes, p.compagnonsMax) : nommes.filter((id) => zoneDe(allies.find((l) => l.id === id)!) === "engaged").slice(0, p.compagnonsMax);
  const restes = nommes.filter((id) => !auContact.includes(id)).map((id) => allies.find((l) => l.id === id)!.label);
  const compagnons: { ligne: CombatParticipantRow; vers?: Point }[] = auContact.map((id) => ({ ligne: allies.find((l) => l.id === id)! }));
  const vers = "pres" in but ? ` près de ${autres.find((l) => l.id === but.pres)?.label ?? "sa cible"}` : " loin de ses adversaires";

  // Sur le plan : la place choisie par le moteur ; aucune place libre en vue à portée, rien ne se joue.
  let destination: Point | undefined;
  if (at[lu.ligne.id]) {
    const plan = (await planDeLaPiece(supabase, p.scene))?.plan ?? null;
    if (plan) {
      const vise = "pres" in but && at[but.pres] ? { pres: at[but.pres]! } : { loinDe: menaces.flatMap((m) => (at[m.id] ? [at[m.id]!] : [])) };
      destination = arriveeDansLaPiece({ plan, at, moiId: lu.ligne.id, porteeM: p.porteeM, vise, ...(p.admise ? { admise: p.admise } : {}) }) ?? undefined;
      if (!destination) return { refus: true };
      const places = compagnons.length > 0 ? placesDesCompagnons({ plan, at, moiId: lu.ligne.id, arrivee: destination, compagnons: compagnons.map((c) => c.ligne.id) }) : {};
      // Sans place pour eux, ils restent : le voyage du personnage ne dépend pas d'eux.
      if (places) for (const c of compagnons) c.vers = places[c.ligne.id];
      else {
        restes.push(...compagnons.map((c) => c.ligne.label));
        compagnons.length = 0;
      }
    }
  }

  // Les zones vis-à-vis du personnage : relues depuis sa nouvelle place, ou, sans plan, déduites du but.
  const zones: Record<string, ZoneDeCombat> = {};
  if (destination) {
    const apres = { ...at, [lu.ligne.id]: destination };
    for (const c of compagnons) if (c.vers) apres[c.ligne.id] = c.vers;
    const relue = zonesDepuis(p.scene, lu.lignes, apres, destination);
    for (const x of relue.present) if (x.zone === "engaged" || x.zone === "near" || x.zone === "far") zones[x.entityId] = x.zone;
  } else {
    const avant: Record<string, ZoneDeCombat> = {};
    for (const x of p.scene.present) if (x.zone === "engaged" || x.zone === "near" || x.zone === "far") avant[x.entityId] = x.zone;
    const entite = (id: string) => lu.lignes.find((l) => l.id === id)?.entity_id ?? null;
    const pres = "pres" in but ? entite(but.pres) : null;
    Object.assign(zones, zonesApresTeleportation(avant, p.porteeM, pres ? { pres } : { loinDe: menaces.flatMap((m) => (m.entity_id ? [m.entity_id] : [])) }));
    // Les compagnons voyagent avec lui : toujours à son contact.
    for (const c of compagnons) if (c.ligne.entity_id) zones[c.ligne.entity_id] = "engaged";
  }
  return { ...(destination ? { destination } : {}), compagnons, restes, zones, vers };
}

/**
 * V4-113 (brique C12) — un SORT qui téléporte le lanceur en combat solo
 * (Foulée brumeuse, Porte dimensionnelle) : le sort est déjà lancé et payé
 * (`castSoloSpell`) ; ici la place est choisie (`choisirArriveeSolo`), puis
 * écrite sans passer par le pas, compagnons compris. Hors combat, le récit
 * dit seulement que le personnage se téléporte. `decrit` (Porte
 * dimensionnelle) : un lieu décrit, sans le voir ; dans la pièce, le moteur
 * choisit la même place qu'un point vu.
 *
 * Coût (QUOTAS) : hors combat, rien ; sinon le combat et ses lignes, le plan
 * de la pièce (une lecture), une écriture par créature qui se téléporte.
 */
export async function teleportationParSortSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; scene: SceneState | null; porteeM: number; decrit: boolean; compagnonsMax: number; /** V4-197 : la clé du sort, notée avec la place de départ. */ regle?: string },
): Promise<{ facts: string[]; zones: Record<string, ZoneDeCombat> }> {
  const nom = p.ctx.entityName;
  const portee = `${String(p.porteeM).replace(".", ",")} m au plus`;
  const lu = p.scene?.activeCombatId ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  // V4-197 (Foulée des fées) : sans place sur un plan, la téléportation se note dans l'état de jeu, pour l'option qui suit.
  const noterSansPlan = () => (p.regle ? noterLaTeleportSansPlan(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, regle: p.regle, callerId: p.callerId, callerIsGm: true }) : Promise.resolve());
  if (!lu || !p.scene) {
    await noterSansPlan();
    return { facts: [`${nom} se téléporte (${portee}${p.decrit ? ", vers un lieu décrit" : ", vers un point vu"}), sans attaque d'opportunité.`], zones: {} };
  }
  const autres = lu.lignes.filter((l) => l.id !== lu.ligne.id && (l.hp_current ?? 1) > 0);
  const but = butDeTeleportation(p.text, autres.map((l) => ({ id: l.id, nom: l.label })));
  const choix = await choisirArriveeSolo(supabase, { lu, scene: p.scene, but, text: p.text, porteeM: p.porteeM, compagnonsMax: p.compagnonsMax });
  if ("refus" in choix) return { facts: [`${nom} ne voit aucun espace libre à ${portee} : le sort est perdu, ${nom} ne bouge pas.`], zones: {} };

  const facts: string[] = [];
  if (!choix.destination) await noterSansPlan();
  if (choix.destination) {
    const combat = await getCombatById(supabase, lu.combatId);
    if (combat) {
      const ecrire = (ligne: CombatParticipantRow, vers: Point, regle?: string) => teleporterSurLePlan(supabase, { campaignId: p.campaignId, combat, ligne, vers, callerIsGm: true, userId: p.callerId, locale: p.locale, ...(regle ? { regle } : {}) });
      await ecrire(lu.ligne, choix.destination, p.regle);
      for (const c of choix.compagnons) if (c.vers) await ecrire(c.ligne, c.vers);
    }
  }
  const avec = choix.compagnons.length > 0 ? `, avec ${choix.compagnons.map((c) => c.ligne.label).join(" et ")}` : "";
  facts.push(`${nom} se téléporte${choix.vers}${avec} (${portee}, sans attaque d'opportunité).`);
  if (choix.restes.length > 0) facts.push(`${choix.restes.join(" et ")} ${choix.restes.length > 1 ? "ne peuvent" : "ne peut"} pas suivre (trop loin de ${nom}, ou sans place à l'arrivée).`);
  return { facts, zones: choix.zones };
}
