import "server-only";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { totalValueCp } from "@/src/core/rules/currency";
import { leaveScene, type SceneState } from "@/src/core/rules/scene";
import type { Skill } from "@/src/core/rules/sheet";
import { cuivreExige, ddPourLesFaireReculer, reponseAuRacket } from "@/src/core/voyage/brigands";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { ouvrirLeCombat } from "@/src/server/services/embuscade";
import { changeCurrency, readInventorySnapshot } from "@/src/server/services/inventoryActions";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-234 (ADR 0139) — La réponse du joueur à des brigands qui exigent la
 * bourse. Payer : le moteur prend la part exigée et la bande s'en va.
 * Attaquer : le combat s'ouvre. Refuser ou passer outre : une bande
 * déterminée se bat ; une bande hésitante recule si le personnage la fait
 * reculer (Intimidation lancée par le serveur, règle 8), sinon elle se bat.
 * Une bourse vide vaut un refus.
 *
 * `null` : pas de racket en cours, ou le texte n'y répond pas (on parlemente,
 * la narration raconte ; la bande attend).
 *
 * Coût (docs/QUOTAS.md) : seulement quand une bande attend une réponse ;
 * payer lit l'inventaire et le système de monnaie puis écrit l'inventaire ;
 * la scène est écrite une fois ; un combat écrit une ligne par participant.
 */
export async function repondreAuRacket(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    text: string;
    campaignId: string;
    callerId: string;
    pcEntityId: string;
    locale: Locale;
    jetDeCompetence: (competence: Skill, avantage: "normal" | "advantage" | "disadvantage") => number;
  }
): Promise<{ faits: string[]; combat: boolean } | null> {
  const racket = p.scene.voyage?.racket;
  if (!racket || p.scene.activeCombatId) return null;
  const reponse = reponseAuRacket(p.text);
  if (!reponse) return null;
  const humeur = { cruaute: racket.cruaute, determination: racket.determination };

  const partir = async (fait: string) => {
    const lue = (await getSceneState(supabase, p.campaignId)) ?? p.scene;
    let scene = lue;
    for (const id of racket.creatures) scene = leaveScene(scene, id);
    if (scene.voyage) scene = { ...scene, voyage: { ...scene.voyage, racket: undefined, imprevu: undefined } };
    await putSceneState(supabase, { campaignId: p.campaignId, state: scene, updatedBy: p.callerId });
    return { faits: [dire({ sorte: "route_note", texte: fait })], combat: false };
  };
  const combattre = async (fait: string) => {
    const lue = (await getSceneState(supabase, p.campaignId)) ?? p.scene;
    if (lue.voyage) await putSceneState(supabase, { campaignId: p.campaignId, state: { ...lue, voyage: { ...lue.voyage, racket: undefined, imprevu: undefined } }, updatedBy: p.callerId });
    const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: racket.creatures, noms: racket.noms, but: "piller", surpris: false });
    return { faits: [dire({ sorte: "route_note", texte: fait }), ...ouvert.faits], combat: ouvert.combat };
  };

  if (reponse === "attaquer") return combattre("Le personnage attaque les brigands.");

  if (reponse === "payer") {
    const inventaire = await readInventorySnapshot(supabase, p.pcEntityId);
    const system = await readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId });
    const exige = inventaire ? cuivreExige(humeur, totalValueCp(inventaire.currency, system)) : 0;
    if (exige > 0) {
      const ecrit = await changeCurrency(supabase, { entityId: p.pcEntityId, delta: { cp: -exige }, actorUserId: p.callerId, system });
      if (!("error" in ecrit)) return partir(`Le personnage paie : les brigands empochent ${exige} pc de sa bourse et disparaissent dans les fourrés.`);
      console.error("Racket : la bourse n'a pas pu être débitée", p.pcEntityId, ecrit.error);
    }
    // Rien à prendre : c'est un refus aux yeux de la bande.
  }

  const dd = ddPourLesFaireReculer(humeur);
  const vide = reponse === "payer" ? "Sa bourse est vide. " : "";
  if (dd === null) return combattre(`${vide}Les brigands ne reculent pas : ils passent à l'attaque.`);
  const total = p.jetDeCompetence("intimidation", "normal");
  if (total >= dd) return partir(`${vide}Intimidation ${total} contre DD ${dd}, réussi : les brigands hésitent, puis reculent et laissent passer.`);
  return combattre(`${vide}Intimidation ${total} contre DD ${dd}, raté : les brigands passent à l'attaque.`);
}
