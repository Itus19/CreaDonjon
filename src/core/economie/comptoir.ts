import { normalizeForMatching } from "../linker/normalize";
import { priceCp, prixMultiplie } from "../rules/priceList";
import { esquissesIci, presentsIci } from "../rules/scenePresence";
import { echoppesFermees } from "../worldgen/coutumesEnVille";
import { archetypeCalcule, feteDansLaScene, gensDevantLui, graineCalculee } from "../rules/sceneLife";
import { villeDeLaScene, type SceneState } from "../rules/scene";
import type { TradeItemEntry, TradeOfferEntry } from "../rules/tradeIntent";
import { familleDeLObjet } from "./objets";
import type { PolitiqueDuLieu } from "./politiques";
import type { FamilleDeDenree, NiveauDAbondance } from "./familles";
import { facteurEnBonneMonnaie, facteurPourQuiVend, horsDesEtals, type CommerceDuMonde } from "./prix";
import {
  DENREES_EN_GROS, REPRISE_D_UN_OBJET, REPRISE_EN_GROS, coursDe, coursDeLaVille, denreeEnGros, facteurDuJour, lassitudeParVente, prixDeVente, ventesEncoreSenties,
  type Cours,
} from "./negoce";
import { facteurAuNoir, facteurDeVenteAuNoir, coursAuNoir } from "./marcheNoir";
import type { Gemme } from "../butin/recette";
import type { DonneesDeLaBase } from "../butin/vue";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { ConnaisseurConnu, ContactDuMilieu, SensDuMarchandage } from "./memoire";

/**
 * V4-86 — le comptoir : où l'on achète et vend en gros, et à quel prix, dans
 * la scène d'une partie. Pur ; les mots viennent de l'appelant.
 */

const MARCHANDS: ReadonlySet<string> = new Set(["marchand_etabli", "marchand_ambulant"]);
/** Un marché de plein air tient de l'aube au soir ; chez une personne qui fait commerce, l'heure ne compte pas. */
const OUVERTURE = 6;
const FERMETURE = 20;
export const marcheOuvertA = (heure: number): boolean => heure >= OUVERTURE && heure < FERMETURE;

/** L'endroit où les ventes pèsent sur les prix : toute la ville, ou le lieu seul hors de la carte. */
export function marcheDeLaScene(scene: SceneState): string {
  return villeDeLaScene(scene) ?? scene.locationId;
}

/** Quelqu'un ici fait-il commerce en gros ? `archetypes` : ce que la fiche des présents dit de leur métier, quand on l'a lue. */
export function comptoirOuvert(scene: SceneState, archetypes: ReadonlyMap<string, string | null> = new Map()): boolean {
  if (scene.activeCombatId) return false;
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  // V4-271 : un jour chômé, là où vendre se paie, tout est fermé.
  const fete = feteDansLaScene(scene);
  if (life && fete && echoppesFermees(life.settlement, [fete])) return false;
  if (life?.placeType === "market" && marcheOuvertA(scene.time.hour)) return true;
  const metiers = new Map((life?.workers ?? []).map((w) => [w.entityId, w.archetype ?? null]));
  if (presentsIci(scene).some((p) => MARCHANDS.has(archetypes.get(p.entityId) ?? metiers.get(p.entityId) ?? ""))) return true;
  return esquissesIci(scene).some((s) => {
    const graine = graineCalculee(s.id);
    const archetype = graine === null ? null : archetypeCalcule(scene, graine);
    return archetype ? MARCHANDS.has(archetype) : /\b(marchande?|negociante?|colporteu(?:r|se))\b/.test(normalizeForMatching(`${s.name} ${s.trait}`));
  });
}

/** V4-409 — l'étal d'objets ouvert ici : celui d'un marché ou d'un atelier, le jour, hors des fêtes chômées. `null` : aucun. */
export function etalOuvert(scene: SceneState): "market" | "workshop" | null {
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  if (!life || scene.activeCombatId || !marcheOuvertA(scene.time.hour)) return null;
  const fete = feteDansLaScene(scene);
  if (fete && echoppesFermees(life.settlement, [fete])) return null;
  return life.placeType === "market" || life.placeType === "workshop" ? life.placeType : null;
}

/**
 * V4-217 — quelqu'un ici vend-il des drogues, loi ou pas ? Une fumerie, ou une
 * personne qui en revend, même là où un interdit les a retirées de tout marché.
 */
export function vendSousLeManteau(scene: SceneState, archetypes: ReadonlyMap<string, string | null> = new Map()): boolean {
  if (scene.activeCombatId) return false;
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  if (life?.placeType === "smoking_den") return quelquUnDuLieu(scene);
  return gensDevantLui(scene).some((o) => o.archetype === "revendeur") || presentsIci(scene).some((p) => archetypes.get(p.entityId) === "revendeur");
}

const quelquUnDuLieu = (scene: SceneState): boolean => gensDevantLui(scene).length > 0;

/** Les cours d'ici : ceux du marché quand un comptoir est ouvert, et ceux des drogues, interdites ou non, auprès de qui en vend. */
export function coursDuComptoir(p: { commerce: CommerceDuMonde; siteId: string; ouvert: boolean; manteau: boolean }): Cours[] {
  const auJour = p.ouvert ? coursDeLaVille(p.commerce, p.siteId) : [];
  if (!p.manteau) return auJour;
  const cles = new Set(auJour.map((c) => c.denree.cle));
  return [...auJour, ...DENREES_EN_GROS.filter((d) => d.famille === "drugs" && !cles.has(d.cle)).flatMap((d) => coursDe(p.commerce, p.siteId, d) ?? [])];
}

/** Y a-t-il ici quelqu'un à qui parler ? Une rumeur se demande à une personne. */
export function quelquUnIci(scene: SceneState, pcEntityId: string): boolean {
  return presentsIci(scene).some((p) => p.entityId !== pcEntityId) || esquissesIci(scene).length > 0;
}

/** V4-102 — les connaisseurs que le personnage connaît, et qui sont là. */
export function connaisseursPresents(scene: SceneState | null): ConnaisseurConnu[] {
  if (!scene || scene.activeCombatId || !scene.connaisseurs?.length) return [];
  const ici = new Set(presentsIci(scene).map((p) => p.entityId));
  return scene.connaisseurs.filter((c) => ici.has(c.entityId));
}

/** V4-87 — les politiques que le MJ a posées sur la ville de la scène ; `undefined` : elle suit celles de son État. */
export function politiquesPoseesIci(scene: SceneState): readonly PolitiqueDuLieu[] | undefined {
  return scene.life && scene.life.locationId === scene.locationId ? scene.life.settlement.policies : undefined;
}

export function facteurDeLaScene(scene: SceneState, sens: SensDuMarchandage): number {
  return facteurDuJour(scene.marchandage, { lieu: scene.locationId, jour: scene.time.day, sens });
}

/** Le préfixe d'une offre de lot : aucun identifiant de la carte d'un lieu ne contient deux-points. */
export const PREFIXE_DE_LOT = "gros:";

/** Les lots qu'on achète ici, au prix du jour ; rien de ce qui est en pénurie, ni de ce que la loi interdit sauf auprès de qui en revend. */
export function lotsAVendre(p: { scene: SceneState; commerce: CommerceDuMonde; siteId: string; ouvert: boolean; manteau: boolean; mots: (cle: string) => { label: string; termes: string[] }; raison: (c: Cours) => string | null }): TradeOfferEntry[] {
  const facteur = facteurDeLaScene(p.scene, "achat");
  return coursDuComptoir(p)
    .filter((c) => c.niveau !== "penurie" && (c.politique !== "ban" || (p.manteau && c.denree.famille === "drugs")))
    .map((c) => {
      const { label, termes } = p.mots(c.denree.cle);
      const raison = p.raison(c);
      return {
        id: `${PREFIXE_DE_LOT}${c.denree.cle}`,
        label,
        terms: termes,
        priceCp: priceCp(prixMultiplie(c.prix, facteur)),
        ruleKey: null,
        lot: { cle: c.denree.cle, poidsLb: c.denree.poidsLb, niveau: c.niveau },
        ...(raison ? { raisonDuPrix: raison } : {}),
        // V4-88 : une drogue interdite se paie au même risque chez qui en revend que chez une personne du milieu.
        ...(c.politique === "ban" ? { noir: true as const } : {}),
      };
    });
}

/** V4-88 — le préfixe d'une offre du marché noir : un lot, ou un objet introuvable sur les étals. */
export const PREFIXE_AU_NOIR = "noir:";

/** V4-88 — la personne du milieu que le personnage a trouvée, quand elle est devant lui. */
export function contactPresent(scene: SceneState | null): ContactDuMilieu | null {
  if (!scene || scene.activeCombatId || !scene.contactsDuMilieu?.length) return null;
  const ici = new Set(presentsIci(scene).map((p) => p.entityId));
  return scene.contactsDuMilieu.find((c) => ici.has(c.entityId)) ?? null;
}

/**
 * V4-88 — ce que vend une personne du milieu : les denrées que la ville
 * interdit, rationne ou renchérit, et quelques objets qui ont quitté les étals.
 * `dejaDites` : les lots qui se vendent aussi au grand jour ; ceux d'ici se
 * demandent alors « sous le manteau ».
 */
export function offresAuNoir(p: {
  scene: SceneState;
  commerce: CommerceDuMonde;
  siteId: string;
  contact: ContactDuMilieu;
  dejaDites: ReadonlySet<string>;
  mots: (cle: string) => { label: string; termes: string[] };
}): TradeOfferEntry[] {
  const facteur = facteurDeLaScene(p.scene, "achat");
  const marche = p.commerce.marche(p.siteId);
  const enCachette = (mots: string[], aussiAuJour: boolean) => [...mots.map((m) => `${m} sous le manteau`), ...(aussiAuJour ? [] : mots)];
  const lots = coursAuNoir(p.commerce, p.siteId).map((c): TradeOfferEntry => {
    const { label, termes } = p.mots(c.denree.cle);
    const aussiAuJour = p.dejaDites.has(c.denree.cle);
    return {
      id: `${PREFIXE_AU_NOIR}${c.denree.cle}`,
      label: aussiAuJour ? `${label} sous le manteau` : label,
      terms: enCachette(termes, aussiAuJour),
      priceCp: priceCp(prixMultiplie(c.prix, facteur)),
      ruleKey: null,
      lot: { cle: c.denree.cle, poidsLb: c.denree.poidsLb, niveau: c.niveau },
      noir: true,
    };
  });
  const objets = (p.contact.objets?.liste ?? []).flatMap((o): TradeOfferEntry[] => {
    const famille = familleDeLObjet(o.cle);
    const cote = famille ? marche?.[famille] : undefined;
    const cours = cote && horsDesEtals(cote) ? facteurAuNoir(cote) : null;
    if (cours === null) return [];
    return [{ id: `${PREFIXE_AU_NOIR}objet:${o.cle}`, label: o.nom, terms: enCachette([o.nom], false), priceCp: Math.max(1, Math.round(o.prixCp * cours * facteur)), ruleKey: o.cle, noir: true }];
  });
  return [...lots, ...objets];
}

/**
 * Ce qu'on tire ici d'un objet du sac. Un lot de denrée se vend au comptoir
 * d'une ville de la carte, au cours du lieu ; un objet ordinaire partout, à la
 * moitié de son prix, au cours de sa famille de denrées dans une ville de la
 * carte. Chaque vente récente de la même chose dans la même ville pèse.
 */
export function reventeIci(p: {
  objet: { ruleKey: string | null; prixCp: number | null; lot: string | null; /** V4-77 : la denrée d'une plante cueillie, qui n'a pas de fiche de règle. */ famille?: FamilleDeDenree };
  scene: SceneState | null;
  commerce: CommerceDuMonde | null;
  siteId: string | null;
  ouvert: boolean;
  /** V4-217 : quelqu'un ici achète des drogues, même interdites (`vendSousLeManteau`). */
  manteau?: boolean;
  /** V4-88 : une personne du milieu est là ; elle reprend ce que le grand jour refuse. */
  contact?: boolean;
}): Pick<TradeItemEntry, "resaleCp" | "reprise" | "vente" | "noir"> {
  const { scene, objet } = p;
  const facteur = scene ? facteurDeLaScene(scene, "vente") : 1;
  const lieu = scene ? marcheDeLaScene(scene) : null;
  const population = p.siteId && p.commerce ? p.commerce.population(p.siteId) : (scene?.life?.settlement.population ?? 0);
  const deja = (cle: string) => (scene && lieu ? ventesEncoreSenties(scene.ventes ?? [], lieu, cle, scene.time.day) : 0);

  if (objet.lot) {
    const denree = denreeEnGros(objet.lot);
    const sousLeManteau = p.manteau === true && denree?.famille === "drugs";
    const cours = denree && (p.ouvert || sousLeManteau || p.contact) && p.commerce && p.siteId ? coursDe(p.commerce, p.siteId, denree) : null;
    if (!cours || !lieu) return { resaleCp: null };
    // V4-88 : au grand jour quand il y a un comptoir et le droit ; sinon, la personne du milieu en donne le prix du marché noir.
    const auNoir = p.contact && (!p.ouvert || cours.politique === "ban") ? facteurDeVenteAuNoir(cours) : null;
    if (auNoir === null && !p.ouvert && !sousLeManteau) return { resaleCp: null };
    const cle = `${PREFIXE_DE_LOT}${objet.lot}`;
    // V4-87 : personne ne reprend au grand jour ce que l'État interdit. V4-217 : qui revend des drogues en reprend, au prix du marché noir.
    if (cours.politique === "ban" && !sousLeManteau && auNoir === null) return { resaleCp: null };
    // V4-48, V4-87 : une monnaie affaiblie et une taxe gonflent les étiquettes, pas ce qu'on reçoit en bonnes pièces.
    const enMain = auNoir ?? (cours.politique === "ban" ? facteurEnBonneMonnaie(cours) : facteurPourQuiVend(cours));
    const reprise = { valeurCp: Math.round((priceCp(cours.prix) * enMain) / cours.facteur), reprise: REPRISE_EN_GROS * facteur, dejaVendues: deja(cle), pas: lassitudeParVente(population) };
    return { resaleCp: prixDeVente(reprise, 1), reprise, vente: { lieu, cle }, ...(auNoir !== null || cours.politique === "ban" ? { noir: true as const } : {}) };
  }
  if (objet.prixCp === null) return { resaleCp: null };
  const famille = objet.famille ?? (objet.ruleKey ? familleDeLObjet(objet.ruleKey) : null);
  const ici = famille && p.commerce && p.siteId ? p.commerce.marche(p.siteId)?.[famille] : undefined;
  const interdite = ici?.politique === "ban";
  if (interdite && !p.contact && !(p.manteau && famille === "drugs")) return { resaleCp: null };
  const cote = ici ? (interdite ? facteurEnBonneMonnaie(ici) : facteurPourQuiVend(ici)) : 1;
  const cle = famille ? `famille:${famille}` : null;
  const reprise = {
    valeurCp: Math.round(objet.prixCp * cote),
    reprise: REPRISE_D_UN_OBJET * facteur,
    dejaVendues: cle ? deja(cle) : 0,
    pas: cle && lieu ? lassitudeParVente(population) : 0,
  };
  return { resaleCp: prixDeVente(reprise, 1), reprise, ...(cle && lieu ? { vente: { lieu, cle } } : {}), ...(interdite ? { noir: true as const } : {}) };
}

/** V4-88 — ce qui se vend et se reprend sous le manteau, devant une personne du milieu. */
export interface AuNoirVue {
  chez: string;
  offres: { id: string; label: string; poidsLb: number | null; priceCp: number; phrase: string }[];
  /** La part de risque de chaque échange, en mots : la garde veille plus ou moins. */
  risque: "faible" | "reel" | "eleve";
}

/** V4-409 — ce que l'écran montre de l'étal : chaque pièce telle que qui la vend la dit, et ce qu'il faut de sa base pour en faire une carte. */
export interface EtalVue {
  atelier: boolean;
  pieces: { id: string; label: string; base: string; ligne: InventoryItem; donnees: DonneesDeLaBase; priceCp: number; raison: string | null; phrase: string }[];
  /** V4-430 : les gemmes à vendre. */
  gemmes: { id: string; label: string; gem: Gemme; priceCp: number; raison: string | null; phrase: string }[];
  /** V5-29 : les livres qui enseignent une compétence. */
  livres: { id: string; label: string; priceCp: number; phrase: string }[];
}

/** Ce que l'écran montre du comptoir (esquisse A) : mots et nombres déjà faits par le serveur. `phrase` : ce qu'écrit une ligne touchée. */
export interface ComptoirVue {
  ville: string;
  lots: { id: string; label: string; /** `null` : une dose (V4-218), qui ne pèse rien. */ poidsLb: number | null; priceCp: number; niveau: NiveauDAbondance; raison: string | null; phrase: string }[];
  /** Ce qui manque ici, donc introuvable, et qui s'y vendrait cher. */
  manque: string[];
  /** V4-87 : ce que l'État règle du commerce d'ici, une phrase par denrée. */
  regles: string[];
  ventes: { id: string; label: string; qty: number; premierCp: number; suivantCp: number; phrase: string; /** V4-88 : repris sous le manteau, avec son risque. */ noir?: true }[];
  ailleurs: { id: string; phrase: string; prixCp: number | null; date: string | null }[];
  /** Ce que le personnage porte et peut porter, bêtes et véhicules compris (livres) ; `null` sans règle de charge. */
  charge: { porteeLb: number; capaciteLb: number } | null;
  /** V4-88 — la personne du milieu présente, et ce qu'elle vend ; `null` : elle n'est pas là. */
  noir: AuNoirVue | null;
  /** V4-88 — ce qu'on écrit pour chercher le marché noir, ou pour retrouver qui le tient ; `null` : on y est. */
  phraseNoir: string | null;
}
