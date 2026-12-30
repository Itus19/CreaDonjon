import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { contactPresent, offresAuNoir, quelquUnIci } from "@/src/core/economie/comptoir";
import { moisDuJour, retourneChez } from "@/src/core/economie/connaisseurs";
import { chercheLeMarcheNoir, ddDuMarcheNoir, famillesAuNoir, forceDeLaVille, objetsDuContact, personneDuMilieu, type PersonneDuMilieu } from "@/src/core/economie/marcheNoir";
import { CONTACTS_CONNUS_MAX, type ContactDuMilieu } from "@/src/core/economie/memoire";
import { objetsDesFamilles } from "@/src/core/economie/objets";
import { horsDesEtals, type CommerceDuMonde } from "@/src/core/economie/prix";
import { laVilleDit } from "@/src/core/reputation/rue";
import { itemCostPrice, priceCp } from "@/src/core/rules/priceList";
import { enterScene, leaveScene, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { gensDevantLui, regimeDeLaVie } from "@/src/core/rules/sceneLife";
import { ombreDuMarche } from "@/src/core/worldgen/enversEnVille";
import { loiDeLaVille } from "@/src/core/worldgen/loi";
import { LOTS_FR } from "@/src/i18n/denreesFr";
import { NOIR_FR, descriptionDuMilieuFr } from "@/src/i18n/marcheNoirFr";
import type { Locale } from "@/src/i18n/request";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { commerceVuDIci } from "@/src/server/services/comptoir";
import { catalogueDesObjets } from "@/src/server/services/fabrication";
import { marchesDe } from "@/src/server/services/marche";
import { giveNpcGear, giveNpcSheet } from "@/src/server/services/npcSheet";
import { promoteToEntity } from "@/src/server/services/promotion";
import { lireLaReserveDeRumeurs } from "@/src/server/services/reputation";
import { resolveEquipmentCost } from "@/src/server/services/resolvedRuleset";
import { readGameSeed } from "@/src/server/services/tableSettings";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-88 (specs/economie-des-denrees.md §6.3) — trouver le marché noir d'une
 * ville en solo, et la personne qui le tient. Le moteur dit la compétence et
 * le DD, le serveur lance (règle 8). Une recherche ratée et une ville sans
 * marché noir donnent la même réponse : rien ne trahit ce qu'il n'y a pas.
 *
 * Coût (docs/QUOTAS.md) : rien sans une phrase qui le cherche. Sinon la scène,
 * la version de la carte et la réputation dans la ville ; à la première
 * rencontre, la naissance d'une page, et une fois par mois de jeu le catalogue
 * des objets et quatre fiches de prix.
 */

/** L'archétype de vie dont part sa fiche allégée. */
const ARCHETYPE = "malfrat";
const DU_MILIEU: ReadonlySet<string> = new Set(["malfrat", "revendeur"]);

/** Ce qu'une phrase cherche : un jet, ou une réponse sans dé. */
export type RechercheDuNoir = { competence: "investigation" | "persuasion"; dc: number } | "deja" | "connu";

/** La ville de la carte où l'on peut chercher ; `null` en combat, en route, ou hors de la carte. */
function villeOuChercher(scene: SceneState | null): string | null {
  return scene && !scene.activeCombatId && !scene.voyage && scene.life?.locationId === scene.locationId ? villeDeLaScene(scene) : null;
}

/** « Je cherche le marché noir » : la compétence et le DD ; `deja` : l'essai du jour est passé ; `connu` : il sait qui voir. `null` : la phrase suit son cours. */
export async function ddPourLeMarcheNoir(supabase: TypedClient, p: { worldId: string; campaignId: string; entityId: string; phrase: string }): Promise<RechercheDuNoir | null> {
  const lue = chercheLeMarcheNoir(p.phrase);
  if (!lue) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  const siteId = villeOuChercher(scene);
  if (!scene?.life || !siteId) return null;
  if (scene.contactsDuMilieu?.some((c) => c.siteId === siteId)) return "connu";
  if (scene.marcheNoirCherche?.siteId === siteId && scene.marcheNoirCherche.jour === scene.time.day) return "deja";
  const [marches, reserve] = await Promise.all([
    marchesDe(supabase, p.worldId),
    lireLaReserveDeRumeurs(supabase, { worldId: p.worldId, campaignId: p.campaignId, pcEntityId: p.entityId, locationId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour }),
  ]);
  if (!marches) return null;
  const { zele } = loiDeLaVille(scene.life.settlement, regimeDeLaVie(scene.life));
  // V4-337 : là où la règle de l'envers vaut, le DD dit le degré de l'ombre, pas le seul zèle de la garde.
  const ombre = ombreDuMarche(scene.life.settlement, zele);
  const dc = ddDuMarcheNoir({
    ...(ombre ? { degre: ombre.degre } : {}),
    repression: zele,
    force: forceDeLaVille(commerceVuDIci(marches, scene, siteId).marche(siteId)),
    population: scene.life.settlement.population,
    milieuIci: gensDevantLui(scene).some((o) => DU_MILIEU.has(o.archetype)),
    humeur: reserve?.cityId ? (laVilleDit(reserve.ville, null)?.humeur ?? null) : null,
  });
  // Sans personne à qui parler, il ne reste qu'à fouiner.
  return { competence: lue === "persuasion" && quelquUnIci(scene, p.entityId) ? "persuasion" : "investigation", dc };
}

/** Sa page naît à la rencontre : un vrai PNJ, avec sa fiche et ses affaires. `null` si le wiki la refuse. */
async function faireNaitre(supabase: TypedClient, p: { worldId: string; callerId: string; scene: SceneState; qui: PersonneDuMilieu; ville: string | null }): Promise<ContactDuMilieu | null> {
  const { qui } = p;
  const page = await promoteToEntity(supabase, {
    worldId: p.worldId, createdBy: p.callerId, name: qui.nom, entityKind: "character", visibilityLevel: "public", visibilityScopeId: null,
    blocks: [{ label: "Description", text: descriptionDuMilieuFr(qui.metier, p.ville) }],
  });
  if (!page.ok) {
    console.error("Page d'une personne du milieu non créée", qui.cle);
    return null;
  }
  const npc = { entityId: page.entity.id, archetype: ARCHETYPE, seed: qui.graine, callerId: p.callerId };
  const fiche = await giveNpcSheet(supabase, { worldId: p.worldId, ...npc });
  if (!fiche.ok) console.warn(`Pas de fiche allégée pour une personne du milieu (${fiche.reason})`);
  const affaires = await giveNpcGear(supabase, { ...npc, wealth: p.scene.life?.settlement.wealth ?? "correcte" });
  if (!affaires.ok) console.warn("Pas d'équipement pour une personne du milieu");
  return { cle: qui.cle, siteId: qui.siteId, entityId: page.entity.id, nom: qui.nom, metier: qui.metier };
}

/** Les objets qui ont quitté les étals et que ce contact propose ce mois-ci, au prix des règles. */
async function garnir(supabase: TypedClient, p: { contact: ContactDuMilieu; commerce: CommerceDuMonde; rulesetId: string; mois: number }): Promise<ContactDuMilieu> {
  const marche = p.commerce.marche(p.contact.siteId);
  const familles = marche ? [...famillesAuNoir(marche).keys()].filter((f) => horsDesEtals(marche[f])) : [];
  const possibles = objetsDesFamilles(familles);
  if (possibles.length === 0) return { ...p.contact, objets: { mois: p.mois, liste: [] } };
  const nomDe = new Map((await catalogueDesObjets(supabase, p.rulesetId)).map((o) => [o.cle, o.nom]));
  const cles = objetsDuContact(possibles.filter((k) => nomDe.has(k)), p.contact.cle, p.mois);
  const couts = await resolveEquipmentCost(supabase, p.rulesetId, cles);
  const liste = cles.flatMap((cle) => {
    const cout = couts[cle];
    const prix = cout ? itemCostPrice({ value: cout.quantity, unit: cout.unit }) : null;
    const prixCp = prix ? priceCp(prix) : 0;
    return prixCp > 0 ? [{ cle, nom: nomDe.get(cle)!, prixCp }] : [];
  });
  return { ...p.contact, objets: { mois: p.mois, liste } };
}

/** Ce que le tour a tranché de la recherche : le jet tombé, ou une issue sans dé. */
export type IssueDeLaRecherche = "reussie" | "ratee" | "deja" | "connu" | null;

/**
 * Les suites d'un tour : la recherche tranchée, ou un contact qu'on retourne
 * voir. Après `connaisseursApresTour`, dans la même chaîne : toutes écrivent
 * la scène. « Annuler ce tour » rend la scène ; la page née reste, comme un
 * visage vu.
 */
export async function marcheNoirApresTour(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; entityId: string; locale: Locale; text: string; recherche: IssueDeLaRecherche }
): Promise<{ facts: string[]; sceneARelire: boolean }> {
  const rien = { facts: [], sceneARelire: false };
  if (p.recherche === "deja") return { facts: [NOIR_FR.deja], sceneARelire: false };
  const scene = await getSceneState(supabase, p.campaignId);
  const siteId = villeOuChercher(scene);
  if (!scene || !siteId) return rien;
  const connus = (scene.contactsDuMilieu ?? []).filter((c) => c.siteId === siteId);
  const revient = p.recherche === "connu" ? (connus[0] ?? null) : p.recherche === null ? retourneChez(p.text, connus) : null;
  if (p.recherche === null && !revient) return rien;

  const cherchee = p.recherche === "reussie" || p.recherche === "ratee" ? { ...scene, marcheNoirCherche: { siteId, jour: scene.time.day } } : scene;
  const bredouille = async () => {
    await putSceneState(supabase, { campaignId: p.campaignId, state: cherchee, updatedBy: p.callerId });
    return { facts: [NOIR_FR.rien], sceneARelire: true };
  };
  if (p.recherche === "ratee") return bredouille();

  const marches = await marchesDe(supabase, p.worldId);
  if (!marches) return revient ? rien : bredouille();
  const commerce = commerceVuDIci(marches, scene, siteId);
  if (!revient && forceDeLaVille(commerce.marche(siteId)) === 0) return bredouille();

  const dejaLa = contactPresent(scene);
  const ville = marches.world.sites.find((s) => s.id === siteId)?.name ?? null;
  const graine = (await readGameSeed(supabase, p.campaignId)) || marches.world.seed;
  const contact = revient ?? (await faireNaitre(supabase, { worldId: p.worldId, callerId: p.callerId, scene, qui: personneDuMilieu(siteId, graine), ville }));
  if (!contact) return bredouille();
  const mois = moisDuJour(scene.time.day);
  const ctx = contact.objets?.mois === mois ? null : await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  const garni = ctx ? await garnir(supabase, { contact, commerce, rulesetId: ctx.rulesetId, mois }) : contact;

  const entree = dejaLa?.cle === garni.cle ? cherchee : enterScene(leaveScene(cherchee, garni.entityId), { entityId: garni.entityId, zone: "near" });
  const apres: SceneState = { ...entree, contactsDuMilieu: [...(scene.contactsDuMilieu ?? []).filter((c) => c.cle !== garni.cle), garni].slice(-CONTACTS_CONNUS_MAX) };
  await putSceneState(supabase, { campaignId: p.campaignId, state: apres, updatedBy: p.callerId });
  const offres = offresAuNoir({ scene: apres, commerce, siteId, contact: garni, dejaDites: new Set(), mots: (cle) => ({ label: LOTS_FR[cle].un, termes: [] }) });
  const salut = !revient ? NOIR_FR.rencontre(garni.nom, garni.metier) : dejaLa ? NOIR_FR.dejaLa(garni.nom) : NOIR_FR.retour(garni.nom);
  return { facts: [salut, NOIR_FR.aVendre(garni.nom, offres.slice(0, 8))], sceneARelire: true };
}
