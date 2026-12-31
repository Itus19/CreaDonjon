import "server-only";
import { ref } from "@/src/core/plume/fait";
import { noterLesManifestations } from "@/src/server/services/savoirDesObjets";
import { casserLArme } from "@/src/server/services/casseDArme";
import { armeDuSac } from "@/src/core/butin/objetAssemble";
import { dire } from "@/src/server/services/recueilDesFaits";
import { allongeDesArmesTenues } from "@/src/core/rules/armesEtArmures";
import { armesEnMain } from "@/src/core/butin/objetAssemble";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { tenuEnMain } from "@/src/core/rules/composantes";
import { attackVerdict } from "@/src/core/rules/targeting";
import { UNARMED_ACTION_ID } from "@/src/core/rules/unarmedStrike";
import { apprendreDuJet, competenceDuGeste } from "@/src/server/services/pratique";
import { armeDuPersonnage, resolveCharacterActionContext, rollWeaponAttack, rollWeaponDamage, mainsNuesDe, mainsNuesEnArme } from "@/src/server/services/characterActions";
import { serverRng } from "@/src/server/services/rng";
import { rngDeLaTable, type DeSaisi } from "@/src/core/dice/deLaTable";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-65 — les dés de l'attaque d'opportunité d'un personnage (solo et table) : l'arme de corps à corps qu'il tient,
 * sinon une autre arme de corps à corps équipée, sinon les mains nues ; puis ses dégâts s'il touche (règle 8).
 * Ne dépense rien et n'applique rien : l'appelant date la réaction et passe les dégâts au cœur commun.
 */
export async function jetAuPassageDuPj(
  supabase: TypedClient,
  p: {
    campaignId: string;
    /** V4-401 : qui agit, pour écrire le sac quand l'arme se brise. */
    callerId: string;
    locale: Locale;
    entityId: string;
    label: string;
    cible: { label: string; ac: number | null };
    /** V4-67 : l'action préparée (Se tenir prêt) ; `distance` : sa cible est hors d'allonge, une arme à distance seulement. */
    preparee?: { distance: boolean };
    /** V4-162 (V4-159) : le dé de la table, saisi par la joueuse ou par le MJ pour elle ; le d20 à l'attaque, le reste aux dégâts. */
    tableDice?: readonly DeSaisi[];
    /**
     * V4-197 (attaque en retour) : la distance à la cible sur le plan (`null` sans plan, rien de vérifié). Au-delà de
     * l'allonge des armes tenues, une arme à distance seulement ; `contactSeulement` (Esprit de la vengeance) : aucune.
     */
    retour?: { distanceM: number | null; contactSeulement: boolean; /** V4-197 (Frappe soudaine) : ce que dit la phrase à la place de « attaque en retour ». */ cause?: string };
    /** V4-197 (Frappes agiles) : une frappe à mains nues donnée par l'Inspiration dépensée (Déplacement exaltant). */
    frappeAgile?: true;
  }
): Promise<{ phrase: string; degats: number; sansArme?: true; surLaTouche?: { speedZero: boolean; moveHalf: boolean; vitesseMetres: number; taille: string } }> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) throw new Error(`Fiche introuvable pour l'attaque d'opportunité : ${p.entityId}`);
  const items = ctx.inventoryData?.items ?? [];
  const horsDAllonge = p.retour?.distanceM != null && p.retour.distanceM > allongeDesArmesTenues(armesEnMain(ctx), ctx.sheet.allongeAMainsNues ?? 0) + 1e-9;
  if (horsDAllonge && p.retour?.contactSeulement) return { phrase: `${p.cible.label} est hors d'allonge de ${p.label} : pas d'attaque en retour.`, degats: 0, sansArme: true };
  const aDistance = p.preparee?.distance === true || horsDAllonge;
  const auContact = (i: (typeof items)[number]) => {
    const arme = armeDuSac(ctx.weaponByKey, i);
    return arme !== null && arme.isRanged === aDistance;
  };
  const arme = p.frappeAgile ? undefined : (items.find((i) => auContact(i) && tenuEnMain(i)) ?? items.find((i) => auContact(i) && i.equipped === true));
  // V4-67 : hors d'allonge, sans arme à distance, l'action préparée ne peut rien.
  if (!arme && aDistance) return { phrase: `${p.label} n'a aucune arme à distance pour atteindre ${p.cible.label}.`, degats: 0, sansArme: true };

  const ca = p.cible.ac;
  const rngAttaque = rngDeLaTable((p.tableDice ?? []).filter((d) => d.faces === 20), serverRng);
  const rngDegats = rngDeLaTable((p.tableDice ?? []).filter((d) => d.faces !== 20), serverRng);
  let total: number;
  let naturel: number;
  let critique = false;
  let echec = false;
  let nom: string;
  let degats = 0;
  let casse: string | null = null;
  let montre: string[] = [];
  // V4-386 : la plume dit « entaille », « perce » ou « meurtrit » d'après l'arme.
  let typeDuCoup = "bludgeoning";
  // V4-172 : sans arme au contact, un moine frappe à mains nues au dé d'Arts martiaux (une arme pour le moteur).
  const itemId = arme?.id ?? (!aDistance && mainsNuesEnArme(ctx) ? UNARMED_ACTION_ID : null);
  if (itemId) {
    const jet = await rollWeaponAttack(supabase, { entityId: p.entityId, campaignId: p.campaignId, itemId, advantage: "normal", locale: p.locale, rng: rngAttaque });
    if ("error" in jet || !jet.attack) throw new Error(`Attaque d'opportunité impossible : ${"error" in jet ? jet.error : "pas d'arme"}`);
    ({ total } = jet.attack);
    naturel = jet.attack.trace[0]?.value ?? total;
    critique = jet.attack.isCritical;
    echec = jet.attack.isCriticalFail;
    nom = jet.weaponLabel;
    const tenue = armeDuPersonnage(ctx, itemId);
    typeDuCoup = "error" in tenue ? "" : (tenue.weapon.damageType ?? "").toLowerCase();
    casse = (await casserLArme(supabase, { ctx, callerId: p.callerId, itemId, naturel }))?.fait ?? null;
    if (attackVerdict(jet.attack, ca) !== "miss") {
      const d = await rollWeaponDamage(supabase, { entityId: p.entityId, campaignId: p.campaignId, itemId, critical: critique, versatile: false, locale: p.locale, rng: rngDegats });
      if ("error" in d) throw new Error(`Dégâts de l'attaque d'opportunité impossibles : ${d.error}`);
      degats = d.damage?.total ?? 0;
      // V4-407 : la magie qui joue à chaque touche finit par se montrer.
      montre = (await noterLesManifestations(supabase, { ctx, campaignId: p.campaignId, userId: p.callerId, occasion: "touche", itemId })).faits;
    }
  } else {
    const mains = mainsNuesDe(ctx);
    naturel = rngAttaque.nextInt(20) + 1;
    total = naturel + mains.attackModifier;
    critique = naturel === 20;
    echec = naturel === 1;
    nom = "les mains nues";
    if (attackVerdict({ total, isCritical: critique, isCriticalFail: echec }, ca) !== "miss") degats = mains.damage;
  }
  const verdict = attackVerdict({ total, isCritical: critique, isCriticalFail: echec }, ca);
  // V5-20 : ce coup apprend aussi à la compétence qui l'a porté.
  await apprendreDuJet(supabase, ctx, { key: competenceDuGeste(ctx, itemId ?? UNARMED_ACTION_ID), total, dc: ca });
  const lu = verdict === null ? "" : ` contre CA ${ca} — ${verdict === "hit" ? "touché" : "raté"}`;
  const touche = verdict !== "miss" && degats > 0;
  const issue = verdict === null ? null : verdict === "miss" ? (echec ? "fumble" : "echec") : critique ? "critique" : "reussite";
  // V4-313 : le coup du personnage, pour la plume ; son arme se nomme, sauf un tir.
  const enFait = (texte: string): string =>
    issue === null
      ? texte
      : dire({
          sorte: "coup", texte, issue, acteur: ref(p.entityId, p.label, { estLePersonnage: true }), cible: ref(p.cible.label, p.cible.label), moyen: { cle: typeDuCoup, nom },
          mesures: { total, de: naturel, ...(ca !== null ? { dd: ca } : {}), ...(touche ? { degats } : {}) }, ...(aDistance ? { circonstances: ["tir" as const] } : {}),
        });
  return {
    phrase: enFait(
      `${p.label} ${p.frappeAgile ? `frappe ${p.cible.label} (dans la réaction qui dépense son Inspiration)` : p.preparee ? `${aDistance ? "tire sur" : "frappe"} ${p.cible.label} (action préparée)` : p.retour ? `${aDistance ? "tire sur" : "frappe"} ${p.cible.label} (${p.retour.cause ?? "attaque en retour"})` : `frappe ${p.cible.label} au passage (attaque d'opportunité)`} avec ${nom} : ${total} (dé${rngAttaque.servis().length > 0 ? " de la table" : ""} : ${naturel})${lu}${critique ? " — critique" : echec ? " — échec critique" : ""}.` +
      (touche ? ` Dégâts : ${degats}.` : "") + (casse ? ` ${casse}` : "") + montre.map((f) => ` ${f}`).join("")
    ),
    degats: touche ? degats : 0,
    // V4-197 (Vengeur implacable) : ce que la touche fait de plus, pour l'appelant d'une attaque d'Opportunité.
    ...(touche && ctx.sheet.opportunityHit && !p.retour && !p.frappeAgile ? { surLaTouche: { ...ctx.sheet.opportunityHit, vitesseMetres: feetToPlanMetres(ctx.sheet.speed.value), taille: ctx.sheet.size.value } } : {}),
  };
}

/**
 * V4-67 (esquisse B) — le personnage a-t-il une arme à distance tenue ou équipée ? C'est ce qui décide si son
 * attaque préparée atteint un ennemi hors d'allonge, donc quelles cibles la carte du fil lui propose.
 * La portée de l'arme n'est pas lue (simplification, comme le tir préparé lui-même).
 */
export async function aUneArmeADistance(supabase: TypedClient, p: { campaignId: string; locale: Locale; entityId: string }): Promise<boolean> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return false;
  return (ctx.inventoryData?.items ?? []).some((i) => {
    const arme = armeDuSac(ctx.weaponByKey, i);
    return arme?.isRanged === true && (tenuEnMain(i) || i.equipped === true);
  });
}
