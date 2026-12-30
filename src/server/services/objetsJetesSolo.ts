import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { EN_FEU, estFeuGregeois, extinctionDe, gesteDObjet, objetCommun, MARQUE_PRIS_AU_PIEGE, OBJETS_JETES_OU_POSES, objetPoseNomme, secoursDemande } from "@/src/core/rules/objetsJetes";
import { lireLesZones, liberationsDeLaLigne, ramassagesDeLaLigne, retensionsDeLaLigne } from "@/src/server/services/zonesLecture";
import { seLibererDeLaZone } from "@/src/server/services/liberationDeZone";
import { liberationsDesEffets } from "@/src/core/rules/zones";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { eteindreLesFlammes, ramasserLObjet, retendreLePiege } from "@/src/server/services/secoursALaTable";
import { nommeDansLaPhrase } from "@/src/core/rules/clerc";
import { suiteDuTour, type CoutDuGeste } from "@/src/core/rules/tourSolo";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { feuALaToileSolo } from "@/src/server/services/toileEnFeu";
import { couvertureSolo } from "@/src/server/services/objetCouvertSolo";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-132 — lancer ou poser un objet au tour solo, par la phrase, en combat :
 * « je lance une fiole d'acide sur le gobelin » (une attaque de l'action
 * Attaque), « j'enduis ma dague de poison » (action Bonus), « je répands mes
 * chausse-trappes » (action Utiliser). Le geste se paie sur le compte du tour,
 * puis l'activation de la fiche de l'objet joue le reste (sauvegarde, dés,
 * objet consommé) par le même chemin qu'à la table (`activateFeature`).
 *
 * La cible d'un objet lancé : l'adversaire nommé, ou le seul qui reste. Un
 * objet posé l'est aux pieds du personnage (sur le plan) ; les PNJ qui
 * traversent sa zone en subissent le coup pendant leur pas (`coupsDuPasEnMemoire`).
 *
 * Hors combat, rien : la phrase suit son chemin.
 *
 * Coût (docs/QUOTAS.md) : rien pour une autre phrase ni sans objet jeté ou posé
 * dans le sac ; sinon le tour du personnage (une lecture), le geste payé (une
 * écriture), une activation, et pour un objet posé une relecture des lignes et
 * une écriture de sa place.
 */
export type ObjetJeteJoue = { geste: ActionCommuneJouee["geste"]; fait: string };

const COUT: Record<string, CoutDuGeste> = { throw: { kind: "attack" }, spread: { kind: "action" }, spill: { kind: "action" }, set: { kind: "action" } };

export async function objetJeteSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; enCombat: boolean },
): Promise<ObjetJeteJoue | null> {
  if (!p.enCombat) return null;
  // V4-195 (Ténèbres, Lumière du jour) : « je couvre l'objet », au contact de l'objet du sort.
  const couverture = await couvertureSolo(supabase, p);
  if (couverture) return couverture;
  // V4-195 (Toile d'araignée) : « je mets le feu à la toile », une flamme nue en main.
  const feu = await feuALaToileSolo(supabase, p);
  if (feu) return feu;
  const secours = secoursDemande(p.text);
  if (secours) {
    const joue = await secoursSolo(supabase, p, secours, p.text);
    if (joue) return joue;
  }
  const connus = new Set<string>(OBJETS_JETES_OU_POSES);
  const sac = (p.ctx.inventoryData?.items ?? []).flatMap((i) => ("ref" in i && i.ref.kind === "rule" && connus.has(i.ref.key) ? [{ key: i.ref.key }] : []));
  const geste = gesteDObjet(p.text, sac);
  if (!geste) return null;

  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const nom = p.ctx.entityName;
  const pj = lu.ligne;
  const tel = { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
  const objet = p.ctx.ruleNameByKey[geste.key] ?? geste.key;

  // La cible d'abord : une phrase qu'on ne peut jouer ne coûte rien.
  let cibles: string[] = [];
  if (geste.activationId === "throw") {
    const debout = (l: CombatParticipantRow) => l.hp_current === null || l.hp_current > 0;
    const adversaires = lu.lignes.filter((l) => l.is_ally !== pj.is_ally && debout(l) && !(l.summoned_by && l.rule_key === l.source_rule_key));
    const i = nommeDansLaPhrase(p.text, adversaires.map((l) => l.label));
    const cible = i !== null ? adversaires[i] : adversaires.length === 1 ? adversaires[0] : undefined;
    if (!cible) return { geste: tel, fait: `${nom} doit dire sur qui lancer ${objet.toLowerCase()}.` };
    cibles = [cible.id];
  }

  // V4-132 (SRD 5.1) : une fiole de 2014 se lance par une action, pas en remplaçant une attaque.
  const deLEdition2014 = objetCommun(geste.key) !== geste.key;
  const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: deLEdition2014 ? { kind: "action" } : (COUT[geste.activationId] ?? { kind: "action" }), attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
  if (paye && "interdit" in paye && paye.interdit) return { geste: paye, fait: `${nom} ne peut pas se servir de ${objet.toLowerCase()} : ${paye.interdit}.` };
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: geste.key,
    activationId: geste.activationId,
    variantId: null,
    targetParticipantIds: cibles,
    // V4-118 (H4) : la consigne de la phrase répartit une réserve de dégâts entre les cibles.
    phrase: p.text,
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
    skipBudget: true,
  });
  if (!r.ok) {
    const pourquoi = r.reason === "target_filtered" ? "la cible n'est ni un Fiélon ni un Mort-vivant" : r.reason === "item_not_held" ? "l'objet n'est plus dans le sac" : r.reason;
    return { geste: paye ?? tel, fait: `${nom} ne peut pas se servir de ${objet.toLowerCase()} (${pourquoi}).` };
  }

  // Un objet posé : aux pieds du personnage, sur le plan (le MJ le déplacerait à la table).
  if (geste.activationId !== "throw" && pj.pos_x !== null && pj.pos_y !== null) {
    const lignes = await listCombatParticipants(supabase, pj.combat_id);
    const pose = [...lignes].reverse().find((l) => l.summoned_by === pj.id && l.rule_key === geste.key && l.pos_x === null);
    if (pose) await updateCombatParticipant(supabase, pose.id, { position: { x: Number(pj.pos_x), y: Number(pj.pos_y) } });
  }

  const issue = r.targets
    .map((t) =>
      // V4-132 (SRD 5.1) : la fiole de 2014 se lance par un jet d'attaque, contre la CA de la cible.
      t.hit !== undefined
        ? t.hit === null
          ? `${t.label} : CA inconnue`
          : t.hit
            ? `${t.label} est touché${t.applied.length > 0 ? ` (${t.applied.join(", ")})` : ""}`
            : `${t.label} est manqué`
        : t.saved === null
          ? null
          : t.saved
            ? `${t.label} esquive`
            : `${t.label} est touché${t.applied.length > 0 ? ` (${t.applied.join(", ")})` : ""}`,
    )
    .filter((x): x is string => x !== null);
  const fait =
    geste.activationId === "throw"
      ? `${nom} lance ${objet.toLowerCase()}. ${issue.join(" ; ")}. ${r.changes.join(" ")}`
      : `${nom} pose ${objet.toLowerCase()} à ses pieds. ${r.changes.join(" ")}`;
  return { geste: paye ?? tel, fait: fait.replace(/\s+/g, " ").replace(/\. \./g, ".").trim() };
}

/**
 * V4-132 — les secours du personnage : s'éteindre (en feu, par le feu grégeois : une action, À terre, l'effet
 * tombe par son jeton), se libérer d'un piège à mâchoires, le retendre, ou ramasser un objet posé (les mêmes
 * services que les boutons de la table). Rien si
 * le personnage ne brûle pas ou n'est pas pris : la phrase suit alors son chemin.
 */
async function secoursSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale },
  secours: "extinguish" | "escape_trap" | "escape_hold" | "reset_trap" | "pick_up",
  texte: string,
): Promise<ObjetJeteJoue | null> {
  const nom = p.ctx.entityName;
  if (secours === "extinguish") {
    const feu = p.ctx.activeEffects.find((e) => estFeuGregeois(e.ruleKey) && e.effectId === EN_FEU);
    if (!feu) return null;
    // V4-132 (SRD 5.1) : la flasque de 2014 s'éteint par un test de Dextérité DD 10 : le même service que la table.
    if (extinctionDe(feu.ruleKey ?? "").kind === "check") {
      const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
      if (!lu) return null;
      const r = await eteindreLesFlammes(supabase, { campaignId: p.campaignId, combatId: lu.ligne.combat_id, participantId: lu.ligne.id, userId: p.callerId });
      const apres = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
      const geste = apres ? { budget: apres.budget, over: r.ok && r.over, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
      return { geste, fait: r.ok ? r.phrase : `${nom} n'arrive pas à éteindre les flammes (${r.reason}).` };
    }
    const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "action" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
    if (!paye) return null;
    if ("interdit" in paye && paye.interdit) return { geste: paye, fait: `${nom} ne peut pas éteindre les flammes : ${paye.interdit}.` };
    const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
    const r = await activateFeature(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, ruleKey: "alchemists-fire", activationId: "extinguish", variantId: null, targetParticipantIds: [], callerId: p.callerId, callerIsGm, locale: p.locale, skipBudget: true });
    return { geste: paye, fait: r.ok ? `${nom} se jette à terre et se roule au sol : les flammes s'éteignent.` : `${nom} n'arrive pas à éteindre les flammes (${r.reason}).` };
  }
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const pj = lu.ligne;
  const etats = Array.isArray(pj.conditions) ? pj.conditions : [];
  if (secours === "escape_hold") {
    // V4-193 : se libérer de ce qui le retient (lianes d'une Frappe piégeuse, Toile) : le même service que le bouton
    // « Se libérer » de la table (une action, le test contre le DD figé) ; la prise nommée, sinon la première.
    const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
    const pcIds = new Set([p.ctx.entityId]);
    const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, lignes: lu.lignes, pcEntityIds: pcIds, callerIsGm });
    // Les siennes, et celles d'un autre qu'il peut libérer (Frappe piégeuse : une créature à portée de la cible).
    const ici = pj.pos_x !== null && pj.pos_y !== null ? { x: Number(pj.pos_x), y: Number(pj.pos_y) } : null;
    const offertes = [
      ...liberationsDeLaLigne(scene, pj),
      ...liberationsDesEffets(scene.effets, porteurDeLaLigne(pj, pcIds), {
        distanceA: (cle) => {
          const l = scene.ligneDe(cle);
          return ici && l && l.pos_x !== null && l.pos_y !== null ? Math.hypot(Number(l.pos_x) - ici.x, Number(l.pos_y) - ici.y) : null;
        },
        nomDe: (cle) => scene.ligneDe(cle)?.label ?? "une autre créature",
      }),
    ];
    if (offertes.length === 0) return null;
    const i = nommeDansLaPhrase(texte, offertes.map((l) => l.label));
    const prise = i !== null ? offertes[i]! : offertes[0]!;
    const r = await seLibererDeLaZone(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, participantId: pj.id, zoneId: prise.zoneId, userId: p.callerId, locale: p.locale });
    const apres = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
    const geste = apres ? { budget: apres.budget, over: r.ok && r.over, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
    return { geste, fait: r.ok ? r.phrase : `${nom} ne peut pas se libérer de ${prise.label} (${r.reason}).` };
  }
  if (secours === "reset_trap") {
    // Retendre : le même service que la table (portée de main, plus personne dedans, une action).
    const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
    const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, lignes: lu.lignes, pcEntityIds: new Set([p.ctx.entityId]), callerIsGm });
    const piege = retensionsDeLaLigne(scene, lu.lignes, pj)[0];
    if (!piege) return null;
    const r = await retendreLePiege(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, participantId: pj.id, zoneId: piege.zoneId, userId: p.callerId });
    const apres = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
    const geste = apres ? { budget: apres.budget, over: r.ok && r.over, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
    return { geste, fait: r.ok ? r.phrase : `${nom} ne peut pas retendre le piège (${r.reason}).` };
  }
  if (secours === "pick_up") {
    // Ramasser : le même service que la table (portée de main, personne de pris dedans, une action) ; l'objet nommé, sinon le seul à portée.
    const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
    const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, lignes: lu.lignes, pcEntityIds: new Set([p.ctx.entityId]), callerIsGm });
    const offerts = ramassagesDeLaLigne(scene, lu.lignes, pj);
    const nomme = objetPoseNomme(texte);
    const objet = nomme ? offerts.find((o) => o.ruleKey === nomme) : offerts.length === 1 ? offerts[0] : undefined;
    if (!objet) return null;
    const r = await ramasserLObjet(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, participantId: pj.id, zoneId: objet.zoneId, userId: p.callerId });
    const apres = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
    const geste = apres ? { budget: apres.budget, over: r.ok && r.over, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
    return { geste, fait: r.ok ? r.phrase : `${nom} ne peut pas ramasser ${objet.label} (${r.reason}).` };
  }
  if (!etats.includes(MARQUE_PRIS_AU_PIEGE)) return null;
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, lignes: lu.lignes, pcEntityIds: new Set([p.ctx.entityId]), callerIsGm });
  const liberation = liberationsDeLaLigne(scene, pj).find((l) => l.conditions.includes(MARQUE_PRIS_AU_PIEGE));
  if (!liberation) return null;
  const r = await seLibererDeLaZone(supabase, { campaignId: p.campaignId, combatId: pj.combat_id, participantId: pj.id, zoneId: liberation.zoneId, userId: p.callerId, locale: p.locale });
  const apres = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  const geste = apres ? { budget: apres.budget, over: r.ok && r.over, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
  return { geste, fait: r.ok ? r.phrase : `${nom} ne peut pas se libérer du piège (${r.reason}).` };
}
