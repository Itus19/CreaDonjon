import { EFFECTIF_MIN, pertesEnAttente, type Pertes } from "../worldgen/history/sim/territoires";
import type { QuestBlockData, QuestCheck, QuestGrant, QuestObjective, QuestReward } from "../schemas/blocks/quest";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import type { GameTime } from "./scene";
import type { TradeReceiveLine } from "./trade";
import { normalizeForMatching } from "../linker/normalize";
import { XP_LEVEL_THRESHOLDS } from "./experience";
import { undoneEventIds, type JournalEvent } from "./turnUndo";

/**
 * V3.2-94 (ADR 0128), V4-24 (ADR 0148) — Les quêtes du solo : offertes par le
 * moteur (`quetesDuTour.ts`), acceptées ou refusées par la personne qui joue.
 * Fonctions pures : le service (`src/server/services/soloQuests.ts`) lit et
 * écrit, ce module tranche. Une quête se valide contre la scène et le wiki, et
 * le moteur chiffre sa récompense (règle 8). L'IA la raconte.
 *
 * Le journal porte deux formes, dans des événements `world_update` :
 * - `quest_offer` : la carte de l'offre dans le fil ;
 * - `quest_change` : un changement d'état (réponse à l'offre, puis V3.2-95).
 * Ce module est le seul à les relire.
 */

export const QUEST_STAKES = ["modeste", "serieux", "grand"] as const;
export type QuestStakes = (typeof QUEST_STAKES)[number];

/**
 * V3.2-112 — Décision de l'auteur (29 novembre) : une quête libre reste une
 * petite course. Un enjeu « sérieux » ou « grand » naît d'une intrigue ou d'une
 * menace du moteur (`questFromClue`), jamais d'un tirage libre.
 */
export const ENJEU_DUNE_QUETE_LIBRE: QuestStakes = "modeste";

/** Une étape de plus qu'une quête du livre n'en compte d'ordinaire : au-delà, c'est une campagne, pas une quête. */
const MAX_ETAPES = 5;

export interface NouvelleQueteProposee {
  giverId: string;
  title: string;
  objectives: EtapeProposee[];
  stakes: QuestStakes;
}

export interface EtapeProposee {
  text: string;
  /** Ce que le moteur constate pour la cocher ; absent, elle se coche à la main. */
  check?: QuestCheck;
}

export type RefusDeQuete = "donneur_absent" | "sans_titre" | "sans_etape" | "deja_connue" | "deja_commencee" | "deja_proposee";

const cle = (texte: string) => normalizeForMatching(texte.trim()).replace(/\s+/g, " ");

/**
 * Le moteur valide une quête neuve : son donneur est présent dans la scène,
 * elle a un titre et au moins une étape, et le wiki n'a pas déjà une quête de
 * ce nom.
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
    .map((o) => ({ ...o, text: o.text.trim() }))
    .filter((o) => o.text !== "")
    .slice(0, MAX_ETAPES);
  if (objectives.length === 0) return { ok: false, raison: "sans_etape" };
  if (ctx.titresConnus.some((t) => cle(t) === cle(title))) return { ok: false, raison: "deja_connue" };
  return { ok: true, title, objectives };
}

/** Une quête écrite dans le wiki se propose quand son donneur la confie : elle n'a pas commencé, et il est là. Sur un panneau (`affichee`), une annonce sans donneur se relit. */
export function validerOffreExistante(data: QuestBlockData, presentIds: readonly string[], affichee = false): { ok: true } | { ok: false; raison: RefusDeQuete } {
  if (data.state !== "not_started") return { ok: false, raison: "deja_commencee" };
  if (affichee && data.giver === null) return { ok: true };
  if (data.giver?.kind !== "entity" || !presentIds.includes(data.giver.id)) return { ok: false, raison: "donneur_absent" };
  return { ok: true };
}

/**
 * ADR 0128 — l'XP d'une quête neuve, chiffrée par le moteur selon son
 * enjeu et le niveau du personnage : une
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

/** Le bloc `quest` d'une quête neuve, prêt à écrire : pas commencée, ses étapes non cochées. */
export function construireQueteProposee(
  valide: { title: string; objectives: EtapeProposee[] },
  params: { giverId: string | null; rewards: QuestReward[]; newId: () => string }
): QuestBlockData {
  return {
    __v: 1,
    state: "not_started",
    giver: params.giverId ? { kind: "entity", id: params.giverId } : null,
    objectives: valide.objectives.map((o) => ({ id: params.newId(), text: o.text, done: false, ...(o.check ? { check: o.check } : {}) })),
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

/** Toutes les offres vivantes de la séance, répondues ou non. */
export const offresDeLaSeance = (events: readonly JournalEvent[]): OffreDuJournal[] => vivants(events).flatMap((e) => lireOffre(e) ?? []);

/** Les offres encore sans réponse, la plus ancienne d'abord : ce à quoi « j'accepte » répond. */
export function offresEnAttente(events: readonly JournalEvent[]): OffreDuJournal[] {
  const etats = etatDesOffres(events);
  return vivants(events)
    .map(lireOffre)
    .filter((o): o is OffreDuJournal => o !== null && etats.get(o.eventId) === "en_attente");
}

// ——— V3.2-95 : la quête avance avec l'histoire ———

/** Ce que le moteur sait au moment de vérifier : le sac, les morts, le lieu de la scène, et ce que ce tour a fait. */
export interface ContexteDEtape {
  objets: readonly string[];
  morts: ReadonlySet<string>;
  lieux: readonly string[];
  /** Les personnes à qui ce tour a parlé. */
  parleA: ReadonlySet<string>;
  /** Ce que ce tour a donné, et à qui. */
  dons: readonly { objet: string; a: string }[];
  /** Les graines des menaces dont la source est détruite. */
  menacesDetruites: ReadonlySet<number>;
  /** Les graines des intrigues déjouées, ou privées de qui les menait. */
  intriguesDejouees: ReadonlySet<number>;
  /** V4-353 : ce que le personnage a fait aux bandes, qui attend le pas annuel de l'histoire. */
  pertesDesBandes: readonly Pertes[];
  /** V4-353 : la ville où il se trouve (sa page) ; `null` sur la route. */
  ville: string | null;
  /** V4-360 : le niveau de donjon où il se tient ; absent : nulle part sous terre. */
  niveau?: { lieuId: string; rang: number };
  jour: number;
}

export const RIEN_A_CONSTATER: ContexteDEtape = { objets: [], morts: new Set(), lieux: [], parleA: new Set(), dons: [], menacesDetruites: new Set(), intriguesDejouees: new Set(), pertesDesBandes: [], ville: null, jour: 0 };

const nommeDans = (objet: string, voulu: string) => cle(objet).includes(cle(voulu));

/** « Le rapporter à Mira » : l'avoir ne suffit pas, il faut le lui remettre. Vaut pour les quêtes écrites avant V4-24. */
const REMETTRE = /^(?:(?:le|la|les|l'|lui|en)\s*)*(?:rapporter|ramener|remettre|rendre|livrer|donner|restituer)\b/;

function estConstate(o: QuestObjective, c: QuestCheck, giverId: string | null, ctx: ContexteDEtape): boolean {
  switch (c.kind) {
    case "have_item":
      if (giverId !== null && REMETTRE.test(cle(o.text).replace(/[’`]/g, "'"))) return ctx.dons.some((d) => d.a === giverId && nommeDans(d.objet, c.name));
      return ctx.objets.some((o) => nommeDans(o, c.name));
    case "npc_dead":
      return ctx.morts.has(c.entity_id);
    case "reach_location":
      return ctx.lieux.includes(c.entity_id);
    case "talked_to":
      return ctx.parleA.has(c.entity_id);
    case "item_given":
      return ctx.dons.some((d) => d.a === c.entity_id && nommeDans(d.objet, c.name));
    case "threat_destroyed":
      return ctx.menacesDetruites.has(c.seed);
    case "intrigue_foiled":
      return ctx.intriguesDejouees.has(c.seed);
    case "band_broken": {
      const { effectif, chefsTues } = pertesEnAttente(c.band, c.strength, ctx.pertesDesBandes);
      return chefsTues > 0 || effectif < EFFECTIF_MIN;
    }
    case "convoy_arrived":
      return ctx.ville === c.entity_id;
    case "guard_held":
      return ctx.ville === c.entity_id && ctx.jour >= c.day;
    case "level_reached":
      return ctx.niveau?.lieuId === c.place && ctx.niveau.rang >= c.level;
  }
}

/**
 * V4-24 — Les étapes que les faits de ce tour cochent, jamais la parole du
 * récit. Dans l'ordre de la quête, avec deux règles :
 * - « revenir en parler à Mira », ou revenir en ville rendre compte, attend que ce que le moteur vérifie avant soit
 *   fait : saluer Mira en partant ne rend pas compte ;
 * - une fin emporte le chemin : l'objet remis a forcément été trouvé, et une
 *   affaire finie n'a plus d'étapes ouvertes avant elle.
 */
export function etapesConstatees(data: QuestBlockData, ctx: ContexteDEtape): string[] {
  if (data.state !== "in_progress") return [];
  const faites = new Set(data.objectives.filter((o) => o.done).map((o) => o.id));
  const neuves = new Set<string>();
  const cocher = (o: QuestObjective) => {
    if (faites.has(o.id)) return;
    faites.add(o.id);
    neuves.add(o.id);
  };
  data.objectives.forEach((o, i) => {
    const c = o.check;
    if (o.done || !c || !estConstate(o, c, data.giver?.kind === "entity" ? data.giver.id : null, ctx)) return;
    const avant = data.objectives.slice(0, i);
    if ((c.kind === "talked_to" || c.kind === "convoy_arrived") && avant.some((x) => x.check && !faites.has(x.id))) return;
    if (c.kind === "threat_destroyed" || c.kind === "intrigue_foiled") avant.forEach(cocher);
    if (c.kind === "item_given") avant.filter((x) => x.check?.kind === "have_item" && nommeDans(x.check.name, c.name)).forEach(cocher);
    cocher(o);
  });
  return data.objectives.filter((o) => neuves.has(o.id)).map((o) => o.id);
}

/**
 * Une étape que rien ne vérifie se coche à la main. L'intrigue aussi : on la
 * déjoue de bien des façons que le moteur ne voit pas toutes.
 */
export const seCocheALaMain = (o: QuestObjective): boolean => !o.done && (o.check === undefined || o.check.kind === "intrigue_foiled");

/** Coche des étapes ; la dernière fait réussir la quête (`reussie` : la récompense est due, une seule fois, puisque seule une quête en cours se coche). */
export function cocherEtapes(data: QuestBlockData, objectiveIds: readonly string[]): { ok: true; data: QuestBlockData; reussie: boolean } | { ok: false; raison: "pas_en_cours" | "etape_inconnue" } {
  if (data.state !== "in_progress") return { ok: false, raison: "pas_en_cours" };
  if (objectiveIds.length === 0 || !objectiveIds.every((id) => data.objectives.some((o) => o.id === id))) return { ok: false, raison: "etape_inconnue" };
  const objectives = data.objectives.map((o) => (objectiveIds.includes(o.id) ? { ...o, done: true } : o));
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
    else receive.push({ kind: "item", item: g.rule ? { ref: { kind: "rule", key: g.rule }, ...(g.made ? { made: g.made } : {}) } : { label: g.name }, qty: 1 });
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
