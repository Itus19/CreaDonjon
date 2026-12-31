import "server-only";
import { pageDesLangues } from "@/src/core/rules/langues";
import { connaitLaSecrete } from "@/src/core/rules/languesSecretes";
import type { SupabaseClient } from "@supabase/supabase-js";
import { quelquUnIci } from "@/src/core/economie/comptoir";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { sansLAffaire } from "@/src/core/reputation/justice";
import { laVilleDit } from "@/src/core/reputation/rue";
import {
  avecLeMilieu, banNomme, chercheUnMilieu, ddDuMilieu, degreIci, delitDuBan, entrer, epreuveDe, estMarque, estUneAffaire, genreDuBan, gesteDuMilieu, JOURS_DE_LA_GARDE_PAYEE, milieuDe, milieuxDeLaVille, milieuxVides, murir, perdreUnCran,
  prixDeLaTrahison, reussirLEpreuve, RISQUE_DE_CACHER, risqueDeLaVisite, seTrouve, trahir, yMene, type Milieu, type Milieux,
} from "@/src/core/rules/milieux";
import { SEUIL_D_AMITIE } from "@/src/core/rules/releve";
import type { SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, gensDevantLui, regimeDeLaVie, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { infoboxValueText, zInfoboxBlockData, type InfoboxEntry } from "@/src/core/schemas/blocks/infobox";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { foiDeLaPersonne } from "@/src/core/worldgen/courants";
import type { DegreDeLOmbre, Envers } from "@/src/core/worldgen/envers";
import { aUnLieu, enversDeLaPage, seCacheIci } from "@/src/core/worldgen/enversEnVille";
import { foiEcrite, infoboxDuLieuCache, lieuxDeCulteCaches, lireLaFoi } from "@/src/core/worldgen/lieuxDeCulte";
import { infoboxDuLieuDuVice, LIEU_DU_COMMERCE, lieuxDuVice, saitOuCEst } from "@/src/core/worldgen/lieuxDuVice";
import { gardeAchetable, loiDeLaVille, type LoiDeLaVille } from "@/src/core/worldgen/loi";
import { delaiConnu } from "@/src/core/worldgen/nouvelles";
import type { PresentOccupant } from "@/src/core/worldgen/occupants";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { COMMERCES_DE_L_OMBRE } from "@/src/core/worldgen/vice";
import { DEJA_CHERCHE, ligneDeLaMarque, ligneDuMilieu, MILIEU_FR, nomDuMilieu, PERSONNE_NE_DIT_RIEN, phraseDuTemps, RECHERCHE_VAINE, traceDeLaTrahison, type LigneDeMilieu } from "@/src/i18n/milieuxFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { discoverEntity } from "@/src/server/services/discoveries";
import { ecrireHautsFaits, type ScenaDuHautFait } from "@/src/server/services/hautsFaits";
import { prisDansLOmbre } from "@/src/server/services/justice";
import { faireNaitreLeLieu } from "@/src/server/services/lieuxDuVice";
import { lireLaBourse, bouger, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { dire } from "@/src/server/services/recueilDesFaits";
import { lireLaReserveDeRumeurs } from "@/src/server/services/reputation";
import { serverRng } from "@/src/server/services/rng";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { lireLaVille } from "@/src/server/services/villeConnue";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-339 (`specs/societes.md` §6.7 et §6.9) — l'envers en jeu : chercher un
 * milieu de l'ombre, y être introduit, faire ses preuves, le fréquenter, le
 * protéger ou le trahir. Le moteur décide, le serveur lance (règle 8) ; le
 * récit ne reçoit que ce que le personnage a découvert.
 *
 * Rien au réglage « simple ». Au réglage vivant, un tour qui ne parle de rien
 * de tel ne lit rien de plus, sauf l'infobox d'un temple où l'on se tient dans
 * une ville qui en pourchasse un ; le reste est dit à chaque fonction.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
/** Une même année pour toutes les rafles d'une partie : dix ans ne se comptent pas au jour près. */
const JOURS_PAR_AN = 365;
const poser = (scene: SceneState, pcEntityId: string, m: Milieux): SceneState => ({ ...scene, milieux: { ...(scene.milieux ?? {}), [pcEntityId]: m } });

interface Ici {
  cityId: string;
  settlement: SettlementBlockData;
  loi: LoiDeLaVille;
  envers: ReadonlyMap<string, Envers>;
  /** Ce qu'on interdit ici, avec le nom de la foi ou du peuple. */
  bans: { ban: string; nom: string | null }[];
}

/** La ville où le personnage est, si la règle de l'envers y vaut ; `null` en combat, en route, ou au réglage « simple ». */
function lOmbreDIci(scene: SceneState | null): Ici | null {
  const cityId = scene && !scene.activeCombatId && !scene.voyage ? villeDeLaScene(scene) : null;
  const envers = cityId && scene?.life ? enversDeLaPage(scene.life.settlement) : null;
  if (!scene?.life || !cityId || !envers) return null;
  const { settlement } = scene.life;
  const fois = settlement.history_present?.faiths ?? [];
  const nomDe = (ban: string): string | null => {
    const genre = genreDuBan(ban);
    const cle = ban.slice(genre.length + 1);
    return genre === "faith" || genre === "current" ? (fois.find((f) => f.id === cle)?.name ?? null) : genre === "people" ? cle : null;
  };
  return { cityId, settlement, loi: loiDeLaVille(settlement, regimeDeLaVie(scene.life)), envers, bans: [...envers.keys()].map((ban) => ({ ban, nom: nomDe(ban) })) };
}

const degreDe = (ici: Ici, m: Milieux | undefined, ban: string, jour: number): DegreDeLOmbre =>
  degreIci(m, { cityId: ici.cityId, ban }, ici.envers.get(ban)!, { population: ici.settlement.population, jour, joursParAn: JOURS_PAR_AN });

const rangDuCommerce = (ban: string): number => (ban.startsWith("vice:") || ban === "substance:drugs" ? (COMMERCES_DE_L_OMBRE as readonly string[]).indexOf(ban.slice(ban.indexOf(":") + 1)) : -1);

/** Cette personne en est-elle ? Déduit de ce qu'elle est, jamais gardé, et toujours la même réponse. */
function estDuMilieu(ici: Ici, ban: string, o: PresentOccupant): boolean {
  const commerce = rangDuCommerce(ban);
  if (commerce >= 0) return saitOuCEst(commerce, o);
  const genre = genreDuBan(ban);
  const cle = ban.slice(genre.length + 1);
  if (genre === "goods" || cle.startsWith("trade_")) return o.archetype === "malfrat" || o.archetype === "revendeur";
  if (genre === "faith" || genre === "current") return foiDeLaPersonne(o.seed, ici.settlement.history_present?.faiths ?? [])?.id === cle;
  if (genre === "people") return o.people === cle;
  const e = ici.envers.get(ban)!;
  return deriveSeed(o.seed, "envers", ban) / 0x100000000 < e.reste + e.tu;
}

const ENTREES_DU_PEUPLE: ReadonlySet<string> = new Set(["peuple", "espece", "origine", "culture", "ethnie"]);
/** Le personnage est-il de ce groupe ? Sa foi et son peuple sur sa page ; la magie, s'il en lance. Une lecture, pour une foi ou un peuple. */
async function enEst(supabase: TypedClient, ici: Ici, ban: string, p: { pcEntityId: string; lanceDesSorts: boolean }): Promise<boolean> {
  const genre = genreDuBan(ban);
  if (genre === "magic") return p.lanceDesSorts;
  if (genre !== "faith" && genre !== "current" && genre !== "people") return false;
  const cle = ban.slice(genre.length + 1);
  const entries: InfoboxEntry[] = (await listBlocksByTypeForEntities(supabase, [p.pcEntityId], "infobox")).flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? []);
  if (genre === "people") return entries.some((e) => ENTREES_DU_PEUPLE.has(normalizeForMatching(e.label).trim()) && normalizeForMatching(infoboxValueText(e.value)).trim() === normalizeForMatching(cle).trim());
  const fois = ici.settlement.history_present?.faiths ?? [];
  const sienne = lireLaFoi(foiEcrite(entries), fois);
  return sienne !== null && fois.some((f) => f.id === cle && f.name === sienne.name);
}

// ——— Chercher ———————————————————————————————————————————————————————————————————

/** `deja` : l'essai du jour est passé, on ne relance pas. */
export type RechercheDuMilieu = { ban: string; issue: "jet" | "deja"; competence: "investigation" | "persuasion"; dc: number };

/**
 * « Je cherche la résistance » : la compétence et le DD, qui suivent le degré
 * de l'ombre (§6.7). `null` : la phrase suit son cours. Coût : rien sans une
 * phrase qui cherche ; sinon la scène. Le marché noir garde sa recherche
 * (V4-88), et un lieu qu'une personne présente indique se demande sans dé.
 */
export async function ddPourUnMilieu(supabase: TypedClient, p: { campaignId: string; entityId: string; phrase: string }): Promise<RechercheDuMilieu | null> {
  const competence = chercheUnMilieu(p.phrase);
  if (!competence) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  const ici = lOmbreDIci(scene);
  if (!scene || !ici) return null;
  const ban = banNomme(p.phrase, ici.bans.filter((b) => genreDuBan(b.ban) !== "goods" && !b.ban.startsWith("custom:trade_")));
  const m = scene.milieux?.[p.entityId];
  if (!ban || milieuDe(m, { cityId: ici.cityId, ban })) return null;
  const degre = degreDe(ici, m, ban, scene.time.day);
  if (!seCacheIci(degre)) return null;
  const duMilieu = gensDevantLui(scene).some((o) => estDuMilieu(ici, ban, o));
  if (duMilieu && aSaPage(ban, degre)) return null;
  const deja = m?.cherche?.ban === ban && m.cherche.cityId === ici.cityId && m.cherche.jour === scene.time.day;
  return { ban, issue: deja ? "deja" : "jet", competence: competence === "persuasion" && quelquUnIci(scene, p.entityId) ? "persuasion" : "investigation", dc: ddDuMilieu({ degre, population: ici.settlement.population, quelquUnIci: duMilieu || parleArgot(scene, p.entityId, ban) }) };
}
/** V4-383 — l'argot des voleurs : il lit les marques qui mènent à leur porte, et l'on y reconnaît quelqu'un du métier. Au réglage simple des langues, rien. */
const parleArgot = (scene: SceneState, pc: string, ban: string): boolean => estUneAffaire(ban) && pageDesLangues(scene) !== null && connaitLaSecrete(scene.langues?.[pc], "thieves-cant");

/** Une maison ou une cave : ce lieu a sa page au wiki, et s'indique (V4-217, V4-326). */
const aSaPage = (ban: string, degre: DegreDeLOmbre): boolean => aUnLieu(degre) && (rangDuCommerce(ban) >= 0 || ban.startsWith("faith:") || ban.startsWith("current:"));

/**
 * Le jet est tombé. Réussi, le personnage sait où ou chez qui cela vit, sans
 * que personne ne réponde de lui ; raté, ou au dernier degré de l'ombre, la
 * réponse est la même. Coût : la scène, une écriture ; et la naissance d'une
 * page quand c'est un lieu.
 */
export async function milieuCherche(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; entityId: string; ban: string; issue: "reussie" | "ratee" | "deja" }): Promise<string[]> {
  if (p.issue === "deja") return [note(DEJA_CHERCHE)];
  const scene = await getSceneState(supabase, p.campaignId);
  const ici = lOmbreDIci(scene);
  if (!scene || !ici?.envers.has(p.ban)) return [note(RECHERCHE_VAINE)];
  const jour = scene.time.day;
  let m: Milieux = { ...(scene.milieux?.[p.entityId] ?? milieuxVides()), cherche: { cityId: ici.cityId, ban: p.ban, jour } };
  const degre = degreDe(ici, m, p.ban, jour);
  const trouve = p.issue === "reussie" && seTrouve(degre);
  let phrase = RECHERCHE_VAINE;
  if (trouve) {
    const nom = ici.bans.find((b) => b.ban === p.ban)?.nom ?? null;
    const argot = parleArgot(scene, p.entityId, p.ban);
    const lieu = aSaPage(p.ban, degre) ? await ouvrirSaPage(supabase, p, scene) : null;
    m = entrer(m, { cityId: ici.cityId, ban: p.ban, nom, jour, confiance: argot ? "introduced" : "outsider", contact: null });
    phrase = argot ? MILIEU_FR.trouveParLesMarques(p.ban, nom, degre, lieu) : MILIEU_FR.trouve(p.ban, nom, degre, lieu);
  }
  await putSceneState(supabase, { campaignId: p.campaignId, state: poser(scene, p.entityId, m), updatedBy: p.callerId });
  return [note(phrase)];
}

/** La page du lieu trouvé, née ou relue, et découverte ; `null` quand la ville n'en a aucun. */
async function ouvrirSaPage(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; ban: string }, scene: SceneState): Promise<string | null> {
  const ville = await lireLaVille(supabase, { locationId: scene.locationId, edges: await listPartOfRelationsForWorld(supabase, p.worldId) });
  if (!ville) return null;
  const commerce = rangDuCommerce(p.ban);
  const fois = ville.settlement.history_present?.faiths ?? [];
  const vice = commerce >= 0 ? lieuxDuVice(ville.settlement).find((l) => l.commerce === commerce) : undefined;
  const culte = commerce >= 0 ? undefined : lieuxDeCulteCaches(ville.settlement).find((l) => p.ban.endsWith(`:${l.foi.id}`));
  const ecrit = ville.lieux.find((l) => (commerce >= 0 ? l.type === LIEU_DU_COMMERCE[commerce] : l.type === "temple" && l.foi !== undefined && culte !== undefined && lireLaFoi(l.foi, fois)?.name === culte.foi.name));
  const nom = ecrit?.name ?? vice?.name ?? culte?.name ?? null;
  if (nom === null) return null;
  const infobox = vice ? infoboxDuLieuDuVice(vice, ville.townName) : culte ? infoboxDuLieuCache(culte, ville.townName) : null;
  const id = ecrit?.id ?? (infobox && (await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId })) ? await faireNaitreLeLieu(supabase, { worldId: p.worldId, userId: p.callerId, ville, name: nom, infobox }) : null);
  if (!id) return null;
  await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: id, level: "mentioned" });
  return nom;
}

// ——— Le tour ————————————————————————————————————————————————————————————————————

type Tour = QuiJoue & { texte: string; lanceDesSorts: boolean };
type Suite = { scene: SceneState; faits: string[] };

/**
 * Les suites d'un tour pour les milieux de l'ombre. L'appelant écrit la scène.
 * Coût : rien sans milieu connu ni geste ; pour se faire présenter, la page du
 * personnage, l'estime des présents et ce que la ville dit de lui ; pour payer
 * ou toucher une prime, la bourse ; une trahison écrit un haut fait.
 */
export async function suivreLesMilieux(supabase: TypedClient, p: Tour & { scene: SceneState }): Promise<Suite> {
  const ici = lOmbreDIci(p.scene);
  if (!ici) return { scene: p.scene, faits: [] };
  const jour = p.scene.time.day;
  let { scene } = p;
  const faits: string[] = [];

  const avant = scene.milieux?.[p.pcEntityId];
  if (avant) {
    const { milieux, suites } = murir(avant, jour);
    if (suites.length > 0) scene = poser(scene, p.pcEntityId, milieux);
    faits.push(...suites.map((s) => note(phraseDuTemps(s))));
  }
  scene = leMarcheNoirAussi(scene, ici, p.pcEntityId);

  // On y est : une visite par jour, avec son risque.
  const ban = await banDuLieu(supabase, scene, ici, p.pcEntityId);
  if (ban) {
    const vu = await visiter(supabase, p, scene, ici, ban, { dire: false });
    scene = vu.scene;
    faits.push(...vu.faits);
  }
  const geste = gesteDuMilieu(p.texte);
  if (!geste) return { scene, faits };
  const suite = await jouerLeGeste(supabase, p, scene, ici, geste);
  return { scene: suite.scene, faits: [...faits, ...suite.faits] };
}

/** Le contact du marché noir (V4-88) répond déjà du personnage : le milieu des denrées interdites part de là. */
function leMarcheNoirAussi(scene: SceneState, ici: Ici, pcEntityId: string): SceneState {
  const contact = scene.contactsDuMilieu?.find((c) => c.siteId === ici.cityId);
  const ban = contact && ici.bans.find((b) => genreDuBan(b.ban) === "goods" || genreDuBan(b.ban) === "substance")?.ban;
  const m = scene.milieux?.[pcEntityId];
  const cle = ban && { cityId: ici.cityId, ban };
  // Qui a livré ce milieu n'y rentre pas parce qu'il en connaît une adresse.
  if (!contact || !cle || milieuDe(m, cle) || m?.marques.some((x) => x.cityId === ici.cityId && x.ban === ban)) return scene;
  return poser(scene, pcEntityId, entrer(m ?? milieuxVides(), { ...cle, nom: null, jour: scene.time.day, confiance: "introduced", contact: { id: contact.entityId, nom: contact.nom } }));
}

/** L'interdit du lieu où l'on se tient ; `null` : un lieu ordinaire, ou déjà visité aujourd'hui. */
async function banDuLieu(supabase: TypedClient, scene: SceneState, ici: Ici, pcEntityId: string): Promise<string | null> {
  const type = scene.life?.placeType ?? null;
  const commerce = (LIEU_DU_COMMERCE as readonly (string | null)[]).indexOf(type);
  const dejaVu = (ban: string) => milieuDe(scene.milieux?.[pcEntityId], { cityId: ici.cityId, ban })?.visite === scene.time.day;
  if (commerce >= 0) {
    const cle = COMMERCES_DE_L_OMBRE[commerce]!;
    const ban = cle === "drugs" ? "substance:drugs" : `vice:${cle}`;
    return ici.envers.has(ban) && !dejaVu(ban) ? ban : null;
  }
  const cachees = type === "temple" ? ici.bans.filter((b) => (genreDuBan(b.ban) === "faith" || genreDuBan(b.ban) === "current") && !dejaVu(b.ban)) : [];
  if (cachees.length === 0) return null;
  const blocs = await listBlocksByTypeForEntities(supabase, [scene.locationId], "infobox");
  const foi = lireLaFoi(foiEcrite(blocs.flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? [])), ici.settlement.history_present?.faiths ?? []);
  return cachees.find((b) => foi !== null && b.nom === foi.name)?.ban ?? null;
}

/** Une visite : on y est reçu, et peut-être vu. */
async function visiter(supabase: TypedClient, p: Tour, scene: SceneState, ici: Ici, ban: string, o: { dire: boolean; facteur?: number }): Promise<Suite & { pris: boolean }> {
  const jour = scene.time.day;
  const e = ici.envers.get(ban)!;
  const nom = ici.bans.find((b) => b.ban === ban)?.nom ?? null;
  const cle = { cityId: ici.cityId, ban };
  // Qui se tient dans le lieu en a appris le chemin de quelqu'un.
  const m = entrer(scene.milieux?.[p.pcEntityId] ?? milieuxVides(), { ...cle, nom, jour, confiance: milieuDe(scene.milieux?.[p.pcEntityId], cle)?.confiance === "outsider" ? "outsider" : "introduced", contact: null });
  const x: Milieu = { ...milieuDe(m, cle)!, visite: jour };
  const degre = degreDe(ici, m, ban, jour);
  const faits = o.dire ? [note(MILIEU_FR.recu(ban, nom, e, degre))] : [];
  const risque = Math.min(0.6, risqueDeLaVisite({ degre, pression: e.pression, confiance: x.confiance, couvert: x.couvert !== undefined && x.couvert >= jour }) * (o.facteur ?? 1));
  if (serverRng.nextInt(1_000) / 1_000 >= risque) return { scene: poser(scene, p.pcEntityId, avecLeMilieu(m, x)), faits, pris: false };
  const suite = await prisDansLOmbre(supabase, { campaignId: p.campaignId, pcEntityId: p.pcEntityId, sessionEventId: p.sessionEventId, scene, delit: delitDuBan(ban), grave: (o.facteur ?? 1) > 1 });
  return { scene: poser(suite.scene, p.pcEntityId, avecLeMilieu(m, perdreUnCran(x, jour))), faits: [...faits, note(suite.poursuivi ? MILIEU_FR.pris(ban, nom) : MILIEU_FR.vuSansSuite)], pris: true };
}

async function jouerLeGeste(supabase: TypedClient, p: Tour, scene: SceneState, ici: Ici, geste: NonNullable<ReturnType<typeof gesteDuMilieu>>): Promise<Suite> {
  const rien = { scene, faits: [] };
  const jour = scene.time.day;
  const m = scene.milieux?.[p.pcEntityId] ?? milieuxVides();
  const connus = milieuxDeLaVille(m, ici.cityId).filter((x) => ici.envers.has(x.ban));
  // Un geste proposé par l'écran nomme le milieu comme l'écran le nomme.
  const nomme = connus.find((x) => p.texte.includes(nomDuMilieu(x.ban, x.nom)))?.ban ?? banNomme(p.texte, ici.bans);
  const cle = nomme === null ? null : { cityId: ici.cityId, ban: nomme };
  const delai = (cityId: string) => delaiConnu(scene.delaisDeNouvelles, ici.cityId, cityId);

  if (geste === "introduce") {
    // Un seul milieu trouvé, et personne qui réponde encore de lui : c'est de celui-là qu'il parle.
    const seul = connus.filter((x) => x.confiance === "outsider");
    const ban = nomme ?? (seul.length === 1 ? seul[0]!.ban : null);
    if (ban === null || !quelquUnIci(scene, p.pcEntityId)) return rien;
    return sePresenter(supabase, p, scene, ici, m, ban, estMarque(m, { cityId: ici.cityId, ban }, jour, delai));
  }
  // Tout le reste demande un milieu déjà rencontré : le personnage ne peut ni aider ni livrer ce qu'il ignore.
  const x = (cle && milieuDe(m, cle)) ?? (nomme === null ? (connus.findLast((y) => y.epreuve) ?? connus.at(-1)) : undefined);
  if (!x) return rien;
  const { ban, nom } = x;
  const changer = (y: Milieu, faits: string[]): Suite => ({ scene: poser(scene, p.pcEntityId, avecLeMilieu(m, y)), faits });

  switch (geste) {
    case "prove": {
      if (x.confiance === "outsider") return { scene, faits: [note(MILIEU_FR.pasPresente)] };
      if (x.epreuve) return { scene, faits: [note(MILIEU_FR.epreuveEncore(x.epreuve))] };
      if (x.confiance !== "introduced") return rien;
      const epreuve = { ...epreuveDe(x, await readGameSeed(supabase, p.campaignId)), jour };
      return changer({ ...x, epreuve }, [note(MILIEU_FR.epreuve(epreuve))]);
    }
    case "carry":
    case "shelter": {
      const dEpreuve = x.epreuve?.acte === geste;
      // Porter n'a de sens que pour l'épreuve ; cacher quelqu'un vaut toujours, pour qui l'on connaît.
      if (!dEpreuve && (geste === "carry" || x.confiance === "outsider")) return rien;
      const vu = await visiter(supabase, p, scene, ici, ban, { dire: false, facteur: geste === "shelter" ? RISQUE_DE_CACHER : 1 });
      if (vu.pris) return vu;
      const apres = vu.scene.milieux![p.pcEntityId]!;
      const y = milieuDe(apres, x)!;
      const monte = y.confiance === "introduced" || dEpreuve ? reussirLEpreuve(y, jour) : { ...y, confiance: "trusted" as const, jour };
      return { scene: poser(vu.scene, p.pcEntityId, avecLeMilieu(apres, monte)), faits: [...vu.faits, note(geste === "shelter" ? MILIEU_FR.cache(ban, nom) : MILIEU_FR.reussie(ban, nom))] };
    }
    case "pay": {
      if (x.epreuve?.acte !== "pay") return rien;
      const { montantCp } = x.epreuve;
      if ((await lireLaBourse(supabase, p)) < montantCp) return { scene, faits: [note(MILIEU_FR.sansLeSou(montantCp))] };
      if (!(await bouger(supabase, p, -montantCp))) return rien;
      return changer(reussirLEpreuve(x, jour), [note(MILIEU_FR.reussie(ban, nom))]);
    }
    case "bribe": {
      if (scene.justice?.[ici.cityId]?.statut === "posee") return rien; // La garde parle de lui, pas d'eux (V4-47).
      if (!gardeAchetable(ici.loi)) return { scene, faits: [note(MILIEU_FR.gardeHonnete)] };
      const prix = prixDeLaTrahison(ici.envers.get(ban)!.pression);
      if ((await lireLaBourse(supabase, p)) < prix) return { scene, faits: [note(MILIEU_FR.sansLeSou(prix))] };
      if (!(await bouger(supabase, p, -prix))) return rien;
      return changer({ ...x, couvert: jour + JOURS_DE_LA_GARDE_PAYEE }, [note(MILIEU_FR.gardePayee(prix))]);
    }
    case "lie": {
      if (scene.justice?.[ici.cityId]?.statut === "posee") return rien;
      const cru = serverRng.nextInt(1_000) / 1_000 >= ici.loi.zele;
      return cru ? changer({ ...x, couvert: Math.max(x.couvert ?? 0, jour + 3) }, [note(MILIEU_FR.mensongeCru)]) : { scene, faits: [note(MILIEU_FR.mensongeVain)] };
    }
    case "visit": {
      // Une maison ou une cave se rejoint en y allant ; une personne, en le disant.
      if (nomme === null || aSaPage(ban, degreDe(ici, m, ban, jour)) || genreDuBan(ban) === "goods" || x.visite === jour) return rien;
      if (x.confiance === "outsider") return { scene, faits: [note(MILIEU_FR.refuse)] };
      return visiter(supabase, p, scene, ici, ban, { dire: true });
    }
    case "betray":
      // On ne livre que des gens qu'on connaît.
      return x.confiance === "outsider" || (nomme === null && connus.length > 1) ? rien : livrer(supabase, p, scene, ici, m, x);
  }
}

/** Quelqu'un de présent y mène-t-il le personnage ? Un refus, un silence et une absence se disent pareil. */
async function sePresenter(supabase: TypedClient, p: Tour, scene: SceneState, ici: Ici, m: Milieux, ban: string, marque: boolean): Promise<Suite> {
  const muet = { scene, faits: [note(PERSONNE_NE_DIT_RIEN)] };
  const deja = milieuDe(m, { cityId: ici.cityId, ban });
  if (deja && deja.confiance !== "outsider") return { scene, faits: [] };
  const duMilieu = gensDevantLui(scene).filter((o) => estDuMilieu(ici, ban, o));
  if (duMilieu.length === 0) return muet;
  // La marque ne se dit que là où quelqu'un en est : ailleurs, elle trahirait qu'on se cache ici.
  if (marque) return { scene, faits: [note(MILIEU_FR.marque)] };
  const fiches = duMilieu.flatMap((o) => (o.entityId ? [o.entityId] : []));
  const [sien, attitudes, reserve] = await Promise.all([
    enEst(supabase, ici, ban, p),
    fiches.length > 0 ? listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: fiches, targetEntityId: p.pcEntityId }) : Promise.resolve([]),
    lireLaReserveDeRumeurs(supabase, { worldId: p.worldId, campaignId: p.campaignId, pcEntityId: p.pcEntityId, locationId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour }),
  ]);
  const estime = (id: string | undefined): boolean => {
    const axes = id ? (attitudes.find((a) => a.source_entity_id === id)?.axes as Record<string, unknown> | undefined) : undefined;
    const brut = axes?.friendship_hostility;
    return id !== undefined && (amitieDansLaScene(scene, id, typeof brut === "number" ? brut : null) ?? 0) >= SEUIL_D_AMITIE;
  };
  const degre = degreDe(ici, m, ban, scene.time.day);
  const humeur = reserve?.cityId ? (laVilleDit(reserve.ville, null)?.humeur ?? null) : null;
  const guide = duMilieu.find((o) => yMene({ marque, enEst: sien, humeur }, { graine: o.seed, estime: estime(o.entityId) }, { ban, degre }));
  if (!guide) return muet;
  const nomGuide = guide.entityId ? ((await listEntitiesByIds(supabase, [guide.entityId]))[0]?.name ?? "Quelqu'un") : "Quelqu'un";
  const nom = ici.bans.find((b) => b.ban === ban)?.nom ?? null;
  const apres = entrer(m, { cityId: ici.cityId, ban, nom, jour: scene.time.day, confiance: "introduced", contact: guide.entityId ? { id: guide.entityId, nom: nomGuide } : null });
  return { scene: poser(scene, p.pcEntityId, apres), faits: [note(MILIEU_FR.presente(ban, nom, nomGuide, sien))] };
}

/** Livrer un milieu : une affaire oubliée, ou une prime ; et la marque, qui voyage avec les nouvelles. */
async function livrer(supabase: TypedClient, p: Tour, scene: SceneState, ici: Ici, m: Milieux, x: Milieu): Promise<Suite> {
  const affaire = scene.justice?.[ici.cityId];
  const faits = [note(MILIEU_FR.trahi(x.ban, x.nom, x.contact?.nom ?? null))];
  let apres = poser(scene, p.pcEntityId, trahir(m, x, scene.time.day));
  if (affaire && affaire.statut !== "graciee") {
    const { justice: _avant, ...reste } = apres;
    void _avant;
    const justice = sansLAffaire(scene.justice, ici.cityId);
    apres = justice ? { ...reste, justice } : reste;
    faits.push(note(MILIEU_FR.grace));
  } else {
    const prime = prixDeLaTrahison(ici.envers.get(x.ban)!.pression);
    if (!(await bouger(supabase, p, prime))) return { scene, faits: [] };
    faits.push(note(MILIEU_FR.prime(prime)));
  }
  if (p.sessionEventId) {
    const ou: ScenaDuHautFait = { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId, pcName: p.pcName, placeId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour, presentIds: [], anonymousWitnesses: 1 };
    await ecrireHautsFaits(supabase, ou, [{ kind: "trahison", gravity: "notable", victimId: x.contact?.id ?? null, victimeTemoin: x.contact?.id != null, phrase: traceDeLaTrahison(x.ban, x.nom) }]);
  }
  return { scene: apres, faits };
}

// ——— « Tes milieux », pour l'écran ————————————————————————————————————————————————

/**
 * Ce que le personnage a rencontré, et rien d'autre (règle 5) : ni les milieux
 * qu'il ignore, ni le degré ou la pression d'aucun. Lu au geste, avec « Ta
 * réputation ». Coût : la partie et la scène ; les noms des villes, s'il y en a.
 */
export async function lireTesMilieux(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeMilieu[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  const m = scene?.milieux?.[qui.entityId];
  if (!scene || !m || (m.rencontres.length === 0 && m.marques.length === 0)) return [];
  const ici = villeDeLaScene(scene);
  const noms = new Map((await listEntitiesByIds(supabase, [...new Set([...m.rencontres, ...m.marques].map((x) => x.cityId))])).map((e) => [e.id, e.name]));
  const villeDe = (id: string) => noms.get(id) ?? "Une ville";
  const parVille = [...m.rencontres].sort((a, b) => Number(b.cityId === ici) - Number(a.cityId === ici));
  return [...parVille.map((x) => ligneDuMilieu(x, { ville: villeDe(x.cityId), surPlace: x.cityId === ici })), ...m.marques.map((x) => ligneDeLaMarque(x.ban, villeDe(x.cityId)))];
}
