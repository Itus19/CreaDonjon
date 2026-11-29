import type { QuestBlockData, QuestGrant, QuestObjective, QuestReward } from "../schemas/blocks/quest";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import type { GameTime } from "./scene";
import type { TradeReceiveLine } from "./trade";
import { normalizeForMatching } from "../linker/normalize";
import { XP_LEVEL_THRESHOLDS } from "./experience";
import { undoneEventIds, type JournalEvent } from "./turnUndo";

/**
 * V3.2-94 (ADR 0128) — Les quêtes du solo : proposées par la narration,
 * acceptées ou refusées par la personne qui joue. Fonctions pures : le
 * service (`src/server/services/soloQuests.ts`) lit et écrit, ce module
 * tranche. L'IA propose (un donneur présent, un titre, des étapes, un enjeu
 * dans une liste fermée) ; le moteur valide contre la scène et le wiki, et
 * chiffre la récompense (règle 8).
 *
 * Le journal porte deux formes, dans des événements `world_update` :
 * - `quest_offer` : la carte de l'offre dans le fil ;
 * - `quest_change` : un changement d'état (réponse à l'offre, puis V3.2-95).
 * Ce module est le seul à les relire.
 */

export const QUEST_STAKES = ["modeste", "serieux", "grand"] as const;
export type QuestStakes = (typeof QUEST_STAKES)[number];

/**
 * V3.2-112 — Décision de l'auteur (29 novembre) : une quête inventée
 * librement par l'IA reste une petite course. Un enjeu « sérieux » ou
 * « grand » naît d'une intrigue du moteur (`questFromClue`), jamais d'une
 * invention du récit : l'enjeu proposé par l'IA est remplacé par celui-ci.
 */
export const ENJEU_DUNE_QUETE_LIBRE: QuestStakes = "modeste";

/** Une étape de plus qu'une quête du livre n'en compte d'ordinaire : au-delà, c'est une campagne, pas une quête. */
const MAX_ETAPES = 5;

export interface NouvelleQueteProposee {
  giverId: string;
  title: string;
  /** V3.2-95 : `item`, l'objet que le personnage doit avoir pour que l'étape soit faite ; le moteur le vérifie. */
  objectives: EtapeProposee[];
  stakes: QuestStakes;
}

export interface EtapeProposee {
  text: string;
  item?: string;
}

export type RefusDeQuete = "donneur_absent" | "sans_titre" | "sans_etape" | "deja_connue" | "deja_commencee" | "deja_proposee";

const cle = (texte: string) => normalizeForMatching(texte.trim()).replace(/\s+/g, " ");

/**
 * Le moteur valide une quête inventée par la narration : son donneur est
 * présent dans la scène (l'enum de l'outil le borne déjà ; ceci est la
 * seconde barrière, contre une scène qui a bougé entre-temps), elle a un
 * titre et au moins une étape, et le wiki n'a pas déjà une quête de ce nom
 * (un modèle qui repropose la même à chaque tour en créerait dix).
 */
export function validerNouvelleQuete(
  p: NouvelleQueteProposee,
  ctx: { presentIds: readonly string[]; titresConnus: readonly string[] }
): { ok: true; title: string; objectives: EtapeProposee[] } | { ok: false; raison: RefusDeQuete } {
  if (!ctx.presentIds.includes(p.giverId)) return { ok: false, raison: "donneur_absent" };
  return validerAnnonce(p, ctx);
}

/** V3.2-116 — une quête lue sur une annonce (guilde, mairie, panneau) : pas de donneur présent, le reste comme une quête confiée. */
export interface AnnonceProposee {
  title: string;
  objectives: EtapeProposee[];
  stakes: QuestStakes;
}

export function validerAnnonce(
  p: AnnonceProposee,
  ctx: { titresConnus: readonly string[] }
): { ok: true; title: string; objectives: EtapeProposee[] } | { ok: false; raison: RefusDeQuete } {
  const title = p.title.trim();
  if (title === "") return { ok: false, raison: "sans_titre" };
  const objectives = p.objectives
    .map((o) => ({ text: o.text.trim(), item: o.item?.trim() }))
    .filter((o) => o.text !== "")
    .map((o) => (o.item ? { text: o.text, item: o.item } : { text: o.text }))
    .slice(0, MAX_ETAPES);
  if (objectives.length === 0) return { ok: false, raison: "sans_etape" };
  if (ctx.titresConnus.some((t) => cle(t) === cle(title))) return { ok: false, raison: "deja_connue" };
  return { ok: true, title, objectives };
}

/** Une quête écrite dans le wiki se propose quand son donneur la confie : elle n'a pas commencé, et il est là. */
export function validerOffreExistante(data: QuestBlockData, presentIds: readonly string[]): { ok: true } | { ok: false; raison: RefusDeQuete } {
  if (data.state !== "not_started") return { ok: false, raison: "deja_commencee" };
  if (data.giver?.kind !== "entity" || !presentIds.includes(data.giver.id)) return { ok: false, raison: "donneur_absent" };
  return { ok: true };
}

/**
 * ADR 0128 — l'XP d'une quête inventée, chiffrée par le moteur selon l'enjeu
 * que l'IA a choisi dans la liste fermée et le niveau du personnage : une
 * part du chemin vers le niveau suivant (un dixième, un quart, la moitié).
 * Toujours un peu d'XP, même pour une petite quête (choix de l'auteur, 28
 * novembre). La récompense matérielle, elle, ne se chiffre pas ici : elle se
 * négocie avec le donneur (V3.2-116), ou vient d'une affiche ou d'une
 * quête écrite dans le wiki. Valeurs choisies à l'œil : le Guide du maître
 * 2024 laisse la récompense d'une quête au MJ.
 */
const PART_DU_NIVEAU: Record<QuestStakes, number> = { modeste: 0.1, serieux: 0.25, grand: 0.5 };

export function recompensesSelonEnjeu(stakes: QuestStakes, niveau: number): QuestReward[] {
  const n = Math.max(1, Math.min(20, Math.floor(niveau)));
  const plancher = XP_LEVEL_THRESHOLDS[n - 1] ?? 0;
  const plafond = XP_LEVEL_THRESHOLDS[n];
  // Au niveau 20 il n'y a plus de niveau suivant : la part se prend sur le dernier palier.
  const ecart = plafond === undefined ? (XP_LEVEL_THRESHOLDS[19] ?? 0) - (XP_LEVEL_THRESHOLDS[18] ?? 0) : plafond - plancher;
  const xp = Math.max(1, Math.round(ecart * PART_DU_NIVEAU[stakes]));
  return [{ id: "recompense-xp", text: `${xp} XP`, grant: { kind: "xp", amount: xp } }];
}

/** Le bloc `quest` d'une quête inventée, prêt à écrire : pas commencée, ses étapes non cochées. */
export function construireQueteProposee(
  valide: { title: string; objectives: EtapeProposee[] },
  params: { giverId: string | null; rewards: QuestReward[]; newId: () => string }
): QuestBlockData {
  return {
    __v: 1,
    state: "not_started",
    giver: params.giverId ? { kind: "entity", id: params.giverId } : null,
    objectives: valide.objectives.map((o) => ({ id: params.newId(), text: o.text, done: false, ...(o.item ? { check: { kind: "have_item" as const, name: o.item } } : {}) })),
    rewards: params.rewards,
    prerequisites: [],
  };
}

/**
 * « J'accepte », « je refuse » : la personne qui joue répond à l'offre par une
 * phrase, comme par le bouton de la carte. Lecture d'un lexique fermé, jamais
 * d'un modèle. Le refus se lit d'abord : « je n'accepte pas » est un refus.
 */
const REFUS = /\b(je refuse|je n'accepte pas|je ne l'accepte pas|non merci|sans moi|je decline|je ne peux pas accepter|pas question|je passe mon tour)\b/;
const ACCORD = /\b(j'accepte|je l'accepte|j'accepte la quete|c'est d'accord|marche conclu|je m'en charge|je m'en occupe|j'en suis|compte sur moi|comptez sur moi|topons la|tope la)\b/;

export function reponseDansLaPhrase(phrase: string): "accept" | "refuse" | null {
  const t = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  if (REFUS.test(t)) return "refuse";
  if (ACCORD.test(t)) return "accept";
  return null;
}

/** Accepter fait passer la quête en cours ; refuser la laisse pas commencée, pour qu'on puisse la reproposer plus tard. */
export function repondreALOffre(data: QuestBlockData, decision: "accept" | "refuse"): { ok: true; data: QuestBlockData } | { ok: false; raison: "pas_en_attente" } {
  if (data.state !== "not_started") return { ok: false, raison: "pas_en_attente" };
  return { ok: true, data: decision === "accept" ? { ...data, state: "in_progress" } : data };
}

export type EtatOffre = "en_attente" | "acceptee" | "refusee";

export interface OffreDuJournal {
  eventId: string;
  blockId: string;
  entityId: string;
  title: string;
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Les événements encore vivants (ni défaits, ni annulation), dans l'ordre du journal. */
export function vivants(events: readonly JournalEvent[]): JournalEvent[] {
  const defaits = undoneEventIds(events);
  return [...events].sort((a, b) => a.seq - b.seq).filter((e) => !defaits.has(e.id) && !(e.kind === "system" && estObjet(e.payload.undo_turn)));
}

function lireOffre(e: JournalEvent): OffreDuJournal | null {
  const o = e.payload.quest_offer;
  if (e.kind !== "world_update" || !estObjet(o) || typeof o.block_id !== "string" || typeof o.entity_id !== "string") return null;
  return { eventId: e.id, blockId: o.block_id, entityId: o.entity_id, title: typeof o.title === "string" ? o.title : "" };
}

function lireDecision(e: JournalEvent): { blockId: string; decision: "accepted" | "refused" } | null {
  const c = e.payload.quest_change;
  if (e.kind !== "world_update" || !estObjet(c) || typeof c.block_id !== "string") return null;
  return c.decision === "accepted" || c.decision === "refused" ? { blockId: c.block_id, decision: c.decision } : null;
}

/**
 * L'état de chaque carte d'offre du fil, par événement : la première
 * réponse vivante qui la suit la ferme. Une réponse défaite par « Annuler ce
 * tour » rouvre la carte ; une offre défaite disparaît.
 */
export function etatDesOffres(events: readonly JournalEvent[]): Map<string, EtatOffre> {
  const etats = new Map<string, EtatOffre>();
  const ouvertes = new Map<string, string>(); // bloc → événement de l'offre en attente
  for (const e of vivants(events)) {
    const offre = lireOffre(e);
    if (offre) {
      etats.set(offre.eventId, "en_attente");
      ouvertes.set(offre.blockId, offre.eventId);
      continue;
    }
    const d = lireDecision(e);
    const eventId = d ? ouvertes.get(d.blockId) : undefined;
    if (d && eventId) {
      etats.set(eventId, d.decision === "accepted" ? "acceptee" : "refusee");
      ouvertes.delete(d.blockId);
    }
  }
  return etats;
}

/** Les offres encore sans réponse, la plus ancienne d'abord : ce à quoi « j'accepte » répond. */
export function offresEnAttente(events: readonly JournalEvent[]): OffreDuJournal[] {
  const etats = etatDesOffres(events);
  return vivants(events)
    .map(lireOffre)
    .filter((o): o is OffreDuJournal => o !== null && etats.get(o.eventId) === "en_attente");
}

// ——— V3.2-95 : la quête avance avec l'histoire ———

export type RefusDEtape = "deja_faite" | "objet_absent" | "pnj_vivant" | "lieu_pas_atteint";

/** Ce que le moteur sait au moment de vérifier : le sac du personnage, les morts, le lieu où il est et ceux qui le contiennent. */
export interface ContexteDEtape {
  objets: readonly string[];
  morts: ReadonlySet<string>;
  lieux: readonly string[];
}

/**
 * Le récit dit une étape accomplie : le moteur vérifie ce qu'il peut (un objet
 * dans le sac, un PNJ mort, un lieu atteint) et refuse ce qui est faux. Une
 * étape sans vérification (convaincre, enquêter) se coche sur la parole du
 * récit : le moteur n'a rien à y opposer.
 */
export function verifierEtape(etape: QuestObjective, ctx: ContexteDEtape): { ok: true } | { ok: false; raison: RefusDEtape } {
  if (etape.done) return { ok: false, raison: "deja_faite" };
  const c = etape.check;
  if (!c) return { ok: true };
  if (c.kind === "have_item") {
    const voulu = cle(c.name);
    return ctx.objets.some((o) => cle(o).includes(voulu)) ? { ok: true } : { ok: false, raison: "objet_absent" };
  }
  if (c.kind === "npc_dead") return ctx.morts.has(c.entity_id) ? { ok: true } : { ok: false, raison: "pnj_vivant" };
  return ctx.lieux.includes(c.entity_id) ? { ok: true } : { ok: false, raison: "lieu_pas_atteint" };
}

/** Coche une étape ; la dernière fait réussir la quête (`reussie` : la récompense est due, une seule fois, puisque seule une quête en cours se coche). */
export function cocherEtape(data: QuestBlockData, objectiveId: string): { ok: true; data: QuestBlockData; reussie: boolean } | { ok: false; raison: "pas_en_cours" | "etape_inconnue" } {
  if (data.state !== "in_progress") return { ok: false, raison: "pas_en_cours" };
  if (!data.objectives.some((o) => o.id === objectiveId)) return { ok: false, raison: "etape_inconnue" };
  const objectives = data.objectives.map((o) => (o.id === objectiveId ? { ...o, done: true } : o));
  const reussie = objectives.every((o) => o.done);
  return { ok: true, data: { ...data, objectives, state: reussie ? "succeeded" : "in_progress" }, reussie };
}

/** Ce que le moteur remet à la réussite : les récompenses chiffrées (`grant`) ; une récompense en texte seul reste au récit. */
export function recompensesARemettre(data: QuestBlockData): QuestGrant[] {
  return data.rewards.flatMap((r) => (r.grant ? [r.grant] : []));
}

/** Comment le moteur remet ce qui est dû : l'XP s'ajoute à l'état de jeu, les pièces et les objets entrent dans le sac (un objet nommé, en libellé libre). */
export function remiseDesRecompenses(grants: readonly QuestGrant[]): { xp: number; receive: TradeReceiveLine[] } {
  let xp = 0;
  const receive: TradeReceiveLine[] = [];
  for (const g of grants) {
    if (g.kind === "xp") xp += g.amount;
    else if (g.kind === "coins") receive.push({ kind: "coins", coin: g.coin, amount: g.amount });
    else receive.push({ kind: "item", item: { label: g.name }, qty: 1 });
  }
  return { xp, receive };
}

/** La quête qu'une phrase vise : celle dont le titre y figure, sinon la seule en cours. Plusieurs et aucune nommée : `null`, le moteur ne devine pas. */
export function queteVisee(phrase: string, quetes: readonly { blockId: string; title: string }[]): string | null {
  const texte = cle(phrase);
  const nommee = quetes.find((q) => cle(q.title) !== "" && texte.includes(cle(q.title)));
  if (nommee) return nommee.blockId;
  return quetes.length === 1 ? quetes[0]!.blockId : null;
}

const minutes = (t: GameTime) => (t.day * 24 + t.hour) * 60 + t.minute;

/** Une quête en cours échoue quand son donneur est mort, ou quand son délai est passé. `null` : elle continue. */
export function echecDeLaQuete(data: QuestBlockData, ctx: { donneurMort: boolean; maintenant: GameTime }): "donneur_mort" | "delai_passe" | null {
  if (data.state !== "in_progress") return null;
  if (ctx.donneurMort) return "donneur_mort";
  if (data.deadline && minutes(ctx.maintenant) > minutes(data.deadline)) return "delai_passe";
  return null;
}

/** « J'abandonne la quête » : lexique fermé. Il faut le mot quête, ou un verbe de renoncement sans ambiguïté. */
const ABANDON = /\b(j'abandonne (la|cette|ma) quete|je laisse tomber (la|cette|ma) quete|je renonce a (la|cette|ma) quete|j'abandonne la mission|je laisse tomber la mission)\b/;

export function abandonDansLaPhrase(phrase: string): boolean {
  return ABANDON.test(normalizeForMatching(phrase).replace(/[’`]/g, "'"));
}

export function abandonnerQuete(data: QuestBlockData): { ok: true; data: QuestBlockData } | { ok: false; raison: "pas_en_cours" } {
  if (data.state !== "in_progress") return { ok: false, raison: "pas_en_cours" };
  return { ok: true, data: { ...data, state: "abandoned" } };
}

/** Les noms de ce que le personnage porte : libellés libres, et noms des fiches visées (`noms` : fiche → nom, lu par l'appelant). Une pile vide ne compte pas. */
export function objetsPresentsDansLeSac(sac: InventoryBlockData | null, noms: ReadonlyMap<string, string>): string[] {
  if (!sac) return [];
  return sac.items.flatMap((i) => {
    if (i.qty <= 0) return [];
    if ("label" in i) return [i.label];
    if (i.ref.kind === "entity") return noms.has(i.ref.id) ? [noms.get(i.ref.id)!] : [];
    return [i.ref.key];
  });
}

export interface BilanDesQuetes {
  reussies: number;
  echouees: number;
  abandonnees: number;
}

/**
 * V3.2-95 — pour l'écran de fin (V3.2-98) : les quêtes réussies, échouées et
 * abandonnées, lues dans le journal (`quest_change`), sans ce qu'une
 * annulation a défait.
 */
export function bilanDesQuetes(events: readonly JournalEvent[]): BilanDesQuetes {
  const bilan: BilanDesQuetes = { reussies: 0, echouees: 0, abandonnees: 0 };
  for (const e of vivants(events)) {
    const c = e.payload.quest_change;
    if (e.kind !== "world_update" || !estObjet(c)) continue;
    if (c.to === "succeeded") bilan.reussies += 1;
    else if (c.to === "failed") bilan.echouees += 1;
    else if (c.to === "abandoned") bilan.abandonnees += 1;
  }
  return bilan;
}
