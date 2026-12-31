import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import {
  bourseDuJour, chercheUnConnaisseur, connaisseursDuMonde, ddDeLEstimation, dejaEstime, demandeUneEstimation, depenser, estCessible, estimationDe, goutsDeLObjet, interetPour, miseDUnMarchand,
  moisDuJour, offreDuConnaisseur, passerCommande, passeUneCommande, porteOuverte, prixDUnePiece, retourneChez, vendCeMois, type Connaisseur, type Estimation, type ObjetAEstimer, type ObjetsRaresVue,
} from "@/src/core/economie/connaisseurs";
import { BASES, estDeCombat } from "@/src/core/butin/bases";
import { valeurDeLOuvrage } from "@/src/core/butin/objetAssemble";
import { rareteDe } from "@/src/core/butin/rarete";
import { facteurDeLaScene, quelquUnIci } from "@/src/core/economie/comptoir";
import { CONNAISSEURS_CONNUS_MAX, ESTIMATIONS_SUIVIES_MAX, type ConnaisseurConnu, type MetierDeConnaisseur, type PieceRare } from "@/src/core/economie/memoire";
import { valeurDesRestes } from "@/src/core/nature/betesAlterees";
import { SeededRng } from "@/src/core/dice/rng";
import { laVilleDit } from "@/src/core/reputation/rue";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { trouverParLeNom } from "@/src/core/rules/fabrication";
import { FABRICATION_SRD } from "@/src/core/rules/fabricationSrd";
import { estNonIdentifie } from "@/src/core/rules/identification";
import { itemCostPrice, priceCp } from "@/src/core/rules/priceList";
import { enterScene, leaveScene, villeDeLaScene, villeDIci, type SceneState } from "@/src/core/rules/scene";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { TradeItemEntry, TradeOfferEntry } from "@/src/core/rules/tradeIntent";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks";
import { sitesWithinKm } from "@/src/core/worldgen/reveal";
import { deriveSeed } from "@/src/core/worldgen/seed";
import {
  FAITS_FR, MARCHAND_AVEUGLE_FR, MARCHAND_ORDINAIRE_FR, PERSONNE_ICI_FR, descriptionFr, faitDEstimationFr, phraseAcheterFr, phraseCommanderFr, phraseEstimerFr, phraseRevoirFr, phraseVendreFr, PHRASE_CHERCHER_FR, portraitFr, raisonDeLOffreFr, refusFr,
} from "@/src/i18n/connaisseursFr";
import type { Locale } from "@/src/i18n/request";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { itemLabel, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { discoverEntity } from "@/src/server/services/discoveries";
import { catalogueDesObjets } from "@/src/server/services/fabrication";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { marchesDe } from "@/src/server/services/marche";
import { giveNpcGear, giveNpcSheet } from "@/src/server/services/npcSheet";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { promoteToEntity } from "@/src/server/services/promotion";
import { lireLaReserveDeRumeurs } from "@/src/server/services/reputation";
import { ficheRare, type FicheRare } from "@/src/server/services/resolvedRuleset";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { pageDeLaVille } from "@/src/server/services/voyage";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-102 (specs/economie-des-denrees.md §6.1) — le marché des connaisseurs en
 * solo : ce que valent les objets magiques du sac, qui les achète, ce qu'on
 * vend et ce qu'on peut faire chercher. Tout prix se refait ici à la lecture
 * (règles 8 et 16) ; une estimation que le personnage ignore n'entre dans
 * aucun objet envoyé au navigateur (règle 5).
 *
 * Coût (docs/QUOTAS.md) : à chaque lecture de la barre, rien (les fiches du
 * sac sont déjà lues) sauf une lecture groupée des sorts inscrits s'il y a un
 * parchemin. Le reste ne se lit que sur une phrase qui le demande, et la
 * réserve d'un connaisseur se tire une fois par mois de jeu.
 */

// ——— Les objets du sac ———

interface ObjetRare {
  item: InventoryItem;
  aEstimer: ObjetAEstimer;
  estimation: Estimation;
  /** L'objet a aussi un prix d'arme ou d'armure ordinaire sous sa magie. */
  aUneBase: boolean;
}

const cleDe = (ref: { kind: string; key?: string } | undefined): string | null => (ref?.kind === "rule" && ref.key ? ref.key : null);
const cleDeRegle = (item: InventoryItem): string | null => ("ref" in item ? cleDe(item.ref) : null);

type Couts = Readonly<Record<string, { quantity: number; unit: string } | null | undefined>>;
function coutCp(costByKey: Couts, cle: string | null): number | null {
  const cost = cle ? costByKey[cle] : null;
  const prix = cost ? itemCostPrice({ value: cost.quantity, unit: cost.unit }) : null;
  return prix ? priceCp(prix) : null;
}

/** V4-100 : ce que des bêtes altérées ont laissé ; aucune fiche à lire. */
function restesDuSac(items: readonly InventoryItem[]): ObjetRare[] {
  return items.flatMap((item) => {
    const reste = item.qty > 0 && item.remains ? valeurDesRestes(item.remains) : null;
    return reste ? [{ item, aEstimer: { rarete: null, categorie: null, consommable: false, reste }, estimation: reste.valeurCp, aUneBase: false }] : [];
  });
}

/** V4-409 : les objets assemblés dont on connaît la magie ; la rareté se calcule, l'ouvrage s'ajoute comme le prix d'une base. */
function assemblesDuSac(items: readonly InventoryItem[], costByKey: Couts): ObjetRare[] {
  return items.flatMap((item): ObjetRare[] => {
    const rarete = item.qty > 0 && item.made && !item.artefact && !estNonIdentifie(item) ? rareteDe(item.made) : null;
    const cle = cleDeRegle(item);
    const prix = coutCp(costByKey, cle);
    if (!rarete || !cle || prix === null) return [];
    const base = BASES.get(cle);
    const aEstimer: ObjetAEstimer = {
      rarete: rarete.replace("_", " "),
      categorie: base?.arme ? "Weapon" : base && estDeCombat(base) ? "Armor" : cle,
      consommable: false,
      prixDeBaseCp: valeurDeLOuvrage(item, prix),
    };
    const estimation = estimationDe(aEstimer);
    return estimation === null ? [] : [{ item, aEstimer, estimation, aUneBase: true }];
  });
}

/** Les objets magiques reconnus du sac, et les restes de bêtes altérées. Un objet non identifié n'y est pas : il ne doit rien laisser deviner. */
async function objetsRaresDuSac(supabase: TypedClient, p: { rulesetId: string; items: readonly InventoryItem[]; raresParCle: Readonly<Record<string, FicheRare>>; costByKey: Couts }): Promise<ObjetRare[]> {
  const candidats = p.items.flatMap((item) => {
    if (item.qty <= 0 || estNonIdentifie(item) || item.made) return [];
    const magie = "magic" in item ? cleDe(item.magic) : null;
    const cle = magie ?? cleDeRegle(item);
    const fiche = cle ? p.raresParCle[cle] : undefined;
    if (!cle || !fiche) return [];
    // Une fiche magique qui a son prix dans les règles (la potion de guérison) se vend comme avant.
    if (!magie && coutCp(p.costByKey, cle) !== null) return [];
    return [{ item, cle, fiche, base: magie ? coutCp(p.costByKey, cleDeRegle(item)) : null }];
  });
  const sorts = candidats.flatMap((c) => (c.cle === FABRICATION_SRD.parchemin.cle && "spell" in c.item && cleDe(c.item.spell) ? [cleDe(c.item.spell)!] : []));
  const blocs = sorts.length > 0 ? await resolveEntryBlocksInRulesetBatch(supabase, p.rulesetId, sorts) : null;
  const magiques = candidats.flatMap(({ item, cle, fiche, base }): ObjetRare[] => {
    let niveauDuSort: number | undefined;
    if (cle === FABRICATION_SRD.parchemin.cle) {
      const sort = "spell" in item ? cleDe(item.spell) : null;
      const lu = zSpellCastingBlockData.safeParse(sort ? blocs?.get(sort)?.blocksByType.get("spell_casting") : null);
      if (!lu.success) return [];
      niveauDuSort = lu.data.level;
    }
    const aEstimer: ObjetAEstimer = { rarete: fiche.rarete, categorie: fiche.categorie, consommable: fiche.consommable, ...(base !== null ? { prixDeBaseCp: base } : {}), ...(niveauDuSort !== undefined ? { niveauDuSort } : {}) };
    const estimation = estimationDe(aEstimer);
    return estimation === null ? [] : [{ item, aEstimer, estimation, aUneBase: base !== null }];
  });
  return [...magiques, ...assemblesDuSac(p.items, p.costByKey), ...restesDuSac(p.items)];
}

const raresDuPersonnage = (supabase: TypedClient, ctx: CharacterActionContext) =>
  objetsRaresDuSac(supabase, { rulesetId: ctx.rulesetId, items: ctx.inventoryData?.items ?? [], raresParCle: ctx.raresParCle ?? {}, costByKey: ctx.costByKey });

// ——— Qui est là ———

function connaisseursPresents(scene: SceneState | null): ConnaisseurConnu[] {
  if (!scene || scene.activeCombatId || !scene.connaisseurs?.length) return [];
  const ici = new Set(presentsIci(scene).map((p) => p.entityId));
  return scene.connaisseurs.filter((c) => ici.has(c.entityId));
}

// ——— La barre ———

const PREFIXE = "connaisseur:";
type Provenance = "reserve" | "commande";
const idDOffre = (provenance: Provenance, cle: string) => `${PREFIXE}${provenance}:${cle}`;

/** Ce que ce connaisseur a à vendre aujourd'hui : sa pièce du mois, une commande arrivée. */
function piecesDe(c: ConnaisseurConnu, scene: SceneState): { provenance: Provenance; piece: PieceRare; prixCp: number }[] {
  const facteur = facteurDeLaScene(scene, "achat");
  const lots: [Provenance, PieceRare | null][] = [
    ["reserve", c.aVendre?.mois === moisDuJour(scene.time.day) ? c.aVendre.piece : null],
    ["commande", c.commande?.trouvee && c.commande.pretLe <= scene.time.day ? c.commande.piece : null],
  ];
  return lots.flatMap(([provenance, piece]) => {
    const prixCp = piece ? prixDUnePiece(piece, provenance, facteur) : null;
    return piece && prixCp !== null ? [{ provenance, piece, prixCp }] : [];
  });
}

/** Réécrit ce que valent ici les objets magiques du sac, ajoute ce que vend un connaisseur présent, et prépare l'écran. */
export async function objetsRaresDIci(
  supabase: TypedClient,
  p: { scene: SceneState | null; pcEntityId: string; rulesetId: string; items: readonly InventoryItem[]; raresParCle: Readonly<Record<string, FicheRare>>; costByKey: Couts; entrees: readonly TradeItemEntry[] }
): Promise<{ items: TradeItemEntry[]; offers: TradeOfferEntry[]; vue: ObjetsRaresVue | null }> {
  const { scene } = p;
  const rares = await objetsRaresDuSac(supabase, p);
  const presents = connaisseursPresents(scene);
  const ville = scene && !scene.activeCombatId ? villeDIci(scene) : null;
  const aRevoir = (scene?.connaisseurs ?? []).filter((c) => c.siteId === ville && !presents.includes(c));
  if (rares.length === 0 && presents.length === 0 && aRevoir.length === 0) return { items: [...p.entrees], offers: [], vue: null };

  const facteur = scene ? facteurDeLaScene(scene, "vente") : 1;
  const jour = scene?.time.day ?? 1;
  const quelquun = scene !== null && !scene.activeCombatId && quelquUnIci(scene, p.pcEntityId);
  const parId = new Map<string, Partial<TradeItemEntry> & { raison: string | null }>();
  for (const { item, aEstimer, estimation, aUneBase } of rares) {
    const gouts = goutsDeLObjet(aEstimer);
    if (presents.length > 0) {
      const offres = presents.map((c) => ({
        c,
        plafondCp: bourseDuJour(c, jour),
        o: offreDuConnaisseur({ estimation, gouts, gout: c.gout, bourseCp: bourseDuJour(c, jour), rivaux: (scene?.connaisseurs ?? []).filter((r) => r.siteId === c.siteId && r.cle !== c.cle).map((r) => r.gout), facteur }),
      }));
      const acheteurs = offres.flatMap(({ c, plafondCp, o }) => ("offreCp" in o ? [{ c, plafondCp, ...o }] : [])).sort((a, b) => b.offreCp - a.offreCp);
      const meilleur = acheteurs[0];
      if (meilleur) {
        const raison = raisonDeLOffreFr(meilleur.c.nom, meilleur.raison);
        parId.set(item.id, { resaleCp: meilleur.offreCp, connaisseur: { cle: meilleur.c.cle, plafondCp: meilleur.plafondCp }, raisonDuPrix: `${raison}.`, raison });
      } else {
        const premier = offres[0]!;
        parId.set(item.id, { resaleCp: null, raison: "refus" in premier.o ? refusFr(premier.c.nom, premier.o.refus) : null });
      }
      continue;
    }
    if (!quelquun) {
      parId.set(item.id, { resaleCp: null, raison: PERSONNE_ICI_FR });
      continue;
    }
    // Une part tirée au jour de la partie, par objet et par lieu : la redemander ne la change pas.
    const mise = miseDUnMarchand({ estimation, aUneBase, graine: scene?.life?.settlement.seed ?? 0, objet: item.id, lieu: scene?.locationId ?? "" });
    parId.set(item.id, mise === null ? { raison: MARCHAND_AVEUGLE_FR } : { resaleCp: Math.max(1, Math.round(mise * facteur)), raison: MARCHAND_ORDINAIRE_FR });
  }

  const items = p.entrees.map((e) => {
    const change = parId.get(e.id);
    if (!change) return e;
    const { connaisseur, raisonDuPrix } = change;
    // V4-409 : une misère de l'estimation ne descend pas sous le prix de l'ouvrage ; quand elle l'emporte, c'est elle qu'on
    // paie, et le compte des reventes ordinaires (`reprise`) ne vaut plus.
    const garde = change.resaleCp === undefined || (!connaisseur && change.resaleCp !== null && (e.resaleCp ?? 0) >= change.resaleCp);
    if (garde) return e;
    const { reprise, vente, ...reste } = e;
    void reprise;
    void vente;
    const resaleCp = change.resaleCp ?? null;
    return { ...reste, resaleCp, ...(connaisseur ? { connaisseur } : {}), ...(raisonDuPrix ? { raisonDuPrix } : {}) };
  });
  const offers: TradeOfferEntry[] = scene
    ? presents.flatMap((c) => piecesDe(c, scene).map(({ provenance, piece, prixCp }) => ({ id: idDOffre(provenance, c.cle), label: piece.nom, terms: [piece.nom], priceCp: prixCp, ruleKey: piece.cle, connaisseur: c.cle })))
    : [];
  const entreeDe = new Map(items.map((e) => [e.id, e]));
  const vue: ObjetsRaresVue = {
    objets: rares.flatMap(({ item, aEstimer, estimation }) => {
      const e = entreeDe.get(item.id);
      if (!e) return [];
      const essai = dejaEstime(scene?.estimations, item.id);
      const su = presents.length > 0 || essai === "sait";
      const peutChercher = !su && essai === null && ddDeLEstimation(aEstimer) !== null;
      return [
        {
          id: item.id,
          label: e.label,
          qty: item.qty,
          estimation: su ? estimation : peutChercher ? ("a_chercher" as const) : ("ignoree" as const),
          offreCp: e.resaleCp,
          raison: parId.get(item.id)?.raison ?? null,
          phraseEstimer: peutChercher ? phraseEstimerFr(e.label) : null,
          phraseVendre: e.resaleCp !== null ? phraseVendreFr(e.label) : null,
        },
      ];
    }),
    connaisseurs: scene ? presents.map((c) => vueDuConnaisseur(c, scene)) : [],
    aRevoir: aRevoir.map((c) => ({ nom: c.nom, phrase: phraseRevoirFr(c.nom) })),
    phraseChercher: ville && presents.length === 0 && quelquun ? PHRASE_CHERCHER_FR : null,
  };
  return { items, offers, vue };
}

function vueDuConnaisseur(c: ConnaisseurConnu, scene: SceneState): ObjetsRaresVue["connaisseurs"][number] {
  const pieces = piecesDe(c, scene);
  const reserve = pieces.find((x) => x.provenance === "reserve");
  const prete = pieces.find((x) => x.provenance === "commande");
  const cmd = c.commande;
  // Le sort de la commande est jeté d'avance : tant que le jour n'est pas venu, l'écran n'en dit rien (règle 5).
  const etat = !cmd ? null : cmd.pretLe > scene.time.day ? ("attente" as const) : prete ? ("prete" as const) : ("introuvable" as const);
  return {
    cle: c.cle,
    nom: c.nom,
    portrait: portraitFr(c),
    piece: reserve ? { label: reserve.piece.nom, prixCp: reserve.prixCp, phrase: phraseAcheterFr(reserve.piece.nom) } : null,
    commande: cmd && etat ? { label: cmd.piece.nom, etat, prixCp: prete?.prixCp ?? null, phrase: prete ? phraseAcheterFr(cmd.piece.nom) : null } : null,
    phraseCommander: etat === "attente" || etat === "prete" ? null : phraseCommanderFr(c.nom),
  };
}

// ——— L'échange ———

const changer = (scene: SceneState, cle: string, f: (c: ConnaisseurConnu) => ConnaisseurConnu): SceneState => ({ ...scene, connaisseurs: (scene.connaisseurs ?? []).map((c) => (c.cle === cle ? f(c) : c)) });

/** Il a payé : sa bourse s'en souvient. */
export function apresUneVenteRare(scene: SceneState, cle: string, totalCp: number): SceneState {
  return changer(scene, cle, (c) => depenser(c, totalCp, scene.time.day));
}

/** Il a vendu sa pièce : elle n'est plus à vendre, et l'or entre dans sa bourse. */
export function apresUnAchatRare(scene: SceneState, cle: string, offreId: string, prixCp: number): SceneState {
  return changer(scene, cle, (c) => {
    const paye = depenser(c, -prixCp, scene.time.day);
    if (offreId !== idDOffre("commande", cle)) return { ...paye, aVendre: { mois: moisDuJour(scene.time.day), piece: null } };
    delete paye.commande;
    return paye;
  });
}

// ——— Estimer ———

/** L'objet que la phrase nomme, ou « cet objet » quand il n'y en a qu'un. */
function objetNomme(ctx: CharacterActionContext, rares: readonly ObjetRare[], phrase: string): ObjetRare | null {
  const nomme = trouverParLeNom(phrase, rares.map((r) => ({ r, noms: [itemLabel(r.item, ctx.ruleNameByKey), ...("label" in r.item && r.item.label ? [r.item.label] : [])] })));
  if (nomme) return nomme.r;
  return rares.length === 1 && /\b(cet|l'|mon|un) ?objet\b/.test(normalizeForMatching(phrase)) ? rares[0]! : null;
}

export type DemandeDEstimation = { competence: "arcana" | "history"; dc: number; objet: string } | { objet: string; etat: "deja" | "dit" };

/**
 * « J'estime la valeur de la cape » : la compétence (la meilleure d'Arcanes ou
 * d'Histoire) et le DD ; `deja` : l'essai est fait ; `dit` : quelqu'un ici s'y
 * connaît et le dit. `null` : la phrase suit son cours.
 */
export async function ddPourEstimer(supabase: TypedClient, p: { campaignId: string; entityId: string; phrase: string; locale: Locale }): Promise<DemandeDEstimation | null> {
  if (!demandeUneEstimation(p.phrase)) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || scene.activeCombatId) return null;
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return null;
  const vise = objetNomme(ctx, await raresDuPersonnage(supabase, ctx), p.phrase);
  if (!vise) return null;
  const objet = vise.item.id;
  if (connaisseursPresents(scene).length > 0) return { objet, etat: "dit" };
  if (dejaEstime(scene.estimations, objet) !== null) return { objet, etat: "deja" };
  const dc = ddDeLEstimation(vise.aEstimer);
  if (dc === null) return { objet, etat: "deja" };
  const [arcanes, histoire] = [ctx.sheet.skills.arcana.mod, ctx.sheet.skills.history.mod];
  return { competence: histoire > arcanes ? "history" : "arcana", dc, objet };
}

const noterLesEstimations = (scene: SceneState, objets: readonly string[], sait: boolean): SceneState => ({
  ...scene,
  estimations: [...(scene.estimations ?? []).filter((e) => !objets.includes(e.objet)), ...objets.map((objet) => ({ objet, sait }))].slice(-ESTIMATIONS_SUIVIES_MAX),
});

/** Le jet est tombé (ou quelqu'un l'a dit) : le personnage sait, ou n'aura pas d'autre essai. Rend le fait à raconter. */
export async function retenirLEstimation(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; entityId: string; objet: string; sait: boolean; ctx: CharacterActionContext | null; locale: Locale }
): Promise<string | null> {
  const [scene, ctx] = await Promise.all([getSceneState(supabase, p.campaignId), p.ctx ?? resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale)]);
  const vise = ctx ? (await raresDuPersonnage(supabase, ctx)).find((r) => r.item.id === p.objet) : undefined;
  if (!scene || !ctx || !vise) return null;
  await putSceneState(supabase, { campaignId: p.campaignId, state: noterLesEstimations(scene, [p.objet], p.sait), updatedBy: p.callerId });
  return faitDEstimationFr(itemLabel(vise.item, ctx.ruleNameByKey), vise.estimation, p.sait);
}

// ——— Trouver quelqu'un ———

/** L'archétype de vie dont part sa fiche allégée. */
const FICHE_DU_METIER: Record<MetierDeConnaisseur, string> = { collector: "noble", sage: "vieillard", antiquary: "artisan", cleric: "pretre", mage: "vieillard" };
const HEURES = { ouvre: 8, ferme: 20 };

async function monde(supabase: TypedClient, p: { worldId: string; campaignId: string; scene: SceneState }) {
  const siteId = villeDeLaScene(p.scene);
  const [marches, graine] = await Promise.all([siteId ? marchesDe(supabase, p.worldId) : Promise.resolve(null), readGameSeed(supabase, p.campaignId)]);
  const ici = villeDIci(p.scene);
  const villes = marches ? marches.world.sites : ici && p.scene.life ? [{ id: ici, settlement: p.scene.life.settlement }] : [];
  return { siteId, marches, ici, gens: connaisseursDuMonde(villes, graine || marches?.world.seed || p.scene.life?.settlement.seed || 0) };
}

/** Sa page naît à la rencontre : un vrai PNJ, avec sa fiche et ses affaires. `null` si le wiki la refuse. */
async function faireNaitre(supabase: TypedClient, p: { worldId: string; callerId: string; scene: SceneState; c: Connaisseur; ville: string | null }): Promise<ConnaisseurConnu | null> {
  const { c } = p;
  const page = await promoteToEntity(supabase, { worldId: p.worldId, createdBy: p.callerId, name: c.nom, entityKind: "character", visibilityLevel: "public", visibilityScopeId: null, blocks: [{ label: "Description", text: descriptionFr(c, p.ville) }] });
  if (!page.ok) {
    console.error("Page d'un connaisseur non créée", c.cle);
    return null;
  }
  const qui = { entityId: page.entity.id, archetype: FICHE_DU_METIER[c.metier], seed: c.graine, callerId: p.callerId };
  const fiche = await giveNpcSheet(supabase, { worldId: p.worldId, ...qui });
  if (!fiche.ok) console.warn(`Pas de fiche allégée pour un connaisseur (${fiche.reason})`);
  const affaires = await giveNpcGear(supabase, { worldId: p.worldId, ...qui, ville: p.scene.life?.settlement });
  if (!affaires.ok) console.warn("Pas d'équipement pour un connaisseur");
  return { cle: c.cle, siteId: c.siteId, entityId: page.entity.id, nom: c.nom, metier: c.metier, gout: c.gout, bourseCp: c.bourseCp, graine: c.graine, depenseCp: 0, jour: p.scene.time.day };
}

/** La porte s'ouvre-t-elle à ce que la ville dit du personnage ? */
async function laPorteSOuvre(supabase: TypedClient, p: { worldId: string; campaignId: string; entityId: string; scene: SceneState }): Promise<boolean> {
  const reserve = await lireLaReserveDeRumeurs(supabase, { worldId: p.worldId, campaignId: p.campaignId, pcEntityId: p.entityId, locationId: p.scene.locationId, hour: p.scene.time.day * 24 + p.scene.time.hour });
  return porteOuverte(reserve?.cityId ? laVilleDit(reserve.ville, null) : null);
}

/** Ailleurs, la ville la plus proche où quelqu'un achète ; sa page naît au besoin, à peine mentionnée. */
async function rumeurDUnConnaisseur(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; siteId: string; marches: NonNullable<Awaited<ReturnType<typeof marchesDe>>>; gens: readonly Connaisseur[] }): Promise<string | null> {
  const proches = sitesWithinKm(p.marches.world, p.siteId, Number.MAX_SAFE_INTEGER).sort((a, b) => a.km - b.km);
  const ou = proches.find((s) => s.siteId !== p.siteId && p.gens.some((c) => c.siteId === s.siteId));
  const qui = ou ? p.gens.find((c) => c.siteId === ou.siteId) : undefined;
  const ville = ou ? p.marches.world.sites.find((s) => s.id === ou.siteId)?.name : undefined;
  if (!ou || !qui || !ville) return null;
  if (await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId })) {
    const connue = [...p.marches.siteDeLaPage].find(([, s]) => s === ou.siteId)?.[0];
    const carte = connue ? null : await lireLaCarte(supabase, p.worldId);
    const page = connue ?? (carte ? await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.callerId, carte, siteId: ou.siteId }) : null);
    if (page) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page, level: "mentioned" });
  }
  return FAITS_FR.rumeur(ville, qui);
}

// ——— Sa réserve, et ce qu'on lui commande ———

const FICHES_LUES_MAX = 12;
/** Il ne garde pas une pièce au-delà de ses moyens. */
const PIECE_MAX_EN_BOURSES = 3;

function pieceDe(cle: string, nom: string, fiche: FicheRare | null): PieceRare | null {
  // Une arme « +1 » a besoin d'une arme, un parchemin d'un sort : ni l'un ni l'autre ne s'achète tel quel.
  if (!fiche?.rarete || fiche.recoit || cle === FABRICATION_SRD.parchemin.cle) return null;
  return { cle, nom, rarete: fiche.rarete, categorie: fiche.categorie ?? "", consommable: fiche.consommable };
}

async function tirerSaPiece(supabase: TypedClient, p: { rulesetId: string; c: ConnaisseurConnu; mois: number }): Promise<PieceRare | null> {
  if (!vendCeMois(p.c.graine, p.mois)) return null;
  const objets = (await catalogueDesObjets(supabase, p.rulesetId)).filter((o) => o.type === "magic_item").sort((a, b) => a.cle.localeCompare(b.cle));
  const rng = new SeededRng(deriveSeed(p.c.graine, "piece", p.mois));
  const tires = Array.from({ length: Math.min(FICHES_LUES_MAX, objets.length) }, () => objets.splice(rng.nextInt(objets.length), 1)[0]!);
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, p.rulesetId, tires.map((o) => o.cle));
  const possibles = tires.flatMap((o) => {
    const piece = pieceDe(o.cle, o.nom, ficheRare(o.cle, blocs.get(o.cle)));
    const valeur = piece && estCessible(piece) ? estimationDe(piece) : null;
    return piece && typeof valeur === "number" && valeur <= p.c.bourseCp * PIECE_MAX_EN_BOURSES ? [piece] : [];
  });
  return possibles.find((x) => interetPour(p.c.gout, goutsDeLObjet(x)) === "vif") ?? possibles[0] ?? null;
}

async function commander(supabase: TypedClient, p: { rulesetId: string; c: ConnaisseurConnu; jour: number; phrase: string }): Promise<{ c: ConnaisseurConnu; fait: string }> {
  const { c, jour } = p;
  if (c.commande && c.commande.pretLe > jour) return { c, fait: FAITS_FR.commandeEnCours(c.nom, c.commande.piece.nom, c.commande.pretLe - jour) };
  const prete = c.commande?.trouvee ? prixDUnePiece(c.commande.piece, "commande") : null;
  if (c.commande && prete !== null) return { c, fait: FAITS_FR.commandePrete(c.nom, c.commande.piece.nom, prete) };
  const voulu = trouverParLeNom(p.phrase, (await catalogueDesObjets(supabase, p.rulesetId)).filter((o) => o.type === "magic_item"));
  if (!voulu) return { c, fait: FAITS_FR.commandeInconnue(c.nom) };
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, p.rulesetId, [voulu.cle]);
  const piece = pieceDe(voulu.cle, voulu.nom, ficheRare(voulu.cle, blocs.get(voulu.cle)));
  const commande = piece ? passerCommande({ piece, graine: c.graine, jour }) : null;
  const prix = piece ? prixDUnePiece(piece, "commande") : null;
  if (!commande || prix === null) return { c, fait: FAITS_FR.commandeRefusee(c.nom, voulu.nom) };
  return { c: { ...c, commande }, fait: FAITS_FR.commandePassee(c.nom, voulu.nom, commande.pretLe - jour, prix) };
}

/** Ce qu'il dit en recevant : la commande d'abord, puis ce qu'il a à vendre. */
function nouvellesDe(c: ConnaisseurConnu, scene: SceneState): string[] {
  const pieces = piecesDe(c, scene);
  const prete = pieces.find((x) => x.provenance === "commande");
  const reserve = pieces.find((x) => x.provenance === "reserve");
  const cmd = c.commande;
  return [
    ...(prete ? [FAITS_FR.commandePrete(c.nom, prete.piece.nom, prete.prixCp)] : cmd && cmd.pretLe <= scene.time.day ? [FAITS_FR.commandeRatee(c.nom, cmd.piece.nom)] : cmd ? [FAITS_FR.commandeEnCours(c.nom, cmd.piece.nom, cmd.pretLe - scene.time.day)] : []),
    ...(reserve ? [FAITS_FR.aVendre(c.nom, reserve.piece.nom, reserve.prixCp)] : []),
  ];
}

// ——— Après le tour ———

export interface EstimationSansDe {
  objet: string;
  /** `automatique` : le pire jet réussissait ; `dit` : quelqu'un ici le dit ; `deja` : l'essai est passé. */
  etat: "automatique" | "dit" | "deja";
}

/**
 * Les suites d'un tour : une estimation sans dé, quelqu'un qu'on cherche ou
 * qu'on retrouve, une commande passée. Après `negoceApresTour`, dans la même
 * chaîne : elles écrivent toutes deux la scène.
 */
export async function connaisseursApresTour(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; entityId: string; locale: Locale; text: string; estimation: EstimationSansDe | null }
): Promise<{ facts: string[]; sceneARelire: boolean }> {
  const facts: string[] = [];
  let sceneARelire = false;
  if (p.estimation) {
    const { objet, etat } = p.estimation;
    const sait = etat !== "deja" || dejaEstime((await getSceneState(supabase, p.campaignId))?.estimations, objet) === "sait";
    const fait = await retenirLEstimation(supabase, { campaignId: p.campaignId, callerId: p.callerId, entityId: p.entityId, objet, sait, ctx: null, locale: p.locale });
    if (fait) facts.push(fait);
    sceneARelire = fait !== null;
  }

  const cherche = chercheUnConnaisseur(p.text);
  const commande = passeUneCommande(p.text);
  const scene = await getSceneState(supabase, p.campaignId);
  const ici = scene && !scene.activeCombatId ? villeDIci(scene) : null;
  if (!scene || !ici) return { facts, sceneARelire };
  const connus = (scene.connaisseurs ?? []).filter((c) => c.siteId === ici);
  const presents = connaisseursPresents(scene);
  const revient = retourneChez(p.text, connus);
  const passeCommande = commande && presents.length > 0;
  if (!cherche && !revient && !passeCommande) return { facts, sceneARelire };

  if (passeCommande && !cherche && !revient) {
    const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
    if (!ctx) return { facts, sceneARelire };
    const c = presents.find((x) => normalizeForMatching(p.text).includes(normalizeForMatching(x.nom))) ?? presents[0]!;
    const r = await commander(supabase, { rulesetId: ctx.rulesetId, c, jour: scene.time.day, phrase: p.text });
    if (r.c !== c) await putSceneState(supabase, { campaignId: p.campaignId, state: changer(scene, c.cle, () => r.c), updatedBy: p.callerId });
    return { facts: [...facts, r.fait], sceneARelire: true };
  }

  const dejaLa = revient ? presents.find((c) => c.cle === revient.cle) : presents[0];
  if (dejaLa) return { facts: [...facts, FAITS_FR.dejaLa(dejaLa.nom), ...nouvellesDe(dejaLa, scene)], sceneARelire: true };
  if (!revient && !quelquUnIci(scene, p.entityId)) return { facts: [...facts, FAITS_FR.personneAQuiDemander], sceneARelire };

  const { siteId, marches, gens } = revient ? { siteId: null, marches: null, gens: [] as Connaisseur[] } : await monde(supabase, { worldId: p.worldId, campaignId: p.campaignId, scene });
  // Quelqu'un qu'on n'a pas encore vu d'abord ; sinon on renvoie vers une personne déjà connue de la ville.
  const nouveau = gens.find((c) => c.siteId === ici && !connus.some((k) => k.cle === c.cle));
  const dejaVu: ConnaisseurConnu | null = revient ?? (nouveau ? null : (connus[0] ?? null));
  const cible = dejaVu ?? nouveau;
  if (!cible) {
    const rumeur = siteId && marches ? await rumeurDUnConnaisseur(supabase, { worldId: p.worldId, campaignId: p.campaignId, callerId: p.callerId, siteId, marches, gens }) : null;
    return { facts: [...facts, rumeur ?? FAITS_FR.aucun], sceneARelire: sceneARelire || rumeur !== null };
  }
  if (scene.time.hour < HEURES.ouvre || scene.time.hour >= HEURES.ferme) return { facts: [...facts, FAITS_FR.nuit], sceneARelire };
  if (!(await laPorteSOuvre(supabase, { ...p, scene }))) return { facts: [...facts, FAITS_FR.porteFermee(cible.nom)], sceneARelire };

  const ville = marches?.world.sites.find((s) => s.id === ici)?.name ?? null;
  const connu = dejaVu ?? (nouveau ? await faireNaitre(supabase, { worldId: p.worldId, callerId: p.callerId, scene, c: nouveau, ville }) : null);
  if (!connu) return { facts: [...facts, FAITS_FR.aucun], sceneARelire };
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  const mois = moisDuJour(scene.time.day);
  const garni = ctx && connu.aVendre?.mois !== mois ? { ...connu, aVendre: { mois, piece: await tirerSaPiece(supabase, { rulesetId: ctx.rulesetId, c: connu, mois }) } } : connu;
  const rares = ctx ? await raresDuPersonnage(supabase, ctx) : [];
  // S'il était dans une autre pièce du lieu, il rejoint celle-ci.
  let apres = enterScene(leaveScene(scene, garni.entityId), { entityId: garni.entityId, zone: "near" });
  apres = { ...apres, connaisseurs: [...(scene.connaisseurs ?? []).filter((c) => c.cle !== garni.cle), garni].slice(-CONNAISSEURS_CONNUS_MAX) };
  if (rares.length > 0) apres = noterLesEstimations(apres, rares.map((r) => r.item.id), true);
  await putSceneState(supabase, { campaignId: p.campaignId, state: apres, updatedBy: p.callerId });
  return { facts: [...facts, dejaVu ? FAITS_FR.retour(garni.nom) : FAITS_FR.rencontre(garni), ...nouvellesDe(garni, apres)], sceneARelire: true };
}
