import "server-only";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zWrongsBlockData, type WrongsBlockData } from "@/src/core/intrigues/wrongs";
import { intrigueSeedOfSegment } from "@/src/core/intrigues/contact";
import {
  cleDeFait, COUT_DES_DEMANDES, demander, donneDesRecettes, fraicheurDUneNouvelle, fraicheurDUnSecret, groupesDe, lApprend, noterLaDepense, noterLaVente, peutClasserUneAffaire, REGISTRE_VIDE, renomAupresDe, retenirLaRecette, vendre,
  type Acheteur, type ActePourLeRenom, type FaitSu, type Groupe, type RegistreDuSavoir, type SorteDeDemande,
} from "@/src/core/reputation/savoirVendu";
import { sansLAffaire } from "@/src/core/reputation/justice";
import type { CleDeDemande, CleDeSujet, EtapeDite, Sujet } from "@/src/core/rules/conversation";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import type { EntiteDuMonde, LienDuMonde } from "@/src/core/rules/savoirDesSujets";
import type { SceneState } from "@/src/core/rules/scene";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { splitCp } from "@/src/core/rules/tradeIntent";
import { graineDeLaCondition, personneDeSociete } from "@/src/core/worldgen/condition";
import { ETIQUETTE_DU_LIEU } from "@/src/core/worldgen/history/pagesDesLieux";
import { enAvanceIci } from "@/src/core/rules/sceneLife";
import { marquerLAnnonce, nouvelleUtile } from "@/src/core/worldgen/nouvelles";
import { INSTITUTIONS } from "@/src/core/worldgen/societe";
import { institutionDeLaPersonne } from "@/src/core/worldgen/societeEnVille";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { formatCpFr } from "@/src/i18n/fr";
import { ACCORDS_FR, DEMANDES_FR, LIBELLE_DU_FAIT_FR, NOTE_DE_L_OFFRE_FR, noteDuRenom, REPONSES_FR, RIEN_A_DEMANDER_FR, SUITES_FR } from "@/src/i18n/savoirVenduFr";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listSecretFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { insertNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import { listPcDeeds } from "@/src/server/repos/pcDeeds";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { competencesDuRuleset } from "@/src/server/services/competencesDuRuleset";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { weekOfDay } from "@/src/server/services/effetsDIntrigue";
import { recetteADonner } from "@/src/server/services/fabrication";
import { ecrireHautsFaits } from "@/src/server/services/hautsFaits";
import { eclairerLesTorts } from "@/src/server/services/intrigues";
import { changeCurrency } from "@/src/server/services/inventoryActions";
import { rulesetDeLaCampagne } from "@/src/server/services/memoireDesRegles";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-275 (specs/reputation.md §9) — Le savoir comme monnaie, en jeu : la liste
 * de ce que le personnage peut proposer à un présent, celle de ce qu'il peut
 * lui demander, et ce qu'une vente ou une demande change. Le noyau décide
 * (`savoirVendu.ts`) ; la conversation (`conversation.ts`) met en mots et range.
 *
 * Règle 5 : la liste ne montre que ce que le personnage sait déjà, à qui que ce
 * soit ; qui cherche quoi ne se découvre qu'en proposant. Que la personne
 * vendue l'ait appris va au détail du MJ.
 *
 * Coût (docs/QUOTAS.md) : trois lectures groupées (les secrets percés, les
 * blocs des lieux et récits connus avec les torts de la ville, les hauts
 * faits) quand une liste s'ouvre ou qu'on propose. Une vente écrit au plus la
 * bourse, un savoir, un haut fait et un tort.
 */

export interface MondeDuMarche {
  scene: SceneState;
  present: PresentQuiParle;
  playerEntityId: string;
  graine: number;
  cityId: string | null;
  entites: ReadonlyMap<string, EntiteDuMonde>;
  connues: readonly EntiteDuMonde[];
  liens: readonly LienDuMonde[];
  /** Notable → page, dans la ville. */
  pages: ReadonlyMap<string, string>;
  /** Toutes les intrigues du monde, finies ou non. */
  affaires: readonly { seed: number; active: boolean; meneurs: readonly string[]; victimes: readonly string[] }[];
}

interface QuiVend {
  worldId: string;
  campaignId: string;
  callerId: string;
  playerEntityId: string;
}

export interface Marche {
  faits: FaitSu[];
  acheteur: Acheteur;
  actes: ActePourLeRenom[];
  registre: RegistreDuSavoir;
  torts: WrongsBlockData | null;
}

/** Un proche, ou celui qu'on sert : on ne le vend pas. */
const NE_SE_VENDENT_PAS = new Set(["parent_of", "sibling_of", "half_sibling_of", "married_to", "partner_of", "adopted_by", "step_parent_of", "friend_of", "serves", "loves"]);
const EN_VEUT = new Set(["rival_of", "hates"]);
const SERT = new Set(["member_of", "serves", "leads"]);
const PERSONNES = new Set(["character", "npc"]);

const heureDe = (s: SceneState) => s.time.day * 24 + s.time.hour;
/** Un secret confié : la dernière couche d'une réponse vraie (§B4.3), ou l'aveu de la personne sur elle-même. */
const estConfie = (d: EtapeDite) => !d.menti && ((d.cle.startsWith("ent-") && d.etape === 2) || (d.cle === "self" && d.etape >= 1));

/** Tout ce que le personnage sait et qui pourrait se vendre, du plus pesant au plus léger. */
function faitsDuPersonnage(m: MondeDuMarche, l: { facettes: readonly { entityId: string; facet: string }[]; blocs: readonly BlockRow[]; torts: WrongsBlockData | null }): FaitSu[] {
  const heure = heureDe(m.scene);
  const nomDe = (id: string) => m.entites.get(id)?.name ?? null;
  const victimesDe = (id: string) => (l.torts?.live ?? []).filter((t) => t.authorId === id).map((t) => t.victimId);

  const confies = new Map<string, number>();
  for (const c of m.scene.conversations ?? []) {
    for (const d of c.dites.filter(estConfie)) {
      const sur = d.cle === "self" ? c.avec : d.cle.slice(4);
      const dit = c.derniere.day * 24 + c.derniere.hour;
      confies.set(sur, Math.max(dit, confies.get(sur) ?? -Infinity));
    }
  }
  const affaires = new Map<number, string>();
  for (const { entityId, facet } of l.facettes) {
    const seed = facet.startsWith("mark:") ? intrigueSeedOfSegment(facet.slice(5)) : null;
    if (seed !== null) affaires.set(seed, entityId);
    // Un secret lu sur la personne n'a pas d'heure de jeu : il vaut comme au premier jour.
    else confies.set(entityId, heure);
  }

  const secrets = [...confies].flatMap(([id, su]): FaitSu[] => {
    const e = m.entites.get(id);
    if (!e || !PERSONNES.has(e.kind) || id === m.playerEntityId) return [];
    return [{ cle: cleDeFait("secret", id), sorte: "secret", libelle: LIBELLE_DU_FAIT_FR.secret(e.name), sur: { id, nom: e.name }, victimes: victimesDe(id), fraicheur: fraicheurDUnSecret(heure - su) }];
  });
  const intrigues = [...affaires].flatMap(([seed, ou]): FaitSu[] => {
    const a = m.affaires.find((x) => x.seed === seed);
    const meneur = a?.meneurs.find((id) => nomDe(id) !== null && id !== m.playerEntityId);
    if (!a || !nomDe(ou)) return [];
    return [{ cle: cleDeFait("affaire", String(seed)), sorte: "affaire", libelle: LIBELLE_DU_FAIT_FR.affaire(nomDe(ou)!), sur: meneur ? { id: meneur, nom: nomDe(meneur)! } : null, victimes: a.victimes, fraicheur: a.active ? 1 : 0.3 }];
  });
  const siteId = m.scene.life?.settlement.siteId;
  const trafics = (m.scene.contactsDuMilieu ?? []).filter((c) => c.siteId === siteId).map((c): FaitSu => ({ cle: cleDeFait("trafic", c.entityId), sorte: "trafic", libelle: LIBELLE_DU_FAIT_FR.trafic(c.nom), sur: { id: c.entityId, nom: c.nom }, victimes: [], fraicheur: 1 }));
  const nouvelles = enAvanceIci(m.scene).map(({ nouvelle, dans }): FaitSu => ({ cle: cleDeFait("nouvelle", nouvelle.id), sorte: "nouvelle", libelle: LIBELLE_DU_FAIT_FR.nouvelle(nouvelle.ville), sur: null, victimes: [], fraicheur: fraicheurDUneNouvelle(dans), utile: nouvelleUtile(nouvelle.key) }));
  const pages = l.blocs.flatMap((b): FaitSu[] => {
    const nom = nomDe(b.entity_id);
    if (!nom) return [];
    if (b.block_type === "infobox" && zInfoboxBlockData.safeParse(b.data).data?.entries.some((e) => e.label === ETIQUETTE_DU_LIEU)) return [{ cle: cleDeFait("lieu", b.entity_id), sorte: "lieu", libelle: LIBELLE_DU_FAIT_FR.lieu(nom), sur: null, victimes: [], fraicheur: 1 }];
    // V4-45 : seule une preuve tranche ; une version entendue de plus ne vaut rien.
    if (b.block_type === "text" && b.visibility_level !== "gm" && zTextBlockData.safeParse(b.data).data?.segments.some((s) => s.id === "preuve")) return [{ cle: cleDeFait("recit", b.entity_id), sorte: "recit", libelle: LIBELLE_DU_FAIT_FR.recit(nom), sur: null, victimes: [], fraicheur: 1 }];
    return [];
  });
  return [...intrigues, ...secrets, ...trafics, ...nouvelles, ...pages];
}

function acheteurDe(m: MondeDuMarche): Acheteur {
  const { present } = m;
  const autre = (l: LienDuMonde) => (l.from === present.id ? l.to : l.to === present.id ? l.from : null);
  const lies = (types: ReadonlySet<string>) => new Set(m.liens.flatMap((l) => (types.has(l.type) && autre(l) ? [autre(l)!] : [])));
  const ville = m.scene.life?.locationId === m.scene.locationId ? m.scene.life.settlement : undefined;
  const notable = [...m.pages].find(([, page]) => page === present.id)?.[0] ?? present.id;
  const institution = ville ? institutionDeLaPersonne(personneDeSociete({ seed: graineDeLaCondition(ville, notable), archetype: present.archetype }, ville), ville) : null;
  return {
    id: present.id,
    siens: lies(NE_SE_VENDENT_PAS),
    rivaux: lies(EN_VEUT),
    groupes: groupesDe({
      archetype: present.archetype,
      ville: m.cityId ?? m.scene.locationId,
      factions: m.liens.filter((l) => l.from === present.id && SERT.has(l.type) && m.entites.get(l.to)?.kind === "faction").map((l) => ({ id: l.to, nom: m.entites.get(l.to)!.name })),
      institution: institution ? { cle: institution.key, nom: INSTITUTIONS[institution.key].nom } : null,
    }),
  };
}

/** V5-29 : s'entraîne-t-on dans ce jeu de règles ? (La chaîne du ruleset est relue, le reste tient cinq minutes en mémoire.) */
export async function enseigneIci(supabase: TypedClient, p: Pick<QuiVend, "campaignId">): Promise<boolean> {
  const rulesetId = await rulesetDeLaCampagne(supabase, p.campaignId);
  return rulesetId !== null && (await competencesDuRuleset(supabase, rulesetId)) !== null;
}

/** Sans une heure de pratique, elle n'aurait rien à enseigner : le renom ne se dépense pas pour rien. */
async function saitQuelqueChose(supabase: TypedClient, campaignId: string, id: string): Promise<boolean> {
  const etat = await getRuntimeState(supabase, id, campaignId);
  return Object.keys(zRuntimeState.safeParse(etat?.state).data?.practice?.hours ?? {}).length > 0;
}

export async function lireLeMarche(supabase: TypedClient, p: QuiVend, m: MondeDuMarche): Promise<Marche> {
  const pages = m.connues.filter((e) => e.kind === "event" || e.kind === "location").map((e) => e.id);
  const ids = [...new Set([...pages, ...(m.cityId ? [m.cityId] : [])])];
  const [facettes, blocs, hautsFaits] = await Promise.all([
    listSecretFacetDiscoveries(supabase, { campaignId: p.campaignId, userId: p.callerId }),
    ids.length > 0 ? listBlocksByTypesForEntities(supabase, ids, ["text", "infobox", "wrongs"]) : Promise.resolve([]),
    listPcDeeds(supabase, { campaignId: p.campaignId, subjectEntityId: p.playerEntityId }),
  ]);
  const torts = zWrongsBlockData.safeParse(blocs.find((b) => b.entity_id === m.cityId && b.block_type === "wrongs")?.data).data ?? null;
  return {
    faits: faitsDuPersonnage(m, { facettes, blocs, torts }),
    acheteur: acheteurDe(m),
    actes: hautsFaits.map((d) => ({ kind: d.kind, victimId: d.victimEntityId, factionId: d.factionEntityId, witnessIds: d.witnessIds, isTrue: d.isTrue })),
    registre: m.scene.savoir ?? REGISTRE_VIDE,
    torts,
  };
}

const renoms = (marche: Marche) => marche.acheteur.groupes.map((groupe) => ({ groupe, renom: renomAupresDe(groupe, marche.acheteur, marche.registre, marche.actes) })).filter((x) => x.renom > 0);

/** Les deux sujets que le savoir et le renom ouvrent auprès de cette personne. */
export function sujetsDuMarche(marche: Marche): ("offer" | "ask")[] {
  return [...(marche.faits.length > 0 ? (["offer"] as const) : []), ...(renoms(marche).length > 0 ? (["ask"] as const) : [])];
}

/** La liste qui s'ouvre sous l'un des deux ; `null` : il n'y a rien à montrer. */
export function sousListe(cle: "offer" | "ask", marche: Marche, lecons: boolean): { sujets: Sujet[]; note: string } | null {
  if (cle === "offer") {
    const vendus = new Set(marche.registre.ventes.map((v) => v.fait));
    return marche.faits.length === 0 ? null : { note: NOTE_DE_L_OFFRE_FR, sujets: marche.faits.slice(0, 12).map((f) => ({ cle: f.cle, libelle: f.libelle, etat: vendus.has(f.cle) ? "aborde" : "neuf" })) };
  }
  const avec = renoms(marche);
  if (avec.length === 0) return { sujets: [], note: RIEN_A_DEMANDER_FR };
  // Une leçon ne se demande que dans un jeu de règles où l'on s'entraîne.
  const cles = (Object.keys(DEMANDES_FR) as CleDeDemande[]).filter((c) => c !== "ask-lecon" || lecons);
  return { note: noteDuRenom(avec.map((x) => ({ nom: x.groupe.nom, renom: x.renom }))), sujets: cles.map((c) => ({ cle: c, libelle: `${DEMANDES_FR[c]} (${COUT_DES_DEMANDES[c.slice(4) as SorteDeDemande]} de renom)`, etat: "neuf" })) };
}

/** Ce qu'un marché a décidé et déjà écrit ; la conversation le dit, et range la scène. */
export interface MarcheJoue {
  /** Dans la bouche de la personne. */
  dit: string;
  /** Hors des guillemets : ce que le personnage gagne ou dépense. */
  suite: string | null;
  /** Ce qui change dans la scène, appliqué quand la conversation s'y range. */
  surLaScene: (s: SceneState) => SceneState;
  attitude: { axe: "trust_distrust" | "friendship_hostility"; delta: number; cause: string } | null;
  /** Une page que la réponse fait connaître. */
  decouvre: string | null;
  pourLeMj: Record<string, unknown>;
}

const RIEN_NE_CHANGE = (s: SceneState) => s;
const joue = (dit: string, issue: string, plus: Partial<MarcheJoue> = {}): MarcheJoue => ({ dit, suite: null, surLaScene: RIEN_NE_CHANGE, attitude: null, decouvre: null, ...plus, pourLeMj: { issue, ...plus.pourLeMj } });

type EnJeu = QuiVend & { sessionId: string; eventId: string };

export async function jouerLeMarche(supabase: TypedClient, p: EnJeu, m: MondeDuMarche, cle: CleDeSujet, lireSecretDe: (entiteId: string) => Promise<string | null>): Promise<MarcheJoue> {
  const marche = await lireLeMarche(supabase, p, m);
  const reponse = (sorte: keyof typeof REPONSES_FR): string => {
    const choix = REPONSES_FR[sorte];
    return choix[deriveSeed(m.graine, "marche", m.present.id, cle, String(heureDe(m.scene))) % choix.length]!;
  };
  return cle.startsWith("fact-") ? jouerLaVente(supabase, p, m, marche, cle, reponse) : jouerLaDemande(supabase, p, m, marche, cle.slice(4) as SorteDeDemande, reponse, lireSecretDe);
}

type Reponse = (sorte: keyof typeof REPONSES_FR) => string;

async function jouerLaVente(supabase: TypedClient, p: EnJeu, m: MondeDuMarche, marche: Marche, cle: string, reponse: Reponse): Promise<MarcheJoue> {
  // Une clé reçue de l'écran ne vaut que pour ce que le personnage sait vraiment.
  const fait = marche.faits.find((f) => f.cle === cle);
  if (!fait) return joue(reponse("indifferent"), "inconnu");
  const vente = vendre(fait, marche.acheteur, marche.registre);
  if (vente.issue === "protege") {
    const soi = fait.sur!.id === m.present.id;
    await livrer(supabase, p, m, fait);
    return joue(reponse(soi ? "soi" : "protege"), "protege", { pourLeMj: { apprend: fait.sur!.id }, attitude: { axe: "friendship_hostility", delta: -8, cause: soi ? "a voulu vendre son secret" : "a voulu vendre l'un des siens" } });
  }
  if (vente.issue !== "achete") return joue(reponse(vente.issue), vente.issue);

  const { groupe, cp, renom } = vente;
  if (cp > 0) {
    const system = await readCurrencySystemForEntity(supabase, { entityId: p.playerEntityId, campaignId: p.campaignId });
    const paye = await changeCurrency(supabase, { entityId: p.playerEntityId, delta: Object.fromEntries(splitCp(cp).map((x) => [x.coin, x.amount])), actorUserId: p.callerId, system });
    // Sans paiement, pas de vente : le personnage garde son savoir.
    if ("error" in paye) throw new Error(`Vente d'un savoir impayée : ${paye.error}`);
  }
  if (m.present.aUneFiche) {
    await insertNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.playerEntityId, facts: [{ knowerId: m.present.id, facet: `sold:${fait.cle}`, claim: `a échangé ce qu'il savait : ${fait.libelle}`.slice(0, 300), isTrue: true, source: "told", toldById: null }], sourceEventId: p.eventId });
    if (fait.sur && fait.victimes.length > 0) {
      await eclairerLesTorts(supabase, { worldId: p.worldId, campaignId: p.campaignId, sessionId: p.sessionId, callerId: p.callerId, placeId: m.scene.locationId, week: weekOfDay(m.scene.time.day), victimes: fait.victimes, apprend: m.present.id, auteur: fait.sur.id });
    }
  }
  const apprend = fait.sur !== null && lApprend({ graine: m.graine, fait: fait.cle, groupe });
  if (apprend) await livrer(supabase, p, m, fait);

  const nouvelle = fait.sorte === "nouvelle" ? (m.scene.nouvellesSues ?? []).find((n) => cleDeFait("nouvelle", n.id) === fait.cle) : undefined;
  const heure = heureDe(m.scene);
  const prix = formatCpFr(cp);
  return joue(cp > 0 ? reponse("achete_pieces").replace("{prix}", prix) : reponse("achete_renom"), "achete", {
    suite: cp > 0 ? SUITES_FR.gain(m.present.name, prix) : SUITES_FR.renom(groupe.nom, renom),
    attitude: { axe: "trust_distrust", delta: 4, cause: "lui a appris quelque chose d'utile" },
    surLaScene: (s) => ({
      ...s,
      savoir: noterLaVente(s.savoir ?? REGISTRE_VIDE, { fait: fait.cle, groupe: groupe.cle, heure, renom }),
      ...(nouvelle && m.cityId ? { nouvellesSues: marquerLAnnonce(s.nouvellesSues ?? [], nouvelle.id, m.cityId) } : {}),
    }),
    pourLeMj: { groupe: groupe.nom, raison: groupe.genre, ...(apprend ? { apprend: fait.sur!.id } : {}) },
  });
}

/**
 * La personne vendue l'apprend : une trahison dans la réputation du personnage,
 * que personne d'autre n'a vue, et le tort qui en naît (V4-237) : elle y
 * répondra comme à tout autre tort.
 */
async function livrer(supabase: TypedClient, p: EnJeu, m: MondeDuMarche, fait: FaitSu): Promise<void> {
  if (!fait.sur || !m.entites.has(fait.sur.id)) return;
  await ecrireHautsFaits(
    supabase,
    { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.eventId, callerId: p.callerId, pcEntityId: p.playerEntityId, pcName: m.entites.get(p.playerEntityId)?.name ?? "Le personnage", placeId: m.scene.locationId, hour: heureDe(m.scene), presentIds: fait.sur.id === m.present.id ? [fait.sur.id] : [], anonymousWitnesses: 0 },
    [{ kind: "trahison", gravity: "notable", victimId: fait.sur.id, victimLabel: fait.sur.nom, victimeTemoin: true, phrase: `a vendu ce que cachait ${fait.sur.nom}` }]
  );
}

type Accord = Pick<MarcheJoue, "dit"> & Partial<Pick<MarcheJoue, "decouvre" | "surLaScene" | "suite">>;

async function jouerLaDemande(supabase: TypedClient, p: EnJeu, m: MondeDuMarche, marche: Marche, quoi: SorteDeDemande, reponse: Reponse, lireSecretDe: (entiteId: string) => Promise<string | null>): Promise<MarcheJoue> {
  const { acheteur, registre, actes } = marche;
  // Le groupe où l'on a le plus de renom d'abord ; le premier qui a de quoi répondre paie.
  const groupes = renoms(marche).sort((a, b) => b.renom - a.renom).map((x) => x.groupe);
  let refus: "sans_renom" | "plafond" | "rien" = "sans_renom";
  for (const groupe of groupes) {
    const juge = (disponible: boolean) => demander({ quoi, groupe, personne: acheteur, registre, actes, disponible });
    const possible = juge(true);
    if (possible.issue !== "accorde") {
      if (refus === "sans_renom") refus = possible.issue === "plafond" ? "plafond" : refus;
      continue;
    }
    const accord = await ceQuElleDonne(supabase, p, m, marche, groupe, quoi, lireSecretDe);
    if (!accord) {
      refus = "rien";
      continue;
    }
    const depense = { personne: acheteur.id, groupe: groupe.cle, quoi, cout: possible.cout, heure: heureDe(m.scene) };
    const autre = accord.surLaScene ?? RIEN_NE_CHANGE;
    return joue(accord.dit, "accorde", {
      suite: [SUITES_FR.depense(groupe.nom, possible.cout), accord.suite].filter((x) => x).join(" "),
      decouvre: accord.decouvre ?? null,
      surLaScene: (s) => autre({ ...s, savoir: noterLaDepense(s.savoir ?? REGISTRE_VIDE, depense) }),
      pourLeMj: { groupe: groupe.nom, quoi },
    });
  }
  return joue(reponse(refus), refus);
}

/** Ce que cette personne peut donner au nom de ce groupe ; `null` : rien de tel. Le même groupe ne donne pas deux fois la même chose. */
async function ceQuElleDonne(supabase: TypedClient, p: EnJeu, m: MondeDuMarche, marche: Marche, groupe: Groupe, quoi: SorteDeDemande, lireSecretDe: (entiteId: string) => Promise<string | null>): Promise<Accord | null> {
  const { registre } = marche;
  switch (quoi) {
    case "secret": {
      if (registre.depenses.some((d) => d.groupe === groupe.cle && d.quoi === "secret")) return null;
      if (groupe.institution) return { dit: ACCORDS_FR.secret_institution(groupe.nom, INSTITUTIONS[groupe.institution].interet) };
      if (groupe.genre === "faction") {
        const secret = await lireSecretDe(groupe.cle.slice("faction:".length));
        return secret ? { dit: ACCORDS_FR.secret_faction(secret) } : null;
      }
      // Ce que son métier lui fait entendre : un tort dont personne ne connaît l'auteur.
      const tort = (marche.torts?.live ?? []).find((t) => t.authorId !== null && t.authorId !== p.playerEntityId && t.knownBy.length === 0 && m.entites.has(t.victimId));
      return tort ? { dit: ACCORDS_FR.secret_tort(m.entites.get(tort.victimId)!.name), decouvre: tort.victimId } : null;
    }
    case "adresse": {
      const connus = new Set(m.connues.map((e) => e.id));
      const inconnus = m.liens.filter((l) => l.to === m.cityId && (l.type === "part_of" || l.type === "located_in") && m.entites.get(l.from)?.kind === "location" && !connus.has(l.from) && l.from !== m.scene.locationId);
      // Un lieu que la ville cache vaut mieux qu'une échoppe de plus.
      const [lieu] = inconnus.sort((a, b) => Number(b.secret) - Number(a.secret) || deriveSeed(m.graine, "adresse", groupe.cle, a.from) - deriveSeed(m.graine, "adresse", groupe.cle, b.from));
      return lieu ? { dit: ACCORDS_FR.adresse(m.entites.get(lieu.from)!.name), decouvre: lieu.from } : null;
    }
    case "service": {
      const affaire = m.cityId ? m.scene.justice?.[m.cityId] : undefined;
      if (!affaire || affaire.delit === "murder" || !peutClasserUneAffaire(groupe)) return null;
      return {
        dit: ACCORDS_FR.service,
        surLaScene: (s) => {
          const { justice, ...reste } = s;
          const autres = sansLAffaire(justice, m.cityId!);
          return autres ? { ...reste, justice: autres } : reste;
        },
      };
    }
    case "recette": {
      if (!donneDesRecettes(groupe)) return null;
      const ctx = await resolveCharacterActionContext(supabase, p.playerEntityId, p.campaignId, "fr");
      const recette = ctx ? await recetteADonner(supabase, { rulesetId: ctx.rulesetId, graine: deriveSeed(m.graine, "recette", groupe.cle), connues: registre.recettes }) : null;
      return recette ? { dit: ACCORDS_FR.recette(recette.nom), suite: SUITES_FR.recette(recette.nom), surLaScene: (s) => ({ ...s, savoir: retenirLaRecette(s.savoir ?? REGISTRE_VIDE, recette.cle) }) } : null;
    }
    case "lecon":
      // V5-29 : la dépense notée ouvre sa porte ; l'entraînement la relit. Sans classes seulement, et de qui a quelque chose à apprendre.
      return m.present.aUneFiche && (await enseigneIci(supabase, p)) && (await saitQuelqueChose(supabase, p.campaignId, m.present.id)) ? { dit: ACCORDS_FR.lecon } : null;
  }
}
