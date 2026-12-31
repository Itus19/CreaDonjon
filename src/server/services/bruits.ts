import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chanceDEtrePris } from "@/src/core/economie/marcheNoir";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import {
  blesseSonSujet, bruitsVides, bruitVise, courtIci, DD_DE_LA_MENACE, ddDuBruit, ddDuDementi, dementir, estVrai, etouffer, faitsDesBruits, interetDuBruit, JOURNEES_DE_LA_VOIX, JOURNEES_DU_SILENCE, lancerUnBruit,
  lireLaParole, menace, nomsPropres, parleDeja, refusDeLaVoix, remplacer, sujetDuBruit, sujetTouche, VOIX_DU_GESTE, voixPayee, type Bruit, type Bruits, type FaitTenu, type GesteDeLaParole,
} from "@/src/core/rules/bruits";
import { comprisIci } from "@/src/core/rules/langues";
import { villeDeLaScene as siteDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { regimeDeLaVie } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { ajouterLesFaits, retirerLeFait } from "@/src/core/rules/tamisDuPresent";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { repressionDuMarche } from "@/src/core/worldgen/enversEnVille";
import { loiDeLaVille } from "@/src/core/worldgen/loi";
import { risqueDeDire } from "@/src/core/worldgen/paroleEnVille";
import type { Voix } from "@/src/core/worldgen/voix";
import { BRUIT_FR, ditDeLaRiposte, lignesDesBruits, SOUVENIR_DU_BRUIT, type LigneDeBruit } from "@/src/i18n/bruitsFr";
import { LANGUES_FR } from "@/src/i18n/languesFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds, searchEntitiesInWorld } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { heureDe, ici, note, routeDepuis, type Ici } from "@/src/server/services/bruitsDeLaSemaine";
import { weekOfDay } from "@/src/server/services/effetsDIntrigue";
import { prisDansLOmbre } from "@/src/server/services/justice";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { etreDenonce } from "@/src/server/services/nouvelles";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { serverRng } from "@/src/server/services/rng";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-348 (`specs/societes.md` §9.7 et §9.8) — les bruits en jeu : les sept
 * gestes du personnage sur la parole, et ce qu'il paie s'il est découvert. Le moteur
 * décide et sait ce qui est vrai ; le serveur lance (règle 8) ; aucun texte de
 * modèle n'en crée. Tout vit dans la scène : « Annuler ce tour » le défait.
 *
 * Rien au réglage `parole` simple. Coût (docs/QUOTAS.md) : aucune lecture sans
 * une phrase qui lance, dément ou étouffe un bruit ; sinon une recherche par
 * nom propre qu'elle cite (deux au plus), deux noms de pages, la bourse s'il faut payer, et un
 * souvenir par présent du wiki quand le bruit vise une personne.
 */

type Reponse = { scene: SceneState; faits: string[] };
type Tour = Omit<QuiJoue, "pcName"> & { scene: SceneState; texte: string };

const modeste = SERVICES_SRD.trainDeVieCp.modeste;
const prixDe = (voix: Voix): number => JOURNEES_DE_LA_VOIX[voix] * modeste;
/** Ce que le moteur tient pour vrai, et qu'un bruit peut redire : ce que le personnage a su, et ce qui se passe ici. */
function faitsTenus(scene: SceneState, cityId: string): FaitTenu[] {
  return [
    ...(scene.nouvellesSues ?? []).map((n) => ({ key: n.key, ville: n.ville, ici: n.cityId === cityId })),
    ...(scene.fils?.faits ?? []).flatMap((f) => (f.villeId === cityId && !f.ailleurs && f.genre !== "bruit" ? [{ key: f.genre, ville: "", ici: true }] : [])),
  ];
}

/** Les faits d'ici, avec ceux des bruits : ils se disent dès maintenant. */
const dansLesFils = (scene: SceneState, i: Ici): SceneState => ({
  ...scene,
  fils: ajouterLesFaits(scene.fils, { villeId: i.cityId, jour: scene.time.day, faits: faitsDesBruits(scene.bruits, { cityId: i.cityId, jour: scene.time.day, heure: heureDe(scene), route: routeDepuis(scene, i.cityId), parole: i.parole }) }),
});

// ——— Ce que veut la phrase ———————————————————————————————————————————————————————

type Projet =
  /** Le moteur répond, et rien ne se joue. */
  | { quoi: "non"; texte: string }
  | { quoi: "lancer"; geste: GesteDeLaParole; bruit: Omit<Bruit, "id" | "force" | "indices">; dc: number | null; prixCp: number; vers: string | null }
  | { quoi: "dementir"; bruit: Bruit; dc: number | null }
  | { quoi: "taire"; bruit: Bruit; dc: number | null; prixCp: number };

const estDuCulte = async (supabase: TypedClient, pc: string): Promise<boolean> =>
  (await listBlocksByTypeForEntities(supabase, [pc], "character")).some((b) => zCharacterBlockData.safeParse(b.data).data?.classes.some((c) => c.class.kind === "rule" && (c.class.key === "cleric" || c.class.key === "paladin")) ?? false);

/** Le geste de la phrase, son jet et son prix. `null` : elle parle d'autre chose, ou ce monde est resté simple. */
async function projet(supabase: TypedClient, p: { scene: SceneState | null; worldId: string; pcEntityId: string; texte: string }): Promise<{ projet: Projet; ici: Ici } | null> {
  const lu = lireLaParole(p.texte);
  const i = lu && ici(p.scene);
  if (!lu || !i || !p.scene) return null;
  const { scene } = p;
  const heure = heureDe(scene);
  const la = { cityId: i.cityId, heure, route: routeDepuis(scene, i.cityId), pcEntityId: p.pcEntityId };
  const non = (texte: string) => ({ projet: { quoi: "non" as const, texte }, ici: i });
  const essaye = (geste: string) => scene.bruits?.essai?.cityId === i.cityId && scene.bruits.essai.jour === scene.time.day && scene.bruits.essai.geste === geste;

  if (lu.geste === "deny" || lu.geste === "silence") {
    const bruit = bruitVise(scene.bruits, p.texte, la);
    if (!bruit) return non(lu.geste === "deny" ? BRUIT_FR.rienADementir : BRUIT_FR.rienAFaireTaire);
    if (essaye(lu.geste)) return non(BRUIT_FR.dejaCeJour);
    if (lu.geste === "silence") {
      const parPeur = menace(p.texte) && !/\b(?:paie|paye|soudoie|achete)\b/.test(normalizeForMatching(p.texte));
      return { ici: i, projet: { quoi: "taire", bruit, dc: parPeur ? DD_DE_LA_MENACE : null, prixCp: parPeur ? 0 : JOURNEES_DU_SILENCE * modeste } };
    }
    // Une preuve : un fait que le moteur tient, sur la personne ou la ville dont on parle, et qui n'est pas ce bruit.
    const preuve = !bruit.vrai && (scene.nouvellesSues ?? []).some((n) => normalizeForMatching(`${n.ville} ${n.phrase}`).includes(normalizeForMatching(bruit.sujet.nom)) && normalizeForMatching(p.texte).includes(normalizeForMatching(n.ville)));
    return { ici: i, projet: { quoi: "dementir", bruit, dc: preuve ? null : ddDuDementi(bruit) } };
  }

  if (!lu.dit) return non(BRUIT_FR.queDire);
  // V4-375 : sans langue commune, il faut payer quelqu'un qui le dise.
  if (lu.geste !== "pay" && comprisIci(scene, p.pcEntityId) === "none") return non(LANGUES_FR.bruitIncompris);
  const voix = lu.geste === "pay" ? voixPayee(p.texte) : VOIX_DU_GESTE[lu.geste];
  const pages = lu.geste === "write" ? [...nomsPropres(lu.dit), ...nomsPropres(p.texte.slice(1))].slice(0, 4) : nomsPropres(lu.dit);
  const noms = new Map((await listEntitiesByIds(supabase, [i.cityId, p.pcEntityId])).map((e) => [e.id, e.name]));
  const ville = (noms.get(i.cityId) ?? "cette ville").slice(0, 120);
  const pcName = noms.get(p.pcEntityId) ?? "Le personnage";
  const trouvees = (await Promise.all([...new Set(pages)].map((n) => searchEntitiesInWorld(supabase, p.worldId, n)))).flat();
  const connus = [{ id: p.pcEntityId, nom: pcName }, ...trouvees.filter((e) => e.entity_kind === "character").map((e) => ({ id: e.id, nom: e.name }))];
  const sujet = sujetDuBruit(lu.dit, { connus, ville });
  const blesse = blesseSonSujet(lu.dit);
  const lettre = lu.geste === "write" ? trouvees.find((e) => e.id !== i.cityId && typeof la.route(e.id) === "number") : undefined;
  if (lu.geste === "write" && !lettre) return non(BRUIT_FR.villeInconnue);
  const bruit = {
    par: "pc" as const, auteur: { id: p.pcEntityId, nom: pcName.slice(0, 200) }, sujet, dit: lu.dit, vrai: estVrai(lu.dit, faitsTenus(scene, i.cityId)), blesse, voix, cityId: i.cityId, siteId: siteDeLaScene(scene), ville, heure,
    ...(lettre ? { vers: lettre.id } : {}),
    ...((scene.life?.settlement.history_present?.politics?.contests ?? []).length > 0 ? { conteste: true } : {}),
  };
  const refus = refusDeLaVoix(i.parole, voix, interetDuBruit(bruit));
  if (refus) return non(refus === "absent" ? BRUIT_FR.absent(voix) : BRUIT_FR.refuse(voix));
  if ((scene.bruits?.liste ?? []).some((b) => b.par === "pc" && b.voix === voix && b.cityId === i.cityId && normalizeForMatching(b.dit) === normalizeForMatching(lu.dit!))) return non(BRUIT_FR.dejaDit);
  const auDe = voix === "market" || voix === "sermon";
  if (auDe && essaye(lu.geste)) return non(BRUIT_FR.dejaCeJour);
  const culte = voix === "sermon" && (await estDuCulte(supabase, p.pcEntityId));
  const dc = !auDe ? null : Math.max(8, ddDuBruit(bruit, { legitimite: regimeDeLaVie(scene.life!).legitimacy, dejaDit: parleDeja(scene.bruits, sujet, la), preche: voix === "sermon" }) - (culte ? 4 : 0));
  return { ici: i, projet: { quoi: "lancer", geste: lu.geste, bruit, dc, prixCp: prixDe(voix), vers: lettre?.name ?? null } };
}

/** La compétence du jet (§9.7) : mentir se fait à la Tromperie, dire vrai à la Persuasion, faire peur à l'Intimidation. */
const competenceDe = (x: Projet): "deception" | "persuasion" | "intimidation" => (x.quoi === "taire" ? "intimidation" : x.quoi === "lancer" && x.geste === "spread" && !x.bruit.vrai ? "deception" : "persuasion");

/**
 * « Je fais courir le bruit que… » — le jet que pose le moteur, avant le tour.
 * `sans` : le geste se joue sans dé (il se paie, ou l'on refuse). `null` : la
 * phrase suit son cours.
 */
export async function ddPourLaParole(supabase: TypedClient, p: { worldId: string; campaignId: string; entityId: string; phrase: string }): Promise<"sans" | { competence: "deception" | "persuasion" | "intimidation"; dc: number } | null> {
  if (!lireLaParole(p.phrase)) return null;
  const x = await projet(supabase, { scene: await getSceneState(supabase, p.campaignId), worldId: p.worldId, pcEntityId: p.entityId, texte: p.phrase });
  if (!x) return null;
  return "dc" in x.projet && x.projet.dc !== null ? { competence: competenceDe(x.projet), dc: x.projet.dc } : "sans";
}

/** Le tour sans dé : payer une voix, placarder, écrire, prouver, acheter un silence. Rien quand un jet est dû : il a sa réponse à lui. */
export async function repondreSurLaParole(supabase: TypedClient, p: Tour): Promise<Reponse> {
  const x = lireLaParole(p.texte) ? await projet(supabase, p) : null;
  return !x || ("dc" in x.projet && x.projet.dc !== null) ? { scene: p.scene, faits: [] } : jouer(supabase, p, x, true);
}

/** Le jet est tombé (ou le pire jet suffisait) : la scène est relue et écrite ici. */
export async function paroleAuDe(supabase: TypedClient, p: Omit<QuiJoue, "pcName"> & { texte: string; reussi: boolean }): Promise<string[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  const x = scene && (await projet(supabase, { ...p, scene }));
  if (!scene || !x) return [];
  const r = await jouer(supabase, { ...p, scene }, x, p.reussi);
  await putSceneState(supabase, { campaignId: p.campaignId, state: r.scene, updatedBy: p.callerId });
  return r.faits;
}

// ——— Jouer ——————————————————————————————————————————————————————————————————————

async function jouer(supabase: TypedClient, p: Tour, x: { projet: Projet; ici: Ici }, reussi: boolean): Promise<Reponse> {
  const { projet: q, ici: i } = x;
  const { scene } = p;
  const bruits: Bruits = scene.bruits ?? bruitsVides(weekOfDay(scene.time.day));
  if (q.quoi === "non") return { scene, faits: [note(q.texte)] };
  const rate = (geste: GesteDeLaParole): Bruits => ({ ...bruits, essai: { cityId: i.cityId, jour: scene.time.day, geste } });
  if ("prixCp" in q && q.prixCp > 0 && ((await lireLaBourse(supabase, p)) < q.prixCp || !(await bouger(supabase, p, -q.prixCp)))) return { scene, faits: [note(BRUIT_FR.tropCher(q.prixCp))] };

  if (q.quoi === "dementir") {
    const b = dementir(q.bruit, { jour: scene.time.day, par: "pc", tenu: reussi });
    const suite = remplacer(reussi ? bruits : rate("deny"), b);
    return { scene: dansLesFils({ ...scene, bruits: suite }, i), faits: [note(BRUIT_FR.dementi(b.dit, reussi, q.dc === null))] };
  }
  if (q.quoi === "taire") {
    if (!reussi) return { scene: { ...scene, bruits: rate("silence") }, faits: [note(BRUIT_FR.neSeTaitPas)] };
    const b = etouffer(q.bruit, scene.time.day);
    return { scene: { ...scene, bruits: remplacer(bruits, b), ...(scene.fils ? { fils: retirerLeFait(scene.fils, `bruit:${b.id}:${b.force}`) } : {}) }, faits: [note(BRUIT_FR.tu(b.dit, q.prixCp))] };
  }

  const faits: string[] = [];
  const touche = sujetTouche(q.bruit);
  const interdit = touche !== null && i.parole.interdits.includes(touche);
  let suite: SceneState = scene;
  if (reussi) {
    const lance = lancerUnBruit(bruits, q.bruit);
    suite = dansLesFils({ ...scene, bruits: lance.bruits }, i);
    faits.push(note(q.vers ? BRUIT_FR.lettre(q.vers, q.prixCp) : BRUIT_FR.lance(q.bruit.voix, q.bruit.dit, q.prixCp)));
    if (!q.vers && q.bruit.sujet.genre === "person") await marquerLesPresents(supabase, p, lance.bruit);
  } else {
    suite = { ...scene, bruits: rate(q.geste) };
    faits.push(note(BRUIT_FR.nePrendPas(q.geste === "preach")));
  }
  // Ce qu'il risque à l'avoir dit, que le bruit ait pris ou non (§9.7).
  if (q.geste === "placard" && serverRng.nextInt(1_000) / 1_000 < chanceDEtrePris({ repression: repressionDuMarche(scene.life!.settlement, loiDeLaVille(scene.life!.settlement, regimeDeLaVie(scene.life!)).zele), lots: 1 })) {
    const pris = interdit ? await prisDansLOmbre(supabase, { ...p, scene: suite, delit: "sedition", grave: false }) : { scene: suite, poursuivi: false };
    suite = pris.scene;
    faits.push(note(BRUIT_FR.pris(pris.poursuivi)));
  } else if (q.geste === "write" && interdit && serverRng.nextInt(1_000) / 1_000 < risqueDeDire(i.parole, touche, "letters", 1)) {
    const pris = await prisDansLOmbre(supabase, { ...p, scene: suite, delit: "sedition", grave: false });
    suite = pris.scene;
    if (pris.poursuivi) faits.push(note(BRUIT_FR.ouvert));
  } else if (q.geste !== "placard" && q.geste !== "write" && interdit) {
    const presents = presentsIci(scene).map((o) => o.entityId).filter((id) => id !== p.pcEntityId);
    // On ne parle jamais tout à fait seul : au moins qui l'on paie, ou qui l'on prend à part.
    const denonce = await etreDenonce(supabase, { ...p, scene: suite, parole: i.parole, sujet: touche, presents, figurants: Math.max(presents.length === 0 ? 1 : 0, esquissesIci(scene).length) });
    if (denonce) {
      suite = denonce.scene;
      faits.push(denonce.fait);
    }
  }
  return { scene: suite, faits };
}

const PRESENTS_MARQUES = 4;
/** Les présents du wiki changent de regard sur la personne dont on parle. */
async function marquerLesPresents(supabase: TypedClient, p: Tour, b: Bruit): Promise<void> {
  const cible = b.sujet.id;
  if (cible === null) return;
  const sens = b.blesse ? -1 : 1;
  for (const id of presentsIci(p.scene).map((o) => o.entityId).filter((x) => x !== p.pcEntityId && x !== cible).slice(0, PRESENTS_MARQUES)) {
    const r = await addAttitudeEvent(supabase, { sourceEntityId: id, targetEntityId: cible, summary: SOUVENIR_DU_BRUIT.entendu(b.dit), deltas: { trust_distrust: 5 * sens, respect_contempt: 5 * sens }, occurredAtIngame: null, origin: "system", sessionEventId: p.sessionEventId });
    if (!r.ok) console.error("Souvenir d'un bruit non écrit", id, r.reason);
  }
}

// ——— Découvert ——————————————————————————————————————————————————————————————————

/**
 * On a remonté un bruit jusqu'au personnage, et il est là où il l'a lancé : la
 * rancune, la loi (un faux bruit est une fraude, si elle la punit) et la
 * riposte. Une fois par bruit. Coût : rien sans bruit découvert ; sinon un
 * souvenir, et ce qu'écrit une affaire. Lié au tour, comme le reste.
 */
export async function reglerLesBruits(supabase: TypedClient, p: Omit<Tour, "texte">): Promise<Reponse> {
  const dus = (p.scene.bruits?.liste ?? []).filter((x) => x.decouvert !== undefined && !x.regle);
  const i = dus.length > 0 ? ici(p.scene) : null;
  if (!i || !p.scene.bruits) return { scene: p.scene, faits: [] };
  let { scene } = p;
  let bruits: Bruits = p.scene.bruits;
  const faits: string[] = [];
  const pc = p.pcEntityId;
  for (const b of dus.filter((x) => x.cityId === i.cityId)) {
    bruits = remplacer(bruits, { ...b, regle: true });
    faits.push(note(BRUIT_FR.decouvert(b.sujet.nom, b.dit)));
    if (b.sujet.id !== null) {
      const r = await addAttitudeEvent(supabase, { sourceEntityId: b.sujet.id, targetEntityId: pc, summary: SOUVENIR_DU_BRUIT.sujet(b.dit), deltas: { friendship_hostility: -25, trust_distrust: -30, respect_contempt: -10 }, occurredAtIngame: null, origin: "system", sessionEventId: p.sessionEventId });
      if (!r.ok) console.error("Rancune d'un bruit non écrite", b.sujet.id, r.reason);
    }
    if (!b.vrai) {
      const pris = await prisDansLOmbre(supabase, { ...p, scene, delit: "fraud", grave: false });
      scene = pris.scene;
      if (pris.poursuivi) faits.push(note(BRUIT_FR.fraude(b.ville)));
    }
    // La riposte : la même fonction que pour le personnage (§9.7).
    if (!bruits.liste.some((x) => x.par === "npc" && x.sujet.id === pc && x.cityId === i.cityId)) {
      const { compte: _c, decouvert: _d, regle: _r, dementi: _m, etouffe: _e, vers: _v, conteste: _k, id: _i, force: _f, indices: _n, ...reste } = b;
      void [_c, _d, _r, _m, _e, _v, _k, _i, _f, _n];
      const dit = ditDeLaRiposte(b.auteur.nom);
      const riposte = lancerUnBruit(bruits, { ...reste, par: "npc", auteur: { id: b.sujet.id, nom: b.sujet.nom }, sujet: { genre: "person", id: pc, nom: b.auteur.nom }, dit, vrai: false, blesse: true, voix: "market", heure: heureDe(scene) });
      bruits = riposte.bruits;
      faits.push(note(BRUIT_FR.riposte(dit)));
    }
  }
  return { scene: { ...scene, bruits }, faits };
}

// ——— « Tes bruits », pour l'écran ——————————————————————————————————————————————————

/** Ce qu'il a lancé, ce qui se dit de lui ici, et les voix de la ville. Jamais si un bruit est vrai, ni où en est l'enquête (règle 5). Coût : la partie, la scène et le nom de la ville. */
export async function lireTesBruits(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeBruit[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const i = ici(scene);
  const la = { cityId: i?.cityId ?? "", heure: heureDe(scene), route: i ? routeDepuis(scene, i.cityId) : () => null };
  const bruits = (scene.bruits?.liste ?? []).flatMap((b) => {
    const court = i !== null && courtIci(b, la) !== null;
    if (b.par === "npc" && !court) return [];
    // Un démenti ou un silence ne se constate que là où l'on est.
    const etat = b.etouffe !== undefined ? ("hushed" as const) : !court ? ("travels" as const) : b.dementi?.tenu ? ("denied" as const) : b.dementi ? ("doubted" as const) : ("runs" as const);
    return [{ dit: b.dit, ville: b.ville, voix: b.voix, duPersonnage: b.par === "pc", ici: court, etat }];
  });
  const voix = (i?.parole.voix ?? []).flatMap(({ voix: v }) => (v === "crier" && i!.parole.regime.proclamation === "none" ? [] : [{ voix: v, prixCp: prixDe(v) }]));
  return lignesDesBruits({ ici: i && { nom: (await listEntitiesByIds(supabase, [i.cityId]))[0]?.name ?? "Ici", voix }, bruits: bruits.reverse() });
}
