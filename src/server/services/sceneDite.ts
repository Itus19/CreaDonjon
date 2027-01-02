import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { villeDeLaScene, type GameTime, type SceneState } from "@/src/core/rules/scene";
import { nouvellesNonDites } from "@/src/core/rules/sceneLife";
import { pieceCourante } from "@/src/core/rules/scenePresence";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import { EN_GRIS, sansCouleur, vueDuLieu, vuesADire, vuesDesCorps, type VueADire } from "@/src/core/plume/premiereVue";
import { sourcesPortees } from "@/src/core/rules/lumieres";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { planDeLaPiece } from "@/src/server/services/scenePlan";
import type { Locale } from "@/src/i18n/request";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { nameInventoryItems, revealFacets } from "@/src/server/services/facetDiscoveries";
import type { GensDeLaPiece, ObjetPorte } from "@/src/server/services/lesPresents";
import { cleDuGeste, type GesteARaconter, type GesteDit } from "@/src/core/plume/gesteDuPersonnage";
import { FACETTE_PREMIERE_NEIGE, premiereNeige, rappelDuGeste, rappelEnEntrant, type Memoire } from "@/src/core/plume/memoire";
import { rangDeGravite } from "@/src/core/reputation/natures";
import { listPcDeeds } from "@/src/server/repos/pcDeeds";
import type { FaitNarrable } from "@/src/core/plume/fait";
import { direLIntime, estIntime } from "@/src/core/plume/intime";
import { direLeTempsLong, seRaconte } from "@/src/core/plume/tempsLong";
import { cleDuTemps, direLaScene, type SceneADire, type SceneAuJournal } from "@/src/core/rules/texteDeScene";
import { weatherForScene } from "@/src/core/weather/sceneWeather";
import { lumiereAvecFlamme } from "@/src/core/plume/sensible";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { ceQuiSeSent } from "@/src/server/services/ceQuiSeSent";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { direLEvenement } from "@/src/core/worldgen/events";
import { cranDeLIntime, cranDeViolence, type RecitSettings } from "@/src/core/campaigns/recit";
import { corpsIci, plaieDite } from "@/src/core/plume/anatomie";
import { nommerLesNouvelles } from "@/src/server/services/turnContext";

type TypedClient = SupabaseClient<Database>;

const enMinutes = (t: GameTime) => (t.day * 24 + t.hour) * 60 + t.minute;

/**
 * V4-226 — La scène dite par le moteur, à partir de ce qu'il vient de décider
 * pour ce tour. Le texte est pur (`texteDeScene.ts`) ; ici, les lectures.
 *
 * Coût (docs/QUOTAS.md) : rien pour un tour sans geste ni nouveauté. En entrant quelque part,
 * le nom du lieu ; en entrant ou quand l'heure a changé, la météo (quatre
 * lectures) et ce qui se sent (une à trois, `ceQuiSeSent.ts`) ; le nom des
 * personnes parties, seulement s'il y en a. Quand le personnage a fait un geste
 * (V4-319), son nom, à la troisième personne seulement ; le réglage du récit vient avec la graine.
 * La première vue (V4-320) : en entrant, les facettes du lieu ; puis, une fois par
 * chose décrite, une relecture et une écriture de ses facettes, et les noms de ce
 * qui est porté.
 * Les rappels (V4-311) : en entrant, les hauts faits et les facettes du personnage ; ces
 * facettes aussi quand la neige se met à tomber.
 */
export async function direLaSceneDuTour(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; playerEntityId: string; eventId: string; text: string; entre: boolean; echange?: { npcId: string }; monde?: { slug: string; locale: Locale } },
  t: {
    graine: number;
    /** Le réglage du récit de la partie, lu avec la graine. */
    recit: RecitSettings;
    scene: SceneState;
    gestesDesPresents: SceneADire["gestes"];
    presents: readonly { id: string; name: string }[];
    presences: number | null;
    reperes: readonly string[];
    /** Le plan de la pièce, quand on vient de le lire en y entrant. */
    plan: { plan: SpacePlan; espace: string } | null;
    /** V4-320 : ce qui se voit de chacun, lu avec les présents. */
    piece: Pick<GensDeLaPiece, "vus" | "objets">;
    phrases: readonly string[];
    /** Qui le personnage regarde exprès ce tour. */
    regardeId: string | null;
    /** V4-321 : ce qu'on surprend à la table voisine. */
    surpris?: VueADire;
    /** V4-319 : ce que le moteur a lu du geste, où que mène le personnage (`ici` : la pièce ou le lieu d'arrivée). */
    gestes: (ici: string | null) => readonly GesteARaconter[];
    /** V4-315 : ce que le monde a fait du tour, et les tournures du temps long lues ces derniers tours. */
    tempsLong?: { faits: readonly FaitNarrable[]; dejaDites: readonly string[] };
    /** La scène dite au tour d'avant. */
    avant: SceneAuJournal | null;
    /** V4-311 : ce que le récit a dit récemment. */
    memoire: Memoire;
  }
): Promise<SceneAuJournal> {
  const { scene, avant } = t;
  // Sur la route, on n'entre nulle part : le voyage a ses propres faits.
  const entre = p.entre && !scene.voyage;
  const ecoulees = avant ? enMinutes(scene.time) - enMinutes(avant.moment) : null;
  const relireLeTemps = entre || avant === null || avant.meteo === null || avant.moment.day !== scene.time.day || avant.moment.hour !== scene.time.hour;

  const news = nouvellesNonDites(scene);
  const cle = (n: { id: string; change: string }) => `${n.id}:${n.change}`;
  const deja = new Set(avant?.nouvelles ?? []);
  const [lieu, contexte, mouvements] = await Promise.all([
    entre ? listEntitiesByIds(supabase, [scene.locationId]).then((r) => r[0]?.name ?? null) : null,
    relireLeTemps ? loadWeatherContext(supabase, { worldId: p.worldId, campaignId: p.campaignId, locationId: scene.locationId, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) }) : null,
    nommerLesNouvelles(supabase, { news: news.filter((n) => !deja.has(cle(n))), playerEntityId: p.playerEntityId, connus: t.presents }),
  ]);
  // V4-50 : la violence se dit crûment ou sobrement, selon le réglage de la partie.
  const tempsLong = await direLeTempsDuTour(supabase, p, { graine: t.graine, recit: t.recit, faits: t.tempsLong?.faits ?? [], dejaDites: t.tempsLong?.dejaDites ?? [] });
  // V4-388 : la demande et sa réponse se racontent ensemble ; le geste ordinaire (« tu la regardes ») ferait double emploi.
  const intime = await direLIntimeDuTour(supabase, p, { graine: t.graine, recit: t.recit, faits: t.tempsLong?.faits ?? [], dejaDites: t.memoire.dejaDites });
  // Le voyage dit lui-même où il mène : « tu marches jusqu'à la ville » ferait double emploi.
  const gestes = intime.some((d) => d.duPersonnage) ? [] : t.gestes(p.entre && !scene.voyage && tempsLong.length === 0 ? (pieceCourante(scene) ?? lieu) : null);
  const { recit } = t;
  const cran = cranDeViolence(recit);
  const crue = cran !== "modest";
  // V4-390 : ce que les combats ont laissé. Un mort se décrit comme un corps, pas comme quelqu'un ; un vivant montre sa plaie.
  const blessures = scene.blessures ?? [];
  const vus = t.piece.vus.flatMap((v) => {
    const b = blessures.find((x) => x.id === v.id);
    return b?.mort ? [] : [b ? { ...v, plaie: plaieDite(b.type, b.zone, cran) } : v];
  });
  const iciEtMaintenant = { locationId: scene.locationId, room: pieceCourante(scene), jour: scene.time.day, enVille: villeDeLaScene(scene) !== null };
  const desCorps = entre && corpsIci(blessures, iciEtMaintenant).length > 0;
  const nom = recit.personne === "il" && gestes.length > 0 ? ((await listEntitiesByIds(supabase, [p.playerEntityId]))[0]?.name ?? null) : null;
  const meteo = contexte ? weatherForScene(contexte, scene.time, pieceCourante(scene)) : null;
  const sensible = contexte && meteo ? await ceQuiSeSent(supabase, p, { scene, contexte, meteo, presences: t.presences, plan: t.plan?.plan ?? null }) : null;
  const cleMeteo = meteo ? cleDuTemps(meteo) : (avant?.meteo ?? null);

  // V4-320 : ce qui se voit pour la première fois, ou qui a changé. Dans le noir, rien ne se voit : ce sera pour la première lumière.
  const choisies = (gris: boolean) => vuesADire({ graine: t.graine, vus, entre, regardeId: t.regardeId, adresseId: p.echange?.npcId ?? npcAddressedBy(p.text, [...t.presents]), gris });
  const regard: Regard = scene.lighting !== "dark" || sensible?.flamme === true ? "clair" : entre || choisies(false).length > 0 ? await regardDansLeNoir(supabase, p, scene, sensible !== null) : "rien";
  const voit = regard !== "rien";
  const gris = regard === "gris";
  const vues = !voit ? [] : await avecLesNoms(supabase, p, t.piece.objets, choisies(gris), gris);
  const ici = scene.life?.locationId === scene.locationId ? scene.life : null;
  const corps = desCorps && voit ? vuesDesCorps({ blessures, ici: iciEtMaintenant, cran, connues: (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [scene.locationId], userId: null })).get(scene.locationId) ?? new Set() }) : [];
  const lieuVu =
    entre && lieu !== null && voit
      ? vueDuLieu({
          id: scene.locationId,
          connues: (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [scene.locationId], userId: null })).get(scene.locationId) ?? new Set(),
          piece: pieceCourante(scene) === null ? null : (t.plan?.espace ?? pieceCourante(scene)),
          sorte: ici ? { type: ici.placeType, richesse: ici.settlement.wealth } : null,
          surface: t.plan ? t.plan.plan.width * t.plan.plan.depth : null,
          saison: sensible?.exposition === "outdoor" ? (sensible.saison ?? null) : null,
        })
      : null;

  // La première chose décrite dit que tout est gris ; les suivantes en profitent.
  const premiere = lieuVu && lieuVu.phrases.length > 0 ? lieuVu : vues.find((v) => v.phrases.length > 0);
  if (gris && premiere) premiere.phrases = [EN_GRIS, ...premiere.phrases];

  // V4-311 : ce qui se rappelle, et les premières fois.
  const ditLeTemps = meteo !== null && (entre || cleMeteo !== avant?.meteo);
  const neige = ditLeTemps && NEIGE.has(cleMeteo ?? "");
  const [actes, siennes] = await Promise.all([
    entre ? listPcDeeds(supabase, { campaignId: p.campaignId, subjectEntityId: p.playerEntityId }) : [],
    entre || neige ? listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [p.playerEntityId], userId: null }).then((r) => r.get(p.playerEntityId) ?? new Set<string>()) : new Set<string>(),
  ]);
  const passage = entre ? { lieu: scene.locationId, piece: pieceCourante(scene), monde: t.presences } : null;
  const souvenir = passage
    ? rappelEnEntrant({ memoire: t.memoire, pcId: p.playerEntityId, ...passage, jour: scene.time.day, heure: scene.time.hour, actes: actes.map((a) => ({ ...a, gravite: rangDeGravite(a.gravity) })), presents: voit ? t.presents : [], connues: siennes })
    : null;
  const clesDesGestes = gestes.flatMap((g) => cleDuGeste(g) ?? []);
  const encore = rappelDuGeste(t.memoire, clesDesGestes[0] ?? null);
  const rappels = [
    ...(encore ? [{ ou: "geste" as const, vue: encore }] : []),
    ...(neige && !siennes.has(FACETTE_PREMIERE_NEIGE) ? [{ ou: "lieu" as const, vue: premiereNeige(p.playerEntityId) }] : []),
    ...(souvenir ? [souvenir] : []),
  ];

  const dite = direLaScene({
    registre: recit.registre_plume,
    richesse: recit.richesse_plume,
    graine: t.graine,
    tour: p.eventId,
    moment: scene.time,
    lumiere: lumiereAvecFlamme(scene.lighting, sensible?.flamme === true),
    lieu: lieu ?? "",
    piece: pieceCourante(scene),
    entre: entre && lieu !== null,
    ecoulees,
    meteo: ditLeTemps ? meteo : null,
    reperes: t.reperes,
    presences: t.presences,
    mouvements: mouvements.map((m) => (m.change === "event" ? { ...m, nom: direLEvenement(m.nom, crue) } : m)),
    gestes: t.gestesDesPresents,
    phrases: t.phrases,
    sensible,
    // Sans son nom, un récit à la troisième personne n'aurait pas de sujet.
    ...(recit.personne !== "il" || nom !== null ? { geste: { gestes, personne: recit.personne, nom: nom ?? "" } } : {}),
    tempsLong: [...tempsLong, ...intime],
    vues: [...corps, ...vues, ...(t.surpris ? [t.surpris] : [])],
    ...(lieuVu ? { lieuVu } : {}),
    rappels,
    dejaDites: t.memoire.dejaDites,
  });
  // Ce qui a été décrit ne se redira pas : seulement ce qui est bien dans le texte.
  await Promise.all((dite?.decrits ?? []).filter((d) => d.facettes.length > 0).map((d) => revealFacets(supabase, { campaignId: p.campaignId, entityId: d.id, facets: [...d.facettes], userId: null, sourceEventId: p.eventId })));
  const causes = recit.causes_plume ? [...new Set((dite?.causes ?? []).map((c) => c.cause))] : [];
  return { texte: dite?.texte ?? null, tournures: dite?.tournures ?? [], moment: scene.time, meteo: cleMeteo, nouvelles: news.map(cle), ...(passage ? { passage } : {}), ...(clesDesGestes.length > 0 ? { gestes: clesDesGestes } : {}), ...(causes.length > 0 ? { causes } : {}) };
}

/** Les clés du temps (`cleDuTemps`) où l'on voit la neige tomber. */
const NEIGE: ReadonlySet<string> = new Set(["precipitation-snow", "percu-snow_light"]);

/**
 * V4-315 — Ce qui a pris des heures ou des jours, en phrases. Coût : rien sans fait à raconter ; sinon le nom du personnage à la troisième personne.
 */
export async function direLeTempsDuTour(
  supabase: TypedClient,
  p: { campaignId: string; playerEntityId: string; eventId: string },
  t: { graine: number; recit: RecitSettings; faits: readonly FaitNarrable[]; dejaDites: readonly string[] }
): Promise<GesteDit[]> {
  if (!t.faits.some(seRaconte)) return [];
  const { personne, registre_plume: registre, richesse_plume: richesse } = t.recit;
  const nom = personne === "il" ? (await listEntitiesByIds(supabase, [p.playerEntityId]))[0]?.name : "";
  // Sans son nom, un récit à la troisième personne n'aurait pas de sujet.
  return nom === undefined ? [] : direLeTempsLong({ graine: t.graine, tour: p.eventId, personne, registre, richesse, nom, faits: t.faits, dejaDites: t.dejaDites });
}

/** V4-388 — L'intime du tour, au ton réglé. Coût : rien sans fait intime ; sinon le nom du personnage à la troisième personne. */
async function direLIntimeDuTour(
  supabase: TypedClient,
  p: { playerEntityId: string; eventId: string },
  t: { graine: number; recit: RecitSettings; faits: readonly FaitNarrable[]; dejaDites: readonly string[] }
): Promise<(GesteDit & { duPersonnage: boolean })[]> {
  const faits = t.faits.filter(estIntime);
  if (faits.length === 0) return [];
  const { personne, registre_plume: registre } = t.recit;
  const nom = personne === "il" ? (await listEntitiesByIds(supabase, [p.playerEntityId]))[0]?.name : "";
  if (nom === undefined) return [];
  const duPersonnage = faits.some((f) => f.sorte === "intime" && f.moyen?.cle !== "matin" && !f.circonstances?.includes("propose"));
  return direLIntime({ graine: t.graine, tour: p.eventId, personne, nom, faits, registre, cran: cranDeLIntime(t.recit), explicite: t.recit.intime_explicite, dejaDites: t.dejaDites }).map((d) => ({ ...d, duPersonnage }));
}

type Regard = "clair" | "gris" | "rien";
/**
 * Dans le noir, sans flamme lue : un âtre dans la pièce ou une lumière portée éclairent ; sinon la vision dans le noir
 * du personnage montre tout en gris. Sa fiche ne se lit que là, et seulement s'il y a quelque chose à décrire.
 */
async function regardDansLeNoir(supabase: TypedClient, p: { campaignId: string; playerEntityId: string; monde?: { locale: Locale } }, scene: SceneState, flammeLue: boolean): Promise<Regard> {
  const [plan, fiche] = await Promise.all([
    flammeLue || scene.voyage ? null : planDeLaPiece(supabase, scene),
    resolveCharacterActionContext(supabase, p.playerEntityId, p.campaignId, p.monde?.locale ?? "fr"),
  ]);
  if (plan?.plan.furniture.some((f) => f.light !== undefined && !f.broken)) return "clair";
  if (!fiche) return "rien";
  if (sourcesPortees({ x: 0, y: 0 }, fiche.sheet.light, fiche.activeEffects).length > 0) return "clair";
  return (fiche.sheet.senses.darkvision?.value ?? 0) > 0 ? "gris" : "rien";
}

/** Ce qui est porté, sous son nom dans la langue de la partie ; sans nom, la phrase se tait. */
async function avecLesNoms(
  supabase: TypedClient,
  p: { worldId: string; monde?: { slug: string; locale: Locale } },
  objets: ReadonlyMap<string, ObjetPorte>,
  vues: readonly VueADire[],
  gris: boolean
): Promise<VueADire[]> {
  const items = vues.flatMap((v) => v.phrases.flatMap((x) => (x.objets ?? []).flatMap((id) => objets.get(id) ?? [])));
  const noms = new Map(items.length > 0 && p.monde ? (await nameInventoryItems(supabase, { world: { id: p.worldId, slug: p.monde.slug }, locale: p.monde.locale, items })).map((i) => [i.id, i.name]) : []);
  return vues.map((v) => ({
    ...v,
    phrases: v.phrases.flatMap((x) => {
      if (!x.objets) return [x];
      const dits = x.objets.flatMap((id) => noms.get(id) ?? []).map((n) => (gris ? sansCouleur(n) : n)).map((n) => n.charAt(0).toLocaleLowerCase("fr") + n.slice(1));
      return dits.length > 0 ? [{ ...x, cases: { ...x.cases, porte: dits.join(" et ") } }] : [];
    }),
  }));
}
