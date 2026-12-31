import "server-only";
import type { CielAppele } from "@/src/core/weather/cielAppele";
import { deNom } from "@/src/core/plume/accord";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { MAGIE_LUE_MAX, pieceCourante, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { changerDePiece } from "@/src/core/rules/scenePresence";
import { zRoomsBlockData } from "@/src/core/schemas/blocks/rooms";
import { jouerSurLaMagieDuLieu, magieDuBlocDansLaScene, mimiqueTiree } from "@/src/core/rules/magieDuLieu";
import { phraseDEngluage } from "@/src/core/rules/objetsDIllusion";
import { DEFAULT_WORLD_MAGIC_BLOCK_DATA, zWorldMagicBlockData } from "@/src/core/schemas/blocks/worldMagic";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { appliquerSurObjet, minutesAbsolues, objetDeLaScene, objetNomme, phraseSurObjet, rangerObjet, type ObjetDuMonde } from "@/src/core/rules/objetDuMonde";
import {
  examinerIllusion,
  gesteSurIllusion,
  illusionVisee,
  illusionsQuiTiennent,
  illusionsSansConcentration,
  phraseDIllusionPourLeJoueur,
  pnjQuiExaminent,
  poserIllusion,
  toucherIllusion,
  trompe,
  type Illusion,
  type SensDIllusion,
} from "@/src/core/rules/illusion";
import {
  apprendreLeCercle,
  cerclesDeDepart,
  familiariteDuLieu,
  lieuAPlantes,
  lieuNomme,
  objetLie,
  phraseDeTeleportation,
  resoudreTeleportation,
  veutApprendreLeCercle,
  villeACercle,
} from "@/src/core/rules/voyageLointain";
import { modificateurJetPnj, NPC_CHECK_ACTIONS, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { lieuxNommes } from "@/src/core/worldgen/reveal";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { zPlaceTraitsBlockData, type PlaceTraitsBlockData } from "@/src/core/schemas/blocks/placeTraits";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listLatestCombatLinesForEntities } from "@/src/server/repos/combats";
import { appatDejoue, appatSuivi, illusionDAppat, illusionDAppatEnImage, illusionDePiege, imageTenueParLePnj, pieceDeLAppat } from "@/src/core/rules/illusionsDePnj";
import { retourDesUsages, usagesAvantLeRepos } from "@/src/core/rules/reposDuPnj";
import { vieDesPnj } from "@/src/server/services/vieDesPnj";
import { cleDUsage, incantationDuPnj } from "@/src/core/rules/npcSpells";
import { seedFromId } from "@/src/core/rules/priceList";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { pageDeLaVille } from "@/src/server/services/voyage";
import { serverRng } from "@/src/server/services/rng";
import { deguisementDe, FACETTE_NATURE, mimiquesPerceesSansChercher, percePassivement, phraseDeMimiquePercee, phraseDeNaturePercee } from "@/src/core/rules/deguisements";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-116 (G1, G2, G3) — le monde répond aux sorts, en solo.
 *
 * Au lancer (`leMondeRepondEnSolo`, appelé par `castSoloSpell`) : l'effet
 * résolu par l'exécuteur unique est joué contre ce que la scène sait — la
 * porte que la phrase nomme, l'illusion posée là où l'on se tient, la ville
 * de la carte vers laquelle on part. Le résultat part dans `detail.world`,
 * que la boucle de tour reporte dans la scène (`mondeDuTour`), comme la
 * détection (V4-112) : un seul écrit de scène par tour.
 *
 * À chaque tour (`mondeDuTour`) : les illusions qui ne tiennent plus
 * s'effacent ; la personne qui joue examine (Étude, Investigation lancée par
 * le serveur) ou touche une illusion que sa phrase vise ; les PNJ méfiants
 * présents l'examinent une fois (règle du moteur, `pnjQuiExaminent`) ; le
 * récit reçoit ce que voit le personnage, sans jamais dire « illusion » tant
 * qu'il ne l'a pas percée (règle 5).
 *
 * Coût (docs/QUOTAS.md) : la scène (une lecture) au lancer ; la carte (deux
 * lectures) et la page d'arrivée pour un voyage lointain ; les fiches des PNJ
 * méfiants (une lecture) quand une illusion les trompe encore. Aucun appel d'IA.
 */

/** Ce que le lancer laisse à la boucle de tour (`detail.world`). */
export interface MondeDuLancer {
  objetsDuMonde?: Record<string, ObjetDuMonde>;
  illusions?: Illusion[];
  sanctuaires?: Record<string, { locationId: string; nom: string }>;
  /** V4-196 : les séquences de runes apprises au premier Cercle de téléportation. */
  cerclesConnus?: SceneState["cerclesConnus"];
  /** V5-40 : le ciel appelé sur ce lieu. */
  ciel?: CielAppele;
  /** Le lieu (page) où la scène passe : le voyage lointain a abouti. */
  lieu?: string;
}

/** Le texte de la phrase après le nom du sort : ce que l'illusion représente (« un mur de pierre »). */
export function apparenceDeLaPhrase(texte: string, sort: string): string {
  const norme = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const i = norme(texte).indexOf(norme(sort));
  const apres = (i >= 0 ? texte.slice(i + sort.length) : texte).replace(/^[\s:,.;—–-]+/, "").replace(/^(pour (creer|créer|faire apparaitre|faire apparaître)|qui (montre|represente|représente)|et (cree|crée))\s+/i, "");
  const net = apres.trim().replace(/[.!]+$/, "");
  return net.length > 0 ? net.slice(0, 200) : "une image immobile";
}

/** Illusion mineure : un son ou une image, au choix de la phrase. */
function sensDeLaPhrase(sense: SensDIllusion, texte: string): Exclude<SensDIllusion, "image_or_sound"> {
  if (sense !== "image_or_sound") return sense;
  return /\b(son|sons|bruit|bruits|voix|cri|cris|murmure|rugissement|tambour|chant)\b/i.test(texte) ? "sound" : "image";
}

export async function leMondeRepondEnSolo(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    callerId: string;
    casterId: string;
    casterName: string;
    text: string;
    spell: { key: string; label: string; durationRounds: number | null; concentration: boolean };
    resolus: readonly ResolvedEffect[];
  }
): Promise<{ facts: string[]; effects: ResolvedEffect[]; monde: MondeDuLancer; minutesDeMarche: number }> {
  const scene = await getSceneState(supabase, p.campaignId);
  const facts: string[] = [];
  const effects: ResolvedEffect[] = [];
  const monde: MondeDuLancer = {};
  let minutesDeMarche = 0;
  if (!scene) return { facts, effects, monde, minutesDeMarche };
  const maintenant = minutesAbsolues(scene.time);
  const piece = pieceCourante(scene);

  for (const e of p.resolus) {
    if (e.action === "object_effect") {
      const nom = objetNomme(p.text);
      if (!nom) {
        facts.push(`${p.spell.label} : la phrase ne nomme aucun objet (une porte, un coffre, un cadenas…) ; le sort se dissipe sans rien toucher.`);
        continue;
      }
      const lieu = { locationId: scene.locationId, piece, nom };
      const objets = monde.objetsDuMonde ?? scene.objetsDuMonde;
      const avant = objetDeLaScene(objets, lieu, e.op === "open");
      const r = appliquerSurObjet(avant, e, { lanceurId: p.casterId, maintenant });
      monde.objetsDuMonde = rangerObjet(objets, r.objet);
      facts.push(phraseSurObjet(r.issue, { qui: p.casterName, sort: p.spell.label, nom: `la ${nom}`.replace(/^la (coffre|cadenas|volet|verrou|portail|coffret|mur)/, "le $1").replace(/^la (menottes)/, "les $1"), ...(e.noise_m ? { bruitM: e.noise_m } : {}) }));
    }

    if (e.action === "create_illusion") {
      const sens = sensDeLaPhrase(e.sense, p.text);
      const minutes = Math.max(1, Math.ceil((p.spell.durationRounds ?? 10) / 10));
      const illusion: Illusion = {
        id: `${p.spell.key}:${p.casterId}:${maintenant}`,
        lanceurId: p.casterId,
        sortCle: p.spell.key,
        sortNom: p.spell.label,
        apparence: e.appearance ?? apparenceDeLaPhrase(p.text, p.spell.label),
        sens,
        tailleM: e.size_m,
        dd: e.dc,
        locationId: scene.locationId,
        piece,
        jusquA: e.until_dispelled ? Number.MAX_SAFE_INTEGER : maintenant + minutes,
        concentration: p.spell.concentration,
        transparenteUneFoisPercee: e.see_through === true,
        percee: [],
        examinee: [],
      };
      monde.illusions = poserIllusion(illusionsQuiTiennent(monde.illusions ?? scene.illusions, maintenant), illusion);
      facts.push(`${p.spell.label} : ${sens === "sound" ? "on entend" : "apparaît"} ${illusion.apparence} (DD ${e.dc} pour la percer, ${minutes} minute${minutes > 1 ? "s" : ""}).`);
    }

    // V5-40 : commander au ciel ; le lieu et sa ville le gardent le temps du sort.
    if (e.action === "call_weather") {
      if (!scene.locationId || scene.voyage) {
        facts.push(`${p.spell.label} : sur la route, aucun lieu ne garde ce ciel ; le temps ne change pas.`);
        continue;
      }
      const minutes = p.spell.durationRounds === null ? null : Math.max(1, Math.ceil(p.spell.durationRounds / 10));
      monde.ciel = { ciel: e.sky, lieuId: scene.locationId, jusquA: minutes === null ? Number.MAX_SAFE_INTEGER : maintenant + minutes, lanceurId: p.casterId, sortCle: p.spell.key.slice(0, 120), concentration: p.spell.concentration };
      facts.push(`${p.spell.label} : ${CIEL_APPELE_FR[e.sky]}${minutes === null ? "" : `, pour ${minutes} minute${minutes > 1 ? "s" : ""}`}.`);
    }

    // V4-195 (Glyphe de garde) : le glyphe va dans les pièges du lieu, sur l'objet que la phrase nomme, sinon au sol de la pièce.
    if (e.action === "set_trap") {
      if (!scene.locationId) {
        facts.push(`${p.spell.label} : hors d'un lieu du wiki, le glyphe n'a nulle part où se poser ; le sort se dissipe.`);
        continue;
      }
      const { poserLePiegeDuSort } = await import("@/src/server/services/pieges");
      const objet = objetNomme(p.text);
      // V4-195 (Glyphe à sort) : le sort que la phrase y range, lancé avec le glyphe (son emplacement est dépensé).
      let range: Awaited<ReturnType<typeof import("@/src/server/services/glypheASort").rangerLeSortDuGlyphe>> | null = null;
      if (e.stores_spell) {
        const { rangerLeSortDuGlyphe } = await import("@/src/server/services/glypheASort");
        range = await rangerLeSortDuGlyphe(supabase, { campaignId: p.campaignId, casterId: p.casterId, callerId: p.callerId, text: p.text, emplacement: e.level ?? 3 });
        if (!range.ok) {
          facts.push(`${p.spell.label} : ${range.phrase} ; le glyphe se dissipe.`);
          continue;
        }
      }
      const rangeOk = range?.ok ? range.range : undefined;
      const pose = await poserLePiegeDuSort(supabase, { campaignId: p.campaignId, locationId: scene.locationId, piece, objet, cle: e.trap, sort: { dd: e.dc, type: e.damage_type, des: e.dice, ...(rangeOk ? { range: rangeOk } : {}) }, userId: p.callerId });
      facts.push(
        pose && rangeOk
          ? `${p.casterName} trace ${p.spell.label}${objet ? ` sur ${objet}` : piece ? ` (${piece})` : ""} et y range ${rangeOk.nom} : le sort jouera sur qui le déclenche (remarquer le glyphe : DD ${e.dc}), jusqu'à dissipation.`
          : pose
          ? `${p.casterName} trace ${p.spell.label}${objet ? ` sur ${objet}` : piece ? ` (${piece})` : ""} : ${e.dice}d8 ${DAMAGE_TYPE_LABELS_FR[e.damage_type] ?? e.damage_type} pour qui le déclenche (sauvegarde de Dextérité DD ${e.dc}, la moitié sur une réussite), jusqu'à dissipation.`
          : `${p.spell.label} : le glyphe n'a pas pu être posé (le lieu a changé entre-temps) ; le sort se dissipe.`,
      );
    }

    if (e.action === "travel_far") {
      const r = await voyageLointainSolo(supabase, { scene, worldId: p.worldId, callerId: p.callerId, casterId: p.casterId, text: p.text, spell: p.spell.label, travel: e });
      facts.push(...r.facts);
      if (r.lieu) monde.lieu = r.lieu;
      if (r.sanctuaires) monde.sanctuaires = r.sanctuaires;
      if (r.cerclesConnus) monde.cerclesConnus = r.cerclesConnus;
      if (r.degats > 0) effects.push({ action: "deal_damage", who: p.casterId, amount: r.degats, damage_type: "force" } as ResolvedEffect);
      minutesDeMarche += r.minutesDeMarche;
    }
  }
  return { facts, effects, monde, minutesDeMarche };
}

/**
 * V4-196 (G2) — une illusion posée par un objet plutôt qu'un sort (Tarot
 * fantasmagorique, joué de la fiche comme le Sac à malices) : en solo, elle
 * entre dans la scène, dans la pièce du personnage, et tient jusqu'à
 * dissipation ; elle se perce comme une autre (Étude, toucher). Rien hors du
 * solo : à la table, le MJ la pose dans le bloc « Magie du lieu ».
 *
 * Coût : la scène (une lecture, une écriture) quand l'activation pose une illusion ; rien sinon.
 */
export async function illusionsDeLObjetEnSolo(
  supabase: TypedClient,
  p: { campaignId: string; casterId: string; casterName: string; label: string; ruleKey: string; resolus: readonly ResolvedEffect[]; callerId: string },
): Promise<string[]> {
  const poses = p.resolus.filter((e): e is Extract<ResolvedEffect, { action: "create_illusion" }> => e.action === "create_illusion" && e.appearance !== undefined);
  if (poses.length === 0) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const maintenant = minutesAbsolues(scene.time);
  let illusions = illusionsQuiTiennent(scene.illusions, maintenant);
  const faits: string[] = [];
  poses.forEach((e) => {
    // Chaque lame est une illusion à part : la clé porte l'instant et le rang, pour que la suivante ne la remplace pas.
    const k = illusions.filter((i) => i.sortCle.startsWith(`${p.ruleKey}:`)).length;
    const apparence = e.appearance!.replace("la personne qui a tiré la lame", p.casterName);
    const illusion: Illusion = {
      id: `${p.ruleKey}:${p.casterId}:${maintenant}:${k}`,
      lanceurId: p.casterId,
      sortCle: `${p.ruleKey}:${maintenant}:${k}`.slice(0, 80),
      sortNom: p.label.slice(0, 80),
      apparence,
      sens: e.sense === "image_or_sound" ? "image" : e.sense,
      tailleM: e.size_m,
      dd: e.dc,
      locationId: scene.locationId,
      piece: pieceCourante(scene),
      jusquA: e.until_dispelled ? Number.MAX_SAFE_INTEGER : maintenant + 1,
      concentration: false,
      transparenteUneFoisPercee: e.see_through === true,
      percee: [],
      examinee: [],
    };
    illusions = poserIllusion(illusions, illusion);
    faits.push(`${p.label} : apparaît ${apparence} (DD ${e.dc} pour la percer${e.until_dispelled ? ", jusqu'à dissipation" : ""}).`);
  });
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, illusions }, updatedBy: p.callerId });
  return faits;
}

/** Une heure de marche ordinaire (SRD : 4,8 km/h, l'allure normale). */
const KM_PAR_HEURE = 4.8;

async function voyageLointainSolo(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    worldId: string;
    callerId: string;
    casterId: string;
    text: string;
    spell: string;
    travel: Extract<ResolvedEffect, { action: "travel_far" }>;
  }
): Promise<{ facts: string[]; lieu: string | null; degats: number; minutesDeMarche: number; sanctuaires?: MondeDuLancer["sanctuaires"]; cerclesConnus?: MondeDuLancer["cerclesConnus"] }> {
  const rien = { lieu: null, degats: 0, minutesDeMarche: 0 };
  if (p.travel.to === "sanctuary") {
    const sanctuaire = p.scene.sanctuaires?.[p.casterId];
    if (!sanctuaire || /\b(designe|désigne|consacre|sanctuaire ici|ici mon sanctuaire)\b/i.test(p.text)) {
      // SRD 5.2.1 : « Le sanctuaire se désigne au préalable en lançant ce sort en un lieu. »
      const nom = (await listEntitiesByIds(supabase, [p.scene.locationId]))[0]?.name ?? "ce lieu";
      return { facts: [`${p.spell} : ${nom} devient le sanctuaire de ce sort ; le lancer de nouveau y ramènera le groupe.`], ...rien, sanctuaires: { ...(p.scene.sanctuaires ?? {}), [p.casterId]: { locationId: p.scene.locationId, nom } } };
    }
    if (sanctuaire.locationId === p.scene.locationId) return { facts: [`${p.spell} : le groupe est déjà dans son sanctuaire, ${sanctuaire.nom}.`], ...rien };
    return { facts: [`${p.spell} : le groupe se retrouve dans son sanctuaire, ${sanctuaire.nom}.`], ...rien, lieu: sanctuaire.locationId };
  }

  // V4-196 (choix de l'auteur, 18 décembre) : un autre plan est une page de lieu dont les « Particularités du lieu » le disent.
  const ici = await particularitesDe(supabase, p.scene.locationId);
  const surUnAutrePlan = ici?.other_plane === true;

  if (p.travel.to === "plane") {
    const plans = await lesPlans(supabase, p.worldId);
    const plan = lieuNomme(p.text, plans);
    if (plan) {
      if (plan.id === p.scene.locationId) return { facts: [`${p.spell} : le groupe est déjà sur ${plan.name}.`], ...rien };
      return { facts: [`${p.spell} : le groupe quitte ce plan et arrive sur ${plan.name}.`], ...rien, lieu: plan.id };
    }
    // Retour vers le monde de la carte depuis un autre plan : la ville que nomme la phrase.
    if (surUnAutrePlan) {
      const carte = await lireLaCarte(supabase, p.worldId);
      const site = carte ? lieuNomme(p.text, carte.map.world.sites.map((x) => ({ id: x.id, name: x.name }))) : null;
      if (carte && site) {
        const lieu = await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.callerId, carte, siteId: site.id });
        if (lieu) return { facts: [`${p.spell} : le groupe revient sur le plan de la carte, à ${site.name}.`], ...rien, lieu };
      }
    }
    if (plans.length === 0) return { facts: [`${p.spell} : ce monde ne décrit aucun autre plan (aucune page de lieu n'a la pastille « Autre plan ») ; le moteur ne déplace pas la scène.`], ...rien };
    return { facts: [`${p.spell} : la phrase ne nomme aucun plan que ce monde décrit (${plans.slice(0, 6).map((x) => x.name).join(", ")}) ; le sort ne part nulle part.`], ...rien };
  }

  // Téléportation, Cercle de téléportation, Voie végétale : « du même plan ». Les villes de la carte sont sur le plan matériel.
  if (surUnAutrePlan) return { facts: [`${p.spell} : les lieux de la carte ne sont pas sur le plan où se tient le groupe (${(await listEntitiesByIds(supabase, [p.scene.locationId]))[0]?.name ?? "un autre plan"}) ; le sort ne part nulle part.`], ...rien };
  const carte = await lireLaCarte(supabase, p.worldId);
  if (!carte) return { facts: [`${p.spell} : ce monde n'a pas de carte ; le moteur ne sait vers où partir.`], ...rien };
  const sites = carte.map.world.sites;
  const villeIci = villeDeLaScene(p.scene);
  const noms = new Map(sites.map((s) => [s.id, s.name]));

  if (p.travel.to === "circle") return cercleSolo(supabase, { ...p, carte, villeIci });

  const nommes = lieuxNommes(p.text, sites.map((s) => ({ siteId: s.id, name: s.name }))).sort((a, b) => b.name.length - a.name.length);
  const cible = nommes[0] ?? null;
  if (!cible) return { facts: [`${p.spell} : la phrase ne nomme aucun lieu de la carte ; le sort ne part nulle part.`], ...rien };
  const site = sites.find((s) => s.id === cible.siteId);

  if (p.travel.to === "plant") {
    // SRD 5.2.1 : « Vous devez avoir déjà vu ou touché la plante de destination au moins une fois. »
    const vue = cible.siteId === villeIci || (p.scene.tempsEnVille?.[cible.siteId] ?? null) !== null || (p.scene.visitesDesVilles?.[cible.siteId] ?? null) !== null;
    if (!vue) return { facts: [`${p.spell} : le personnage n'a jamais vu de plante à ${cible.name} ; le lien ne s'ouvre pas.`], ...rien };
    if (!site || !lieuAPlantes(site.settlement.biome)) return { facts: [`${p.spell} : rien d'assez grand ne pousse à ${cible.name} ; le lien ne s'ouvre pas.`], ...rien };
    if (cible.siteId === villeIci) return { facts: [`${p.spell} : le groupe est déjà à ${cible.name}.`], ...rien };
    const lieu = await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.callerId, carte, siteId: cible.siteId });
    if (!lieu) return { facts: [`La page de ${cible.name} ne peut pas naître : la scène reste où elle est.`], ...rien };
    return { facts: [`${p.spell} : le groupe entre dans un grand arbre et ressort d'une plante de ${cible.name}.`], ...rien, lieu };
  }

  // Téléportation : la familiarité d'après ce que le moteur a suivi (V4-196) — cercle connu, objet lié, temps passé.
  const page = carte.map.places.find((pl) => pl.siteId === cible.siteId)?.entity.id;
  const cercleConnu = (p.scene.cerclesConnus?.[p.casterId] ?? []).some((c) => c.siteId === cible.siteId || (page !== undefined && c.locationId === page));
  const inventaire = p.travel.familiarity && !cercleConnu ? await readInventorySnapshot(supabase, p.casterId) : null;
  const lie = inventaire ? objetLie(inventaire.items, { siteId: cible.siteId, ...(page ? { locationId: page } : {}) }, p.scene.time.day) : null;
  const familiarite = familiariteDuLieu({
    existe: true,
    visible: cible.siteId === villeIci,
    visites: p.scene.visitesDesVilles?.[cible.siteId] ? 1 : 0,
    tempsEnVille: p.scene.tempsEnVille?.[cible.siteId] ?? null,
    cercle: cercleConnu,
    objetLie: lie !== null,
  });
  const r = resoudreTeleportation(p.travel.familiarity ? familiarite : "permanent_circle", serverRng);
  // Les voisins de la destination, par la carte : la zone comparable, et le point le plus proche d'une déviation.
  const voisins = carte.map.world.links
    .filter((l) => l.a === cible.siteId || l.b === cible.siteId)
    .map((l) => ({ siteId: l.a === cible.siteId ? l.b : l.a, km: l.distanceKm }));
  const biome = site?.settlement.biome;
  let arrivee = cible.siteId;
  let minutesDeMarche = 0;
  if (r.issue === "similar_area") {
    const semblables = voisins.filter((v) => sites.find((s) => s.id === v.siteId)?.settlement.biome === biome);
    arrivee = (semblables.length > 0 ? semblables : voisins).sort((a, b) => a.km - b.km)[0]?.siteId ?? cible.siteId;
  }
  if (r.issue === "off_target" && r.deviation) {
    // Pas de coordonnées dans le monde abstrait : un voisin à la bonne distance (entre la moitié et le double) reçoit le groupe ;
    // sinon on arrive à pied à la destination, après la marche de la déviation.
    const km = r.deviation.km;
    const proche = voisins.filter((v) => v.km >= km / 2 && v.km <= km * 2).sort((a, b) => Math.abs(a.km - km) - Math.abs(b.km - km))[0];
    if (proche) arrivee = proche.siteId;
    else minutesDeMarche = Math.round((km / KM_PAR_HEURE) * 60);
  }
  const facts = phraseDeTeleportation(r, { sort: p.spell, destination: cible.name, arrivee: noms.get(arrivee) ?? arrivee, voyageurs: 1 });
  if (p.travel.familiarity) {
    const objet = lie ? inventaire?.items.find((i) => i.id === lie) : undefined;
    const libelle = objet ? ("label" in objet ? objet.label : null) : null;
    facts.unshift(`${p.spell} vers ${cible.name} : familiarité « ${FAMILIARITE_FR[familiarite]} »${familiarite === "linked_object" && libelle ? ` (${libelle}, pris là-bas)` : ""}.`);
  }
  if (minutesDeMarche > 0) facts.push(`Il faut ${Math.round(minutesDeMarche / 6) / 10} h de marche pour rejoindre ${cible.name}.`);
  const lieu = await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.callerId, carte, siteId: arrivee });
  if (!lieu) facts.push(`La page de ${noms.get(arrivee) ?? arrivee} ne peut pas naître : la scène reste où elle est.`);
  return { facts, lieu, degats: r.degats, minutesDeMarche };
}

/**
 * V4-196 — Cercle de téléportation : vers un cercle permanent dont le lanceur
 * connaît la séquence. La première fois, le moteur (qui tient le rôle du MJ)
 * lui donne les deux villes à cercle les plus proches (SRD 5.2.1) ; les
 * autres cercles s'apprennent en les étudiant (`cercleEtudie`).
 */
async function cercleSolo(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    worldId: string;
    callerId: string;
    casterId: string;
    text: string;
    spell: string;
    carte: NonNullable<Awaited<ReturnType<typeof lireLaCarte>>>;
    villeIci: string | null;
  }
): Promise<{ facts: string[]; lieu: string | null; degats: number; minutesDeMarche: number; cerclesConnus?: MondeDuLancer["cerclesConnus"] }> {
  const rien = { lieu: null, degats: 0, minutesDeMarche: 0 };
  const facts: string[] = [];
  let connus = p.scene.cerclesConnus;
  let appris = false;
  if (!connus?.[p.casterId]) {
    const depart = cerclesDeDepart({ sites: p.carte.map.world.sites, liens: p.carte.map.world.links, depart: p.villeIci });
    connus = { ...(connus ?? {}), [p.casterId]: [] };
    for (const c of depart) connus = apprendreLeCercle(connus, p.casterId, c);
    appris = true;
    if (depart.length > 0) facts.push(`${p.spell} : le personnage connaît la séquence de runes des cercles permanents ${depart.map((c) => deNom(c.nom)).join(" et ")}.`);
  }
  const siens = connus[p.casterId] ?? [];
  const cible = lieuNomme(p.text, siens.map((c, k) => ({ id: String(k), name: c.nom })));
  const garde = appris ? { cerclesConnus: connus } : {};
  if (!cible) {
    facts.push(siens.length === 0 ? `${p.spell} : le personnage ne connaît la séquence d'aucun cercle permanent ; le cercle tracé ne s'ouvre sur rien.` : `${p.spell} : la phrase ne nomme aucun cercle dont le personnage connaît la séquence (${siens.map((c) => c.nom).join(", ")}).`);
    return { facts, ...rien, ...garde };
  }
  const cercle = siens[Number(cible.id)]!;
  if ((cercle.siteId && cercle.siteId === p.villeIci) || cercle.locationId === p.scene.locationId) {
    facts.push(`${p.spell} : le groupe est déjà au cercle ${deNom(cercle.nom)}.`);
    return { facts, ...rien, ...garde };
  }
  const lieu = cercle.locationId ?? (cercle.siteId ? await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.callerId, carte: p.carte, siteId: cercle.siteId }) : null);
  if (!lieu) {
    facts.push(`La page de ${cercle.nom} ne peut pas naître : la scène reste où elle est.`);
    return { facts, ...rien, ...garde };
  }
  facts.push(`${p.spell} : un portail chatoyant s'ouvre dans le cercle tracé ; le groupe en ressort près du cercle permanent ${deNom(cercle.nom)}.`);
  return { facts, ...rien, lieu, ...garde };
}

/**
 * V4-196 — étudier un cercle permanent (1 minute, SRD 5.2.1) grave sa
 * séquence. Le lieu en a un si ses « Particularités du lieu » le disent, ou si
 * sa ville en a un d'après les agrégats (`villeACercle`). Deux lectures au
 * plus, seulement quand la phrase étudie un cercle.
 */
async function cercleEtudie(supabase: TypedClient, p: { scene: SceneState; pcId: string; text: string }): Promise<{ connus: NonNullable<SceneState["cerclesConnus"]>; fait: string } | null> {
  if (!veutApprendreLeCercle(p.text)) return null;
  const siteId = villeDeLaScene(p.scene);
  const parLaVille = siteId !== null && p.scene.life ? villeACercle(p.scene.life.settlement) : false;
  if (!parLaVille && (await particularitesDe(supabase, p.scene.locationId))?.teleport_circle !== true) return null;
  const page = (await listEntitiesByIds(supabase, [p.scene.locationId]))[0];
  if (!page) return null;
  const cercle = { ...(siteId ? { siteId } : {}), locationId: page.id, nom: page.name };
  const connus = apprendreLeCercle(p.scene.cerclesConnus, p.pcId, cercle);
  if (connus[p.pcId]?.length === p.scene.cerclesConnus?.[p.pcId]?.length) return { connus, fait: `Le personnage connaît déjà la séquence de runes du cercle ${deNom(page.name)}.` };
  return { connus, fait: `Le personnage étudie le cercle permanent ${deNom(page.name)} une minute et en grave la séquence de runes.` };
}

/** V4-196 — les « Particularités du lieu » d'une page, ou `null` (une lecture). */
async function particularitesDe(supabase: TypedClient, locationId: string): Promise<PlaceTraitsBlockData | null> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [locationId], "place_traits");
  const lu = bloc ? zPlaceTraitsBlockData.safeParse(bloc.data) : null;
  return lu?.success ? lu.data : null;
}

/** V4-196 — les plans du monde : les pages dont les « Particularités du lieu » disent « autre plan » (deux lectures). */
async function lesPlans(supabase: TypedClient, worldId: string): Promise<{ id: string; name: string; aliases: string[] }[]> {
  const blocs = (await listBlocksOfTypeForWorld(supabase, worldId, "place_traits")).filter((b) => zPlaceTraitsBlockData.safeParse(b.data).data?.other_plane === true);
  return (await listEntitiesByIds(supabase, blocs.map((b) => b.entity_id))).map((e) => ({ id: e.id, name: e.name, aliases: e.aliases }));
}

const FAMILIARITE_FR = {
  permanent_circle: "cercle permanent",
  linked_object: "objet lié",
  very_familiar: "grande familiarité",
  seen_casually: "vu plusieurs fois",
  viewed_once: "vu une fois ou décrit",
  false_destination: "destination factice",
} as const;

/**
 * La boucle de tour : reporte dans la scène ce que le lancer a fait au monde,
 * efface les illusions qui ne tiennent plus, joue le geste de la personne qui
 * joue sur une illusion, fait examiner les PNJ méfiants, et dit au récit ce
 * que voit le personnage.
 */
/** Le ciel appelé qui ne tient plus s'efface : la météo du jour reprend. Coût : l'état de qui l'a lancé, seulement pour un ciel tenu par concentration. */
async function leCielTientIl(supabase: TypedClient, scene: SceneState, campaignId: string): Promise<SceneState> {
  const c = scene.ciel;
  if (!c) return scene;
  const tient = minutesAbsolues(scene.time) < c.jusquA && (!c.concentration || (await getEntityRuntimeState(supabase, c.lanceurId, campaignId)).concentration?.spell_key === c.sortCle);
  if (tient) return scene;
  const sans = { ...scene };
  delete sans.ciel;
  return sans;
}

const CIEL_APPELE_FR = { clear: "le ciel se dégage", rain: "le ciel se couvre et la pluie tombe", fog: "le brouillard se lève", storm: "l'orage éclate" } as const;

export async function mondeDuTour(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    record: { detail: Record<string, unknown> };
    campaignId: string;
    pcId: string;
    text: string;
    /** Le total d'un test d'Intelligence (Investigation) du personnage, lancé par le serveur (règle 8). */
    jetDInvestigation: () => number;
    /** V4-184 : ses valeurs passives (Perception contre une mimique, Intuition contre un métamorphe déguisé), et qui joue. */
    passives?: { perception: number; insight: number; callerId: string };
  }
): Promise<{ scene: SceneState; faits: string[]; lieu: string | null; mimique?: { apparence: string }; appat?: { lanceurId: string; complices: string[]; dejoue: boolean } }> {
  let scene = p.scene;
  const faits: string[] = [];
  const lance = p.record.detail.world as MondeDuLancer | undefined;
  if (lance?.objetsDuMonde) scene = { ...scene, objetsDuMonde: lance.objetsDuMonde };
  if (lance?.illusions) scene = { ...scene, illusions: lance.illusions };
  if (lance?.sanctuaires) scene = { ...scene, sanctuaires: lance.sanctuaires };
  if (lance?.cerclesConnus) scene = { ...scene, cerclesConnus: lance.cerclesConnus };
  // V4-196 : étudier un cercle permanent en grave la séquence.
  const etude = await cercleEtudie(supabase, { scene, pcId: p.pcId, text: p.text });
  if (etude) {
    scene = { ...scene, cerclesConnus: etude.connus };
    faits.push(etude.fait);
  }
  // Un voyage lointain abandonne la route en cours.
  if (lance?.lieu && scene.voyage) {
    const sans = { ...scene };
    delete sans.voyage;
    scene = sans;
  }

  // V4-196 (compléments) : la première fois dans un lieu, la scène reprend la magie que son bloc « Magie du lieu » garde (une mimique posée par le MJ).
  if (scene.locationId && !(scene.magieLue ?? []).includes(scene.locationId)) scene = await reprendreLaMagieDuLieu(supabase, scene);
  // V4-196 (compléments) : dans une ruine, une crypte, une cave… le moteur tire une fois s'il y cache une mimique.
  if (scene.locationId && !scene.activeCombatId) scene = await cacherUneMimique(supabase, scene);
  // V4-198 : hors combat, un PNJ hostile de la pièce où arrive le personnage mure la sortie d'une image.
  if (scene.locationId && !scene.activeCombatId) scene = await pieger(supabase, scene, p.pcId, p.campaignId);

  // V4-184 (choix de l'auteur) : un métamorphe de la pièce sous sa forme d'emprunt ; l'Intuition passive le perce.
  if (p.passives && scene.locationId && !scene.activeCombatId) {
    const r = await percerLesMetamorphes(supabase, scene, { campaignId: p.campaignId, pcId: p.pcId, insight: p.passives.insight, callerId: p.passives.callerId });
    scene = r.scene;
    faits.push(...r.faits);
  }

  // V5-40 : le ciel appelé, jusqu'à son heure ou la fin de la concentration.
  scene = await leCielTientIl(supabase, lance?.ciel ? { ...scene, ciel: lance.ciel } : scene, p.campaignId);

  const toutes = scene.illusions ?? [];
  if (toutes.length === 0) return { scene, faits, lieu: lance?.lieu ?? null };
  const maintenant = minutesAbsolues(scene.time);
  let tiennent = illusionsQuiTiennent(toutes, maintenant);
  // Une illusion tenue par concentration tombe quand son lanceur ne se concentre plus sur ce sort.
  const lanceurs = [...new Set(tiennent.filter((i) => i.concentration).map((i) => i.lanceurId))];
  for (const lanceur of lanceurs.filter((x) => x === p.pcId)) {
    const etat = await getEntityRuntimeState(supabase, lanceur, p.campaignId);
    tiennent = illusionsSansConcentration(tiennent, lanceur, etat.concentration?.spell_key ?? null);
  }
  // V4-198 : la concentration d'un PNJ, suivie par la scène ; passée sur sa ligne du combat en cours, la ligne fait foi.
  const lanceursPnj = lanceurs.filter((x) => x !== p.pcId);
  if (lanceursPnj.length > 0) {
    const entrees = scene.concentrationsPnj ?? {};
    const enCombat = scene.activeCombatId ?? null;
    const surLaLigne = lanceursPnj.filter((x) => enCombat !== null && entrees[x]?.combatId === enCombat);
    const lignes = surLaLigne.length > 0 ? await listLatestCombatLinesForEntities(supabase, { campaignId: p.campaignId, entityIds: surLaLigne }) : new Map<string, { concentration: string | null }>();
    tiennent = tiennent.filter((i) => i.lanceurId === p.pcId || imageTenueParLePnj(i, { entree: entrees[i.lanceurId], combatEnCours: enCombat, ligne: lignes.has(i.lanceurId) ? lignes.get(i.lanceurId)!.concentration : undefined }));
  }
  const dansLaPiece = (i: Illusion) => i.locationId === scene.locationId && (i.piece ?? null) === (pieceCourante(scene) ?? null);
  let ici = tiennent.filter(dansLaPiece);
  // V4-184 (choix de l'auteur) : sans chercher, la Perception passive perce une mimique de la pièce (contre son DD).
  if (p.passives && !scene.activeCombatId) {
    const percees = mimiquesPerceesSansChercher(ici, p.pcId, p.passives.perception);
    if (percees.length > 0) {
      tiennent = tiennent.map((i) => (percees.some((x) => x.id === i.id) ? { ...i, percee: [...i.percee, p.pcId] } : i));
      ici = tiennent.filter(dansLaPiece);
      faits.push(...percees.map((i) => phraseDeMimiquePercee(i.apparence)));
    }
  }

  // Le geste du personnage sur une illusion qu'il ne sait pas en être une (pas au tour même de son lancer).
  const geste = lance?.illusions ? null : gesteSurIllusion(p.text);
  const visee = geste ? illusionVisee(ici, p.text) : null;
  let mimique: { apparence: string } | undefined;
  if (visee && geste === "toucher" && visee.engluage !== undefined && trompe(visee, p.pcId)) {
    // V4-196 : c'était une mimique ; elle se révèle et adhère (le combat s'ouvre une fois la scène écrite, `laMimiqueSeRevele`).
    tiennent = tiennent.filter((i) => i.id !== visee.id);
    faits.push(phraseDEngluage("Le personnage", visee.apparence, visee.engluage));
    mimique = { apparence: visee.apparence };
  } else if (visee && geste && trompe(visee, p.pcId)) {
    const r = geste === "toucher" ? toucherIllusion(visee, p.pcId) : examinerIllusion(visee, p.pcId, p.jetDInvestigation());
    tiennent = tiennent.map((i) => (i.id === visee.id ? r.illusion : i));
    faits.push(r.percee ? phraseDIllusionPourLeJoueur(r.illusion, p.pcId) : `Le personnage examine ${visee.apparence} et n'y trouve rien d'étrange.`);
  }
  // V4-198 : le personnage, trompé, suit le bruit d'un PNJ hostile ; la voix se tait, son lanceur l'attend caché (`lAppatSeReferme`, une fois la scène écrite).
  // L'ayant percé, il le suit en sachant le piège : il entre prêt, c'est lui qui les prend de court (`dejoue`).
  let appat: { lanceurId: string; complices: string[]; dejoue: boolean } | undefined;
  const trompeLe = !visee && !scene.activeCombatId ? appatSuivi(ici, p.pcId, p.text) : null;
  const suivi = trompeLe ?? (!visee && !scene.activeCombatId ? appatDejoue(ici, p.pcId, p.text) : null);
  if (suivi) {
    const dejoue = trompeLe === null;
    tiennent = tiennent.filter((i) => i.id !== suivi.id);
    const vers = suivi.appat?.vers ?? null;
    if (vers) {
      // Il passe dans la pièce voisine d'où venait la voix, où son lanceur l'attend.
      scene = { ...changerDePiece(scene, { avant: pieceCourante(scene), apres: vers.name, suivent: [p.pcId] }), room: { locationId: scene.locationId, name: vers.name, description: vers.description, anchored: true } };
      faits.push(dejoue ? `Le personnage, qui sait la voix fausse, entre prêt dans « ${vers.name} ».` : `Le personnage suit la voix qui appelait à l'aide jusqu'à « ${vers.name} » ; elle se tait.`);
      ici = tiennent.filter(dansLaPiece);
    } else faits.push(dejoue ? "Le personnage, qui sait la voix fausse, s'avance prêt vers l'endroit d'où elle venait." : "Le personnage suit la voix qui appelait à l'aide ; elle se tait.");
    if (scene.present.some((x) => x.entityId === suivi.lanceurId)) {
      // Dans la pièce voisine, les PNJ hostiles qui l'y ont suivi se joignent à l'embuscade.
      const complices = vers ? scene.present.filter((x) => x.entityId !== p.pcId && x.entityId !== suivi.lanceurId && /hostil/i.test(x.disposition ?? "") && x.room === vers.name).map((x) => x.entityId) : [];
      appat = { lanceurId: suivi.lanceurId, complices, dejoue };
    }
  }

  // Les PNJ méfiants présents examinent une fois l'illusion du personnage (dé du serveur, fiche allégée).
  const presents = scene.present.filter((x) => x.entityId !== p.pcId && (x.room ?? pieceCourante(scene) ?? null) === (pieceCourante(scene) ?? null));
  const pnjs = presents.map((x) => ({ id: x.entityId, mefiant: scene.activeCombatId !== null || /hostil|mefian|méfian/i.test(x.disposition ?? "") }));
  const aExaminer = new Map<string, string[]>();
  for (const i of tiennent.filter((x) => ici.some((y) => y.id === x.id))) {
    const qui = pnjQuiExaminent(i, pnjs);
    if (qui.length > 0) aExaminer.set(i.id, qui);
  }
  if (aExaminer.size > 0) {
    const ids = [...new Set([...aExaminer.values()].flat())];
    const [blocs, entites] = await Promise.all([listBlocksByTypeForEntities(supabase, ids, "statblock"), listEntitiesByIds(supabase, ids)]);
    const fiches = new Map(blocs.flatMap((b) => {
      const f = zStatblockBlockData.safeParse(b.data);
      return f.success ? [[b.entity_id, f.data] as const] : [];
    }));
    const noms = new Map(entites.map((e) => [e.id, e.name]));
    tiennent = tiennent.map((i) => {
      let courante = i;
      for (const id of aExaminer.get(i.id) ?? []) {
        const fiche = fiches.get(id);
        const mod = fiche ? modificateurJetPnj(fiche, NPC_CHECK_ACTIONS.fouiller) : 0;
        const jet = resoudreJetPnj(mod, i.dd, serverRng);
        const r = examinerIllusion(courante, id, jet.total);
        courante = r.illusion;
        // Le récit apprend ce que le PNJ conclut ; le personnage, lanceur, sait que c'est son illusion.
        if (i.lanceurId === p.pcId) faits.push(`${noms.get(id) ?? "Un PNJ"} examine ${i.apparence} : ${r.percee ? "il ou elle comprend que c'est une illusion" : "il ou elle y croit"}.`);
      }
      return courante;
    });
  }

  // Ce que voit le personnage des illusions de sa pièce (jamais « illusion » s'il est trompé).
  for (const i of tiennent.filter((x) => ici.some((y) => y.id === x.id))) {
    if (!faits.some((f) => f.includes(i.apparence))) faits.push(phraseDIllusionPourLeJoueur(i, p.pcId));
  }
  const suite: SceneState = { ...scene, illusions: tiennent };
  if (tiennent.length === 0) delete suite.illusions;
  // V4-198 : une concentration de PNJ sans image à tenir ne sert plus.
  if (suite.concentrationsPnj) {
    const gardees = Object.fromEntries(Object.entries(suite.concentrationsPnj).filter(([id, e]) => tiennent.some((i) => i.lanceurId === id && i.concentration && i.sortNom === e.sort)));
    if (Object.keys(gardees).length > 0) suite.concentrationsPnj = gardees;
    else delete suite.concentrationsPnj;
  }
  return { scene: suite, faits, lieu: lance?.lieu ?? null, ...(mimique ? { mimique } : {}), ...(appat ? { appat } : {}) };
}

/**
 * V4-184 (choix de l'auteur, 20 décembre 2026) — les métamorphes de la pièce (doppelganger, guenaude nocturne, oni,
 * succube, incube), hors combat sous leur forme d'emprunt : les Présents et le wiki montrent ce qu'on voit d'eux.
 * L'Intuition passive du personnage contre leur DD (10 + Tromperie) perce leur vraie nature (facette `nature`).
 * Chaque présent n'est lu qu'une fois par pièce (`mimiquesTirees` garde les tirages du moteur) : une lecture des fiches
 * pour les présents nouveaux, une écriture par nature percée.
 */
async function percerLesMetamorphes(supabase: TypedClient, scene: SceneState, p: { campaignId: string; pcId: string; insight: number; callerId: string }): Promise<{ scene: SceneState; faits: string[] }> {
  const piece = pieceCourante(scene);
  const deja = new Set(scene.mimiquesTirees ?? []);
  const cleDe = (id: string) => `deguise:${seedFromId(`${scene.locationId}|${piece ?? ""}|${id}`).toString(36)}`;
  const nouveaux = scene.present.filter((x) => x.entityId !== p.pcId && (x.room ?? piece ?? null) === (piece ?? null) && !deja.has(cleDe(x.entityId)));
  if (nouveaux.length === 0) return { scene, faits: [] };
  const suite: SceneState = { ...scene, mimiquesTirees: [...(scene.mimiquesTirees ?? []), ...nouveaux.map((x) => cleDe(x.entityId))].slice(-MAGIE_LUE_MAX) };
  const blocs = await listBlocksByTypeForEntities(supabase, nouveaux.map((x) => x.entityId), "statblock");
  const perces: { id: string; type: string | null }[] = [];
  for (const x of nouveaux) {
    const fiche = zStatblockBlockData.safeParse(blocs.find((b) => b.entity_id === x.entityId)?.data);
    const deguisement = fiche.success ? deguisementDe(fiche.data) : null;
    if (deguisement && percePassivement(p.insight, deguisement)) perces.push({ id: x.entityId, type: fiche.success ? fiche.data.creature_type : null });
  }
  if (perces.length === 0) return { scene: suite, faits: [] };
  const pages = await listEntitiesByIds(supabase, perces.map((x) => x.id));
  const faits: string[] = [];
  for (const x of perces) {
    const { revealed } = await revealFacets(supabase, { campaignId: p.campaignId, entityId: x.id, facets: [FACETTE_NATURE], userId: p.callerId });
    if (revealed.length === 0) continue;
    faits.push(phraseDeNaturePercee(pages.find((e) => e.id === x.id)?.name ?? "quelqu'un", x.type));
  }
  return { scene: suite, faits };
}

/**
 * V4-196 (compléments) — le tirage de la mimique cachée, une fois par lieu et
 * par pièce (`mimiquesTirees`) : le nom du lieu n'est lu que pour un endroit
 * pas encore tiré. Une mimique tirée entre dans la scène comme celle du MJ.
 */
async function cacherUneMimique(supabase: TypedClient, scene: SceneState): Promise<SceneState> {
  const lieu = scene.locationId!;
  const piece = pieceCourante(scene);
  const essai = mimiqueTiree({ locationId: lieu, lieuNom: "", piece });
  if ((scene.mimiquesTirees ?? []).includes(essai.cle)) return scene;
  const [page] = await listEntitiesByIds(supabase, [lieu]);
  const tirage = mimiqueTiree({ locationId: lieu, lieuNom: page?.name ?? "", piece });
  const suite: SceneState = { ...scene, mimiquesTirees: [...(scene.mimiquesTirees ?? []).slice(-(MAGIE_LUE_MAX - 1)), tirage.cle] };
  if (!tirage.apparence) return suite;
  const posee = jouerSurLaMagieDuLieu(DEFAULT_WORLD_MAGIC_BLOCK_DATA, lieu, { kind: "mimique_poser", apparence: tirage.apparence, piece, id: tirage.cle });
  if ("erreur" in posee) return suite;
  const r = magieDuBlocDansLaScene({ illusions: suite.illusions ?? [], objetsDuMonde: suite.objetsDuMonde ?? {} }, posee.data, minutesAbsolues(scene.time));
  return { ...suite, illusions: r.illusions };
}

/**
 * V4-198 — hors combat, un PNJ hostile de la pièce, qui sait Image silencieuse
 * ou Image majeure et ne tient aucune concentration, mure la sortie ; faute
 * d'image, avec Illusion mineure, il attire le personnage d'un bruit trompeur (une fois
 * par PNJ, par lieu et par pièce : `mimiquesTirees` garde les tirages du
 * moteur). Les fiches ne sont lues que pour des PNJ hostiles pas encore
 * tirés. Un sort borné (« 1/Day ») se décompte jusqu'à son repos long (`usagesPnj`).
 */
async function pieger(supabase: TypedClient, scene: SceneState, pcId: string, campaignId: string): Promise<SceneState> {
  const lieu = scene.locationId!;
  const piece = pieceCourante(scene);
  const deja = new Set(scene.mimiquesTirees ?? []);
  const cleDe = (id: string) => `piege:${seedFromId(`${lieu}|${piece ?? ""}|${id}`).toString(36)}`;
  const hostiles = scene.present.filter((x) => x.entityId !== pcId && /hostil/i.test(x.disposition ?? "") && (x.room ?? piece ?? null) === (piece ?? null) && !deja.has(cleDe(x.entityId)) && !scene.concentrationsPnj?.[x.entityId]);
  if (hostiles.length === 0) return scene;
  const blocs = await listBlocksByTypeForEntities(supabase, hostiles.map((x) => x.entityId), "statblock");
  let suite: SceneState = { ...scene, mimiquesTirees: [...(scene.mimiquesTirees ?? []), ...hostiles.map((x) => cleDe(x.entityId))].slice(-MAGIE_LUE_MAX) };
  for (const h of hostiles) {
    const fiche = zStatblockBlockData.safeParse(blocs.find((b) => b.entity_id === h.entityId)?.data);
    const incantation = fiche.success ? incantationDuPnj(fiche.data.actions) : null;
    if (!incantation) continue;
    const [page] = await listEntitiesByIds(supabase, [h.entityId]);
    const utilises = usagesAvantLeRepos(suite.usagesPnj?.[h.entityId], minutesAbsolues(scene.time));
    const lancer = { incantation, utilises, lanceurId: h.entityId, lanceurNom: page?.name ?? "Un PNJ", locationId: lieu, piece, maintenant: minutesAbsolues(scene.time), id: cleDe(h.entityId), peutSeConcentrer: true };
    // Avec Image majeure et une pièce voisine au wiki : une silhouette blessée qui appelle à l'aide, au fond de cette
    // pièce (il s'y glisse et l'y attend caché). Sinon le mur d'une image ; faute d'image, le bruit d'Illusion mineure,
    // depuis une pièce voisine s'il y en a une.
    const sait = (cle: string) => lancer.incantation.sorts.some((s) => s.key === cle);
    let piecesLues: Promise<{ name: string; description: string }[]> | null = null;
    const voisine = async () => pieceDeLAppat(await (piecesLues ??= piecesDuLieu(supabase, lieu)), piece, seedFromId(cleDe(h.entityId)));
    let vers: { name: string; description: string } | null = sait("major-image") ? await voisine() : null;
    let piege = vers ? illusionDAppatEnImage({ ...lancer, vers }) : null;
    if (!piege) {
      vers = null;
      piege = illusionDePiege(lancer);
    }
    if (!piege && sait("minor-illusion")) {
      vers = await voisine();
      piege = illusionDAppat({ ...lancer, vers });
    }
    if (!piege) continue;
    suite = { ...suite, illusions: poserIllusion(suite.illusions, piege.illusion) };
    if (vers) {
      // Il se glisse dans la pièce voisine ; les autres PNJ hostiles de la pièce l'y suivent, pour l'embuscade.
      const ou = vers.name;
      const partent = new Set([h.entityId, ...suite.present.filter((x) => x.entityId !== pcId && /hostil/i.test(x.disposition ?? "") && (x.room ?? piece ?? null) === (piece ?? null)).map((x) => x.entityId)]);
      const at = suite.positions ? Object.fromEntries(Object.entries(suite.positions.at).filter(([id]) => !partent.has(id))) : null;
      suite = { ...suite, present: suite.present.map((x) => (partent.has(x.entityId) ? { ...x, room: ou } : x)), ...(suite.positions && at ? { positions: { ...suite.positions, at } } : {}) };
    }
    if (piege.illusion.concentration) suite = { ...suite, concentrationsPnj: { ...(suite.concentrationsPnj ?? {}), [h.entityId]: { sort: piege.illusion.sortNom } } };
    // V4-198 : un sort borné (« 1/Day ») se décompte jusqu'à son repos long, comme en combat.
    if (piege.sort.usages !== null) {
      const cle = cleDUsage(piege.sort);
      suite = { ...suite, usagesPnj: { ...(suite.usagesPnj ?? {}), [h.entityId]: { retour: retourDesUsages(minutesAbsolues(scene.time), (await vieDesPnj(supabase, scene, campaignId, [h.entityId])).get(h.entityId) ?? null), cles: { ...utilises, [cle]: (utilises[cle] ?? 0) + 1 } } } };
    }
    break;
  }
  return suite;
}

/** V4-198 — les pièces du wiki d'un lieu que la personne qui joue peut connaître (jamais la pièce secrète du MJ). */
async function piecesDuLieu(supabase: TypedClient, lieu: string): Promise<{ name: string; description: string }[]> {
  const blocs = await listBlocksByTypeForEntities(supabase, [lieu], "rooms");
  return blocs.filter((b) => b.visibility_level !== "gm").flatMap((b) => {
    const lu = zRoomsBlockData.safeParse(b.data);
    return lu.success ? lu.data.rooms.map((r) => ({ name: r.name, description: r.description })) : [];
  });
}

/**
 * V4-196 (compléments) — une lecture par lieu : le bloc « Magie du lieu » de
 * la page du lieu (si le MJ en a posé un) passe dans la scène, durées décalées
 * à l'horloge de la partie ; le lieu est noté lu, bloc ou pas.
 */
async function reprendreLaMagieDuLieu(supabase: TypedClient, scene: SceneState): Promise<SceneState> {
  const lieu = scene.locationId!;
  const blocs = await listBlocksByTypeForEntities(supabase, [lieu], "world_magic");
  let suite: SceneState = { ...scene, magieLue: [...(scene.magieLue ?? []).slice(-(MAGIE_LUE_MAX - 1)), lieu] };
  const lu = blocs.length > 0 ? zWorldMagicBlockData.safeParse(blocs[0]!.data) : null;
  if (lu && !lu.success) console.error("Magie du lieu illisible", lieu, lu.error.issues[0]);
  if (!lu?.success) return suite;
  const r = magieDuBlocDansLaScene({ illusions: scene.illusions ?? [], objetsDuMonde: scene.objetsDuMonde ?? {} }, lu.data, minutesAbsolues(scene.time));
  suite = { ...suite, objetsDuMonde: r.objetsDuMonde };
  if (r.illusions.length > 0) suite = { ...suite, illusions: r.illusions };
  if (Object.keys(r.objetsDuMonde).length === 0) delete suite.objetsDuMonde;
  return suite;
}
