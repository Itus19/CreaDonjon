import { POST as composerUnSort } from "../../app/api/entities/[id]/actions/compose-spell/route";
import { compositionDeDepart } from "../../src/core/rules/atelierDeMagie";
import { composer } from "../../src/core/rules/composer";
import { CLES_DE_POUVOIR } from "../../src/core/rules/pouvoirsMagiques";
import { atelierDeMagieVu } from "../../src/server/services/atelierDeMagie";
import type { IntentBarData, TurnOutcome, EncashedTurnOutcome, ConversationVue, SceneView, FilItem } from "../../lib/solo/types";
import type { PendingRequest } from "../../src/core/schemas/runtimeState";
import { interpretIntent } from "../../src/core/rules/intent";
import { interpretTrade } from "../../src/core/rules/tradeIntent";
import { defaultSlotLevel } from "../../src/core/rules/spellCast";
import { buildIntentBarData } from "../../src/server/services/turnIntent";
import { loadSceneView } from "../../src/server/services/soloScene";
import { POST as jouerTour } from "../../app/api/solo/tour/route";
import { POST as encaisser } from "../../app/api/solo/tour/encaisser-fiche/route";
import { POST as repondreVigilant } from "../../app/api/solo/vigilant/route";
import { POST as repondreReaction } from "../../app/api/campaigns/[campaignId]/solo/reaction/route";
import { POST as repondreOpportunite } from "../../app/api/campaigns/[campaignId]/solo/opportunite/route";
import { GET as lireLaFiche } from "../../app/api/entities/[id]/sheet/route";
import { GET as lireFil } from "../../app/api/campaigns/[campaignId]/fil/route";
import { clientDuBanc, releverLesRequetes, type Requete } from "./base";
import { finirLaRoute } from "./faux/next";

/**
 * V4-262 — L'écran solo, sans écran : il lit la phrase comme la barre
 * d'intention, l'envoie aux vraies routes, lance chaque dé que le serveur
 * demande, et répond aux questions du combat. Aucune règle ici : tout ce qui
 * se passe vient des routes du jeu.
 */
export interface Partie {
  entityId: string;
  campaignId: string;
  world: { id: string; slug: string };
  userId: string;
}

/** Ce qu'un tour a rendu et ce qu'il a coûté. */
export interface TourJoue {
  phrase: string;
  /** Les phrases montrées : faits, changements, indices, scène dite par le moteur, réponse du tour. */
  faits: string[];
  /** Le refus du serveur, quand le tour n'a pas été joué. */
  refus: string | null;
  conversation: ConversationVue | null;
  /** L'échange avec la base pour jouer le tour (la route et ses suites). */
  requetes: Requete[];
  /** L'échange avec la base pour relire l'écran ensuite (barre, scène, fil). */
  ecran: Requete[];
  ms: number;
  apres: Ecran;
}

type Corps = Record<string, unknown>;
type Route = (r: never, c: never) => Promise<Response>;
const appeler = async (route: unknown, corps: Corps, params: Record<string, string> = {}): Promise<{ status: number; lu: Corps }> => {
  const requete = new Request("http://banc.local/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const reponse = await (route as Route)(requete as never, { params: Promise.resolve(params) } as never);
  const lu = (await reponse.json()) as Corps;
  await finirLaRoute();
  return { status: reponse.status, lu };
};

/** Ce que l'écran affiche entre deux tours : la fiche (qui pose l'état de jeu la première fois), la barre et la scène. */
export interface Ecran {
  barre: IntentBarData;
  scene: SceneView;
}
export async function relire(p: Partie): Promise<Ecran> {
  const adresse = new URL(`http://banc.local/?campaignId=${p.campaignId}`);
  const fiche = await (lireLaFiche as unknown as Route)(Object.assign(new Request(adresse), { nextUrl: adresse }) as never, { params: Promise.resolve({ id: p.entityId }) } as never);
  if (!fiche.ok) throw new Error(`La fiche du personnage ne se lit pas (${fiche.status}).`);
  const barre = await buildIntentBarData(clientDuBanc(), { entityId: p.entityId, campaignId: p.campaignId, world: p.world, locale: "fr", callerId: p.userId });
  const scene = await loadSceneView(clientDuBanc(), { campaignId: p.campaignId, worldId: p.world.id, perceivedBy: p.entityId });
  if (!barre || !scene) throw new Error("La partie n'a plus de barre ou de scène à montrer.");
  return { barre, scene };
}

/**
 * V5-50 — Chercher un sort depuis l'atelier : le moins cher de ce que ses
 * compétences de magie permettent de composer. Les faits de la recherche, ou
 * `null` quand la fiche n'a pas d'atelier ou que rien ne se tente.
 */
export async function chercherUnSort(p: Partie): Promise<string[] | null> {
  const atelier = await atelierDeMagieVu(clientDuBanc(), { entityId: p.entityId, campaignId: p.campaignId, userId: p.userId, locale: "fr" });
  if (!atelier?.peutInscrire) return null;
  const elements = atelier.catalogue.filter((c) => c.magic?.kind === "element" && c.level > 0).sort((a, b) => b.level - a.level);
  const tentables = elements.flatMap((e) =>
    CLES_DE_POUVOIR.flatMap((pouvoir) => {
      const c = compositionDeDepart(atelier.catalogue, pouvoir, [e.key]);
      const fait = c && composer(atelier.catalogue, c, "Essai du banc");
      return c && fait?.ok ? [{ c, cout: fait.sort.cout }] : [];
    }),
  );
  // De quoi se battre d'abord : c'est au combat que le banc lance ses sorts.
  const auCombat = (pouvoir: string) => Number(["damage", "slow", "hinder", "push"].includes(pouvoir));
  const voulu = tentables.sort((a, b) => auCombat(b.c.pouvoir) - auCombat(a.c.pouvoir) || a.cout - b.cout)[0];
  if (!voulu || voulu.cout > (atelier.reserve?.reste ?? 0)) return null;
  const { status, lu } = await appeler(composerUnSort, { campaignId: p.campaignId, name: "Essai du banc", composition: voulu.c }, { id: p.entityId });
  return status === 200 ? (lu.faits as string[]) : [`Recherche refusée : ${String(lu.error ?? status)}`];
}

/** Le choix que la barre d'intention enverrait pour cette phrase (`IntentBar.play`). */
export function choixDeLaBarre(phrase: string, barre: IntentBarData): Corps {
  if (barre.aTerre) return { kind: "free" };
  const echange = interpretTrade(phrase, barre.trade, barre.catalog.targets);
  if (echange?.kind === "trade") return { kind: "trade", direction: echange.direction, entryId: echange.entryId, targetId: echange.target?.id ?? null, ...(echange.qty ? { qty: echange.qty } : {}) };
  const lu = interpretIntent(phrase, barre.catalog);
  if (lu.kind !== "mechanical") return { kind: "free" };
  const targetId = lu.target?.id ?? null;
  if (lu.actionKind === "weapon_attack") return { kind: "weapon_attack", actionId: lu.action.id, targetId, advantage: "normal", ...(lu.action.lightExtra ? { extra: "light" } : {}) };
  if (lu.actionKind === "cast_spell") {
    const sort = barre.spells?.find((s) => s.key === lu.action.id);
    if (!sort) return { kind: "free" };
    return { kind: "cast_spell", actionId: sort.key, targetId, advantage: "normal", slotLevel: sort.freeCast !== undefined ? sort.level : defaultSlotLevel(sort.slots, sort.level) };
  }
  return { kind: lu.actionKind, actionId: lu.action.id, targetId, advantage: "normal", dc: null };
}

/** Les garde-fous d'un tour : un combat de cinquante dés d'affilée est une boucle, pas un tour. */
const DES_AU_PLUS = 50;

const phrasesDe = (o: TurnOutcome): string[] => [...o.record.facts, ...o.changes, ...o.hints];
const phrasesDuFil = (items: readonly FilItem[]): string[] =>
  items.flatMap((i): string[] => {
    if (i.kind === "player_action" || i.kind === "roll") return [...i.facts, ...(i.scene ? [i.scene] : [])];
    if (i.kind === "rule_application" || i.kind === "turn_summary") return [...i.changes, ...i.hints];
    if (i.kind === "opening") return [i.text, ...i.others];
    if (i.kind === "quest_offer") return [i.title, ...i.objectives, ...(i.rewardText ? [i.rewardText] : [])];
    return i.kind === "world_update" ? [i.note] : [];
  });

let dernierSeq = -1;
async function relireLeFil(p: Partie): Promise<FilItem[]> {
  const adresse = new URL("http://banc.local/");
  if (dernierSeq >= 0) adresse.searchParams.set("apres", String(dernierSeq));
  const reponse = await (lireFil as unknown as Route)(Object.assign(new Request(adresse), { nextUrl: adresse }) as never, { params: Promise.resolve({ campaignId: p.campaignId }) } as never);
  const lu = (await reponse.json()) as { items?: FilItem[] };
  const neufs = (lu.items ?? []).filter((i) => i.seq > dernierSeq);
  dernierSeq = Math.max(dernierSeq, ...neufs.map((i) => i.seq));
  return neufs;
}
export function oublierLeFil(): void {
  dernierSeq = -1;
}

/** Joue une phrase de bout en bout : le tour, ses dés, ses questions, puis la relecture de l'écran. */
export async function jouer(p: Partie, phrase: string, barre: IntentBarData, options: { sujet?: { npcId: string; cle: string | null }; choix?: Corps } = {}): Promise<TourJoue> {
  releverLesRequetes();
  const debut = performance.now();
  const faits: string[] = [];
  let refus: string | null = null;
  let conversation: ConversationVue | null = null;
  const qui = { entityId: p.entityId, campaignId: p.campaignId, worldSlug: p.world.slug };
  const choice = options.choix ?? (options.sujet ? { kind: "free" } : choixDeLaBarre(phrase, barre));
  const { status, lu } = await appeler(jouerTour, { ...qui, text: phrase, corrected: false, choice, ...(options.sujet ? { sujet: options.sujet } : {}) });
  if (lu.conversation) conversation = lu.conversation as ConversationVue;
  if (status >= 400) refus = String(lu.error ?? status);
  else if (!("pending" in lu)) faits.push(...phrasesDe(lu as unknown as TurnOutcome));

  let attente = status < 400 && Boolean((lu as { pending?: PendingRequest | null }).pending);
  for (let n = 0; attente && n < DES_AU_PLUS; n++) {
    const de = await appeler(encaisser, { ...qui, narrer: false });
    if (de.status >= 400) {
      refus = String(de.lu.error ?? de.status);
      break;
    }
    if ("fenetre" in de.lu) break;
    const joue = de.lu as unknown as EncashedTurnOutcome;
    faits.push(...phrasesDe(joue));
    if (joue.conversation) conversation = joue.conversation;
    attente = joue.chained !== null;
    if (joue.vigilant) {
      const garde = await appeler(repondreVigilant, { campaignId: p.campaignId, allieId: null });
      if (Array.isArray(garde.lu.faits)) faits.push(...(garde.lu.faits as string[]));
      attente = garde.lu.chained !== null && garde.lu.chained !== undefined;
    }
  }
  const requetes = releverLesRequetes();
  const ms = performance.now() - debut;

  // Les cartes du fil qui attendent une réponse : frapper au passage, réagir. Le tour des PNJ est arrêté là-dessus.
  let fil = await relireLeFil(p);
  for (let n = 0; n < DES_AU_PLUS; n++) {
    const carte = fil.find((i) => (i.kind === "opportunity_offer" || i.kind === "event_reaction_offer") && i.etat === "en_attente");
    if (!carte || (carte.kind !== "opportunity_offer" && carte.kind !== "event_reaction_offer")) break;
    const rendu = carte.kind === "opportunity_offer" ? await appeler(repondreOpportunite, { pnjParticipantId: carte.pnjParticipantId, frapper: true }, { campaignId: p.campaignId }) : await appeler(repondreReaction, { pnjParticipantId: carte.pnjParticipantId, reagir: true }, { campaignId: p.campaignId });
    if (Array.isArray(rendu.lu.faits)) faits.push(...(rendu.lu.faits as string[]));
    const suite = await relireLeFil(p);
    fil = [...fil.filter((i) => i !== carte), ...suite];
  }
  faits.push(...phrasesDuFil(fil));
  const apres = await relire(p);
  return { phrase, faits: [...new Set(faits.map((f) => f.trim()).filter((f) => f !== ""))], refus, conversation, requetes, ecran: releverLesRequetes(), ms, apres };
}
