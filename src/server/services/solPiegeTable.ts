import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Skill } from "@/src/core/rules/abilities";
import { estObjetDeSort, objetDeSortDe } from "@/src/core/rules/targeting";
import { MARQUE_RECONNU, marqueDeReconnaissance, reconnaissancesALaPose, reconnuPar, zonesReconnues } from "@/src/core/rules/solPiege";
import type { CoupDue } from "@/src/core/rules/zones";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { ecrireLesEtats } from "@/src/server/services/toileEnFeu";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { ancreDeLaZone, lireLesZones, posOf, zonesDesLignes, type ScèneDesZones } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-195 (Croissance d'épines) — le sol piégé qui se camoufle, côté serveur. Ce que chaque créature sait vit en
 * marques sur l'objet du sort (`solPiege.ts`) ; l'écran d'une personne qui joue ne reçoit la zone et son objet que
 * si son personnage les connaît (règle 5 : filtré avant l'envoi).
 */

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * L'objet du sort vient d'être posé : qui voit la zone apparaître la sait piégée (le lanceur toujours). Les marques
 * ne s'écrivent qu'une fois : l'objet déplacé ensuite ne les refait pas. Coût (QUOTAS) : rien sans zone qui se
 * camoufle ; sinon une écriture de l'objet.
 */
export async function reconnaissancesALaPoseDesZones(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; objetId: string; scene: ScèneDesZones },
): Promise<void> {
  const objet = p.lignes.find((l) => l.id === p.objetId);
  if (!objet || etatsDe(objet).some((c) => c.startsWith(MARQUE_RECONNU))) return;
  const effet = p.scene.effets.find((e) => e.zone?.camouflaged && ancreDeLaZone({ ...e, zone: e.zone }, p.lignes, p.pcEntityIds) === p.objetId);
  if (!effet) return;
  const lanceur = p.scene.ligneDe(effet.source) ?? p.scene.ligneDe(effet.bearer);
  const temoins = p.lignes.filter((l) => !estObjetDeSort(l)).map((l) => ({ id: l.id, conditions: etatsDe(l) }));
  const marques = [...new Set([...(lanceur ? [marqueDeReconnaissance(lanceur.id)] : []), ...reconnaissancesALaPose(temoins)])];
  await ecrireLesEtats(supabase, p, objet.id, [...etatsDe(objet), ...marques]);
}

/**
 * Une créature que la zone frappe la sait piégée désormais. Coût (QUOTAS) : rien sans coup d'une zone qui se
 * camoufle sur une créature qui l'ignorait ; sinon une écriture par objet.
 */
export async function reconnuesParLesCoups(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; coups: readonly { ligne: CombatParticipantRow; du: CoupDue }[] },
): Promise<void> {
  const ajouts = new Map<string, string[]>();
  for (const { ligne, du } of p.coups) {
    if (!du.zone.zone.camouflaged || !du.zone.ruleKey) continue;
    const lanceur = p.lignes.find((l) => porteurDeLaLigne(l, p.pcEntityIds) === du.zone.source || `participant:${l.id}` === du.zone.source);
    const objet = lanceur ? objetDeSortDe(p.lignes, lanceur.id, du.zone.ruleKey) : null;
    if (!objet) continue;
    const etats = ajouts.get(objet.id) ?? etatsDe(objet);
    if (!reconnuPar(etats, ligne.id)) ajouts.set(objet.id, [...etats, marqueDeReconnaissance(ligne.id)]);
  }
  for (const [id, etats] of ajouts) await ecrireLesEtats(supabase, p, id, etats);
}

/**
 * L'action Chercher de `ligne` (sa compétence, son total) : les zones camouflées du plan qu'elle perce sont
 * reconnues. Rend leurs noms. Coût (QUOTAS) : rien sans objet de sort posé ; sinon la lecture des effets du combat
 * et une écriture par zone reconnue.
 */
export async function chercherLeSolPiege(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; ligne: CombatParticipantRow; skill: Skill; total: number },
): Promise<string[]> {
  if (!p.lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return [];
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  const candidates = scene.zones.flatMap((z) => {
    const e = scene.effets.find((x) => x.instanceId === z.instanceId);
    const objetId = e?.zone ? ancreDeLaZone({ ...e, zone: e.zone }, p.lignes, p.pcEntityIds) : null;
    const objet = objetId ? p.lignes.find((l) => l.id === objetId) : undefined;
    return z.zone.camouflaged && objet ? [{ id: z.instanceId, camouflaged: z.zone.camouflaged, reconnue: reconnuPar(etatsDe(objet), p.ligne.id), objet, label: z.label }] : [];
  });
  const percees = new Set(zonesReconnues(candidates, p.skill, p.total));
  const labels: string[] = [];
  for (const c of candidates.filter((x) => percees.has(x.id))) {
    await ecrireLesEtats(supabase, p, c.objet.id, [...etatsDe(c.objet), marqueDeReconnaissance(p.ligne.id)]);
    labels.push(c.label);
  }
  return labels;
}

/**
 * Les zones camouflées qu'aucun des personnages `miennes` ne connaît : l'écran d'une personne qui joue
 * ne les reçoit pas. Pur (aucune lecture).
 */
export function zonesCacheesA(effets: readonly ActiveDurableEffect[], lignes: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>, miennes: readonly CombatParticipantRow[]): Set<string> {
  const cachees = new Set<string>();
  if (!effets.some((e) => e.zone?.camouflaged)) return cachees;
  for (const z of zonesDesLignes(effets, lignes, pcEntityIds).zones) {
    if (!z.zone.camouflaged) continue;
    const e = effets.find((x) => x.instanceId === z.instanceId);
    const objetId = e?.zone ? ancreDeLaZone({ ...e, zone: e.zone }, lignes, pcEntityIds) : null;
    const objet = objetId ? lignes.find((l) => l.id === objetId) : undefined;
    const etats = objet ? etatsDe(objet) : [];
    // Comme son objet sur l'écran (`objetCacheA`) : la zone se montre à qui l'a reconnue (vue apparaître, cherchée, ou subie).
    if (!miennes.some((m) => reconnuPar(etats, m.id))) cachees.add(z.instanceId);
  }
  return cachees;
}
