import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { pieceCourante, type SceneState } from "@/src/core/rules/scene";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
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
import { familiariteDuLieu, phraseDeTeleportation, resoudreTeleportation } from "@/src/core/rules/voyageLointain";
import { modificateurJetPnj, NPC_CHECK_ACTIONS, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { lieuxNommes } from "@/src/core/worldgen/reveal";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { pageDeLaVille } from "@/src/server/services/voyage";
import { serverRng } from "@/src/server/services/rng";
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
        apparence: apparenceDeLaPhrase(p.text, p.spell.label),
        sens,
        tailleM: e.size_m,
        dd: e.dc,
        locationId: scene.locationId,
        piece,
        jusquA: maintenant + minutes,
        concentration: p.spell.concentration,
        transparenteUneFoisPercee: e.see_through === true,
        percee: [],
        examinee: [],
      };
      monde.illusions = poserIllusion(illusionsQuiTiennent(monde.illusions ?? scene.illusions, maintenant), illusion);
      facts.push(`${p.spell.label} : ${sens === "sound" ? "on entend" : "apparaît"} ${illusion.apparence} (DD ${e.dc} pour la percer, ${minutes} minute${minutes > 1 ? "s" : ""}).`);
    }

    if (e.action === "travel_far") {
      const r = await voyageLointainSolo(supabase, { scene, worldId: p.worldId, callerId: p.callerId, casterId: p.casterId, text: p.text, spell: p.spell.label, travel: e });
      facts.push(...r.facts);
      if (r.lieu) monde.lieu = r.lieu;
      if (r.sanctuaires) monde.sanctuaires = r.sanctuaires;
      if (r.degats > 0) effects.push({ action: "deal_damage", who: p.casterId, amount: r.degats, damage_type: "force" } as ResolvedEffect);
      minutesDeMarche += r.minutesDeMarche;
    }
  }
  return { facts, effects, monde, minutesDeMarche };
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
): Promise<{ facts: string[]; lieu: string | null; degats: number; minutesDeMarche: number; sanctuaires?: MondeDuLancer["sanctuaires"] }> {
  const rien = { lieu: null, degats: 0, minutesDeMarche: 0 };
  if (p.travel.to === "plane") {
    return { facts: [`${p.spell} : ce monde ne décrit encore aucun autre plan d'existence ; le moteur ne déplace pas la scène, le récit raconte le passage sans rien inventer de l'arrivée.`], ...rien };
  }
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

  const carte = await lireLaCarte(supabase, p.worldId);
  if (!carte) return { facts: [`${p.spell} : ce monde n'a pas de carte ; le moteur ne sait vers où partir.`], ...rien };
  const sites = carte.map.world.sites;
  const ici = p.scene.life && p.scene.life.locationId === p.scene.locationId ? p.scene.life.settlement.siteId : null;
  const nommes = lieuxNommes(p.text, sites.map((s) => ({ siteId: s.id, name: s.name }))).sort((a, b) => b.name.length - a.name.length);
  const cible = nommes[0] ?? null;
  if (!cible) return { facts: [`${p.spell} : la phrase ne nomme aucun lieu de la carte ; le sort ne part nulle part.`], ...rien };
  const familiarite = familiariteDuLieu({ existe: true, visible: cible.siteId === ici, visites: p.scene.visitesDesVilles?.[cible.siteId] ? 1 : 0 });
  const r = resoudreTeleportation(p.travel.familiarity ? familiarite : "permanent_circle", serverRng);
  // Les voisins de la destination, par la carte : la zone comparable, et le point le plus proche d'une déviation.
  const voisins = carte.map.world.links
    .filter((l) => l.a === cible.siteId || l.b === cible.siteId)
    .map((l) => ({ siteId: l.a === cible.siteId ? l.b : l.a, km: l.distanceKm }));
  const biome = sites.find((s) => s.id === cible.siteId)?.settlement.biome;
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
  const noms = new Map(sites.map((s) => [s.id, s.name]));
  const facts = phraseDeTeleportation(r, { sort: p.spell, destination: cible.name, arrivee: noms.get(arrivee) ?? arrivee, voyageurs: 1 });
  if (p.travel.familiarity) facts.unshift(`${p.spell} vers ${cible.name} : familiarité « ${FAMILIARITE_FR[familiarite]} ».`);
  if (minutesDeMarche > 0) facts.push(`Il faut ${Math.round(minutesDeMarche / 6) / 10} h de marche pour rejoindre ${cible.name}.`);
  const lieu = await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.callerId, carte, siteId: arrivee });
  if (!lieu) facts.push(`La page de ${noms.get(arrivee) ?? arrivee} ne peut pas naître : la scène reste où elle est.`);
  return { facts, lieu, degats: r.degats, minutesDeMarche };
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
  }
): Promise<{ scene: SceneState; faits: string[]; lieu: string | null }> {
  let scene = p.scene;
  const faits: string[] = [];
  const lance = p.record.detail.world as MondeDuLancer | undefined;
  if (lance?.objetsDuMonde) scene = { ...scene, objetsDuMonde: lance.objetsDuMonde };
  if (lance?.illusions) scene = { ...scene, illusions: lance.illusions };
  if (lance?.sanctuaires) scene = { ...scene, sanctuaires: lance.sanctuaires };
  // Un voyage lointain abandonne la route en cours.
  if (lance?.lieu && scene.voyage) {
    const sans = { ...scene };
    delete sans.voyage;
    scene = sans;
  }

  const toutes = scene.illusions ?? [];
  if (toutes.length === 0) return { scene, faits, lieu: lance?.lieu ?? null };
  const maintenant = minutesAbsolues(scene.time);
  let tiennent = illusionsQuiTiennent(toutes, maintenant);
  // Une illusion tenue par concentration tombe quand son lanceur ne se concentre plus sur ce sort.
  for (const lanceur of new Set(tiennent.filter((i) => i.concentration).map((i) => i.lanceurId))) {
    const etat = await getEntityRuntimeState(supabase, lanceur, p.campaignId);
    tiennent = illusionsSansConcentration(tiennent, lanceur, etat.concentration?.spell_key ?? null);
  }
  const ici = tiennent.filter((i) => i.locationId === scene.locationId && (i.piece ?? null) === (pieceCourante(scene) ?? null));

  // Le geste du personnage sur une illusion qu'il ne sait pas en être une (pas au tour même de son lancer).
  const geste = lance?.illusions ? null : gesteSurIllusion(p.text);
  const visee = geste ? illusionVisee(ici, p.text) : null;
  if (visee && geste && trompe(visee, p.pcId)) {
    const r = geste === "toucher" ? toucherIllusion(visee, p.pcId) : examinerIllusion(visee, p.pcId, p.jetDInvestigation());
    tiennent = tiennent.map((i) => (i.id === visee.id ? r.illusion : i));
    faits.push(r.percee ? phraseDIllusionPourLeJoueur(r.illusion, p.pcId) : `Le personnage examine ${visee.apparence} et n'y trouve rien d'étrange.`);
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
  return { scene: suite, faits, lieu: lance?.lieu ?? null };
}
