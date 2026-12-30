import "server-only";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { formatCpFr } from "@/src/i18n/fr";
import { DD_DU_MENSONGE, gesteRecevable, reponseALaFace, type GesteDeReponse } from "@/src/core/intrigues/approche";
import { totalValueCp } from "@/src/core/rules/currency";
import type { SceneState } from "@/src/core/rules/scene";
import type { Skill } from "@/src/core/rules/sheet";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { ouvrirLeCombat } from "@/src/server/services/embuscade";
import { faireVivreLesIntrigues, noterLaReponseALaFace, weekOfDay } from "@/src/server/services/intrigues";
import { changeCurrency, readInventorySnapshot } from "@/src/server/services/inventoryActions";

type TypedClient = SupabaseClient<Database>;

/** La Perception passive qui voit venir celui qui tend l'embuscade (la filature de la vengeance, §15.3). */
const DD_DE_L_EMBUSCADE = 14;

/**
 * V4-237 (specs/intrigues.md §15.4) — Ce que le personnage fait de la face
 * qu'on lui a tendue (`scene.confrontation`), comme la réponse au racket des
 * brigands : le moteur lit la phrase (`reponseALaFace`), lance les dés
 * (règle 8), note la réponse sur l'intrigue, puis un passage forcé du
 * rattrapage la dénoue (`denouerLaFace`) et dit ce qui en sort.
 *
 * - Une embuscade ne demande rien : le combat s'ouvre dès qu'elle est là.
 * - Payer : la bourse est débitée du prix si le porteur accepte l'argent ;
 *   une bourse trop maigre ne note rien, la face attend.
 * - Mentir : Tromperie contre DD 12.
 * - Attaquer : le combat s'ouvre.
 * - Quitter le lieu sans répondre : c'est se dérober.
 *
 * `null` : pas de face, ou une face tendue ce tour-ci (il répond au suivant),
 * ou une phrase qui n'y répond pas (la narration raconte ; la face attend).
 *
 * Coût (docs/QUOTAS.md) : seulement quand une face attend. Le nom du porteur ;
 * payer lit l'inventaire et la monnaie puis les écrit ; la réponse lit et
 * écrit le bloc de l'intrigue ; le passage forcé est celui d'une semaine.
 */
export async function repondreALaConfrontation(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    /** La face était-elle déjà là au début du tour ? Sinon elle vient d'être tendue : il répondra au tour suivant. */
    enAttente: boolean;
    text: string;
    campaignId: string;
    worldId: string;
    callerId: string;
    pcEntityId: string;
    locale: Locale;
    sessionId: string | undefined;
    perceptionPassive: number;
    jetDeCompetence: (competence: Skill, avantage: "normal" | "advantage" | "disadvantage") => number;
  }
): Promise<{ faits: string[]; combat: boolean } | null> {
  const face = p.scene.confrontation;
  if (!face || p.scene.activeCombatId) return null;

  const nommer = async () => (await listEntitiesByIds(supabase, [face.porteurId]))[0]?.name ?? "On";
  const sansLaFace = async (): Promise<SceneState> => {
    const lue = (await getSceneState(supabase, p.campaignId)) ?? p.scene;
    const { confrontation: _c, ...reste } = lue;
    void _c;
    await putSceneState(supabase, { campaignId: p.campaignId, state: reste, updatedBy: p.callerId });
    return reste;
  };
  const combattre = async (faits: string[], surpris: boolean) => {
    await noterLaReponseALaFace(supabase, { blockId: face.blockId, callerId: p.callerId, sessionId: p.sessionId, answer: { geste: "attaquer", week: weekOfDay(p.scene.time.day) } });
    const scene = await sansLaFace();
    const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: [face.porteurId], noms: [await nommer()], but: "vaincre", surpris });
    const suite = await denouer(scene);
    return { faits: [...faits, ...ouvert.faits, ...suite], combat: ouvert.combat };
  };
  // Le passage forcé : la réponse notée se dénoue, et son fait se dit au personnage.
  const denouer = async (scene: SceneState): Promise<string[]> => {
    const faits: string[] = [];
    const apres = await faireVivreLesIntrigues(supabase, { campaignId: p.campaignId, worldId: p.worldId, callerId: p.callerId, playerEntityId: p.pcEntityId, scene, force: true, faits, ...(p.sessionId ? { sessionId: p.sessionId } : {}) });
    if (apres !== scene) await putSceneState(supabase, { campaignId: p.campaignId, state: apres, updatedBy: p.callerId });
    return faits;
  };

  if (face.sorte === "embuscade") {
    const voit = p.perceptionPassive >= DD_DE_L_EMBUSCADE;
    return combattre([dire({ sorte: voit ? "embuscade_vue_venir" : "embuscade_subie" })], !voit);
  }
  if (!p.enAttente) return null;

  const parti = p.scene.locationId !== face.locationId;
  const lu: GesteDeReponse | null = parti ? "fuir" : reponseALaFace(p.text);
  if (!lu) return null;
  const geste = gesteRecevable(face.sorte, lu);
  const week = weekOfDay(p.scene.time.day);

  if (geste === "attaquer") return combattre([dire({ sorte: "attaque_de_face" })], false);

  const faits: string[] = [];
  let paye: boolean | undefined;
  let reussi: boolean | undefined;
  if (geste === "reparer") {
    paye = false;
    if (face.accepteLArgent && face.prixCp !== null) {
      const inventaire = await readInventorySnapshot(supabase, p.pcEntityId);
      const system = await readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId });
      const bourse = inventaire ? totalValueCp(inventaire.currency, system) : 0;
      if (bourse < face.prixCp) return { faits: [`Votre bourse ne contient pas ${formatCpFr(face.prixCp)} : il faudra trouver autre chose.`], combat: false };
      if (face.prixCp > 0) {
        const ecrit = await changeCurrency(supabase, { entityId: p.pcEntityId, delta: { cp: -face.prixCp }, actorUserId: p.callerId, system });
        if ("error" in ecrit) {
          console.error("Confrontation : la bourse n'a pas pu être débitée", p.pcEntityId, ecrit.error);
          return null;
        }
        faits.push(dire({ sorte: "paiement_en_face", mesures: { pc: face.prixCp }, texte: formatCpFr(face.prixCp) }));
      }
      paye = true;
    }
  } else if (geste === "mentir") {
    const total = p.jetDeCompetence("deception", "normal");
    reussi = total >= DD_DU_MENSONGE;
    faits.push(dire({ sorte: "mensonge_en_face", issue: reussi ? "reussite" : "echec", mesures: { total, dd: DD_DU_MENSONGE } }));
  }

  const note = await noterLaReponseALaFace(supabase, {
    blockId: face.blockId,
    callerId: p.callerId,
    sessionId: p.sessionId,
    answer: { geste, week, ...(paye !== undefined ? { paye } : {}), ...(reussi !== undefined ? { reussi } : {}) },
  });
  const scene = await sansLaFace();
  if (!note) return { faits, combat: false };
  return { faits: [...faits, ...(await denouer(scene))], combat: false };
}
