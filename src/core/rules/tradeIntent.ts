import { POIDS_D_UN_LIVRE, type Manuel } from "./manuel";
import { lireCommandeDAtelier } from "../butin/commande";
import { normaliser } from "../nature/lexique";
import { EMPLOI_QUI_DURE } from "./emploiQuiDure";
import { firstMatch, type IntentTarget } from "./intent";
import { splitCp } from "./currency";
import type { Trade, TradeReceiveLine } from "./trade";
import { priceCp } from "./priceList";
import { marchandageDansLaPhrase, prixDeVente, type Reprise } from "../economie/negoce";
import { portionEnLivres } from "../nature/portions";
import { quantiteAvant } from "./quantite";
import { normalizeForMatching } from "../linker/normalize";
import type { NiveauDAbondance } from "../economie/familles";
import type { Gemme, ObjetFait } from "../butin/recette";
import type { ComptoirVue, EtalVue } from "../economie/comptoir";
import type { ObjetsRaresVue } from "../economie/connaisseurs";
import type { PriceListGroup, PriceListOffer } from "../schemas/blocks/priceList";

export { splitCp };

/**
 * V3.2-10 (ADR 0110) — lire un achat, une vente ou un don dans « Que fais-tu ? ».
 *
 * Même discipline que `interpretIntent` : une lecture déterministe, sans
 * dé ni écriture, faite dans le navigateur pour s'afficher en frappant. Le
 * serveur ne reçoit que le choix retenu et recalcule le prix lui-même : un
 * prix qui viendrait du client ne vaut rien.
 *
 * **Un verbe ET un objet du catalogue**, jamais l'un sans l'autre. « Je
 * prends la porte de gauche » n'est pas un achat : la porte n'est pas à la
 * carte. Et une offre nommée sans verbe d'échange (« la bière est tiède »)
 * n'en est pas un non plus. Ce qui n'est pas reconnu retombe dans la
 * lecture ordinaire (jet ou action libre).
 *
 * Les montants sont en pièces de cuivre : c'est l'unité où une revente à
 * moitié prix tombe juste (`resaleCp`, `priceList.ts`).
 */

/**
 * `settle` (V3.2-11) : régler l'ardoise du lieu. V4-97 : `hire` engager une
 * personne à gages, `dismiss` la congédier, `spell_service` payer un sort à
 * un PNJ lanceur présent.
 */
export type TradeDirection = "buy" | "sell" | "give" | "settle" | "hire" | "dismiss" | "spell_service";

export interface TradeVerb {
  direction: TradeDirection;
  terms: string[];
}

/** Une offre de la carte du lieu (bloc `price_list`). */
export interface TradeOfferEntry {
  id: string;
  label: string;
  terms: string[];
  priceCp: number;
  /** Une offre qui renvoie à une fiche de règle entre dans le sac ; sinon c'est un service, consommé sur place. */
  ruleKey: string | null;
  /** V3.2-106 : la rubrique de la carte — un plat nourrit, une boisson abreuve (`survival.ts`). Absente : offre saisie sans carte. */
  group?: PriceListGroup;
  /** V4-85 : pourquoi le prix s'écarte nettement de l'ordinaire, en une phrase prête pour les faits du tour. */
  raisonDuPrix?: string;
  /** V4-86 : un lot de denrée en gros ; il entre dans le sac avec son poids (en livres). */
  lot?: { cle: string; poidsLb: number; niveau: NiveauDAbondance };
  /** V4-80 : une chose de la nature ou des champs, à la portion ; elle entre dans le sac sous son nom. */
  wild?: NonNullable<PriceListOffer["wild"]>;
  /** V4-102 : la pièce unique que vend un connaisseur présent. */
  connaisseur?: string;
  /** V4-88 : vendu sous le manteau, dans le dos de la loi : l'échange se risque. */
  noir?: true;
  /** V4-409 : une pièce d'étal, assemblée et unique : sa recette passe dans le sac, et `rang` quitte l'étal du mois. */
  piece?: { made: ObjetFait; rang: number };
  /** V4-430 : une gemme de l'étal ; elle le quitte de même. */
  gemme?: { gem: Gemme; rang: number };
  /** V5-29 : un livre de l'étal, qui enseigne une compétence. */
  livre?: { manual: Manuel; rang: number };
}

/** Un objet du sac de la personne qui joue. */
export interface TradeItemEntry {
  /** L'identifiant de l'objet dans l'inventaire. */
  id: string;
  label: string;
  terms: string[];
  /**
   * Ce qu'on en tire ici, pour un seul : la moitié du prix de sa fiche au cours du lieu, ou le cours d'un lot de
   * denrée (V4-86). `null` : aucun prix connu (objet libre, artéfact), ou personne ici n'achète en gros.
   */
  resaleCp: number | null;
  /** V4-86 : de quoi compter plusieurs unités, chacune un peu moins chère. Absent : `resaleCp` pour chacune. */
  reprise?: Reprise;
  /** V4-86 : où et sous quelle clé noter la vente, pour que le marché s'en lasse. Absent : rien à noter. */
  vente?: { lieu: string; cle: string };
  /** V4-86 : combien le sac en tient, pour « je vends tout le sel ». */
  qty?: number;
  /** V4-86 : la clé du lot de denrée, quand c'en est un. */
  lot?: string;
  /** V4-102 : le connaisseur présent qui l'achète ; sa bourse borne le total. */
  connaisseur?: { cle: string; plafondCp: number };
  /** V4-88 : repris sous le manteau, dans le dos de la loi : l'échange se risque. */
  noir?: true;
  /** V4-102 : ce qui explique l'offre, en une phrase prête pour les faits du tour. */
  raisonDuPrix?: string;
}

/** V4-97 — une personne présente qu'on peut engager (son métier convient), ou déjà engagée (à congédier). */
export interface TradeHireEntry {
  /** L'identifiant de son entité. */
  id: string;
  label: string;
  terms: string[];
  /** Sa cible dans la barre (`entity:<id>`). */
  targetId: string;
  /** Ce qu'elle ferait, en mots (« porter les bagages »). */
  tache: string;
  parJourCp: number;
}

/** V4-97 — un sort qu'un PNJ lanceur présent lancerait contre paiement. */
export interface TradeSpellServiceEntry {
  /** `<entité du lanceur>|<clé du sort>`. */
  id: string;
  /** Le nom du sort. */
  label: string;
  terms: string[];
  /** Le lanceur dans la barre (`entity:<id>`). */
  casterTargetId: string;
  casterLabel: string;
  niveau: number;
  /** Le prix de la table plus les composantes ; `null` si le lieu est trop petit pour ce niveau. */
  priceCp: number | null;
  /** Quand `priceCp` est `null` : la taille de lieu qu'il faudrait (« une bourgade »). */
  ailleurs: string | null;
  /** V4-326 : le lieu de culte ne sert pas ce personnage (`priceCp` est alors `null`), et pourquoi. */
  refus?: string;
  /** V4-326 : pourquoi le prix s'écarte de la table, selon la foi du lieu et celle du personnage. */
  raisonDuPrix?: string;
}

export interface TradeCatalog {
  verbs: TradeVerb[];
  offers: TradeOfferEntry[];
  items: TradeItemEntry[];
  /** La bourse, pour dire « tu as 3 pa sur 5 » ; le serveur revérifie au règlement. */
  purseCp: number;
  /** Le lieu de la scène porte-t-il une carte ? Sans elle, un achat propose de la tirer. */
  hasPriceList: boolean;
  /** V3.2-11 : ce qui est dû sur l'ardoise de ce lieu, en cuivre ; 0 si rien. */
  tabCp: number;
  /** V3.2-11 : ce qu'on écrit pour désigner l'ardoise (« l'ardoise », « ma note », « l'addition »). */
  tabTerms: string[];
  /** V4-97 : les présents qu'on peut engager. */
  hires?: TradeHireEntry[];
  /** V4-97 : les personnes à gages présentes, qu'on peut congédier. */
  engages?: TradeHireEntry[];
  /** V4-97 : les sorts que les lanceurs présents vendent. */
  spellServices?: TradeSpellServiceEntry[];
  /** V4-86 : le comptoir des denrées en gros, quand quelqu'un ici en fait commerce. */
  comptoir?: ComptoirVue;
  /** V4-409 : les pièces d'artisans à vendre ici. */
  etal?: EtalVue;
  /** V4-102 : les objets magiques du sac et les connaisseurs présents. */
  objetsRares?: ObjetsRaresVue;
}

/** L'identifiant de l'ardoise comme objet d'un règlement : elle n'a pas d'autre entrée au catalogue. */
export const TAB_ENTRY_ID = "tab";

export interface TradeReading {
  kind: "trade";
  direction: TradeDirection;
  /** L'offre (achat) ou l'objet du sac (vente, don). */
  entryId: string;
  label: string;
  /** Ce que la personne paie (achat) ou reçoit (vente) ; `null` pour un don ou une vente sans prix connu. */
  priceCp: number | null;
  /** V4-86 : combien (« deux sacs de sel »). Absent : un seul. */
  qty?: number;
  /** V4-86 : ce que pèse un achat de denrée en gros, en livres. */
  poidsLb?: number;
  target: IntentTarget | null;
  matched: { verb: string; object: string; target: string | null };
  /** V4-97 : la tâche d'une personne engagée, le lanceur d'un sort payé, ou pourquoi ce sort ne s'achète pas ici. */
  detail?: string;
}

/** Un verbe d'achat dans un lieu sans carte : l'écran propose de la tirer. */
export interface NoPriceListReading {
  kind: "no_price_list";
  verb: string;
}

function indexedVerbs(verbs: readonly TradeVerb[]): (TradeVerb & { id: string })[] {
  return verbs.map((verb, index) => ({ ...verb, id: String(index) }));
}

export function interpretTrade(rawText: string, catalog: TradeCatalog, targets: readonly IntentTarget[]): TradeReading | NoPriceListReading | null {
  const text = rawText.trim();
  if (text.length === 0) return null;

  // V4-86 : « je marchande le prix du sel » n'est pas un achat, c'est un jet que le serveur pose.
  if (marchandageDansLaPhrase(text)) return null;
  const verbHit = firstMatch(text, indexedVerbs(catalog.verbs));
  if (!verbHit) return null;
  const direction = verbHit.item.direction;
  const targetHit = firstMatch(text, targets);

  // V4-97 : engager ou congédier une personne présente : elle est à la fois l'objet et la cible.
  if (direction === "hire" || direction === "dismiss") {
    // V4-296 : embaucher à la saison est une autre affaire, que le tour joue à part.
    if (EMPLOI_QUI_DURE.test(normaliser(text))) return null;
    const hit = firstMatch(text, (direction === "hire" ? catalog.hires : catalog.engages) ?? []);
    if (!hit) return null;
    return {
      kind: "trade",
      direction,
      entryId: hit.item.id,
      label: hit.item.label,
      priceCp: direction === "hire" ? hit.item.parJourCp : null,
      target: targets.find((t) => t.id === hit.item.targetId) ?? null,
      matched: { verb: verbHit.matchedText, object: hit.matchedText, target: hit.matchedText },
      detail: hit.item.tache,
    };
  }

  // V4-97 : un sort nommé chez un lanceur présent (le lanceur nommé, s'il l'est) ; une offre de la carte l'emporte sur un simple « je paie ».
  if (direction === "buy" || direction === "spell_service") {
    const services = (catalog.spellServices ?? []).filter((s) => !targetHit || s.casterTargetId === targetHit.item.id);
    const sortHit = firstMatch(text, services);
    if (sortHit && (direction === "spell_service" || !firstMatch(text, catalog.offers))) {
      const service = sortHit.item;
      return {
        kind: "trade",
        direction: "spell_service",
        entryId: service.id,
        label: service.label,
        priceCp: service.priceCp,
        target: targets.find((t) => t.id === service.casterTargetId) ?? null,
        matched: { verb: verbHit.matchedText, object: sortHit.matchedText, target: targetHit?.matchedText ?? null },
        detail: service.refus ? `refusé : ${service.refus}` : service.priceCp === null ? `il faut ${service.ailleurs ?? "un plus grand lieu"} pour un sort de ce niveau` : service.casterLabel,
      };
    }
    if (direction === "spell_service") return null;
  }

  // V3.2-11 : « je paie l'ardoise », « je règle ma note » — un verbe d'achat
  // ou de règlement, et l'ardoise nommée. Sans rien de dû ici, rien à régler.
  if (direction === "buy" || direction === "settle") {
    const tabHit = firstMatch(text, [{ id: TAB_ENTRY_ID, terms: catalog.tabTerms }]);
    if (tabHit && catalog.tabCp > 0) {
      return {
        kind: "trade",
        direction: "settle",
        entryId: TAB_ENTRY_ID,
        label: "L'ardoise",
        priceCp: catalog.tabCp,
        target: targetHit?.item ?? null,
        matched: { verb: verbHit.matchedText, object: tabHit.matchedText, target: targetHit?.matchedText ?? null },
      };
    }
    if (direction === "settle") return null;
  }

  // V4-408 : « je commande une épée longue en acier à la forge » n'est pas un achat à l'étal.
  if (direction === "buy" && lireCommandeDAtelier(text)) return null;

  const objectHit = direction === "buy" ? firstMatch(text, catalog.offers) : firstMatch(text, catalog.items);
  if (!objectHit) {
    // V4-102 : passer commande à un connaisseur présent n'est pas acheter : le moteur la prend après le tour.
    if (/^command/.test(normalizeForMatching(verbHit.matchedText)) && (catalog.objetsRares?.connaisseurs.length ?? 0) > 0) return null;
    return direction === "buy" && !catalog.hasPriceList ? { kind: "no_price_list", verb: verbHit.matchedText } : null;
  }

  const entry = objectHit.item;
  const lue = quantiteAvant(text, objectHit.start);
  // « Je vends tout le sel » : ce que le sac en tient. « Tout » ne veut rien dire à l'achat.
  const qty = lue === "tout" ? (direction === "buy" ? 1 : Math.max(1, (entry as TradeItemEntry).qty ?? 1)) : lue;
  const priceCp = direction === "buy" ? (entry as TradeOfferEntry).priceCp * qty : direction === "sell" ? prixDeRevente(entry as TradeItemEntry, qty) : null;
  return {
    kind: "trade",
    direction,
    entryId: entry.id,
    label: entry.label,
    priceCp,
    ...(qty > 1 ? { qty } : {}),
    ...(direction === "buy" && (entry as TradeOfferEntry).lot ? { poidsLb: (entry as TradeOfferEntry).lot!.poidsLb * qty } : {}),
    target: targetHit?.item ?? null,
    matched: { verb: verbHit.matchedText, object: objectHit.matchedText, target: targetHit?.matchedText ?? null },
  };
}

/** Ce qu'on tire de `qty` exemplaires d'un objet du sac ici ; `null` sans prix connu. */
export function prixDeRevente(item: TradeItemEntry, qty: number): number | null {
  if (item.resaleCp === null) return null;
  if (item.connaisseur) return Math.min(item.resaleCp * qty, item.connaisseur.plafondCp);
  return item.reprise ? prixDeVente(item.reprise, qty) : item.resaleCp * qty;
}

/**
 * Les offres d'une carte (bloc `price_list`) en entrées du catalogue. La nuit
 * à l'auberge se dit aussi « la chambre », « un lit » (`lodgingTerms`, le
 * lexique français est passé par l'appelant). Partagé par le serveur, qui
 * construit le catalogue, et par l'écran, qui reçoit une carte tout juste tirée.
 */
export function tradeOffersFromPriceList(offers: readonly PriceListOffer[], lodgingTerms: readonly string[]): TradeOfferEntry[] {
  return offers.map((offer) => ({
    id: offer.id,
    label: offer.label,
    // Ce qui se vend à la portion se demande aussi au singulier (« une mangue »).
    terms: offer.group === "lodging" ? [offer.label, ...lodgingTerms] : offer.wild && /^\S+s$/.test(offer.label) ? [offer.label, offer.label.slice(0, -1)] : [offer.label],
    priceCp: priceCp(offer.price),
    ruleKey: offer.rule_key ?? null,
    group: offer.group,
    ...(offer.wild ? { wild: offer.wild } : {}),
  }));
}

function coinLines(cp: number): { kind: "coins"; coin: string; amount: number }[] {
  return splitCp(cp).map((p) => ({ kind: "coins" as const, coin: p.coin, amount: p.amount }));
}

/** Acheter une offre : son prix contre un objet de règle, un lot de denrée (V4-86), une portion de la nature (V4-80), ou un service. */
export function tradeForOffer(offer: TradeOfferEntry, qty = 1, /** V4-78 : le dernier jour où une viande ou un poisson se mange. */ frais?: number): Trade {
  const receive: TradeReceiveLine = offer.ruleKey
    ? { kind: "item", item: { ref: { kind: "rule", key: offer.ruleKey }, ...(offer.piece ? { made: offer.piece.made } : {}) }, qty }
    : offer.gemme
      ? { kind: "item", item: { label: offer.label, gem: offer.gemme.gem }, qty }
    : offer.livre
      ? { kind: "item", item: { label: offer.label, weight: POIDS_D_UN_LIVRE, manual: offer.livre.manual }, qty }
    : offer.lot
      ? { kind: "item", item: { label: offer.label, weight: { value: offer.lot.poidsLb, unit: "lb" }, trade_good: offer.lot.cle }, qty }
      : offer.wild
        ? { kind: "item", item: { label: offer.label, weight: { value: portionEnLivres(offer.wild.family), unit: "lb" }, wild: { ...offer.wild, known: true, ...(frais !== undefined ? { fresh_until: frais } : {}) } }, qty }
      : { kind: "service", label: offer.label };
  return { give: coinLines(offer.priceCp * qty), receive: [receive] };
}

/** Vendre un objet du sac, ou plusieurs du même : ils sortent, leur prix entre (`totalCp`, pour tous). */
export function tradeForSale(itemId: string, totalCp: number, qty = 1): Trade {
  return { give: [{ kind: "item", itemId, qty }], receive: coinLines(totalCp) };
}

/** Régler l'ardoise : ce qui est dû, en pièces, contre rien de nouveau. */
export function tradeForTab(tabCp: number): Trade {
  return { give: coinLines(tabCp), receive: [] };
}

/** Donner un objet du sac : il sort, rien n'entre. */
export function tradeForGift(itemId: string, qty = 1): Trade {
  return { give: [{ kind: "item", itemId, qty }], receive: [] };
}
