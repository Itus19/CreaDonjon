import { beforeEach, describe, expect, it, vi } from "vitest";
import fr from "@/messages/fr.json";
import { aQuiParle, demandeDuTravail } from "@/src/core/rules/quetesDuTour";
import { SUJETS_FIXES_FR } from "@/src/i18n/conversationFr";
import { accentsDuMonde, type Accent } from "@/src/core/plume/accents";
import type { VoixEcrites } from "@/src/core/plume/voix";
import { defaultRuntimeState } from "@/src/core/schemas/runtimeState";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CleDeSujet, EchangeDuTour } from "@/src/core/rules/conversation";
import type { KnowledgeFact } from "@/src/core/rules/npcKnowledge";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { fonder } from "@/src/core/rules/compagnie";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { DEFAULT_PRICE_LIST_BLOCK_DATA } from "@/src/core/schemas/blocks/priceList";

/** V4-228 — Câblage de la conversation, avec l'exemple complet de `specs/module-joueur-et-solo.md` §B4.9. Les règles sont testées dans `src/core/rules/`. */

vi.mock("server-only", () => ({}));

const PJ = "b0000000-0000-4000-8000-00000000000a";
const BRAN = "b0000000-0000-4000-8000-000000000001";
const MABELLE = "b0000000-0000-4000-8000-000000000002";
const CORVIN = "b0000000-0000-4000-8000-000000000003";
const CHAUDRON = "b0000000-0000-4000-8000-000000000004";
const VILLE = "b0000000-0000-4000-8000-000000000005";
const LAVOIR = "b0000000-0000-4000-8000-000000000006";
const ODON = "b0000000-0000-4000-8000-000000000007";

let scene: SceneState;
let presents: PresentQuiParle[];
let connus: Set<string>;
let blocs: { id: string; entity_id: string; block_type: string; data: unknown; display: unknown; display_order: number; visibility_level: string; visibility_scope_id: null; version: number }[];
let relations: { source_entity_id: string; target_entity_id: string; relation_type: string; visibility_level: string }[];
let proches: Map<string, { id: string; label: string }[]>;
let vraisNoms: Map<string, string>;
let modele: boolean;
let de20: number;
let lectures: string[];
let temoignages: { informant_id: string; about_id: string; claim: string }[];
let attitudes: { de: string; deltas: Record<string, number> }[];
const noms = new Map<string, { name: string; kind: string }>();

vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => (lectures.push("droits"), true) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (scene = zSceneState.parse(p.state) as SceneState) }));
vi.mock("@/src/server/services/lesPresents", () => ({ quiPeutParler: () => presents.map((p) => p.id), lireLesPresents: async () => presents }));
vi.mock("@/src/server/services/tableSettings", () => ({ readReglagesDeLaParole: async () => ({ graine: 42, voix }) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesForWorld: async () => [...noms].map(([id, e]) => ({ id, name: e.name, slug: `page-${e.name}`, entity_kind: e.kind })) }));
vi.mock("@/src/server/repos/entityDiscoveries", () => ({ listDiscoveriesForUser: async () => new Map([...connus].map((id) => [id, "mentioned"])) }));
vi.mock("@/src/server/repos/entityTrueNames", () => ({ listTrueNamesForEntities: async (_s: unknown, ids: string[]) => ids.flatMap((entityId) => (vraisNoms.has(entityId) ? [{ entityId, trueName: vraisNoms.get(entityId)!, trueAliases: [] }] : [])) }));
vi.mock("@/src/server/repos/relations", () => ({ listAllRelationsForWorld: async () => relations, listNotablePagesForCity: async () => new Map() }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
  listBlocksOfTypeForWorld: async (_s: unknown, _w: string, types: string[]) => blocs.filter((b) => types.includes(b.block_type)),
}));
vi.mock("@/src/server/repos/npcKnowledge", () => ({ insertNpcKnowledge: async (_s: unknown, p: { facts: KnowledgeFact[] }) => { for (const f of p.facts) (presents.find((x) => x.id === f.knowerId)!.sait as KnowledgeFact[]).push(f); } }));
vi.mock("@/src/server/repos/aiProposals", () => ({ insertAiProposal: async () => ({ id: "prop" }) }));
vi.mock("@/src/server/services/accents", () => ({ accentEntendu: async () => accent }));
vi.mock("@/src/server/repos/pcTitles", () => ({ listPcTitles: async () => surnoms }));
vi.mock("@/src/server/services/absents", () => ({ absentsDontParler: async () => [{ id: "notable:ville:3", notableId: "notable:ville:3", label: "garde, d'âge mûr" }] }));
vi.mock("@/src/server/services/famillesDeLaScene", () => ({ prochesDontParler: async () => ({ proches, foyers: new Map() }) }));
vi.mock("@/src/server/services/visibility", () => ({ buildViewerForWorld: async () => ({ kind: "gm" }) }));
vi.mock("@/src/server/services/turnContext", () => ({
  knownAsByTarget: async () => new Map(),
  lecteursDuTour: () => ({ joueur: "joueur", mj: "mj" }),
  // Ce que chaque lecteur voit se teste avec `turnContext` ; ici, `data` porte les deux.
  firstParagraphByEntity: (l: typeof blocs) => new Map(l.flatMap((b) => ((b.data as { lu?: string }).lu ? [[b.entity_id, (b.data as { lu: string }).lu]] : []))),
  secretsByEntity: (l: typeof blocs) => new Map(l.flatMap((b) => ((b.data as { secret?: string }).secret ? [[b.entity_id, (b.data as { secret: string }).secret]] : []))),
}));
vi.mock("@/src/server/services/parolesDuTour", () => ({ legendesDeLaVille: async () => ({ presentYear: 800, legendes: [] }), vieDeLAbsent: async () => ({ archetype: "artisan", agenda: [] }) }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string; sourceEventId: string }) => { expect(p.sourceEventId).toBe("tour"); connus.add(p.entityId); } }));
vi.mock("@/src/server/services/testimony", () => ({ TEMOIGNAGES_LABEL: "Témoignages", noterTemoignage: async (_s: unknown, p: { propose: (typeof temoignages)[number] }) => (temoignages.push(p.propose), { ok: true, entityId: p.propose.about_id }) }));
vi.mock("@/src/server/services/nomPourLaTable", () => ({
  revelerNomsDits: async (_s: unknown, p: { texte: string; trueNames: { entityId: string; trueName: string }[] }) => {
    for (const n of p.trueNames) if (p.texte.includes(n.trueName)) { noms.set(n.entityId, { name: n.trueName, kind: "character" }); vraisNoms.delete(n.entityId); presents = presents.map((x) => (x.id === n.entityId ? { ...x, name: n.trueName } : x)); }
  },
}));
vi.mock("@/src/server/services/sceneSketches", () => ({ promoteSketch: async () => ({ ok: false }), revelerEsquissesNommees: async () => [] }));
vi.mock("@/src/server/services/aveux", () => ({ appliquerAveu: async () => ({ ok: true }) }));
vi.mock("@/src/server/services/reputation", () => ({ raconterSaReputation: async () => 1 }));
vi.mock("@/src/server/services/psyche", () => ({ addAttitudeEvent: async (_s: unknown, p: { sourceEntityId: string; deltas: Record<string, number>; origin: string }) => (expect(p.origin).toBe("system"), attitudes.push({ de: p.sourceEntityId, deltas: p.deltas }), { ok: true }) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ sheet: { passives: { insight: { value: 13 } } } }) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de20 - 1 } }));

// V4-275 : ce que le marché du savoir lit et écrit.
let facettes: { entityId: string; facet: string }[] = [];
let actes: Record<string, unknown>[] = [];
let ecrits: { bourse: Record<string, number>[]; hautsFaits: { kind: string; victimId: string | null; phrase?: string }[]; torts: { apprend: string; auteur: string }[] };
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listSecretFacetDiscoveries: async () => facettes }));
vi.mock("@/src/server/repos/pcDeeds", () => ({ listPcDeeds: async () => actes }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => ({}) }));
const sansClasses = { oui: false, heures: {} as Record<string, number> };
vi.mock("@/src/server/services/memoireDesRegles", async (original) => ({ ...(await original<object>()), rulesetDeLaCampagne: async () => "regles" }));
vi.mock("@/src/server/services/competencesDuRuleset", () => ({ competencesDuRuleset: async () => (sansClasses.oui ? [] : null) }));
vi.mock("@/src/server/repos/runtimeState", () => ({ getRuntimeState: async () => ({ state: { ...defaultRuntimeState(), practice: { hours: sansClasses.heures } } }) }));
vi.mock("@/src/server/services/fabrication", () => ({ recetteADonner: async (_s: unknown, p: { connues: string[] }) => (p.connues.includes("potion-of-climbing") ? null : { cle: "potion-of-climbing", nom: "Potion d'escalade" }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async (_s: unknown, p: { sessionEventId: string }, faits: typeof ecrits.hautsFaits) => (expect(p.sessionEventId).toBe("tour"), ecrits.hautsFaits.push(...faits), faits.length) }));
vi.mock("@/src/server/services/intrigues", () => ({ eclairerLesTorts: async (_s: unknown, p: { apprend: string; auteur: string }) => (ecrits.torts.push({ apprend: p.apprend, auteur: p.auteur }), 1) }));
vi.mock("@/src/server/services/inventoryActions", () => ({ changeCurrency: async (_s: unknown, p: { delta: Record<string, number> }) => (ecrits.bourse.push(p.delta), { block: {} }) }));

const { preparerLaConversation, jouerLEchange, suiteDeLaConversation } = await import("./conversation");
let voix: VoixEcrites = "marquees";
let accent: Accent | null = null;
let surnoms: { id: string; cityEntityId: string; title: string; deedId: string }[] = [];
const supabase = {} as SupabaseClient<Database>;
const base = { worldId: "w", campaignId: "c", callerId: "u", playerEntityId: PJ };
const personne = (id: string, name: string, extra: Partial<PresentQuiParle> = {}): PresentQuiParle => ({ id, name, archetype: "personnel_de_lieu", poles: [], motive: null, ressenti: {}, facade: null, objets: [], peutRecevoir: true, parle: null, parlerDejaEntendu: true, aUneFiche: true, confidences: [], sait: [], ...extra });
const bloc = (entity_id: string, block_type: string, data: unknown, visibility_level = "gm", label = "") => ({ id: `${entity_id}-${block_type}-${blocs.length}`, entity_id, block_type, data, display: { label }, display_order: 0, visibility_level, visibility_scope_id: null, version: 1 });
const lien = (source_entity_id: string, relation_type: string, target_entity_id: string, visibility_level = "public") => ({ source_entity_id, relation_type, target_entity_id, visibility_level });
const metier = (valeur: string) => ({ __v: 1, entries: [{ label: "Métier", value: valeur }] });

const preparer = (text: string, sujet: { npcId: string; cle: CleDeSujet | null } | null = null) => preparerLaConversation(supabase, { ...base, text, sujet, avecModele: async () => modele });
const echangeDe = async (text: string, sujet: Parameters<typeof preparer>[1] = null) => {
  const r = await preparer(text, sujet);
  if (r?.kind !== "echange") throw new Error(`pas un échange : ${JSON.stringify(r)}`);
  return r;
};
const jouer = async (echange: EchangeDuTour) => {
  const r = await jouerLEchange(supabase, { ...base, sessionId: "s", eventId: "tour", text: "…" }, { scene, presents, echange });
  scene = { ...scene, time: { ...scene.time, minute: scene.time.minute + echange.minutes } };
  return r!;
};
const dire = async (text: string, sujet: Parameters<typeof preparer>[1] = null) => jouer((await echangeDe(text, sujet)).echange);
const sujetsDe = async (npcId: string) => {
  const r = await preparer("…", { npcId, cle: null });
  if (r?.kind !== "sujets") throw new Error("pas de liste");
  return r;
};

beforeEach(() => {
  facettes = [];
  actes = [];
  ecrits = { bourse: [], hautsFaits: [], torts: [] };
  scene = { ...emptyScene(CHAUDRON, { day: 3, hour: 10, minute: 0 }), life: { locationId: CHAUDRON, placeType: "inn", cityId: VILLE, workers: [], agenda: [], regime: null, computed: [], news: [], settlement: { __v: 1, seed: 5, population: 900, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] } } } as unknown as SceneState;
  noms.clear();
  for (const [id, name, kind] of [[PJ, "Aldric", "character"], [BRAN, "L'aubergiste", "character"], [MABELLE, "Mabelle", "character"], [CORVIN, "Corvin", "character"], [ODON, "Odon", "character"], [CHAUDRON, "Le Chaudron", "location"], [VILLE, "Gué", "location"], [LAVOIR, "Le Lavoir", "location"]] as const) noms.set(id, { name, kind });
  // Il penche fort vers la dissimulation (§B4.9, quatrième échange).
  presents = [personne(BRAN, "L'aubergiste", { poles: [{ key: "frankness_concealment", value: -60 }] })];
  connus = new Set([MABELLE, CHAUDRON]);
  vraisNoms = new Map([[BRAN, "Bran"]]);
  relations = [lien(BRAN, "works_at", CHAUDRON), lien(MABELLE, "serves", BRAN), lien(CHAUDRON, "part_of", VILLE), lien(LAVOIR, "part_of", VILLE), lien(MABELLE, "works_at", LAVOIR), lien(MABELLE, "hates", CORVIN)];
  blocs = [];
  blocs = [
    bloc(BRAN, "infobox", metier("aubergiste"), "public"),
    bloc(MABELLE, "infobox", metier("lavandière"), "public"),
    bloc(CHAUDRON, "text", { lu: "Une salle basse.", secret: "Une trappe mène aux caves." }, "public"),
    bloc(CHAUDRON, "price_list", { ...DEFAULT_PRICE_LIST_BLOCK_DATA, offers: [{ id: "soupe", label: "Soupe aux choux", group: "mains", price: { amount: 2, coin: "cp" } }] }, "public"),
  ];
  proches = new Map();
  modele = false;
  voix = "marquees";
  accent = null;
  surnoms = [];
  de20 = 9;
  lectures = [];
  temoignages = [];
  attitudes = [];
});

/** Bran doit de l'argent à Corvin : ils tiennent tous deux un rôle dans une affaire que Bran mène. */
const uneAffaire = () => blocs.push(bloc(VILLE, "intrigue", { __v: 1, templateKey: "complot_contre_le_pouvoir", siteId: VILLE, roles: { instigateur: BRAN, cible: CORVIN }, seed: 1, status: "active", stage: 0, stageEndsWeek: 4, startedWeek: 0, endedWeek: null }));

describe("l'exemple de la spécification (§B4.9)", () => {
  it("se joue de bout en bout, et se rejoue à l'identique", async () => {
    uneAffaire();
    const depart = structuredClone({ scene, presents, connus, vraisNoms, noms: [...noms] });

    const partie = async () => {
      const dit: string[] = [];
      // 1. « Qui es-tu », choisi dans la liste : l'aubergiste devient Bran.
      dit.push((await dire("Qui es-tu", { npcId: BRAN, cle: "self" })).texte);
      expect(presents[0]!.name).toBe("Bran");
      expect(attitudes).toEqual([{ de: BRAN, deltas: { interest_indifference: 2 } }]);

      // 2. La phrase tapée ; le lavoir devient connu de nom, et Bran s'en souvient.
      dit.push((await dire("Je demande à Bran où est Mabelle")).texte);
      expect(connus.has(LAVOIR)).toBe(true);
      expect(temoignages.at(-1)).toMatchObject({ informant_id: BRAN, about_id: MABELLE });
      expect(presents[0]!.sait.map((k) => k.facet)).toContain(`asked:ent-${MABELLE}-1`);
      expect(presents[0]!.sait.at(-1)!.claim).toBe("a posé des questions à Bran au sujet de Mabelle");

      // 3. Insister : il hésite ; l'Influence réussie le fait parler, et nomme Corvin.
      const insister = await echangeDe("Mabelle", { npcId: BRAN, cle: `ent-${MABELLE}` });
      expect(insister.hesite).toMatch(/^Bran hésite : « .+ »$/);
      expect(connus.has(CORVIN)).toBe(false);
      dit.push((await jouer({ ...insister.echange, influence: "reussie" })).texte);
      expect(connus.has(CORVIN)).toBe(true);
      expect((await sujetsDe(BRAN)).conversation.sujets).toContainEqual({ cle: `ent-${CORVIN}`, libelle: "Corvin", etat: "neuf" });

      // 4. Corvin : Bran a quelque chose à protéger et dissimule ; il ment, et cela s'entend.
      const corvin = await dire("Corvin", { npcId: BRAN, cle: `ent-${CORVIN}` });
      dit.push(corvin.texte);
      expect(corvin.texte).toMatch(/Quelque chose sonne faux\.$/);
      expect(corvin.pourLeMj).toMatchObject({ issue: "ment", couche: "ouverte", mensonge: { tromperie: 9, intuition: 13, decele: true } });
      expect(JSON.stringify(corvin.auJournal)).not.toMatch(/ment"|ouverte|issue/);

      // 5. Un nom jamais entendu : la liste, sans tour, sans horloge ni patience.
      const avant = structuredClone(scene);
      const liste = await preparer("Je demande à Bran des nouvelles de la guilde des teinturiers");
      expect(liste).toMatchObject({ kind: "sujets", conversation: { npc: { id: BRAN, nom: "Bran" } } });
      expect(scene).toEqual(avant);
      expect(scene.conversations![0]).toMatchObject({ avec: BRAN, echanges: 4 });
      return dit;
    };

    const premiere = await partie();
    expect(premiere.slice(0, 3)).toEqual([
      expect.stringMatching(/^L'aubergiste se présente : « .*Je m'appelle Bran\. Aubergiste\..* »$/),
      expect.stringMatching(/^Bran répond : « .*Mabelle \? Lavandière\. Cette personne travaille à cet endroit : Le Lavoir\..* »$/),
      expect.stringMatching(/^Bran répond : « .*Mabelle déteste Corvin\..* »$/),
    ]);

    ({ scene, presents, connus, vraisNoms } = depart);
    noms.clear();
    for (const [id, e] of depart.noms) noms.set(id, e);
    attitudes = [];
    temoignages = [];
    expect(await partie()).toEqual(premiere);
  });
});

describe("la liste des sujets", () => {
  it("ne montre jamais une personne que le personnage n'a pas entendue nommer, ni ce qui est tu", async () => {
    uneAffaire();
    blocs.push(bloc(MABELLE, "text", { secret: "Elle a volé la caisse." }));
    const r = await sujetsDe(BRAN);
    expect(r.conversation.sujets.map((s) => s.libelle)).toEqual(["Qui es-tu", "Ton métier", "Ce lieu", "Les nouvelles", "Le commerce", "Du travail", "Mabelle"]);
    expect(r.conversation.sujets.every((s) => Object.keys(s).sort().join() === "cle,etat,libelle")).toBe(true);
    const envoye = JSON.stringify(r);
    for (const tu of ["Corvin", "caisse", "trappe", "gardee", "reservee", "couche", "patience", "pouvoir"]) expect(envoye).not.toContain(tu);
  });

  it("un nom appris auprès de l'un devient un sujet auprès d'un autre", async () => {
    presents = [personne(BRAN, "Bran"), personne(ODON, "Odon", { archetype: "garde" })];
    relations.push(lien(ODON, "knows", LAVOIR));
    expect((await sujetsDe(ODON)).conversation.sujets.map((s) => s.libelle)).not.toContain("Le Lavoir");
    await dire("Je demande à Bran où est Mabelle");
    expect((await sujetsDe(ODON)).conversation.sujets.map((s) => s.libelle)).toContain("Le Lavoir");
  });

  it("un sujet abordé reste abordé, sans dire ce qui reste à apprendre", async () => {
    await dire("Mabelle", { npcId: BRAN, cle: `ent-${MABELLE}` });
    expect((await sujetsDe(BRAN)).conversation.sujets.at(-1)).toEqual({ cle: `ent-${MABELLE}`, libelle: "Mabelle", etat: "aborde" });
  });

  it("une clé que le personnage ne connaît pas ne passe pas : la liste revient", async () => {
    expect(await preparer("Corvin", { npcId: BRAN, cle: `ent-${CORVIN}` })).toMatchObject({ kind: "sujets" });
    expect(await preparer("x", { npcId: CORVIN, cle: "self" })).toBeNull();
  });
});

describe("la phrase tapée", () => {
  it("vaut le choix dans la liste : même échange, même réponse", async () => {
    presents = [personne(BRAN, "Bran")];
    const avant = structuredClone({ scene, presents });
    const tapee = await dire("Je demande à Bran où est Mabelle.");
    ({ scene, presents } = avant);
    expect((await dire("Mabelle", { npcId: BRAN, cle: `ent-${MABELLE}` })).texte).toBe(tapee.texte);
  });

  it("une phrase qui ne parle à personne ne lit rien", async () => {
    expect(await preparer("Je m'assieds près du feu.")).toBeNull();
    expect(lectures).toEqual([]);
  });

  it("« Du travail » choisi dans la liste joue le tour, sans rien lire de plus ; tapé, la phrase garde son chemin (V4-24)", async () => {
    expect((await sujetsDe(BRAN)).conversation.sujets).toContainEqual({ cle: "quest", libelle: "Du travail", etat: "neuf" });
    expect(await preparer("Je parle à L'aubergiste : Du travail.", { npcId: BRAN, cle: "quest" })).toEqual({ kind: "tour" });
    expect(await preparer("Je demande à l'aubergiste s'il a du travail")).toBeNull();
    // La phrase que l'écran envoie est bien celle que les quêtes du tour reconnaissent.
    const phrase = fr.solo.conversation.phrases.neuf.replace("{nom}", "L'aubergiste").replace("{sujet}", SUJETS_FIXES_FR.quest);
    expect(demandeDuTravail(phrase)).toBe(true);
    expect(aQuiParle(phrase, [{ id: "autre", name: "Mabelle" }, { id: BRAN, name: "L'aubergiste" }])).toBe(BRAN);
  });

  it("une question ouverte va au modèle s'il y en a un ; sinon la liste. Un sujet non reconnu : la liste, toujours", async () => {
    presents = [personne(BRAN, "Bran")];
    expect(await preparer("Je demande à Bran s'il a peur du noir")).toMatchObject({ kind: "sujets" });
    expect(await preparer("Je parle à Bran")).toMatchObject({ kind: "sujets" });
    modele = true;
    expect(await preparer("Je demande à Bran s'il a peur du noir")).toBeNull();
    expect(await preparer("Je parle à Bran")).toMatchObject({ kind: "sujets" });
    expect(await preparer("Je demande à Bran des nouvelles de la guilde des teinturiers")).toMatchObject({ kind: "sujets" });
    expect(await preparer("Je demande à Bran ce qu'il sait au sujet du trésor")).toMatchObject({ kind: "sujets" });
  });

  it("un habitant sans nom connu se demande encore comme avant (V4-22), et un travail qui n'existe pas se joue en tour", async () => {
    presents = [personne(BRAN, "Bran")];
    expect(await preparer("Je demande à Bran où est le garde")).toBeNull();
    expect(await preparer("Je demande du travail à Bran")).toBeNull();
  });

  it("aborder quelqu'un sans rien demander : la personne salue, à sa façon, et la liste suit", async () => {
    presents = [personne(BRAN, "Bran", { parle: { register: "familier", tics: [] } })];
    const r = await preparer("Je parle à Bran");
    expect(r).toMatchObject({ kind: "sujets", message: expect.stringMatching(/^Bran salue : « .+ » De quoi parler avec Bran/) });
    await dire("Je demande à Bran où est Mabelle");
    // La conversation est ouverte : on ne se salue plus.
    expect(await preparer("Je parle à Bran")).toMatchObject({ message: expect.stringMatching(/^De quoi parler/) });
  });

  describe("les voix (V4-309)", () => {
    const quiZozote = () => [personne(BRAN, "Sarrasin", { parle: { register: "bref", tics: [], voice: "lisp" } })];

    it("une personne qui zozote zozote dans sa réplique, jamais dans le récit autour, et la même réplique se redit pareil", async () => {
      presents = quiZozote();
      const avant = scene;
      const { texte } = await dire("…", { npcId: BRAN, cle: "trade" });
      const [autour, dite] = [texte.split("« ")[0]!, texte.split("« ")[1]!];
      expect(autour).toBe("Sarrasin montre ce qu'on trouve ici : ");
      expect(dite).toMatch(/On trouve izi : Soupe/);
      scene = avant;
      expect((await dire("…", { npcId: BRAN, cle: "trade" })).texte).toBe(texte);
    });

    it("au réglage « non », la réplique est intacte et une phrase dit la voix, la première fois seulement", async () => {
      presents = quiZozote();
      voix = "non";
      const premiere = (await dire("…", { npcId: BRAN, cle: "trade" })).texte;
      expect(premiere).toMatch(/On trouve ici : Soupe.+ » C'est dit en zozotant\.$/);
      expect((await dire("Je demande à Sarrasin où est Mabelle")).texte).not.toContain("zozotant");
    });

    it("l'accent d'une personne venue d'ailleurs se lit dans sa réplique, avec un mot de chez elle si elle parle familièrement (V4-310)", async () => {
      accent = accentsDuMonde(1, [{ id: "sud", langue: null }]).get("sud")!;
      presents = [personne(BRAN, "Sarrasin", { parle: { register: "familier", tics: [] } })];
      const liste = await preparer("Je m'approche de Sarrasin", { npcId: BRAN, cle: null });
      expect(liste?.kind === "sujets" ? liste.message.toLowerCase() : "").toContain(`« ${accent.mots.salut} ! `);
      const avant = structuredClone({ scene, presents });
      const dite = (await dire("Je demande à Sarrasin où est Mabelle")).texte;
      ({ scene, presents } = avant);
      accent = null;
      const nette = (await dire("Je demande à Sarrasin où est Mabelle")).texte;
      expect(dite.split("« ")[0]).toBe(nette.split("« ")[0]);
      expect(dite).not.toBe(nette);
      expect(dite).toContain("Mabelle");
    });

    it("le même présent change d'adresse selon la mise et le renom du personnage, sans rien écrire de plus dans la scène (V4-318)", async () => {
      presents = [personne(BRAN, "Bran", { archetype: "noble", parle: { register: "poli", tics: [] } })];
      const de = async () => {
        const avant = structuredClone({ scene, presents });
        const dites: string[] = [];
        for (let i = 0; i < 6; i++) dites.push((await dire("Je demande à Bran où est Mabelle")).texte);
        const conversations = scene.conversations!.map((c) => Object.keys(c).sort());
        ({ scene, presents } = avant);
        return { dites: dites.join(" "), conversations };
      };
      const vous = /(?<!\p{L})(?:vous|votre)(?!\p{L})/iu;
      const tu = /(?<!\p{L})(?:tu|te|toi|ton|t')(?!\p{L})|(?<!\p{L})t'/iu;
      scene = { ...scene, trainDeVie: { [PJ]: { jour: 3, jours: 0, dusCp: 0, logementCp: 0, palier: "mendiant", vecu: "mendiant" } } } as unknown as SceneState;
      const mendiant = await de();
      expect(mendiant.dites).not.toMatch(vous);
      surnoms = [{ id: "t", cityEntityId: VILLE, title: "Main-Tendue", deedId: "d" }];
      blocs.push(bloc(PJ, "inventory", { __v: 1, items: [{ id: "h", ref: { kind: "rule", key: "clothes-fine" }, qty: 1, equipped: true }] }));
      const connu = await de();
      expect(connu.dites).not.toMatch(tu);
      expect(connu.dites).not.toBe(mendiant.dites);
      expect(connu.conversations).toEqual(mendiant.conversations);
    });

    it("ce qui entre au wiki reste net", async () => {
      presents = quiZozote();
      await dire("Je demande à Sarrasin où est Mabelle");
      expect(JSON.stringify([temoignages, presents[0]!.sait])).not.toMatch(/[zZ]e |z'/);
    });
  });

  it("deux noms : le moteur demande lequel", async () => {
    presents = [personne(BRAN, "Bran")];
    connus.add(LAVOIR);
    const r = await preparer("Je parle à Bran de Mabelle et du Lavoir");
    expect(r).toMatchObject({ kind: "sujets", conversation: { sujets: [{ libelle: "Mabelle" }, { libelle: "Le Lavoir" }] } });
    expect(r).toMatchObject({ message: "De quoi parler avec Bran : Mabelle ou Le Lavoir ? Aucun tour n'est passé." });
  });

  it("rien pendant un combat", async () => {
    scene = { ...scene, activeCombatId: "d0000000-0000-4000-8000-000000000001" };
    expect(await preparer("Je demande à Bran où est Mabelle")).toBeNull();
  });
});

describe("ce que l'échange change", () => {
  it("la patience épuisée, la personne prend congé, et insister refroidit", async () => {
    presents = [personne(BRAN, "Bran", { ressenti: { interest_indifference: -50 } })];
    for (const cle of ["self", "job", "place"] as const) await dire("…", { npcId: BRAN, cle });
    attitudes = [];
    const fin = await dire("…", { npcId: BRAN, cle: "news" });
    expect(fin.texte).toMatch(/^Bran prend congé : « .+ »$/);
    expect(attitudes).toEqual([{ de: BRAN, deltas: { friendship_hostility: -2 } }]);
    scene = { ...scene, time: { ...scene.time, hour: 12 } };
    expect((await dire("…", { npcId: BRAN, cle: "news" })).texte).not.toContain("prend congé");
  });

  it("une étape gardée refusée coûte de la confiance ; rien ne se note ni ne se découvre", async () => {
    presents = [personne(BRAN, "Bran", { ressenti: { friendship_hostility: 60, trust_distrust: 25 } })];
    await dire("…", { npcId: BRAN, cle: "place" });
    temoignages = [];
    attitudes = [];
    const e = await echangeDe("…", { npcId: BRAN, cle: "place" });
    expect(e.hesite).toContain("Bran hésite");
    const r = await jouer({ ...e.echange, influence: "ratee" });
    expect(r.texte).toMatch(/^Bran élude : « .+ »$/);
    expect(r.texte).not.toContain("trappe");
    expect([temoignages, attitudes]).toEqual([[], [{ de: BRAN, deltas: { trust_distrust: -2 } }]]);
  });

  it("un mensonge s'écrit comme une vérité ; il ne découvre rien de vrai", async () => {
    uneAffaire();
    connus.add(CORVIN);
    relations.push(lien(CORVIN, "works_at", LAVOIR));
    presents = [personne(BRAN, "Bran", { facade: { friendship_hostility: 50 } })];
    de20 = 20;
    const r = await dire("…", { npcId: BRAN, cle: `ent-${CORVIN}` });
    expect(r.texte).not.toContain("sonne faux");
    expect(connus.has(LAVOIR)).toBe(false);
    expect(temoignages.every((t) => !t.claim.includes("Lavoir"))).toBe(true);
  });

  it("ce qui s'écrit à la troisième personne sur sa fiche se rapporte, hors de sa bouche", async () => {
    presents = [personne(BRAN, "Bran", { ressenti: { friendship_hostility: 90, trust_distrust: 90 }, confidences: [{ repere: "limit:0", texte: "Ne supporte pas le mensonge" }] })];
    await dire("…", { npcId: BRAN, cle: "self" });
    const r = await dire("…", { npcId: BRAN, cle: "self" });
    expect(r.texte).toMatch(/^Bran se confie : « [^»]+ » Ce que le personnage en retient : Ne supporte pas le mensonge/);
    expect(r.texte.split("»")[0]).not.toContain("mensonge");
  });

  it("demander encore ce qu'on sait déjà : la personne se répète, sans rien noter de neuf", async () => {
    presents = [personne(BRAN, "Bran")];
    await dire("…", { npcId: BRAN, cle: "job" });
    temoignages = [];
    const r = await dire("…", { npcId: BRAN, cle: "job" });
    expect(r.auJournal.sorte).toBe("deja_dit");
    expect(r.texte).toMatch(/^Bran se répète : « .*Aubergiste\./);
    expect(temoignages).toEqual([]);
  });

  it("sa famille : un proche calculé est nommé, et reçoit sa page par le témoignage (V4-238)", async () => {
    proches = new Map([[BRAN, [{ id: `kin:${BRAN}:sibling:0`, label: "membre de la fratrie de Bran" }]]]);
    presents = [personne(BRAN, "Bran")];
    expect((await sujetsDe(BRAN)).conversation.sujets.map((s) => s.libelle)).toContain("Ta famille");
    const r = await dire("Je parle à Bran de sa famille");
    expect(r.texte).toContain("membre de la fratrie de Bran");
    expect(temoignages).toEqual([{ informant_id: BRAN, about_id: `kin:${BRAN}:sibling:0`, claim: "J'ai ma famille ici : membre de la fratrie de Bran." }]);
  });
});

describe("ce que l'écran montre ensuite (V4-230)", () => {
  const suite = (r: Awaited<ReturnType<typeof jouer>>) => suiteDeLaConversation(supabase, base, r.pourLaListe);

  it("trois sujets et un congé au cran « sans récit » : la liste suit chaque échange, sans consulter de modèle", async () => {
    presents = [personne(BRAN, "Bran", { ressenti: { interest_indifference: -50 } })];
    const sansModele = async (cle: CleDeSujet | null, text: string) => {
      const r = await preparerLaConversation(supabase, { ...base, text, sujet: { npcId: BRAN, cle }, avecModele: () => Promise.reject(new Error("aucun modèle ne se consulte ici")) });
      if (!r) throw new Error("rien");
      return r;
    };
    const ouverture = await sansModele(null, "Je parle à Bran.");
    expect(ouverture).toMatchObject({ kind: "sujets", conversation: { npc: { id: BRAN, nom: "Bran" }, salut: expect.stringMatching(/^Bran salue/) } });
    for (const cle of ["self", "job", "place"] as const) {
      const r = await sansModele(cle, "…");
      if (r.kind !== "echange") throw new Error("pas un échange");
      const vue = await suite(await jouer(r.echange));
      expect(vue!.sujets.find((x) => x.cle === cle)?.etat).toBe("aborde");
      expect(vue!.conge).toBeUndefined();
    }
    const fin = await sansModele("news", "…");
    if (fin.kind !== "echange") throw new Error("pas un échange");
    expect(await suite(await jouer(fin.echange))).toEqual({ npc: { id: BRAN, nom: "Bran" }, sujets: [], conge: true });
  });

  it("ce que la réponse apprend se dit avec sa page, et un nom appris est un sujet neuf", async () => {
    presents = [personne(BRAN, "Bran")];
    relations.push(lien(BRAN, "knows", LAVOIR));
    const r = await dire("Je demande à Bran où est Mabelle");
    expect(r.sceneARelire).toBe(true);
    const vue = await suite(r);
    expect(vue!.appris).toEqual([{ nom: "Mabelle", slug: "page-Mabelle" }, { nom: "Le Lavoir", slug: "page-Le Lavoir" }]);
    expect(vue!.sujets).toContainEqual({ cle: `ent-${LAVOIR}`, libelle: "Le Lavoir", etat: "neuf" });
  });

  it("un mensonge s'annonce comme une vérité, et un refus n'apprend rien", async () => {
    uneAffaire();
    connus.add(CORVIN);
    presents = [personne(BRAN, "Bran", { facade: { friendship_hostility: 50 } })];
    const menti = await dire("…", { npcId: BRAN, cle: `ent-${CORVIN}` });
    expect(menti.pourLeMj.issue).toBe("ment");
    const vue = await suite(menti);
    expect(JSON.stringify(vue)).not.toMatch(/ment|couche|issue|patience/);
    expect(vue!.appris).toEqual([{ nom: "Corvin", slug: "page-Corvin" }]);

    presents = [personne(BRAN, "Bran", { ressenti: { friendship_hostility: 60, trust_distrust: 25 } })];
    await dire("…", { npcId: BRAN, cle: "place" });
    const refus = await jouer({ ...(await echangeDe("…", { npcId: BRAN, cle: "place" })).echange, influence: "ratee" });
    expect((await suite(refus))!.appris).toBeUndefined();
  });

  it("la personne partie, ou un combat ouvert : plus de liste", async () => {
    const r = await dire("…", { npcId: BRAN, cle: "job" });
    presents = [];
    expect(await suite(r)).toBeNull();
  });
});

describe("le savoir comme monnaie (V4-275)", () => {
  const cleDuSecret = `fact-secret-${MABELLE}` as CleDeSujet;
  const cles = async (npcId: string, cle: CleDeSujet | null) => {
    const r = await preparer("…", { npcId, cle });
    if (r?.kind !== "sujets") throw new Error("pas de liste");
    return r.conversation;
  };
  const tort = { id: "wrong:0:x:theft", kind: "theft", gravity: "notable", week: 0, siteId: VILLE, victimId: ODON, authorId: MABELLE, knownBy: [], cause: { kind: "deed", id: "d" }, rank: 0, status: "live", answers: [] };
  const maitreArtisan = () => { presents = [personne(CORVIN, "Corvin", { archetype: "artisan" })]; };

  it("sans rien à vendre ni renom, les deux sujets n'existent pas", async () => {
    const liste = (await sujetsDe(BRAN)).conversation.sujets.map((s) => s.cle);
    expect(liste).not.toContain("offer");
    expect(liste).not.toContain("ask");
  });

  it("un secret percé se propose à n'importe qui : la liste ne dit pas qui le cherche", async () => {
    facettes = [{ entityId: MABELLE, facet: "aspiration:a1" }];
    presents = [personne(CORVIN, "Corvin", { archetype: "malfrat" }), personne(ODON, "Odon", { archetype: "journalier" })];
    for (const id of [CORVIN, ODON]) {
      expect((await sujetsDe(id)).conversation.sujets.map((s) => s.cle)).toContain("offer");
      expect(await cles(id, "offer")).toMatchObject({ sansTour: true, sujets: [{ cle: cleDuSecret, libelle: "Le secret de Mabelle", etat: "neuf" }] });
    }
    expect(scene.savoir).toBeUndefined();
  });

  it("vendu au milieu : la bourse monte, la scène retient la vente, et une seconde offre ne rapporte rien", async () => {
    facettes = [{ entityId: MABELLE, facet: "line:0" }];
    presents = [personne(CORVIN, "Corvin", { archetype: "malfrat" })];
    relations = relations.filter((r) => r.relation_type !== "hates");
    const r = await dire("…", { npcId: CORVIN, cle: cleDuSecret });
    expect(r.texte).toContain("Corvin verse 10 po au personnage.");
    expect(ecrits.bourse).toEqual([{ gp: 10 }]);
    expect(scene.savoir?.ventes).toEqual([{ fait: cleDuSecret, groupe: `bande:${VILLE}`, heure: 82, renom: 0 }]);
    expect(presents[0]!.sait.map((k) => k.facet)).toContain(`sold:${cleDuSecret}`);
    const encore = await dire("…", { npcId: CORVIN, cle: cleDuSecret });
    expect(encore.pourLeMj).toEqual({ marche: { issue: "deja" } });
    expect(ecrits.bourse).toHaveLength(1);
  });

  it("la victime achète, apprend qui lui a fait du tort, et la personne vendue peut l'apprendre : le détail reste au MJ", async () => {
    facettes = [{ entityId: MABELLE, facet: "nature" }];
    blocs.push(bloc(VILLE, "wrongs", { __v: 1, live: [tort], past: [] }));
    presents = [personne(ODON, "Odon", { archetype: "journalier" })];
    const r = await dire("…", { npcId: ODON, cle: cleDuSecret });
    expect(ecrits.torts).toEqual([{ apprend: ODON, auteur: MABELLE }]);
    const apprend = (r.pourLeMj.marche as { apprend?: string }).apprend;
    expect(ecrits.hautsFaits).toHaveLength(apprend ? 1 : 0);
    expect(r.texte).not.toMatch(/apprend|trahi/);
  });

  it("proposé à qui la personne vendue est chère : pas d'achat, et elle le saura", async () => {
    facettes = [{ entityId: MABELLE, facet: "nature" }];
    const r = await dire("…", { npcId: BRAN, cle: cleDuSecret });
    expect(r.pourLeMj).toEqual({ marche: { issue: "protege", apprend: MABELLE } });
    expect(ecrits.hautsFaits).toMatchObject([{ kind: "trahison", victimId: MABELLE, phrase: "a vendu ce que cachait Mabelle" }]);
    expect(ecrits.bourse).toEqual([]);
  });

  it("une clé que le personnage ne tient pas ne vaut rien", async () => {
    presents = [personne(CORVIN, "Corvin", { archetype: "malfrat" })];
    expect((await dire("…", { npcId: CORVIN, cle: cleDuSecret })).pourLeMj).toEqual({ marche: { issue: "inconnu" } });
    expect(scene.savoir).toBeUndefined();
  });

  it("une personne fermée n'écoute pas l'offre", async () => {
    facettes = [{ entityId: MABELLE, facet: "nature" }];
    presents = [personne(CORVIN, "Corvin", { archetype: "malfrat", ressenti: { friendship_hostility: -90, trust_distrust: -90 } })];
    expect((await dire("…", { npcId: CORVIN, cle: cleDuSecret })).pourLeMj).toEqual({ marche: { issue: "ferme" } });
    expect(ecrits.bourse).toEqual([]);
  });

  it("avec du renom, une personne de métier donne une recette ; sans renom, non ; le plafond par personne tient", async () => {
    maitreArtisan();
    expect((await dire("…", { npcId: CORVIN, cle: "ask-recette" })).pourLeMj).toEqual({ marche: { issue: "sans_renom" } });
    scene = { ...scene, savoir: { ventes: [{ fait: "fact-nouvelle-1", groupe: `metiers:${VILLE}`, heure: 1, renom: 9 }], depenses: [], recettes: [] } };
    expect((await cles(CORVIN, "ask")).note).toContain("les gens de métier, 9");
    const r = await dire("…", { npcId: CORVIN, cle: "ask-recette" });
    expect(r.texte).toContain("Potion d'escalade");
    expect(scene.savoir).toMatchObject({ recettes: ["potion-of-climbing"], depenses: [{ personne: CORVIN, quoi: "recette", cout: 3 }] });
    expect((await dire("…", { npcId: CORVIN, cle: "ask-recette" })).pourLeMj).toEqual({ marche: { issue: "plafond" } });
  });

  it("sans classes, cinq de renom ouvrent une leçon, de qui a quelque chose à apprendre (V5-29)", async () => {
    maitreArtisan();
    const savoir = { ventes: [{ fait: "fact-nouvelle-1", groupe: `metiers:${VILLE}`, heure: 1, renom: 9 }], depenses: [], recettes: [] };
    scene = { ...scene, savoir };
    const proposees = async () => ((await cles(CORVIN, "ask")).npc?.sujets ?? []).map((x) => x.cle);
    expect(await proposees()).not.toContain("ask-lecon");
    sansClasses.oui = true;
    try {
      expect(await proposees()).toContain("ask-lecon");
      expect((await dire("…", { npcId: CORVIN, cle: "ask-lecon" })).pourLeMj).toEqual({ marche: { issue: "rien" } });
      sansClasses.heures = { "t-forge": 400 };
      await dire("…", { npcId: CORVIN, cle: "ask-lecon" });
      expect(scene.savoir?.depenses).toMatchObject([{ personne: CORVIN, quoi: "lecon", cout: 5 }]);
    } finally {
      sansClasses.oui = false;
    }
  });

  it("une adresse fait connaître un lieu de la ville ; demander sans que rien n'existe ne coûte rien", async () => {
    maitreArtisan();
    scene = { ...scene, savoir: { ventes: [{ fait: "fact-nouvelle-1", groupe: `metiers:${VILLE}`, heure: 1, renom: 2 }], depenses: [], recettes: [] } };
    const r = await dire("…", { npcId: CORVIN, cle: "ask-adresse" });
    expect(r.texte).toContain("Le Lavoir");
    expect(connus.has(LAVOIR)).toBe(true);
    expect((await dire("…", { npcId: CORVIN, cle: "ask-adresse" })).pourLeMj).toEqual({ marche: { issue: "rien" } });
    expect(scene.savoir?.depenses).toHaveLength(1);
  });

  it("la garde classe une affaire contre du renom, jamais un meurtre", async () => {
    presents = [personne(CORVIN, "Corvin", { archetype: "garde" })];
    const affaire = (delit: "theft" | "murder") => ({ [VILLE]: { delit, peine: "fine" as const, montantCp: 500, statut: "recherchee" as const, depuis: 1, lieuId: null } });
    const savoir = { ventes: [{ fait: "fact-affaire-1", groupe: `garde:${VILLE}`, heure: 1, renom: 6 }], depenses: [], recettes: [] };
    scene = { ...scene, savoir, justice: affaire("murder") };
    expect((await dire("…", { npcId: CORVIN, cle: "ask-service" })).pourLeMj).toEqual({ marche: { issue: "rien" } });
    scene = { ...scene, savoir, justice: affaire("theft") };
    await dire("…", { npcId: CORVIN, cle: "ask-service" });
    expect(scene.justice).toBeUndefined();
  });

  it("la phrase tapée ouvre la même liste, et ne change rien au tour quand il n'y a rien à vendre", async () => {
    presents = [personne(CORVIN, "Corvin", { archetype: "malfrat" })];
    expect(await preparer("J'ai quelque chose pour toi, Corvin.")).toBeNull();
    facettes = [{ entityId: MABELLE, facet: "nature" }];
    expect(await preparer("J'ai quelque chose pour toi, Corvin.")).toMatchObject({ kind: "sujets", conversation: { sujets: [{ cle: cleDuSecret }] } });
  });
});

describe("la barrière de la langue (V4-378)", () => {
  const parler = (l: object) => {
    const ici = { ...scene.life!, settlement: { ...scene.life!.settlement, peoples: [{ key: "c-vrie", share: 1000 }], history_present: { stability: null, famine: null, epidemic: null, war: null, refugees: 0, languages: { people: { key: "c-vrie", name: "Vriens" } } } } };
    scene = { ...scene, life: ici, langues: { [PJ]: { origine: { key: "c-loin", name: "Orants" }, choisies: [], regles: [], dites: [], ...l } } } as unknown as SceneState;
  };
  it("sans langue commune, aucun sujet ne s'ouvre : ni liste ni réponse n'atteignent l'écran", async () => {
    parler({});
    expect(await preparer("Je demande à l'aubergiste ce qu'il sait de Mabelle.")).toBeNull();
    expect(await preparer("Je parle à l'aubergiste.")).toBeNull();
    for (const cle of [null, `ent-${MABELLE}`, "self", "news"] as (CleDeSujet | null)[]) expect(await preparer("…", { npcId: BRAN, cle })).toEqual({ kind: "tour" });
    expect(await suiteDeLaConversation(supabase, base, { npcId: BRAN, conge: false, appris: [] })).toBeNull();
  });
  it("à demi, on répond à ce que tout le monde peut entendre, jamais à ce qui se confie", async () => {
    parler({ origine: { key: "c-fille", name: "Vrelins", from: "c-vrie" } });
    presents = [personne(BRAN, "L'aubergiste", { ressenti: { trust_distrust: 90, friendship_hostility: 90 } })];
    const issues: unknown[] = [];
    for (let i = 0; i < 3; i++) issues.push((await dire("…", { npcId: BRAN, cle: "place" })).pourLeMj.couche);
    expect(issues).toContain("ouverte");
    expect(issues.every((c) => c === "ouverte" || c === null)).toBe(true);
  });
  const traduit = (x: { compagnon: boolean }) => {
    const [vrien, loin] = [{ key: "c-vrie", name: "Vriens" }, { key: "c-loin", name: "Orants" }];
    parler({ suite: { [ODON]: { langues: [vrien, loin], ...(x.compagnon ? {} : { groupe: "merchants" }) } } });
    const qui = { entityId: ODON, nom: "Odon" };
    scene = {
      ...scene,
      present: [{ entityId: BRAN, zone: "near", lastActedAt: 0 }, { entityId: ODON, zone: "near", lastActedAt: 0 }],
      life: { ...scene.life!, news: [{ id: "disette", entityId: null, name: "Le blé manque au marché.", change: "event", told: false, genre: "disette" }] },
      ...(x.compagnon
        ? { compagnies: { [PJ]: { ...fonder({ jour: 1, heure: 0, nom: "Les Trois Clés" }), membres: [{ ...qui, rang: 0, loyaute: 0.8, duCp: 0, place: "with", depuis: 1, compteJusqua: 1 }] } } }
        : { gages: { [PJ]: [{ ...qui, tache: "traduire", parJourCp: 200, depuis: 3, payeJusqua: 3 }] } }),
    } as unknown as SceneState;
    presents = [personne(BRAN, "L'aubergiste", { ressenti: { trust_distrust: 90, friendship_hostility: 90 } })];
  };
  it("l'interprète des marchands adoucit ce qui leur nuit, et l'Intuition passive peut le voir ; rien ne se confie (V4-379)", async () => {
    traduit({ compagnon: false });
    de20 = 20;
    const r = await dire("…", { npcId: BRAN, cle: "news" });
    expect(r.texte).toContain("rien de grave");
    expect(r.texte).not.toContain("n'a pas traduit");
    expect(r.pourLeMj).toMatchObject({ couche: "ouverte", traduction: { par: ODON, groupe: "merchants", effet: "wounds" } });
    traduit({ compagnon: false });
    de20 = 2;
    expect((await dire("…", { npcId: BRAN, cle: "news" })).texte).toContain("Odon n'a pas traduit");
    for (let i = 0; i < 3; i++) expect(["ouverte", null]).toContain((await dire("…", { npcId: BRAN, cle: "place" })).pourLeMj.couche);
  });
  it("un compagnon passe la même nouvelle entière, et les confidences (V4-379)", async () => {
    traduit({ compagnon: true });
    const r = await dire("…", { npcId: BRAN, cle: "news" });
    expect(r.texte).toContain("blé manque");
    expect(r.texte).not.toContain("rien de grave");
    const couches: unknown[] = [];
    for (let i = 0; i < 3; i++) couches.push((await dire("…", { npcId: BRAN, cle: "place" })).pourLeMj.couche);
    expect(couches.some((c) => c !== "ouverte" && c !== null)).toBe(true);
  });
  it("un sort de langues ouvre tout", async () => {
    parler({ sort: "speaks" });
    expect((await sujetsDe(BRAN)).conversation.sujets.length).toBeGreaterThan(0);
  });
});
