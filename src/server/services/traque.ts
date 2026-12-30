import "server-only";
import { ref } from "@/src/core/plume/fait";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { empreinteDuJour } from "@/src/core/nature/empreinte";
import type { Animal } from "@/src/core/nature/catalogue";
import type { Carcasse } from "@/src/core/nature/memoire";
import type { TrouvailleVue } from "@/src/core/nature/recolte";
import { dateDeNature, niveauxDeLaContree, pressionDeLaContree } from "@/src/core/nature/reserve";
import { ajouterAuSac } from "@/src/core/nature/sac";
import { faitFace, familleDeLEspece } from "@/src/core/nature/betes";
import { estAlteree, phraseDuSigne, signeDeLaBete, TERRE_ORDINAIRE } from "@/src/core/nature/betesAlterees";
import {
  ajouterDesRestes, ajouterUnePeau, apresLaMise, betePistee, ddDeLaPiste, fraisJusquA, issueDeLApproche, jeterLaViandeGatee, MINUTES_DE_TRAQUE, phraseDeLaPiste, phraseDesCarcasses, phraseDuDepecage, phraseSansPiste, traqueEcrite, type Depecage,
} from "@/src/core/nature/traque";
import { abilityModifier } from "@/src/core/rules/combat";
import { deNom } from "@/src/core/plume/accord";
import { encounterBudget } from "@/src/core/rules/encounter";
import type { SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getCampaign } from "@/src/server/services/campaigns";
import { ficheDuSrd, ouvrirLeCombat, prendreCorps } from "@/src/server/services/embuscade";
import { getEncounterBudgetTableForRuleset } from "@/src/server/services/encounters";
import { blocsDEspece, ecrireLesPages } from "@/src/server/services/pagesDeLaNature";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { changerLeSac, nouvelId } from "@/src/server/services/plantes";
import { paysDuTour } from "@/src/server/services/recolte";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-78 (specs/faune-et-flore.md §5) — traquer une grosse bête en solo. Le
 * noyau (`src/core/nature/traque.ts`) dit laquelle, le DD et l'issue ; ici, on
 * lit le pays, on lance les dés (règle 8), on ouvre le combat contre la fiche
 * du SRD et on range la carcasse.
 *
 * Coût (docs/QUOTAS.md) : rien tant que la phrase ne traque pas. Une traque :
 * le pays (comme une récolte), la partie et la table de budget. Une piste
 * trouvée : la fiche de règle, puis, si la bête ne fuit pas, sa page et le
 * combat, comme une rencontre de la route. Une bête tuée : la scène relue et
 * écrite. Dépecer : le sac, et les pages de l'espèce et du lieu.
 */
export interface Piste {
  bete: Animal;
  /** V4-100 : une bête altérée par la magie ; ce qui la distingue. */
  signe?: string;
  contree: string;
  joursParAn: number;
}
export interface TraqueDuTour {
  /** `null` : pas ici ; le temps n'est pas compté. */
  minutes: number | null;
  /** V4-98 : la contrée battue ; `null` : pas ici. */
  contree: string | null;
  fait: string;
  piste: Piste | null;
}

const laBete = (a: Animal) => ref(a.key, a.name.toLowerCase());
const depecageDit = (d: Depecage) => dire({ sorte: "depecage", cible: laBete(d.bete), issue: d.portions > 0 || d.peau || d.restes ? "reussite" : "echec", texte: phraseDuDepecage(d) });

export async function tenterUneTraque(
  supabase: TypedClient,
  p: { scene: SceneState; texte: string; worldId: string; campaignId: string; contexte: WeatherContext; motsDuLieu: string; jetDeSurvie: () => number; niveau: number }
): Promise<TraqueDuTour | null> {
  const visee = traqueEcrite(p.texte);
  if (!visee || p.scene.activeCombatId) return null;
  const pays = await paysDuTour(supabase, p);
  if (pays === "pas_ici") return { minutes: null, contree: null, fait: dire({ sorte: "pas_de_gibier_ici" }), piste: null };
  const { contree, terrain } = pays;
  const terre = pays.marches ? empreinteDuJour(pays.marches, contree.id, p.scene.time.day, p.contexte.calendar) : TERRE_ORDINAIRE;
  const date = dateDeNature(p.scene.time.day, p.contexte.calendar, contree.climat.latitude);
  const niveaux = niveauxDeLaContree(contree, date, pressionDeLaContree(p.scene.prelevements ?? [], contree.id, date));
  const campagne = await getCampaign(supabase, p.campaignId);
  const table = campagne ? (await getEncounterBudgetTableForRuleset(supabase, campagne.rulesetId))?.rows : null;
  const pxMax = table?.some((r) => r.level === p.niveau) ? encounterBudget([p.niveau], "high", table) : 0;
  const bete = betePistee(contree, date.jour, niveaux, visee.especes, pxMax, terre);
  // Le dé est lancé dans tous les cas : un pays vide se joue comme un autre.
  const total = p.jetDeSurvie();
  if (!bete || total < ddDeLaPiste(terrain, bete, niveaux)) return { minutes: MINUTES_DE_TRAQUE, contree: contree.id, fait: dire({ sorte: "traque", issue: "echec", mesures: { minutes: MINUTES_DE_TRAQUE }, texte: phraseSansPiste }), piste: null };
  return { minutes: MINUTES_DE_TRAQUE, contree: contree.id, fait: dire({ sorte: "traque", issue: "reussite", cible: laBete(bete), mesures: { minutes: MINUTES_DE_TRAQUE }, texte: phraseDeLaPiste(bete, total) }), piste: { bete, ...(estAlteree(bete.key) ? { signe: signeDeLaBete(terre.teinte) } : {}), contree: contree.id, joursParAn: date.joursParAn } };
}

const perceptionPassive = (f: StatblockBlockData) => 10 + (Object.entries(f.skills ?? {}).find(([cle]) => /^perception$/i.test(cle))?.[1] ?? abilityModifier(f.abilities.wis));

/** Au bout de la piste : Discrétion contre la Perception passive de la bête, puis le combat, ou une proie qui détale. */
export async function approcherLaBete(
  supabase: TypedClient,
  p: { piste: Piste; worldId: string; campaignId: string; callerId: string; pcEntityId: string; locale: Locale; jetDeDiscretion: () => number }
): Promise<{ faits: string[]; combat: boolean }> {
  const { bete } = p.piste;
  const cle = bete.srd ?? bete.modelSrd!;
  const [admin, fiche] = await Promise.all([isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }), ficheDuSrd(supabase, p.worldId, cle)]);
  if (!admin || !fiche) {
    console.error("Traque : la bête n'a pas pu prendre corps", p.worldId, cle, { admin });
    return { faits: [dire({ sorte: "bete_deja_filee" })], combat: false };
  }
  const discretion = p.jetDeDiscretion();
  const passive = perceptionPassive(fiche);
  const issue = issueDeLApproche(bete, discretion, passive);
  const mesures = { total: discretion, dd: passive };
  if (issue === "fuite") return { faits: [dire({ sorte: "approche_fuite", issue: "echec", mesures })], combat: false };

  const ids = await prendreCorps(supabase, {
    ...p,
    creatures: [{ key: cle, xp: bete.xp ?? 0, nom: bete.name, label: bete.name, espece: bete.key }],
    fiches: new Map([[cle, fiche]]),
    zone: "near",
    changer: (scene, [entityId]) => ({ ...scene, betes: { contree: p.piste.contree, joursParAn: p.piste.joursParAn, creatures: [{ entityId: entityId!, espece: bete.key }] } }),
  });
  if (!ids) return { faits: [], combat: false };
  const fuit = !faitFace(bete);
  const ouvert = await ouvrirLeCombat(supabase, {
    campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: ids, noms: [bete.name], but: fuit ? "survivre" : "vaincre", surpris: false, creaturesSurprises: issue === "surprise", ...(fuit ? { proies: true } : {}),
  });
  const signe = p.piste.signe ? [dire({ sorte: "note", texte: phraseDuSigne(p.piste.signe, 1) })] : [];
  return { faits: [dire(issue === "surprise" ? { sorte: "approche_reussie", issue: "reussite", mesures } : { sorte: "approche_face", issue: "echec", mesures }), ...signe, ...ouvert.faits], combat: ouvert.combat };
}

/** Le combat fini, les bêtes tuées pèsent sur la réserve et laissent une carcasse ; la scène oublie la rencontre. */
export async function apresLeCombatDesBetes(supabase: TypedClient, p: { campaignId: string; callerId: string; gagne: boolean; morts: ReadonlySet<string> }): Promise<string[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.betes) return [];
  const { betes, ...reste } = scene;
  const mise = apresLaMise({ betes, mortes: p.morts, prelevements: scene.prelevements ?? [], carcasses: scene.carcasses ?? [], jour: scene.time.day, locationId: scene.locationId });
  await putSceneState(supabase, {
    campaignId: p.campaignId,
    state: { ...reste, ...(mise.prelevements.length > 0 ? { prelevements: mise.prelevements } : {}), carcasses: mise.carcasses.length > 0 ? mise.carcasses : undefined },
    updatedBy: p.callerId,
  });
  const fait = p.gagne ? phraseDesCarcasses(mise.tombees) : null;
  return fait ? [fait] : [];
}

/** La viande et la peau au sac, l'espèce et le lieu au wiki. Un sac qui ne s'écrit pas laisse la carcasse entière. */
export async function rangerLaCarcasse(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; entityId: string; userId: string; scene: SceneState; calendrier: WeatherContext["calendar"]; depecage: Depecage }
): Promise<{ fait: string; carcasses: Carcasse[] }> {
  const { bete, portions, kg, peau, restes } = p.depecage;
  const family = familleDeLEspece(bete) ?? "big_game";
  const viande: TrouvailleVue = {
    key: bete.key, kind: "animal", family, name: bete.name, signs: "", rarity: "common", uses: ["edible"], edible: true, weight: 1, portions, kg, known: true,
    nom: `Viande ${deNom(bete.name.toLowerCase())}`, frais: fraisJusquA(family, p.scene.time.day),
  };
  if (portions > 0 || peau || restes) {
    const range = await changerLeSac(supabase, p, (sac, secrets) => {
      const avec = ajouterAuSac(sac, [viande], secrets, nouvelId);
      const avecPeau = peau ? ajouterUnePeau(avec.inv, bete, nouvelId()) : avec.inv;
      return { sac: { ...avec, inv: restes ? ajouterDesRestes(avecPeau, restes, nouvelId()) : avecPeau }, rendu: true };
    });
    if (!range) return { fait: dire({ sorte: "note", texte: "La viande n'a pas pu être rangée dans le sac : la carcasse reste là." }), carcasses: p.scene.carcasses ?? [] };
    await ecrireLesPages(supabase, { ...p, trouvailles: [{ ...viande, nom: bete.name, edible: (bete.meatKg ?? 0) > 0 }], especes: await blocsDEspece(supabase, p.worldId) });
  }
  return { fait: depecageDit(p.depecage), carcasses: p.depecage.carcasses };
}

/** Un jour a passé : ce qui s'est gâté quitte le sac. */
export async function jeterLesViandes(supabase: TypedClient, p: { inventaire: InventoryBlockData | null | undefined; entityId: string; userId: string; jour: number }): Promise<string[]> {
  if (!p.inventaire || jeterLaViandeGatee(p.inventaire, p.jour).jetees.length === 0) return [];
  const jetees = await changerLeSac(supabase, p, (sac) => {
    const r = jeterLaViandeGatee(sac.inv, p.jour);
    return r.jetees.length > 0 ? { sac: { ...sac, inv: r.inv }, rendu: r.jetees } : null;
  });
  return jetees ? [dire({ sorte: "vivres_gates", texte: jetees.join(", ") })] : [];
}
