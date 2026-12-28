import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { doseDuSac, priseDansLaPhrase, retirerUneDose, sePrendAinsi } from "@/src/core/nature/prise";
import { SUBSTANCES } from "@/src/core/nature/substances";
import { consequenceVide, exposerAuPoison, fusionner, minuteDeJeu, poisonDuSrd, prendreUneSubstance, veillerSurLesSevrages, type Consequence, type Jets } from "@/src/core/rules/afflictions";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { effetsDesPorteurs, jetsDuPorteur, jouerLaConsequence, porteursDeLaCampagne, type PorteurDAffliction } from "@/src/server/services/afflictionsEnBase";
import type { AfflictionJouee } from "@/src/server/services/afflictionsSolo";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { jouerUneCharge } from "@/src/server/services/chargeAvalee";
import { changerLeSac, nouvelId } from "@/src/server/services/plantes";
import { substancesDuMonde, type SubstanceDuMonde } from "@/src/server/services/reglesDesSubstances";
import { serverRng } from "@/src/server/services/rng";
import { depenserGesteSolo } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * Ce qu'une dose fait à cette personne : la dépendance d'abord (elle dit si
 * l'effet ne dure que la moitié), puis l'effet et le poison de sa fiche. Une
 * dose reprise renouvelle l'effet de la précédente, elle ne s'y ajoute pas.
 */
export async function effetDUneDose(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; combatId: string | null; porteur: PorteurDAffliction; effets: readonly ActiveDurableEffect[]; jets: Jets; maintenant: number; substance: SubstanceDuMonde }
): Promise<{ consequence: Consequence; faits: string[] }> {
  const { substance: s, porteur } = p;
  const cle = `substance:${s.bloc.substance}`;
  const pose = { porteur: porteur.cle, source: porteur.cle, qui: porteur.nom, round: null, maintenant: p.maintenant };
  let consequence = consequenceVide();
  let moitie = false;
  if (s.dependance) {
    const prise = prendreUneSubstance(p.effets, { ...pose, substance: s.bloc.substance, nom: s.nom, regle: s.dependance }, p.jets);
    consequence = prise.consequence;
    moitie = prise.tolerance;
  }
  const faits: string[] = [];
  if (s.bloc.effect) {
    const charge = await jouerUneCharge(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId: p.combatId, porteur, charge: s.bloc.effect, cle, note: `« ${s.nom} »`, moitie });
    if (charge) {
      const anciens = p.effets.filter((e) => e.bearer === porteur.cle && e.ruleKey === cle).map((e) => e.instanceId);
      consequence = fusionner({ ...charge.consequence, retirer: charge.consequence.poser.length > 0 ? anciens : [] }, consequence);
      faits.push(...charge.faits);
    }
  }
  if (s.bloc.poison) {
    const poison = poisonDuSrd(s.bloc.poison);
    if (poison) consequence = fusionner(consequence, exposerAuPoison({ ...poison, nom: `Poison (${s.nom.toLowerCase()})` }, pose, p.jets));
    else console.error("Une substance cite un poison inconnu", s.bloc.substance, s.bloc.poison);
  }
  return { consequence, faits };
}

/**
 * V4-218 — « je fume de l'opium », « je mâche la feuille de coca » : la dose
 * sort du sac, son effet commence, la dépendance se joue. En combat, l'action.
 * `null` : la phrase ne prend aucune substance que ce monde connaît.
 *
 * Coût (docs/QUOTAS.md) : rien pour une autre phrase ; les règles sont en
 * mémoire (`substancesDuMonde`) ; une prise lit la scène, les porteurs, leurs
 * effets et le sac, et écrit le sac et un ou deux effets.
 */
export async function prendreUneSubstanceSolo(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string; enCombat: boolean }): Promise<AfflictionJouee | null> {
  const lue = priseDansLaPhrase(p.text);
  if (!lue) return null;
  const items = p.ctx.inventoryData?.items ?? [];
  const monde = await substancesDuMonde(supabase, p.ctx.worldId);
  const nom = p.ctx.entityName;
  const duSac = [...monde.values()].filter((s) => doseDuSac(items, s.bloc) !== null);
  const seules = lue.substance === null ? duSac.filter((s) => sePrendAinsi(s.bloc.substance, lue.geste)) : [];
  const choisie = lue.substance !== null ? monde.get(lue.substance) : seules.length === 1 ? seules[0] : undefined;
  if (!choisie) return seules.length > 1 ? { geste: null, fait: `${nom} doit dire ce qu'il faut prendre (${seules.map((s) => s.nom).join(", ")}).` } : null;
  const source = doseDuSac(items, choisie.bloc);
  if (!source) return lue.franche ? { geste: null, fait: `${nom} n'a pas de quoi : aucune dose de « ${choisie.nom} » dans son sac.` } : null;

  let geste: AfflictionJouee["geste"] = null;
  if (p.enCombat) geste = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "action" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const porteur = porteurs.find((x) => x.cle === p.ctx.entityId);
  if (!porteur) {
    console.error("Une dose sans porteur", p.ctx.entityId);
    return null;
  }
  const pris = await changerLeSac(supabase, { entityId: p.ctx.entityId, userId: p.callerId }, (sac) => {
    const inv = retirerUneDose(sac.inv, source, choisie.bloc, nouvelId);
    return inv ? { sac: { ...sac, inv }, rendu: true } : null;
  });
  if (!pris) return { geste, fait: "Le sac n'a pas pu être mis à jour : rien n'a été pris." };
  const [scene, effets, jets] = await Promise.all([
    getSceneState(supabase, p.campaignId),
    effetsDesPorteurs(supabase, p.campaignId, [porteur]),
    jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: p.ctx.worldId, porteur, moteur: MOTEUR_DES_AFFLICTIONS }),
  ]);
  const maintenant = scene ? minuteDeJeu(scene.time) : 0;
  const r = await effetDUneDose(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteur, effets, jets, maintenant, substance: choisie });
  const joues = await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [porteur], consequence: r.consequence, avant: effets, note: choisie.nom, moteur: MOTEUR_DES_AFFLICTIONS });
  const entame = source.kind === "lot" ? ` ${nom} entame le lot : ${choisie.bloc.lot!.doses - 1} doses restent.` : "";
  return { geste, fait: [`${nom} prend une dose : « ${choisie.nom} ».${entame}`, ...r.faits, ...joues].join(" ") };
}

/**
 * Un jour de repos à se soigner : le test de Médecine du personnage donne
 * l'Avantage au prochain jet de ses sevrages. Rien, et rien de lu, sans
 * dépendance parmi les effets de sa fiche.
 */
export async function soignerSesSevrages(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string }): Promise<string[]> {
  if (!(p.ctx.activeEffects ?? []).some((e) => e.affliction?.dependance?.installee)) return [];
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const porteur = porteurs.find((x) => x.cle === p.ctx.entityId);
  if (!porteur) return [];
  const effets = await effetsDesPorteurs(supabase, p.campaignId, [porteur]);
  const total = serverRng.nextInt(20) + 1 + p.ctx.sheet.skills.medicine.mod;
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [porteur], consequence: veillerSurLesSevrages(effets, porteur.cle, total, porteur.nom), avant: effets, note: "Sevrage", moteur: MOTEUR_DES_AFFLICTIONS });
}

/** Pour le geste du MJ : la substance du catalogue, si les règles du monde la connaissent. */
export async function substanceDuMonde(supabase: TypedClient, worldId: string, cle: string): Promise<SubstanceDuMonde | { erreur: string }> {
  const connue = (await substancesDuMonde(supabase, worldId)).get(cle);
  if (connue) return connue;
  const nom = SUBSTANCES.find((s) => s.key === cle)?.name;
  return { erreur: nom ? `Les règles de ce monde n'ont pas de fiche pour « ${nom} ».` : "Substance inconnue." };
}
