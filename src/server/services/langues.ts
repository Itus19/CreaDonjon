import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { gageDuJour } from "@/src/core/economie/services";
import { servicesDeLaScene } from "@/src/core/economie/servicesDeLaScene";
import { canCastSpell } from "@/src/core/rules/castableSpells";
import { comprisIci, groupeDeLaLangue, joursDeLaLangue, langueDUnInterprete, langueEntreSoi, languesAChoisir, languesConnues, languesDeDepart, languesDIciAApprendre, languesTenues, langueNommee, niveauxDesLangues, paroleDesLangues, traducteurDe, villeDite } from "@/src/core/rules/langues";
import { estUneLangueAjoutee } from "@/src/core/rules/languesDesRegles";
import { npcNomme } from "@/src/core/ai/npcAddressed";
import { figurantDeSecours } from "@/src/core/generators/figurantDeSecours";
import { enRoute } from "@/src/core/rules/compagnie";
import { engagementDInterprete, ENGAGES_MAX, SEUIL_D_HOSTILITE } from "@/src/core/rules/gages";
import type { GroupeQuiTraduit, LanguesDuPersonnage } from "@/src/core/rules/languesEtat";
import { languesDuPresent } from "@/src/core/rules/languesDUnePersonne";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { METIERS_DE_CHARGE, METIERS_DE_LA_FOI, METIERS_DE_LA_ROUTE } from "@/src/core/worldgen/metiersQuiParlent";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { enterScene, removeSketch, type SceneState } from "@/src/core/rules/scene";
import { ancrerPersonneCalculee, archetypeCalcule, gensDevantLui, graineCalculee, langueDuLieu, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { rangDeCran } from "@/src/core/worldgen/coutumes";
import { coutumesVivantes } from "@/src/core/worldgen/coutumesEnVille";
import { jugementDeLaPratique } from "@/src/core/worldgen/jugementDesCoutumes";
import { comprend, languePublique, parlersDIci, type Parler } from "@/src/core/worldgen/parlers";
import { phraseDeLaCoutume } from "@/src/i18n/coutumesFr";
import { LANGUES_FR, lignesDesLangues, type LigneDeLangue } from "@/src/i18n/languesFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { languesDeLaCampagne } from "@/src/server/services/languesDuRuleset";
import type { QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { vecuDeLaScene } from "@/src/server/services/viesDesPnj";
import { giveNpcGear, giveNpcSheet } from "@/src/server/services/npcSheet";
import { noterLesLangues } from "@/src/server/services/pagesDesLangues";
import { promoteToEntity } from "@/src/server/services/promotion";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { readGameSeed } from "@/src/server/services/tableSettings";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Fiche = Pick<CharacterActionContext, "sheet" | "spellcastingData" | "languages" | "speciesKey"> & Partial<Pick<CharacterActionContext, "competences">>;
const VILLES_NOTEES = 80;
type Suite = { scene: SceneState; faits: string[]; repondu: boolean };

/**
 * V4-375 (`specs/societes.md` §1.10) — les langues en jeu, côté serveur. Les
 * règles vivent dans `rules/langues.ts`, l'état dans la scène : « Annuler ce
 * tour » le remet. Rien n'arrive dans un monde où tout le monde se comprend.
 *
 * Coût (docs/QUOTAS.md) : aucune lecture, sauf pour qui parle une langue que son
 * jeu de règles ajoute (la liste, gardée cinq minutes, `languesDuRuleset.ts`), à la première venue dans une
 * ville (`pagesDesLangues.ts`) ; en engageant un interprète, trois
 * (les présents, leurs fiches, leur attitude), et les écritures de sa page s'il
 * faut le tirer ; une lecture par personne qui le suit, une seule fois.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });

/** Ses langues, avec ce que sa fiche en dit aujourd'hui. */
async function selonLaFiche(supabase: TypedClient, campaignId: string, l: LanguesDuPersonnage, fiche: Fiche): Promise<LanguesDuPersonnage> {
  const lance = (sort: string) => canCastSpell(fiche.spellcastingData?.known, fiche.sheet.grantedSpells, sort);
  const sort = lance("tongues") ? ("speaks" as const) : lance("comprehend-languages") ? ("understands" as const) : undefined;
  const { sort: _avant, ajoutees: _avant2, heures: _avant3, ...reste } = l;
  void [_avant, _avant2, _avant3];
  const regles = (fiche.languages ?? []).filter((x) => x !== "common").slice(0, 20);
  const ajoutees = regles.some(estUneLangueAjoutee) ? (await languesDeLaCampagne(supabase, campaignId)).filter((x) => estUneLangueAjoutee(x.key) && regles.includes(x.key)).map(({ key, name }) => ({ key, name })) : [];
  return { ...reste, regles, ...(ajoutees.length > 0 ? { ajoutees } : {}), ...(sort ? { sort } : {}), ...(fiche.competences ? { heures: fiche.competences.langues ?? {} } : {}) };
}

export async function vivreSesLangues(supabase: TypedClient, p: QuiJoue & { scene: SceneState; fiche: Fiche; texte: string }): Promise<Suite> {
  const { pcEntityId: pc } = p;
  let { scene } = p;
  const cityId = villeDeLaScene(scene);
  const ville = scene.life?.settlement;
  const page = ville?.history_present?.languages;
  if (!cityId || !ville || !page || scene.activeCombatId) return { scene, faits: [], repondu: false };
  // Le réglage a changé en cours de partie : ses langues repartent de celui-ci.
  const connu = languesTenues(scene.langues?.[pc], page);
  const depart = connu ?? languesDeDepart(ville, p.fiche.speciesKey ?? null);
  if (!depart) return { scene, faits: [], repondu: false };
  const avec = (l: LanguesDuPersonnage): SceneState => ({ ...scene, langues: { ...(scene.langues ?? {}), [pc]: l } });
  let l = await langueDeLaSuite(supabase, scene, pc, await selonLaFiche(supabase, p.campaignId, depart, p.fiche));
  const faits: string[] = [];
  if (!connu) faits.push(note(LANGUES_FR.depart(page.rules ? (languesConnues(avec(l), pc) ?? []) : [l.origine, ...(l.commerce && l.commerce.key !== l.origine.key ? [l.commerce] : [])])));

  // À l'arrivée, on dit une fois ce qu'on parle ici, et ce que la ville pense d'une langue d'ailleurs.
  if (!l.dites.includes(cityId)) {
    const compris = comprisIci(avec(l), pc);
    if (compris !== null && compris !== "fluent") {
      const cran = coutumesVivantes(ville) ? jugementDeLaPratique("foreign_tongue", ville) : null;
      faits.push(note(LANGUES_FR.ici(languePublique(page), compris)), ...(cran && rangDeCran(cran) >= rangDeCran("frowned") ? [note(LANGUES_FR.usage(phraseDeLaCoutume({ pratique: "foreign_tongue", cran })))] : []));
    }
    const entreSoi = compris === "fluent" ? langueEntreSoi(avec(l), pc) : null;
    if (entreSoi?.interdite) faits.push(note((entreSoi.parlee ? LANGUES_FR.interditeParlee : LANGUES_FR.interdite)(entreSoi.langue, page.court!)));
    else if (entreSoi) faits.push(note(entreSoi.parlee ? LANGUES_FR.entreSoiParlee(entreSoi.langue) : LANGUES_FR.entreSoi(entreSoi.langue)));
    else if (page.policy === "official" && page.court && page.court.key !== page.people.key) faits.push(note(LANGUES_FR.officielle(page.court)));
    else if (page.policy === "recognized") faits.push(note(LANGUES_FR.reconnues));
    l = villeDite(l, cityId);
  }
  // V4-382 : ce qu'il entend ici a sa page au wiki. Une page manquée se rattrape au tour suivant : elle n'arrête pas la partie.
  if (!l.notees?.includes(cityId)) {
    try {
      await noterLesLangues(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, cityId, langues: parlersDIci(page), day: scene.time.day });
      l = { ...l, notees: [...(l.notees ?? []), cityId].slice(-VILLES_NOTEES) };
    } catch (erreur) {
      console.error("Pages des langues non écrites", cityId, erreur);
    }
  }

  const parole = paroleDesLangues(p.texte);
  if (parole) {
    const r: Reponse = parole.quoi === "interprete" ? await engagerUnInterprete(supabase, p, { l, cityId, texte: p.texte }) : parole.quoi === "remercie" ? remercier(scene, pc, l) : reconnaitre(l, avec(l), pc, parole.nom);
    l = r.l;
    if (r.scene) scene = r.scene;
    faits.push(note(r.texte));
  }
  return { scene: JSON.stringify(l) === JSON.stringify(connu) ? scene : avec(l), faits, repondu: parole !== null };
}

type Reponse = { l: LanguesDuPersonnage; texte: string; scene?: SceneState };

/** Les langues de qui le suit, fixées à la première ville où on les entend. Une lecture de fiches, une fois par personne. */
async function langueDeLaSuite(supabase: TypedClient, scene: SceneState, pc: string, l: LanguesDuPersonnage): Promise<LanguesDuPersonnage> {
  const suivent = [...enRoute(scene.compagnies?.[pc]).map((m) => m.entityId), ...(scene.gages?.[pc] ?? []).filter((e) => e.tache === "traduire").map((e) => e.entityId)].filter((id) => !l.suite?.[id]);
  if (suivent.length === 0) return l;
  const lignes = await lignesDesFiches(supabase, suivent);
  return { ...l, suite: { ...l.suite, ...Object.fromEntries(suivent.map((id) => [id, { langues: cellesQuElleParle(scene, id, lignes.get(id)) }])) } };
}

async function lignesDesFiches(supabase: TypedClient, ids: readonly string[]): Promise<Map<string, string | undefined>> {
  const blocs = ids.length > 0 ? await listBlocksByTypesForEntities(supabase, [...ids], ["statblock"]) : [];
  return new Map(blocs.map((b) => [b.entity_id, zStatblockBlockData.safeParse(b.data).data?.languages]));
}

const cellesQuElleParle = (scene: SceneState, id: string, ligne?: string): Parler[] => languesDuPresent(scene, { id, langues: ligne }).flatMap((l) => (l.force === "fluent" ? [l.parler] : []));

interface Candidate {
  id: string;
  nom: string;
  langues: Parler[];
  groupe: GroupeQuiTraduit | null;
}

/** Les personnes devant lui, hors celles qui tiennent le lieu ou le suivent déjà. Trois lectures, au moment d'engager. */
async function gensAEngager(supabase: TypedClient, p: QuiJoue & { scene: SceneState }): Promise<{ candidates: Candidate[]; hostiles: ReadonlySet<string> }> {
  const { scene, pcEntityId: pc } = p;
  const lieu = new Map(gensDevantLui(scene).map((o) => [o.entityId ?? `calc-${o.seed}`, o]));
  const pris = new Set([pc, ...(scene.gages?.[pc] ?? []).map((e) => e.entityId), ...enRoute(scene.compagnies?.[pc]).map((m) => m.entityId)]);
  const libre = (id: string) => !pris.has(id) && !["head", "staff"].includes(lieu.get(id)?.role ?? "");
  const reels = presentsIci(scene).map((x) => x.entityId).filter(libre);
  const [pages, lignes, attitudes] = await Promise.all([
    reels.length > 0 ? listEntitiesByIds(supabase, reels) : [],
    lignesDesFiches(supabase, reels),
    reels.length > 0 ? listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: reels, targetEntityId: pc }) : [],
  ]);
  const gens = [...pages.filter((e) => e.entity_kind === "character").map((e) => ({ id: e.id, nom: e.name })), ...esquissesIci(scene).filter((s) => libre(s.id)).map((s) => ({ id: s.id, nom: s.name }))];
  return {
    candidates: gens.map((g) => ({ ...g, langues: cellesQuElleParle(scene, g.id, lignes.get(g.id)), groupe: groupeDuMetier(lieu.get(g.id)?.archetype ?? null) })),
    hostiles: new Set(attitudes.flatMap((a) => (((axesDepuisJson(a.axes) ?? {}).friendship_hostility ?? 0) <= SEUIL_D_HOSTILITE ? [a.source_entity_id] : []))),
  };
}

const groupeDuMetier = (metier: string | null): GroupeQuiTraduit | null =>
  metier === null ? null : METIERS_DE_LA_FOI.has(metier) ? "faith" : METIERS_DE_CHARGE.has(metier) ? "power" : METIERS_DE_LA_ROUTE.has(metier) ? "merchants" : null;

/**
 * V4-379 — une personne d'ici qui parle les deux langues : quelqu'un qu'il a
 * devant lui, sinon une personne que le moteur tire, avec sa page. Rien n'est
 * payé d'avance : ses gages tombent chaque soir (`gages.ts`), et elle le suit.
 */
async function engagerUnInterprete(supabase: TypedClient, p: QuiJoue & { scene: SceneState }, x: { l: LanguesDuPersonnage; cityId: string; texte: string }): Promise<Reponse> {
  const { l } = x;
  const pc = p.pcEntityId;
  const avec = { ...p, scene: { ...p.scene, langues: { ...(p.scene.langues ?? {}), [pc]: l } } };
  const { scene } = avec;
  const page = scene.life!.settlement.history_present!.languages!;
  if (comprisIci(scene, pc) === "fluent") return { l, texte: LANGUES_FR.interpreteInutile };
  const deja = traducteurDe(scene, pc, [languePublique(page).key]);
  if (deja?.sorte === "interprete") return { l, texte: LANGUES_FR.interpreteDeja(deja.nom!) };
  const gages = scene.gages?.[pc] ?? [];
  if (gages.length >= ENGAGES_MAX) return { l, texte: LANGUES_FR.troupeComplete };
  const connues = new Set((languesConnues(scene, pc) ?? []).map((k) => k.key));
  const { candidates, hostiles } = await gensAEngager(supabase, avec);
  const lesDeux = (c: Candidate) => c.langues.some((k) => k.key === languePublique(page).key) && c.langues.some((k) => connues.has(k.key));
  const nommee = candidates.find((c) => c.id === npcNomme(x.texte.replace(/interpr[eè]te/gi, " "), candidates.map((k) => ({ id: k.id, name: k.nom }))));
  if (nommee && !lesDeux(nommee)) return { l, texte: LANGUES_FR.neParlePasLesDeux(nommee.nom) };
  if (nommee && hostiles.has(nommee.id)) return { l, texte: LANGUES_FR.refuseDeTraduire(nommee.nom) };
  const trouvee = nommee ?? candidates.find((c) => lesDeux(c) && !hostiles.has(c.id)) ?? null;
  const commune = langueDUnInterprete(scene, pc);
  if (!trouvee && !commune) return { l, texte: LANGUES_FR.interpreteAbsent };
  const qui = trouvee ?? { id: null, nom: "", langues: [languePublique(page), commune!], groupe: groupeDeLaLangue(page, commune!.key) };
  const venue = await faireVenir(supabase, avec, qui);
  if (!venue) return { l, texte: LANGUES_FR.interpreteAbsent };
  const engagement = engagementDInterprete({ entityId: venue.id, nom: venue.nom, jour: scene.time.day, ville: servicesDeLaScene(scene) });
  return {
    l: { ...l, suite: { ...l.suite, [venue.id]: { langues: qui.langues.slice(0, 12), ...(qui.groupe ? { groupe: qui.groupe } : {}) } } },
    scene: { ...venue.scene, gages: { ...(venue.scene.gages ?? {}), [pc]: [...gages, engagement] } },
    texte: LANGUES_FR.interprete(venue.nom, engagement.parJourCp),
  };
}

/** Une personne du wiki est déjà là ; une silhouette ou une personne tirée reçoit sa page, sa fiche et son nom. */
async function faireVenir(supabase: TypedClient, p: QuiJoue & { scene: SceneState }, qui: Omit<Candidate, "id"> & { id: string | null }): Promise<{ id: string; nom: string; scene: SceneState } | null> {
  const { scene } = p;
  const esquisse = scene.sketches.find((s) => s.id === qui.id);
  if (qui.id !== null && !esquisse) return { id: qui.id, nom: qui.nom, scene };
  const calculee = esquisse ? graineCalculee(esquisse.id) : null;
  const seed = calculee ?? deriveSeed(await readGameSeed(supabase, p.campaignId), "interprete", esquisse?.id ?? `${villeDeLaScene(scene)}:${scene.time.day}`);
  const tire = figurantDeSecours(seed, langueDuLieu(scene));
  const nom = esquisse?.trueName ?? tire.name;
  const archetype = (calculee === null ? esquisse?.archetype : archetypeCalcule(scene, calculee)) ?? "voyageur";
  const page = await promoteToEntity(supabase, { worldId: p.worldId, createdBy: p.callerId, name: nom, entityKind: "character", visibilityLevel: "public", visibilityScopeId: null, blocks: [{ label: "Description", text: `Interprète, ${esquisse?.trait ?? tire.trait}` }] });
  if (!page.ok) {
    console.error("Page de l'interprète non créée", page.reason);
    return null;
  }
  const commun = { entityId: page.entity.id, archetype, seed, callerId: p.callerId };
  const fiche = await giveNpcSheet(supabase, { worldId: p.worldId, ...commun, ...(calculee !== null ? vecuDeLaScene(scene, calculee) : {}) });
  if (!fiche.ok) console.warn(`Pas de fiche allégée pour un interprète (${fiche.reason})`);
  const affaires = await giveNpcGear(supabase, { worldId: p.worldId, ...commun, ville: scene.life?.settlement });
  if (!affaires.ok) console.warn("Pas d'équipement pour un interprète");
  const entree = enterScene(esquisse ? removeSketch(scene, esquisse.id) : scene, { entityId: page.entity.id, zone: "near", ...(esquisse?.room !== undefined ? { room: esquisse.room } : {}) });
  return { id: page.entity.id, nom, scene: calculee === null ? entree : ancrerPersonneCalculee(entree, { sketchId: esquisse!.id, entityId: page.entity.id }) };
}

/** Il se passe de son interprète ; un forfait en cours s'arrête aussi. */
function remercier(scene: SceneState, pc: string, l: LanguesDuPersonnage): Reponse {
  const gages = scene.gages?.[pc] ?? [];
  const partent = gages.filter((e) => e.tache === "traduire");
  if (partent.length === 0 && !l.interprete) return { l, texte: LANGUES_FR.pasDInterprete };
  const { interprete: _fini, suite, ...reste } = l;
  void _fini;
  const garde = Object.fromEntries(Object.entries(suite ?? {}).filter(([id]) => !partent.some((e) => e.entityId === id)));
  return { l: { ...reste, ...(suite ? { suite: garde } : {}) }, scene: { ...scene, gages: { ...(scene.gages ?? {}), [pc]: gages.filter((e) => e.tache !== "traduire") } }, texte: LANGUES_FR.remercie(partent.map((e) => e.nom)) };
}

/** Il dit parler une langue d'ici de longue date : une par langue de règles libre de sa fiche. */
function reconnaitre(l: LanguesDuPersonnage, scene: SceneState, pc: string, nom: string): Reponse {
  const page = scene.life!.settlement.history_present!.languages!;
  const langue = langueNommee(parlersDIci(page), nom);
  if (!langue) return { l, texte: LANGUES_FR.inconnue };
  if (comprend(langue, languesConnues(scene, pc) ?? []) === "fluent") return { l, texte: LANGUES_FR.dejaParlee(langue) };
  if (languesAChoisir(l, page) === 0) return { l, texte: LANGUES_FR.plusDeLangue };
  return { l: { ...l, choisies: [...l.choisies, langue] }, texte: LANGUES_FR.connait(langue) };
}

/** La carte « Tes langues » ; vide là où tout le monde se comprend. Coût : la scène, un nom de page ; lue à l'ouverture du volet. */
export async function lireTesLangues(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeLangue[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  const pc = qui.entityId;
  const cityId = scene && villeDeLaScene(scene);
  const page = scene?.life?.settlement.history_present?.languages;
  const compris = comprisIci(scene, pc);
  const l = scene && page ? languesTenues(scene.langues?.[pc], page) : null;
  if (!scene || !cityId || !page || !compris || !l) return [];
  const par = traducteurDe(scene, pc, [languePublique(page).key]);
  const paye = (scene.gages?.[pc] ?? []).find((e) => e.tache === "traduire");
  const offert = compris !== "fluent" && langueDUnInterprete(scene, pc) !== null;
  return lignesDesLangues({
    connues: languesConnues(scene, pc) ?? [],
    aChoisir: languesAChoisir(l, page),
    niveaux: niveauxDesLangues(scene, pc) ?? undefined,
    ici: {
      nom: (await listEntitiesByIds(supabase, [cityId]))[0]?.name ?? "Ici",
      langue: languePublique(page),
      compris,
      entreSoi: langueEntreSoi(scene, pc),
      inconnues: languesDIciAApprendre(scene, pc).map((langue) => ({ langue, jours: joursDeLaLangue(scene, pc, langue) })),
      interprete: par?.sorte === "compagnon" ? { ami: par.nom! } : paye ? { nom: paye.nom, cp: paye.parJourCp, traduit: par?.sorte === "interprete" } : par ? { jours: l.interprete!.jusqua - scene.time.day } : offert ? { cp: gageDuJour(servicesDeLaScene(scene), true) } : null,
      libre: scene.etudes?.[pc]?.lecon === undefined,
    },
  });
}
