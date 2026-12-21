import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Point } from "@/src/core/rules/geometry";
import type { ForcedMove } from "@/src/core/rules/triggers";
import { pousserSansMurs, pousserSurLePlan, sensDe, tropGrandPourEtreDeplace } from "@/src/core/rules/deplacementForce";
import { tailleDe } from "@/src/core/rules/tailles";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { teleporterSurLePlan } from "@/src/server/services/combatPositions";
import { metresFr } from "@/src/server/services/deplacementForceSolo";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { engineSigningKeyFromEnv } from "@/src/server/services/engineSigning";
import { signerPlacement, signerTeleport } from "@/src/server/services/jetonsDeDeplacement";
import { placeDeLaPousseeLibre } from "@/src/core/rules/teleportation";

type TypedClient = SupabaseClient<Database>;

/** Un effet `move` forcé déjà résolu (porteur et cible nommés par entité ou `participant:<id>`). */
export interface DeplacementForceResolu {
  who: string;
  forced: ForcedMove;
}

const pos = (l: CombatParticipantRow): Point | null => (l.pos_x != null && l.pos_y != null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/**
 * V4-113 (brique C11) — les déplacements forcés d'une activation (Technique
 * de la Paume, une aptitude maison qui pousse) écrits sur le plan du combat :
 * la place se calcule par la même fonction que le solo (`pousserSurLePlan`,
 * dans le plan de la pièce en solo, dans un plan ouvert à la table qui n'a
 * pas de murs), puis s'écrit sans passer par le pas : ni mouvement, ni
 * attaque d'opportunité. Seul le MJ écrit la place d'une autre créature ;
 * une joueuse reçoit la place calculée, que le MJ pose (RLS : elle n'écrit
 * que son propre jeton). Les phrases retournées vont au journal de l'activation.
 *
 * V4-147 (esquisse A, choix de l'auteur) : à la TABLE, rien ne bouge d'office
 * — on y joue souvent sans carte. Chaque déplacement devient une annonce
 * (qui bouge, de combien, loin de qui) ; quand les jetons sont sur le plan,
 * la place calculée est signée et le bouton « Placer les jetons » de la
 * fenêtre la pose (`placerUnJeton`). En solo (`planDeLaPiece` donné, ou
 * `solo`), la place s'écrit comme avant.
 *
 * Coût (QUOTAS) : la fiche allégée de la cible seulement avec `max_size` ;
 * en solo, une écriture et une ligne de journal par créature déplacée ; à la
 * table, aucune écriture.
 */
export async function jouerDeplacementsForces(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: CombatRow | null;
    lignes: readonly CombatParticipantRow[];
    effets: readonly DeplacementForceResolu[];
    /** L'entité qui active : `who`/`from` qui la nomment par son id désignent sa ligne. */
    acteurEntityId: string;
    /** En solo, le plan de la pièce ; à la table, `null` (plan ouvert). */
    planDeLaPiece: SpacePlan | null;
    callerIsGm: boolean;
    userId: string;
    locale: Locale;
    /** V4-147 : la partie est solo (la place s'écrit) ; sinon la table (une annonce, rien n'est écrit). */
    solo: boolean;
    /** V4-147 : ce qui fait bouger (le nom de l'aptitude), pour le titre de la fenêtre. */
    cause: string;
    /** V4-197 (direction libre, `free_direction`) : en solo, la phrase du joueur qui dit où va la créature. */
    phrase?: string;
  },
): Promise<{ phrases: string[]; annonces: AnnonceDeDeplacement[] }> {
  const ligneDe = (cle: string) => (cle.startsWith("participant:") ? p.lignes.find((l) => `participant:${l.id}` === cle) : p.lignes.find((l) => l.entity_id === cle && cle === p.acteurEntityId)) ?? null;
  const phrases: string[] = [];
  const annonces: AnnonceDeDeplacement[] = [];
  for (const e of p.effets) {
    const cible = ligneDe(e.who);
    const source = ligneDe(e.forced.from);
    const sens = sensDe(e.forced.direction);
    if (!cible || !source) {
      phrases.push(`Déplacement forcé de ${e.forced.metres} m : hors du combat, il se raconte.`);
      continue;
    }
    if (e.forced.max_size && cible.entity_id) {
      const [bloc] = await listBlocksByTypeForEntities(supabase, [cible.entity_id], "statblock");
      const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
      if (tropGrandPourEtreDeplace(tailleDe(fiche?.success ? fiche.data.size : null), e.forced.max_size)) {
        phrases.push(`${cible.label} : trop grande taille pour bouger.`);
        continue;
      }
    }
    const at: Record<string, Point> = {};
    for (const l of p.lignes) {
      const q = pos(l);
      if (q) at[l.id] = q;
    }
    const parDefaut = p.planDeLaPiece
      ? pousserSurLePlan({ plan: p.planDeLaPiece, at, sourceId: source.id, cibleId: cible.id, metres: e.forced.metres, sens })
      : pousserSansMurs({ at, sourceId: source.id, cibleId: cible.id, metres: e.forced.metres, sens });
    // V4-197 (direction libre) : en solo, la place que la phrase nomme (« sur le gobelin », « vers moi »), sinon la poussée par défaut.
    const presents = p.lignes.map((l) => ({ id: l.id, nom: l.label }));
    const choisie =
      e.forced.free_direction && p.solo && p.planDeLaPiece && p.phrase && at[cible.id]
        ? placeDeLaPousseeLibre({ plan: p.planDeLaPiece, at, cibleId: cible.id, moiId: source.id, metres: e.forced.metres, text: p.phrase, presents })
        : null;
    const depart = at[cible.id];
    const r = choisie && depart ? { point: choisie, metres: Math.round(Math.hypot(choisie.x - depart.x, choisie.y - depart.y) * 10) / 10, arrete: false } : parDefaut;
    if (!p.solo) {
      // V4-197 (direction libre) : « Choisir sur le plan » pose la créature n'importe où à `metres` au plus (le jeton de téléportation,
      // espace libre vérifié ; décrit, car la créature ne choisit pas en voyant) ; « Placer les jetons » garde la place par défaut.
      const libre =
        e.forced.free_direction && p.combat && at[cible.id]
          ? { pose: { jeton: signerTeleport({ combatId: p.combat.id, participantId: cible.id, entityId: p.acteurEntityId, porteeM: e.forced.metres, decrit: true }, engineSigningKeyFromEnv()), participantId: cible.id, porteeM: e.forced.metres } }
          : null;
      // V4-147 : la table annonce, sans rien écrire ; la place calculée (s'il y a un plan) est signée pour « Placer les jetons ».
      const annonce: AnnonceDeDeplacement = {
        cause: p.cause,
        cible: cible.label,
        metres: r ? r.metres : e.forced.metres,
        sens,
        source: source.label,
        ...(r?.arrete ? { note: "un obstacle l'arrête" } : {}),
        ...(r && r.metres > 0 && p.combat ? { placement: signerPlacement({ combatId: p.combat.id, participantId: cible.id, point: r.point }, engineSigningKeyFromEnv()) } : {}),
        ...(libre
          ? { ...libre, ...(r && r.metres === 0 ? { metres: e.forced.metres } : {}), note: r && r.metres === 0 ? "un obstacle bloque ce sens : une autre direction, au choix" : `${r?.arrete ? "un obstacle l'arrête ; " : ""}ou ailleurs, dans la direction choisie` }
          : {}),
      };
      if (r && r.metres === 0 && !libre) phrases.push(`${cible.label} bute contre un obstacle et ne bouge pas.`);
      else {
        annonces.push(annonce);
        phrases.push(sens === "eloigner" ? `${cible.label} recule de ${metresFr(annonce.metres)}, sans attaque d'opportunité.` : `${source.label} attire ${cible.label} de ${metresFr(annonce.metres)}, sans attaque d'opportunité.`);
      }
      continue;
    }
    if (!r || !p.combat) {
      phrases.push(`${cible.label} : déplacement forcé de ${metresFr(e.forced.metres)} (${sens === "eloigner" ? "poussée" : "traction"}), jetons hors du plan : le MJ le pose, sans attaque d'opportunité.`);
      continue;
    }
    if (r.metres === 0) {
      phrases.push(`${cible.label} bute contre un obstacle et ne bouge pas.`);
      continue;
    }
    const peutEcrire = p.callerIsGm || cible.entity_id === p.acteurEntityId;
    const ecrit = peutEcrire && (await teleporterSurLePlan(supabase, { campaignId: p.campaignId, combat: p.combat, ligne: cible, vers: r.point, callerIsGm: p.callerIsGm, userId: p.userId, locale: p.locale, verbe: choisie ? "est déplacé·e (déplacement forcé)" : sens === "eloigner" ? "recule (déplacement forcé)" : "se rapproche (déplacement forcé)" }));
    const dit = (m: number) => (choisie ? `${source.label} déplace ${cible.label} de ${metresFr(m)}, dans la direction choisie` : sens === "eloigner" ? `${cible.label} recule de ${metresFr(m)}` : `${source.label} attire ${cible.label} de ${metresFr(m)}`);
    phrases.push(
      ecrit
        ? `${dit(r.metres)}${r.arrete ? " (un obstacle l'arrête)" : ""}, sans attaque d'opportunité.`
        : `${dit(r.metres)} : le MJ pose le jeton en (${r.point.x.toFixed(1).replace(".", ",")} ; ${r.point.y.toFixed(1).replace(".", ",")}), sans attaque d'opportunité.`,
    );
  }
  return { phrases, annonces };
}
