import "server-only";
import { comprisIci } from "@/src/core/rules/langues";
import { denreeDeLObjet, valeurDeLOuvrage } from "@/src/core/butin/objetAssemble";
import { comprisAuComptoir } from "@/src/core/rules/languesDUnePersonne";
import { LANGUES_FR } from "@/src/i18n/languesFr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import {
  PREFIXE_DE_LOT, comptoirOuvert, contactPresent, coursDuComptoir, facteurDeLaScene, lotsAVendre, offresAuNoir, politiquesPoseesIci, quelquUnIci, reventeIci, vendSousLeManteau, type AuNoirVue, type ComptoirVue,
} from "@/src/core/economie/comptoir";
import {
  DD_DU_MARCHANDAGE, chargeDesBetes, coursDe, coursDeLaVille, demandeLesPrix, denreeEnGros, issueDuMarchandage, marchandageDansLaPhrase, prixDeVente, rumeurDePrix, type ChargeEnRoute, type RumeurDePrix,
} from "@/src/core/economie/negoce";
import { commerceSousPolitiques, type CommerceDuMonde } from "@/src/core/economie/prix";
import { avecLaLoiDesDrogues, facetteDEdit, phraseDeLEdit, type PolitiqueDuLieu } from "@/src/core/economie/politiques";
import { presentDe } from "@/src/core/worldgen/history/present";
import { denreeAlteree, valeurDeLaPortionCp } from "@/src/core/economie/denreesAlterees";
import type { FamilleDeDenree } from "@/src/core/economie/familles";
import { dosesAVendre } from "@/src/core/economie/doses";
import { normaliser } from "@/src/core/nature/lexique";
import { estUnePeau, valeurDeLaPeau } from "@/src/core/nature/traque";
import { denreeDeLaRecolte, valeurDUnPied, valeurDeLEspece } from "@/src/core/nature/usages";
import { itemCostPrice, priceCp } from "@/src/core/rules/priceList";
import { anneeDuJourDeJeu, sceneCalendarDate, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { formatGameDate } from "@/src/core/calendar/formatDate";
import type { CalendarConfig } from "@/src/core/calendar/types";
import type { TradeItemEntry, TradeOfferEntry } from "@/src/core/rules/tradeIntent";
import type { DerivedSheet } from "@/src/core/rules/sheet";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { SeededRng } from "@/src/core/dice/rng";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { DEFAULT_KNOWN_PRICES_BLOCK_DATA, retenirDesCours, zKnownPricesBlockData, type CoursConnu, type KnownPricesBlockData } from "@/src/core/schemas/blocks/knownPrices";
import { chanceDEtrePris } from "@/src/core/economie/marcheNoir";
import { repressionDuMarche } from "@/src/core/worldgen/enversEnVille";
import type { FaitADire } from "@/src/core/plume/fait";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { CoursQuiFaitParler } from "@/src/core/plume/vieDuLieu";
import type { ContactDuMilieu } from "@/src/core/economie/memoire";
import { regimeDeLaVie } from "@/src/core/rules/sceneLife";
import { loiDeLaVille } from "@/src/core/worldgen/loi";
import { PHRASE_CHERCHER_LE_NOIR_FR, phraseRevoirLeContactFr } from "@/src/i18n/marcheNoirFr";
import { LOTS_FR, etatDeLaDenreeFr, faitDuPrixFr, issueDuMarchandageFr, phraseDuLotFr, raisonDuLotFr, rumeurDOrigineFr, rumeurDePrixFr, termesDuLotFr } from "@/src/i18n/denreesFr";
import { formatCpFr } from "@/src/i18n/fr";
import { listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { discoverEntity } from "@/src/server/services/discoveries";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { commerceDeLaScene } from "@/src/core/economie/passages";
import { marchesDe, type MarchesGardes } from "@/src/server/services/marche";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { substancesDuMonde } from "@/src/server/services/reglesDesSubstances";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { pageDeLaVille } from "@/src/server/services/voyage";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-86 (ADR 0186) — le comptoir du solo : acheter et vendre en gros,
 * marchander, entendre et retenir ce que valent les denrées ailleurs. Tous les
 * prix sont faits ici, à chaque lecture (règles 8 et 16) ; le client n'envoie
 * que l'identifiant d'une offre ou d'un objet, et une quantité.
 *
 * Coût (docs/QUOTAS.md) : dans une ville de la carte, une lecture légère (la
 * version de la carte du monde) ; devant un comptoir, une de plus (les blocs
 * « Cours connus » du monde). Hors d'une ville de la carte, aucune.
 */

/** Ce que le personnage porte et peut porter, bêtes, véhicules et porteurs compris ; `null` : le ruleset n'a pas de règle de charge. */
export function chargeEnRoute(sheet: Pick<DerivedSheet, "encumbrance">, items: readonly InventoryItem[]): ChargeEnRoute | null {
  if (sheet.encumbrance.capacity <= 0) return null;
  const betes = chargeDesBetes(items.flatMap((i) => (cleDeRegle(i) ? [{ key: cleDeRegle(i)!, qty: i.qty }] : [])));
  return { porteeLb: Math.max(0, sheet.encumbrance.carried - betes.vehiculesLb), capaciteLb: sheet.encumbrance.capacity + betes.capaciteLb, aDesBetes: betes.capaciteLb > 0 };
}

function cleDeRegle(item: InventoryItem): string | null {
  const ref = (item as { ref?: { kind: string; key?: string } }).ref;
  return ref?.kind === "rule" && ref.key ? ref.key : null;
}

/** V4-87 — les politiques en vigueur dans la ville de la scène : celles du MJ, sinon celles de son État. */
export function politiquesDIci(marches: MarchesGardes, scene: SceneState, siteId: string): readonly PolitiqueDuLieu[] {
  const present = presentDe(siteId, marches.history);
  return avecLaLoiDesDrogues(politiquesPoseesIci(scene) ?? present?.politiques ?? [], present?.vice?.statuts);
}

/** V4-87 — le commerce du monde, où la ville de la scène suit ce que le MJ y a posé, avec ceux qui y passent (V4-215). */
export const commerceVuDIci = (marches: MarchesGardes, scene: SceneState, siteId: string): CommerceDuMonde => commerceSousPolitiques(commerceDeLaScene(marches.commerce, scene, siteId), siteId, politiquesPoseesIci(scene));

export interface CommerceDIci {
  offers: TradeOfferEntry[];
  items: TradeItemEntry[];
  comptoir: ComptoirVue | null;
}

/** Ce qui s'achète en gros ici, ce que vaut chaque objet du sac, et ce que l'écran montre du comptoir. */
export async function commerceDIci(
  supabase: TypedClient,
  p: {
    worldId: string;
    scene: SceneState | null;
    archetypes: ReadonlyMap<string, string | null>;
    items: readonly InventoryItem[];
    costByKey: Readonly<Record<string, { quantity: number; unit: string } | null | undefined>>;
    nameOf: (item: InventoryItem) => string;
    sheet: Pick<DerivedSheet, "encumbrance">;
  }
): Promise<CommerceDIci> {
  const { scene } = p;
  const siteId = scene ? villeDeLaScene(scene) : null;
  const ouvert = scene !== null && comptoirOuvert(scene, p.archetypes);
  // V4-217 : une fumerie, ou quelqu'un qui revend des drogues, tient un comptoir à soi.
  const manteau = scene !== null && vendSousLeManteau(scene, p.archetypes);
  // V4-88 : une personne du milieu, quand le personnage l'a trouvée et qu'elle est là ; ou celle qu'il sait où revoir.
  const contact = siteId ? contactPresent(scene) : null;
  const aRevoir = scene && !scene.activeCombatId && !contact ? (scene.contactsDuMilieu?.find((c) => c.siteId === siteId) ?? null) : null;
  const tenu = ouvert || manteau || contact !== null || aRevoir !== null;
  // V4-77 : une plante, un poisson, un collet se vendent si l'on sait ce que c'est (une inconnue, non).
  const cueilli = (item: InventoryItem): { cp: number; famille?: FamilleDeDenree } | null => {
    // V4-103 : une portion sortie d'un lot altéré se revend pour elle-même, sans suivre le cours des boissons ou du grain.
    const alteree = item.wild?.species ? denreeAlteree(item.wild.species) : null;
    return alteree ? { cp: valeurDeLaPortionCp(alteree) } : cueilliDansLaNature(item);
  };
  const cueilliDansLaNature = (item: InventoryItem) => (estUnePeau(item) && item.wild?.species ? { cp: valeurDeLaPeau(item.wild.species), famille: "cloth" as const } : item.wild?.known && item.wild.species ? { cp: item.wild.altered ? valeurDUnPied(item.wild.species, item.wild.family) : valeurDeLEspece(item.wild.species, item.wild.family), famille: denreeDeLaRecolte(item.wild.species, item.wild.family) } : null);
  const prixDe = (item: InventoryItem): number | null => {
    if (item.wild) return cueilli(item)?.cp ?? null;
    const cle = cleDeRegle(item);
    const cost = cle ? p.costByKey[cle] : null;
    const prix = cost ? itemCostPrice({ value: cost.quantity, unit: cost.unit }) : null;
    // V4-409 : l'ouvrage seul ; la magie se paie chez qui s'y connaît (`connaisseurs.ts`), et ne se devine pas au prix.
    return prix ? valeurDeLOuvrage(item, priceCp(prix)) : null;
  };
  const familleDe = (item: InventoryItem): FamilleDeDenree | null => cueilli(item)?.famille ?? (item.made && cleDeRegle(item) ? denreeDeLObjet(item.made, cleDeRegle(item)!) : null);
  const utile = siteId !== null && (tenu || p.items.some((i) => prixDe(i) !== null));
  const marches = utile ? await marchesDe(supabase, p.worldId) : null;
  const commerce = marches && scene && siteId ? commerceVuDIci(marches, scene, siteId) : null;

  const items: TradeItemEntry[] = p.items.map((item) => {
    const name = p.nameOf(item);
    const lot = item.trade_good && LOTS_FR[item.trade_good] ? item.trade_good : null;
    return {
      id: item.id,
      label: name,
      terms: lot ? [name, ...termesDuLotFr(lot)] : name ? [name] : [],
      qty: item.qty,
      ...(lot ? { lot } : {}),
      ...reventeIci({ objet: { ruleKey: cleDeRegle(item), prixCp: prixDe(item), lot, ...(familleDe(item) ? { famille: familleDe(item)! } : {}) }, scene, commerce, siteId, ouvert, manteau, contact: contact !== null }),
    };
  });
  if (!scene || !siteId || !tenu || !marches || !commerce) return { offers: [], items, comptoir: null };

  const doses = manteau ? await dosesDIci(supabase, { worldId: p.worldId, scene, commerce, siteId }) : [];
  // « De l'opium », sans dire combien, c'est une dose quand on en vend : le lot en gros se demande par son nom.
  const enDoses = new Set(doses.flatMap((d) => d.terms.map((t) => normaliser(t))));
  const mots = (cle: string) => ({ label: LOTS_FR[cle].un, termes: termesDuLotFr(cle).filter((t) => !enDoses.has(normaliser(t).replace(/^(?:de la |de l'|du |des |la |le |les |l')/, ""))) });
  const auJour = lotsAVendre({
    scene,
    commerce,
    siteId,
    ouvert,
    manteau,
    mots,
    raison: (c) => (!c.raison ? null : denreeAlteree(c.denree.cle) ? `${c.raison === "abonde" ? "C'est bon marché ici" : "C'est cher ici"} : ${raisonDuLotFr(c.denree.cle, c.denree.famille, c.raison, c.coupure)}.` : faitDuPrixFr(c.denree.famille, c.raison, c.coupure)),
  });
  const dejaDites = new Set(auJour.map((o) => o.lot!.cle));
  // Une drogue interdite que quelqu'un revend déjà ici n'est pas vendue deux fois.
  const interditesDites = new Set(auJour.filter((o) => o.noir).map((o) => o.lot!.cle));
  const auNoir = contact ? offresAuNoir({ scene, commerce, siteId, contact, dejaDites, mots }).filter((o) => !o.lot || !interditesDites.has(o.lot.cle)) : [];
  const offers = [...doses, ...auJour, ...auNoir];
  const cours = new Map(coursDuComptoir({ commerce, siteId, ouvert, manteau }).map((c) => [c.denree.cle, c]));
  const connus = await listBlocksOfTypeForWorld(supabase, p.worldId, "known_prices");
  const comptoir: ComptoirVue = {
    ville: marches.world.sites.find((s) => s.id === siteId)?.name ?? "",
    lots: [
      ...doses.map((d) => ({ id: d.id, label: d.label, poidsLb: null, priceCp: d.priceCp, niveau: "ordinaire" as const, raison: null, phrase: `J'achète ${d.label.replace(" : ", " de ").toLowerCase()}.` })),
      ...auJour.map((o) => {
      const c = cours.get(o.lot!.cle)!;
      return { id: o.id, label: o.label, poidsLb: o.lot!.poidsLb, priceCp: o.priceCp, niveau: c.niveau, raison: c.raison ? raisonDuLotFr(c.denree.cle, c.denree.famille, c.raison, c.coupure) : null, phrase: phraseDuLotFr(c.denree.cle, "achat") };
      }),
    ],
    manque: [...cours.values()].filter((c) => c.niveau === "penurie").map((c) => LOTS_FR[c.denree.cle].denree),
    regles: politiquesDIci(marches, scene, siteId).map((x) => phraseDeLEdit({ policy: x.policy, family: x.family })),
    ventes: items.flatMap((i) =>
      i.lot && i.reprise && i.resaleCp !== null
        ? [{ id: i.id, label: i.label, qty: i.qty ?? 1, premierCp: i.resaleCp, suivantCp: prixDeVente(i.reprise, 2) - i.resaleCp, phrase: phraseDuLotFr(i.lot, "vente"), ...(i.noir ? { noir: true as const } : {}) }]
        : []
    ),
    ailleurs: rappelDesCours(connus.filter((b) => marches.siteDeLaPage.get(b.entity_id) !== siteId)),
    charge: chargeEnRoute(p.sheet, p.items),
    noir: contact ? vueAuNoir(scene, contact, auNoir) : null,
    // La même phrase partout : rien ne dit s'il y a ici un marché noir (règle 5).
    phraseNoir: contact ? null : aRevoir ? phraseRevoirLeContactFr(aRevoir.nom) : PHRASE_CHERCHER_LE_NOIR_FR,
  };
  return { offers, items, comptoir };
}

/** V4-218 : les doses vendues ici, au cours local des drogues. Les règles du monde sont en mémoire. */
async function dosesDIci(supabase: TypedClient, p: { worldId: string; scene: SceneState; commerce: MarchesGardes["commerce"]; siteId: string }): Promise<TradeOfferEntry[]> {
  const connues = [...(await substancesDuMonde(supabase, p.worldId)).values()].flatMap((s) => (s.prixCp === null ? [] : [{ substance: s.bloc.substance, nom: s.nom, prixCp: s.prixCp }]));
  const opium = denreeEnGros("opium");
  const cours = opium && connues.length > 0 ? coursDe(p.commerce, p.siteId, opium) : null;
  if (!opium || !cours) return [];
  const doses = dosesAVendre({ connues, siteId: p.siteId, jour: p.scene.time.day, facteur: (priceCp(cours.prix) / priceCp(opium.prix)) * facteurDeLaScene(p.scene, "achat") });
  // V4-88 : une dose interdite court le même risque qu'un lot interdit.
  return cours.politique === "ban" ? doses.map((d) => ({ ...d, noir: true as const })) : doses;
}

/** V4-88 — ce que l'écran montre chez une personne du milieu. */
function vueAuNoir(scene: SceneState, contact: ContactDuMilieu, offres: readonly TradeOfferEntry[]): AuNoirVue {
  const chance = scene.life ? chanceDEtrePris({ repression: repressionDuMarche(scene.life.settlement, loiDeLaVille(scene.life.settlement, regimeDeLaVie(scene.life)).zele), lots: 1 }) : 0;
  return {
    chez: contact.nom,
    offres: offres.map((o) => ({ id: o.id, label: o.label, poidsLb: o.lot?.poidsLb ?? null, priceCp: o.priceCp, phrase: `J'achète ${o.label.charAt(0).toLowerCase()}${o.label.slice(1)}` })),
    risque: chance >= 0.19 ? "eleve" : chance >= 0.11 ? "reel" : "faible",
  };
}

const LOTS_RACONTES_MAX = 8;

/**
 * Une ligne pour le récit, devant un comptoir : les lots dont le prix sort de
 * l'ordinaire, au prix d'ici ; auprès de qui ne vend que des drogues, tous (V4-217). L'IA ne cite que ces prix-là (règle 8), et la
 * ligne reste courte pour un petit modèle.
 */
export async function lotsPourLeRecit(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<string[]> {
  const siteId = villeDeLaScene(p.scene);
  const ouvert = comptoirOuvert(p.scene);
  const manteau = vendSousLeManteau(p.scene);
  const contact = contactPresent(p.scene);
  if (!siteId || (!ouvert && !manteau && !contact)) return [];
  const marches = await marchesDe(supabase, p.worldId);
  if (!marches) return [];
  const commerce = commerceVuDIci(marches, p.scene, siteId);
  const mots = (cle: string) => ({ label: LOTS_FR[cle].un, termes: [] });
  const lots = lotsAVendre({ scene: p.scene, commerce, siteId, ouvert, manteau, mots, raison: () => null });
  const auNoir = contact ? offresAuNoir({ scene: p.scene, commerce, siteId, contact, dejaDites: new Set(), mots }).slice(0, LOTS_RACONTES_MAX) : [];
  const notables = lots.filter((l) => l.lot?.niveau !== "ordinaire" || !ouvert).slice(0, LOTS_RACONTES_MAX);
  const doses = manteau ? await dosesDIci(supabase, { worldId: p.worldId, scene: p.scene, commerce, siteId }) : [];
  const regles = politiquesDIci(marches, p.scene, siteId);
  return [
    ...(notables.length > 0 ? [`Denrées en gros : ${notables.map((l) => `${l.label.toLowerCase()} ${formatCpFr(l.priceCp)}`).join(", ")}`] : []),
    ...(contact && auNoir.length > 0 ? [`${contact.nom} vend sous le manteau, à voix basse : ${auNoir.map((o) => `${o.label.toLowerCase()} ${formatCpFr(o.priceCp)}`).join(", ")}`] : []),
    ...(doses.length > 0 ? [`${doses.map((d) => `${d.label.toLowerCase()} ${formatCpFr(d.priceCp)}`).join(", ")}`] : []),
    ...(regles.length > 0 ? [`Ce que l'État règle du commerce ici : ${regles.map((x) => phraseDeLEdit({ policy: x.policy, family: x.family })).join(" ")}`] : []),
  ];
}

const AILLEURS_MAX = 8;

/** Ce que le personnage sait d'ailleurs, du plus récent au plus ancien : seulement ce qui sort de l'ordinaire. */
function rappelDesCours(blocs: readonly { entity_id: string; entity_name: string; data: unknown }[]): ComptoirVue["ailleurs"] {
  return blocs
    .flatMap((b) => lireLesCours(b.entity_id, b.data).entries.filter((e) => e.level !== "ordinaire").map((e) => ({ e, page: b })))
    .sort((x, y) => y.e.day - x.e.day)
    .slice(0, AILLEURS_MAX)
    .map(({ e, page }) => ({ id: `${page.entity_id}:${e.good}`, phrase: `${etatDeLaDenreeFr(e.good, e.level)} à ${page.entity_name}`, prixCp: e.price_cp, date: e.date }));
}

function lireLesCours(entityId: string, data: unknown): KnownPricesBlockData {
  const lu = zKnownPricesBlockData.safeParse(data);
  if (lu.success) return lu.data;
  console.error("Cours connus illisibles", entityId, lu.error.issues.slice(0, 3));
  return DEFAULT_KNOWN_PRICES_BLOCK_DATA;
}

// ——— Marchander ———

/**
 * « Je marchande » : la compétence et le DD du jet, quand il y a ici de quoi
 * marchander. `"deja"` : l'essai du jour est passé dans ce lieu. `"incompris"`
 * (V4-375) : personne ici ne comprend le personnage. `null` : rien
 * à marchander, la phrase suit son cours.
 */
export async function ddPourMarchander(supabase: TypedClient, p: { campaignId: string; entityId: string; phrase: string }): Promise<{ competence: "persuasion" | "intimidation"; dc: number } | "deja" | "incompris" | null> {
  const lu = marchandageDansLaPhrase(p.phrase);
  if (!lu) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || scene.activeCombatId) return null;
  if (!comptoirOuvert(scene) && !vendSousLeManteau(scene) && !contactPresent(scene) && (await listBlocksByTypeForEntities(supabase, [scene.locationId], "price_list")).length === 0) return null;
  if (scene.marchandage?.lieu === scene.locationId && scene.marchandage.jour === scene.time.day) return "deja";
  // V4-377 : c'est qui tient le comptoir qui comprend, ou non ; sans personne devant soi, la ville.
  if ((comprisAuComptoir(scene, p.entityId) ?? comprisIci(scene, p.entityId)) === "none") return "incompris";
  return { competence: lu.competence, dc: DD_DU_MARCHANDAGE };
}

/** Le jet est tombé : sa marge fixe le facteur du jour ici. Rend le fait à raconter ; `null` si rien n'était à marchander. */
export async function marchander(supabase: TypedClient, p: { campaignId: string; callerId: string; phrase: string; marge: number }): Promise<FaitADire | null> {
  const lu = marchandageDansLaPhrase(p.phrase);
  const scene = lu ? await getSceneState(supabase, p.campaignId) : null;
  if (!lu || !scene || scene.activeCombatId) return null;
  if (scene.marchandage?.lieu === scene.locationId && scene.marchandage.jour === scene.time.day) return null;
  const { issue, facteur } = issueDuMarchandage(lu.sens, p.marge);
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, marchandage: { lieu: scene.locationId, jour: scene.time.day, sens: lu.sens, facteur } }, updatedBy: p.callerId });
  return { sorte: "marchandage", moyen: { cle: lu.sens, nom: issue }, issue: issue === "belle" || issue === "reussite" ? "reussite" : "echec", mesures: { pourcent: Math.round(Math.abs(facteur - 1) * 100) }, texte: issueDuMarchandageFr(lu.sens, issue, facteur) };
}

// ——— Apprendre et entendre ———

const JOURS_LUS_MAX = 400;

/** Le premier jour de l'année de jeu en cours : le monde ne change d'état qu'à ce passage. `null` : aucune année n'a passé. */
export function debutDeLAnnee(jour: number, calendrier: CalendarConfig): number | null {
  const annee = anneeDuJourDeJeu(jour, calendrier);
  if (annee === null || anneeDuJourDeJeu(1, calendrier) === annee) return null;
  for (let j = jour; j > jour - JOURS_LUS_MAX; j--) if (anneeDuJourDeJeu(j - 1, calendrier) !== annee) return j;
  return null;
}

/** Écrit des cours sur la page d'une ville, dans son bloc « Cours connus » (créé au besoin). Une seule version par denrée. */
async function retenir(supabase: TypedClient, p: { entityId: string; userId: string; appris: readonly CoursConnu[] }): Promise<boolean> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entityId], "known_prices");
  const data = retenirDesCours(bloc ? lireLesCours(p.entityId, bloc.data) : DEFAULT_KNOWN_PRICES_BLOCK_DATA, p.appris);
  if (!data) return false;
  if (!bloc) {
    const cree = await createBlockWithData(supabase, { entityId: p.entityId, blockType: "known_prices", label: "Cours connus", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data });
    if (!cree.ok) console.error("Cours connus : bloc non créé", p.entityId);
    return cree.ok;
  }
  const ecrit = await updateBlockContent(supabase, {
    id: bloc.id,
    expectedVersion: bloc.version,
    display: bloc.display,
    data,
    visibilityLevel: bloc.visibility_level,
    visibilityScopeId: bloc.visibility_scope_id,
    changedBy: p.userId,
  });
  if (!ecrit.ok) console.error("Cours connus non écrits", p.entityId, ecrit.reason);
  return ecrit.ok;
}

/** Un jour de jeu dans le calendrier du monde ; `null` sans calendrier réglé. */
export const dateDuJour = (jour: number, calendrier: CalendarConfig): string | null => {
  const date = sceneCalendarDate(jour, calendrier);
  return date ? formatGameDate(date, calendrier) : null;
};

const pageDuSite = (marches: MarchesGardes, siteId: string): string | null => [...marches.siteDeLaPage].find(([, s]) => s === siteId)?.[0] ?? null;

/** V4-87 — le personnage apprend ce que la ville règle du commerce ; rien ne se lit ni ne s'écrit quand elle ne règle rien. */
export async function apprendreLesEdits(supabase: TypedClient, p: { campaignId: string; cityId: string; politiques: readonly PolitiqueDuLieu[]; sourceEventId?: string | null }): Promise<PolitiqueDuLieu[]> {
  if (p.politiques.length === 0) return [];
  try {
    const { revealed } = await revealFacets(supabase, { campaignId: p.campaignId, entityId: p.cityId, facets: p.politiques.map((x) => facetteDEdit(x.family)), sourceEventId: p.sourceEventId ?? null });
    return p.politiques.filter((x) => revealed.includes(facetteDEdit(x.family)));
  } catch (e) {
    // Le prix s'applique quand même ; l'édit manquera seulement à la page de la ville, jusqu'à la prochaine fois.
    console.error("Édit de la ville non retenu", p.cityId, e);
    return [];
  }
}

/** Le personnage est devant un comptoir : il retient les cours d'ici, une fois par jour. Rend `true` si la page a changé. */
async function retenirLesCoursDIci(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; scene: SceneState; siteId: string }): Promise<boolean> {
  const marches = await marchesDe(supabase, p.worldId);
  const page = marches ? pageDuSite(marches, p.siteId) : null;
  if (!marches || !page) return false;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [page], "known_prices");
  const jour = p.scene.time.day;
  if (bloc && lireLesCours(page, bloc.data).entries.some((e) => e.source === "seen" && e.day === jour)) return false;
  const date = dateDuJour(jour, await getCalendar(supabase, p.worldId));
  const appris = coursDeLaVille(commerceVuDIci(marches, p.scene, p.siteId), p.siteId).map((c): CoursConnu => ({ good: c.denree.cle, level: c.niveau, price_cp: priceCp(c.prix), day: jour, date, source: "seen" }));
  await apprendreLesEdits(supabase, { campaignId: p.campaignId, cityId: page, politiques: politiquesDIci(marches, p.scene, p.siteId) });
  return retenir(supabase, { entityId: page, userId: p.userId, appris });
}

/** V4-321 — ce que les gens d'ici disent du marché d'ici : ce qui manque ou abonde, et que « Cours connus » ne dit pas déjà. */
export async function coursQuiFontParler(supabase: TypedClient, p: { worldId: string; scene: SceneState; cityId: string }): Promise<CoursQuiFaitParler[]> {
  const siteId = villeDeLaScene(p.scene);
  const [marches, [bloc]] = siteId ? await Promise.all([marchesDe(supabase, p.worldId), listBlocksByTypeForEntities(supabase, [p.cityId], "known_prices")]) : [null, []];
  if (!siteId || !marches) return [];
  const sus = new Set((bloc ? lireLesCours(p.cityId, bloc.data).entries : []).map((e) => `${e.good}:${e.level}`));
  return coursDeLaVille(commerceVuDIci(marches, p.scene, siteId), siteId).flatMap(({ denree, niveau }) => (niveau === "ordinaire" || sus.has(`${denree.cle}:${niveau}`) ? [] : [{ good: denree.cle, level: niveau }]));
}

export async function retenirUneRumeurDIci(supabase: TypedClient, p: { worldId: string; userId: string; cityId: string; jour: number; cours: CoursQuiFaitParler }): Promise<boolean> {
  const date = dateDuJour(p.jour, await getCalendar(supabase, p.worldId));
  return retenir(supabase, { entityId: p.cityId, userId: p.userId, appris: [{ ...p.cours, price_cp: null, day: p.jour, date, source: "rumour" }] });
}

/** La rumeur du moment dans cette ville, et la page de la ville dont elle parle (née au besoin). */
async function entendreUneRumeur(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; scene: SceneState; siteId: string; sauf?: (r: RumeurDePrix, page: string | null) => Promise<boolean> }): Promise<string | null> {
  const marches = await marchesDe(supabase, p.worldId);
  if (!marches) return null;
  const [calendrier, graine] = await Promise.all([getCalendar(supabase, p.worldId), readGameSeed(supabase, p.campaignId)]);
  const jour = p.scene.time.day;
  const r = rumeurDePrix({ world: marches.world, commerce: commerceVuDIci(marches, p.scene, p.siteId), siteId: p.siteId, jour, graine: graine || marches.world.seed, depuisLeJour: debutDeLAnnee(jour, calendrier) });
  const ville = r ? marches.world.sites.find((s) => s.id === r.siteId)?.name : undefined;
  if (!r || !ville) return null;
  let page = pageDuSite(marches, r.siteId);
  if (p.sauf && (await p.sauf(r, page))) return null;
  if (await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId })) {
    if (!page) {
      const carte = await lireLaCarte(supabase, p.worldId);
      page = carte ? await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.userId, carte, siteId: r.siteId }) : null;
    }
    if (page) {
      await retenir(supabase, { entityId: page, userId: p.userId, appris: [{ good: r.denree, level: r.niveau, price_cp: null, day: r.jour, date: dateDuJour(r.jour, calendrier), source: "rumour" }] });
      await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: page, level: "mentioned" });
    }
  }
  if (r.origine) return rumeurDOrigineFr({ ville, cle: r.denree, ilYA: jour - r.jour });
  return rumeurDePrixFr({ ville, cle: r.denree, niveau: r.niveau, ilYA: jour - r.jour });
}

/** Au marché, à l'auberge ou à la taverne, la chance (en pour cent) qu'on parle des prix à l'arrivée, tirée une fois par lieu et par jour. */
const CHANCE_D_UNE_RUMEUR = 60;

/**
 * En arrivant dans une auberge, une taverne ou un marché, le personnage
 * attrape parfois une nouvelle de prix. Elle entre dans les nouvelles du lieu
 * (faits établis du tour suivant), une seule fois : ce qui est déjà sur la
 * page de la ville citée ne se redit pas.
 */
export async function rumeurDePrixALArrivee(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; scene: SceneState }): Promise<SceneState> {
  const { scene } = p;
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const siteId = villeDeLaScene(scene);
  if (!life || !siteId || !["inn", "tavern", "market"].includes(life.placeType)) return scene;
  const jour = scene.time.day;
  if (new SeededRng(deriveSeed(life.settlement.seed, `nouvelles-du-commerce:${scene.locationId}:${jour}`)).nextInt(100) >= CHANCE_D_UNE_RUMEUR) return scene;
  const phrase = await entendreUneRumeur(supabase, {
    worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, scene, siteId,
    sauf: async (r, page) => {
      if (!page) return false;
      const [bloc] = await listBlocksByTypeForEntities(supabase, [page], "known_prices");
      return bloc ? lireLesCours(page, bloc.data).entries.some((e) => e.good === r.denree && e.day >= r.jour - 3) : false;
    },
  });
  if (!phrase) return scene;
  return { ...scene, life: { ...life, news: [...life.news, { id: `prix-${siteId}-${jour}`, name: phrase, change: "event" as const, told: false, genre: "prix" }] } };
}

/**
 * Les suites d'un tour pour le commerce : le marchandage réussi d'office, les
 * cours d'ici retenus devant un comptoir, et ce qu'on répond à « où manque le
 * sel ? ». Annuler le tour rend la scène ; un savoir appris reste, comme un
 * visage vu.
 */
export async function negoceApresTour(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; entityId: string; text: string; detail: Record<string, unknown>; marchandage: "automatique" | "deja" | "incompris" | null }
): Promise<{ facts: string[]; sceneARelire: boolean }> {
  const facts: string[] = [];
  let sceneARelire = false;
  if (p.marchandage === "deja") facts.push(dire({ sorte: "note", texte: "Les prix ont déjà été discutés ici aujourd'hui : ils ne bougeront plus avant demain." }));
  if (p.marchandage === "incompris") facts.push(dire({ sorte: "note", texte: LANGUES_FR.incompris }));
  if (p.marchandage === "automatique") {
    const fait = await marchander(supabase, { campaignId: p.campaignId, callerId: p.callerId, phrase: p.text, marge: 0 });
    if (fait) {
      facts.push(dire(fait));
      sceneARelire = true;
    }
  }
  const scene = await getSceneState(supabase, p.campaignId);
  const siteId = scene ? villeDeLaScene(scene) : null;
  if (!scene || !siteId || scene.activeCombatId) return { facts, sceneARelire };
  const echange = p.detail.trade as { entry_id?: unknown; status?: unknown } | undefined;
  const lotAchete = typeof echange?.entry_id === "string" && echange.entry_id.startsWith(PREFIXE_DE_LOT);
  if (lotAchete || comptoirOuvert(scene)) {
    if (await retenirLesCoursDIci(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, scene, siteId })) sceneARelire = true;
  }
  if (demandeLesPrix(p.text) && quelquUnIci(scene, p.entityId)) {
    const phrase = await entendreUneRumeur(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, scene, siteId });
    facts.push(dire(phrase ? { sorte: "nouvelle_apprise", texte: phrase } : { sorte: "note", texte: "Personne ici n'a de nouvelle d'une denrée qui manquerait ailleurs." }));
    if (phrase) sceneARelire = true;
  }
  return { facts, sceneARelire };
}
