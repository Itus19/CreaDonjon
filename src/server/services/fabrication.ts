import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ObjetFait } from "@/src/core/butin/recette";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zArmorBlockData, zItemPropertiesBlockData, zWeaponBlockData, type ItemPropertiesBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import type { Quantity } from "@/src/core/schemas/rule-blocks/primitives";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { ACTIONS_SRD } from "@/src/core/rules/actionsSrd";
import { niveauDeMetier } from "@/src/core/rules/outils";
import { COIN_VALUE_CP, totalValueCp, type CoinType } from "@/src/core/rules/currency";
import { BASES } from "@/src/core/butin/bases";
import { provenanceDeLaVille } from "@/src/core/butin/provenance";
import { direLAssemblage, factureDeLOuvrage, lireLAssemblage, matiereEnVente, matieresPour, objetFini, planAssemble, racheterLaMatiere, raterLOuvrage, traitsPour } from "@/src/core/butin/ouvrage";
import { matiereConvient, matiereCourante, TABLES_DU_BUTIN } from "@/src/core/butin/tables";
import { zAssemblage, type Assemblage } from "@/src/core/rules/fabricationOuvrage";
import { seedFromId } from "@/src/core/rules/priceList";
import { FACTURE_LABELS_FR, nomAssemble } from "@/src/i18n/butinFr";
import { commandesVues, devisDIci, tourDeCommande, type CommandesVues, type DevisVus } from "@/src/server/services/commandesDAtelier";
import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { serverRng } from "@/src/server/services/rng";
import { canCastSpell, lancableParEmplacement } from "@/src/core/rules/castableSpells";
import { estConsommable, lancersDeLObjet, SORT_INSCRIT } from "@/src/core/rules/objetQuiLance";
import { usesProficiency } from "@/src/core/rules/sheet";
import { SKILLS, type Skill } from "@/src/core/rules/abilities";
import { splitCp } from "@/src/core/rules/tradeIntent";
import { formatCpFr } from "@/src/i18n/fr";
import {
  abandonnerLOuvrage,
  atelierDe,
  bonusEcrit,
  conditionsDuJour,
  maitriseQuiManque,
  libelleDOutil,
  type ConditionsDuJour,
  coutDuDepart,
  jourDeTravail,
  lireFabrication,
  lireRarete,
  livrerLOuvrage,
  quantiteLivree,
  matieresDisponibles,
  motsDe,
  nouvelOuvrage,
  phraseDuRefus,
  planDOuvrage,
  poserLOuvrage,
  retenirLEssai,
  trouverParLeNom,
  type Artisan,
  type FicheAFabriquer,
  type FicheDObjet,
  type GenreDOuvrage,
  type Ouvrage,
  type PersoArtisan,
  type PlanDOuvrage,
  type ValeursDuParchemin,
} from "@/src/core/rules/fabrication";
import { dire } from "@/src/server/services/recueilDesFaits";
import { FABRICATION_SRD, type CategorieHorsListe } from "@/src/core/rules/fabricationSrd";
import type { TailleDeLieu } from "@/src/core/rules/servicesSrd";
import { tailleDuLieu } from "@/src/core/rules/sortsPayants";
import type { SceneState } from "@/src/core/rules/scene";
import { savoirsDeLaPage } from "@/src/core/worldgen/savoirsEnVille";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { SEUIL_D_AMITIE } from "@/src/core/rules/releve";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listRulesetEntries, listRulesetEntriesByKeys, listTranslationsForEntries } from "@/src/server/repos/rules";
import { resolveEntryBlocksInRuleset, resolveEntryBlocksInRulesetBatch, walkRulesetChain, type ResolvedEntryBlocks } from "@/src/server/services/rules";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { piedPourLOuvrage, resteDeBetePourLOuvrage } from "@/src/server/services/piedsAlteres";
import { plantesPourLOuvrage } from "@/src/server/services/plantes";
import { aLesOutilsDeJoaillier, gemmesDeLAtelier, gesteDeLaPhrase, jouerUnGesteDeGemme, type GemmesDeLAtelier } from "@/src/server/services/gestesDeGemme";
import { enchantementDeLaPhrase, enchantementsPossibles, jouerUnEnchantement, objetsAEnchanter, type EnchantementVu, type ObjetsAEnchanter } from "@/src/server/services/enchantement";
import { joaillierIci } from "@/src/server/services/etalDesObjets";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { itemLabel, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import type { LigneDeCommerce } from "@/src/i18n/commerceFr";
import { lireTonCommerce } from "@/src/server/services/commerceDuPersonnage";
import { isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-89 — La fabrication côté serveur : lire les fiches (l'objet, les outils
 * et leur liste « Artisanat », le sort d'un parchemin), payer les matières,
 * jouer les journées, livrer l'objet. Les règles vivent dans
 * `src/core/rules/fabrication.ts` ; ici, les lectures et les écritures.
 *
 * Coût (docs/QUOTAS.md) : rien les tours qui ne parlent pas de fabriquer. Un
 * tour de fabrication : la liste des objets du ruleset (avec leurs noms
 * français, une lecture paginée par maillon) seulement pour un ouvrage
 * nouveau, les fiches de l'objet et des outils (trois requêtes), le sac, et
 * une ou deux révisions du sac (le paiement, puis l'ouvrage).
 */

/** Les outils qui ont une liste « Artisanat » : leurs fiches disent ce qu'ils fabriquent. */
const OUTILS = ACTIONS_SRD.outils.map((o) => o.cle);

/** Au plus tant de journées enchaînées en un tour : un harnois de 150 jours se fait en plusieurs fois. */
export const JOURS_MAX_PAR_TOUR = 30;

function prixEnCp(q: Quantity | undefined): number | null {
  if (!q) return null;
  const parPiece = COIN_VALUE_CP[q.unit as CoinType];
  return parPiece === undefined ? null : Math.round(q.value * parPiece);
}

function proprietes(blocs: ResolvedEntryBlocks | undefined): ItemPropertiesBlockData | undefined {
  const p = zItemPropertiesBlockData.safeParse(blocs?.blocksByType.get("item_properties"));
  return p.success ? p.data : undefined;
}

function categorieHorsListe(blocs: ResolvedEntryBlocks | undefined, props: ItemPropertiesBlockData | undefined): CategorieHorsListe {
  const arme = zWeaponBlockData.safeParse(blocs?.blocksByType.get("weapon"));
  if (arme.success) return arme.data.is_ranged ? "weapon_ranged" : "weapon_melee";
  const armure = zArmorBlockData.safeParse(blocs?.blocksByType.get("armor"));
  if (armure.success) return `armor_${armure.data.category}`;
  const c = (props?.category ?? "").toLowerCase();
  if (/instrument/.test(c)) return "instrument";
  if (/gaming|jeu/.test(c)) return "jeu";
  if (/tool|outil/.test(c)) return "outil";
  return "autre";
}

/** Les listes « Artisanat » des outils du ruleset, par objet : quels outils fabriquent cette clé. */
function outilsQuiFabriquent(cle: string, blocsDesOutils: ReadonlyMap<string, ResolvedEntryBlocks>): string[] {
  return OUTILS.filter((o) => proprietes(blocsDesOutils.get(o))?.crafts?.includes(cle));
}

function ficheDObjet(cle: string, nom: string, blocs: ResolvedEntryBlocks | undefined, blocsDesOutils: ReadonlyMap<string, ResolvedEntryBlocks>): FicheDObjet {
  const props = proprietes(blocs);
  const arme = zWeaponBlockData.safeParse(blocs?.blocksByType.get("weapon"));
  const armure = zArmorBlockData.safeParse(blocs?.blocksByType.get("armor"));
  const prix = prixEnCp(props?.cost) ?? (arme.success ? prixEnCp(arme.data.cost) : null) ?? (armure.success ? prixEnCp(armure.data.cost) : null);
  return { genre: "objet", cle, nom, prixCp: prix, artisanat: outilsQuiFabriquent(cle, blocsDesOutils), categorie: categorieHorsListe(blocs, props), ...(props?.bundle_size ? { lot: props.bundle_size } : {}) };
}

/** Ce que l'on demande de fabriquer, avant de lire les fiches. */
export type DemandeDOuvrage = { cle: string; nom: string; base?: { cle: string; nom: string }; /** V4-408 : la matière et les traits d'un objet assemblé. */ make?: Assemblage } | { sort: { cle: string; nom: string } };

/** Les fiches lues et le plan qui en sort, ou la raison du refus. */
export async function planDeLaDemande(supabase: TypedClient, params: { rulesetId: string; demande: DemandeDOuvrage }): Promise<{ ok: true; plan: PlanDOuvrage } | { ok: false; raison: string }> {
  const d = params.demande;
  if ("sort" in d) {
    const fiche = await resolveEntryBlocksInRuleset(supabase, params.rulesetId, d.sort.cle);
    const casting = zSpellCastingBlockData.safeParse(fiche?.blocksByType.get("spell_casting"));
    if (!casting.success) return { ok: false, raison: `La fiche de ${d.sort.nom} ne dit pas son niveau.` };
    return planDOuvrage({ genre: "parchemin", sort: { cle: d.sort.cle, nom: d.sort.nom, niveau: casting.data.level, ...(casting.data.material ? { materiel: casting.data.material } : {}) } });
  }
  const cles = [d.cle, ...(d.base ? [d.base.cle] : []), ...OUTILS];
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, params.rulesetId, cles);
  const fiche = blocs.get(d.cle);
  if (!fiche) return { ok: false, raison: `${d.nom} n'est pas dans les règles de cette partie.` };
  const issue = planDOuvrage(ficheAFabriquer({ cle: d.cle, nom: d.nom, fiche, base: d.base ? { cle: d.base.cle, nom: d.base.nom, blocs: blocs.get(d.base.cle) } : null, blocsDesOutils: blocs }));
  return issue.ok && d.make ? planAssemble(issue.plan, d.make) : issue;
}

/** V4-408 : le monde donne-t-il des objets assemblés ? (une lecture, seulement quand on fabrique ou qu'on ouvre l'atelier) */
const mondeAssemble = async (supabase: TypedClient, worldId: string): Promise<boolean> => (await lireLesReglagesDuMonde(supabase, worldId))?.butin === "assembled";

/** La fiche à fabriquer, lue dans les blocs de l'objet (et de sa base, pour un objet magique posé sur une arme ou une armure). */
export function ficheAFabriquer(p: { cle: string; nom: string; fiche: ResolvedEntryBlocks; base: { cle: string; nom: string; blocs: ResolvedEntryBlocks | undefined } | null; blocsDesOutils: ReadonlyMap<string, ResolvedEntryBlocks> }): FicheAFabriquer {
  if (p.fiche.entryType !== "magic_item") return ficheDObjet(p.cle, p.nom, p.fiche, p.blocsDesOutils);
  const props = proprietes(p.fiche);
  const act = zActivationBlockData.safeParse(p.fiche.blocksByType.get("activation"));
  const lancers = act.success ? lancersDeLObjet(act.data, { itemKey: p.cle }) : [];
  const recoit = props?.receives === "weapon" || props?.receives === "armor" ? props.receives : null;
  return {
    genre: "magique",
    cle: p.cle,
    nom: p.nom,
    rarete: props?.rarity ?? null,
    categorie: props?.category ?? null,
    consommable: estConsommable(props?.category, act.success ? act.data : null, p.cle),
    sorts: lancers.filter((l) => l.spell !== SORT_INSCRIT).map((l) => l.spell),
    recoit,
    base: p.base ? ficheDObjet(p.base.cle, p.base.nom, p.base.blocs, p.blocsDesOutils) : null,
  };
}

/** Le personnage, tel que la fabrication le lit dans sa fiche calculée et son sac. */
export function persoArtisan(ctx: CharacterActionContext, inventaire: InventoryBlockData | undefined): PersoArtisan {
  const items = inventaire?.items ?? [];
  const cleDe = (i: InventoryItem) => ("ref" in i && i.ref.kind === "rule" ? i.ref.key : null);
  return {
    nom: ctx.entityName,
    outilsMaitrises: ctx.sheet.toolProficiencies,
    niveauDeMetier: (outil) => niveauDeMetier(ctx.sheet, outil),
    competences: SKILLS.filter((s: Skill) => usesProficiency(ctx.sheet.skills[s])),
    outilsPossedes: items.filter((i) => i.qty > 0).flatMap((i) => (cleDe(i) ? [cleDe(i)!] : [])),
    sortPrepare: (cle) => canCastSpell(ctx.spellcastingData?.known, ctx.sheet.grantedSpells, cle) && lancableParEmplacement(ctx.spellcastingData, cle),
    objets: items.map((i) => ({ id: i.id, nom: "label" in i ? i.label : (ctx.ruleNameByKey[cleDe(i) ?? ""] ?? cleDe(i) ?? ""), qty: i.qty, valeurPo: null })),
    nomDuSort: (cle) => ctx.ruleNameByKey[cle] ?? cle,
  };
}

/** Ce que le parchemin fini garde de qui l'a écrit. */
function valeursDuParchemin(ctx: CharacterActionContext, plan: PlanDOuvrage): ValeursDuParchemin {
  const sc = ctx.sheet.spellcasting;
  return {
    ...(sc ? { dc: sc.saveDc, attack_bonus: sc.attackBonus } : {}),
    ...(plan.sort?.niveau === 0 ? { caster_level: Math.max(1, ctx.sheet.prerequisiteFacts.level) } : {}),
  };
}

/**
 * Les aides du solo, présentes ici :
 * - une personne engagée à gages pour « aider à fabriquer ». Engagée, elle a accepté ; artisan qualifié (SRD,
 *   « Employés »), elle maîtrise l'outil de l'ouvrage, mais pas les Arcanes : elle n'aide ni à un objet magique ni
 *   à un parchemin ;
 * - un compagnon bâti comme un personnage (bloc `character`, V4-177) qui est l'ami du personnage (attitude au-delà
 *   du seuil d'amitié) : il accepte, et ses maîtrises sont celles de sa fiche calculée.
 * Coût : rien sans présent ; sinon les blocs `character` des présents (une lecture) et, s'il y en a, leurs
 * attitudes (une lecture) et la fiche de chacun.
 */
async function aidesDuSolo(supabase: TypedClient, p: { scene: SceneState; ctx: CharacterActionContext; plan: PlanDOuvrage; campaignId: string }): Promise<Artisan[]> {
  const ici = [...new Set(presentsIci(p.scene).map((x) => x.entityId))].filter((id) => id !== p.ctx.entityId);
  const engages = (p.scene.gages?.[p.ctx.entityId] ?? []).filter((e) => e.tache === "fabriquer" && ici.includes(e.entityId));
  const aides: Artisan[] = engages.map((e) => ({ nom: e.nom, outilsMaitrises: p.plan.outils, competences: [] }));
  const autres = ici.filter((id) => !engages.some((e) => e.entityId === id));
  if (autres.length === 0) return aides;
  const fiches = (await listBlocksByTypeForEntities(supabase, autres, "character")).map((b) => b.entity_id);
  if (fiches.length === 0) return aides;
  const attitudes = await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: fiches, targetEntityId: p.ctx.entityId });
  for (const a of attitudes) {
    const amitie = (a.axes as Record<string, unknown> | null)?.friendship_hostility;
    if (typeof amitie !== "number" || amitie < SEUIL_D_AMITIE) continue;
    const c = await resolveCharacterActionContext(supabase, a.source_entity_id, p.campaignId, "fr");
    if (c) aides.push(persoArtisan(c, c.inventoryData));
  }
  return aides;
}

const note = (texte: string): string => dire({ sorte: "fabrication_note", texte });
/** V4-315 : des journées de travail, leur ligne chiffrée et ce que la plume en raconte. */
const ouvrageDit = (plan: PlanDOuvrage, jours: number, fini: boolean, texte: string): string =>
  dire({ sorte: "ouvrage", moyen: { cle: atelierDe(plan), nom: plan.nom }, issue: fini ? "reussite" : "partielle", mesures: { jours }, texte });

/**
 * Les journées, une à une ; la première condition qui manque arrête tout (l'imprévu). Rend le sac avec
 * l'ouvrage avancé, ou l'objet livré au dernier jour.
 */
function jouerLesJournees(p: {
  ctx: CharacterActionContext;
  inventaire: InventoryBlockData;
  ouvrage: Ouvrage;
  plan: PlanDOuvrage;
  aides: readonly Artisan[];
  /** Les conditions du premier jour, déjà vérifiées ; `null` : à vérifier. */
  premier: ConditionsDuJour | null;
  demandes: number;
  jour: number;
}): { inventaire: InventoryBlockData; jours: number; faits: string[]; livre: boolean } {
  const { ctx, plan } = p;
  let { inventaire, ouvrage } = p;
  const faits: string[] = [];
  let jours = 0;
  let livre = false;
  let refusees: { nom: string; raison: string }[] = [];
  while (jours < p.demandes) {
    const c = jours === 0 && p.premier ? p.premier : conditionsDuJour({ plan, perso: persoArtisan(ctx, inventaire), aides: p.aides, ...(ouvrage.tool ? { outilImpose: ouvrage.tool } : {}), ...(ouvrage.max_helpers !== undefined ? { maxAides: ouvrage.max_helpers } : {}) });
    if (!c.ok) {
      faits.push(note(phraseDuRefus(plan.nom, c.raisons)));
      break;
    }
    refusees = c.aidesRefusees;
    const j = jourDeTravail({ ouvrage, plan, aides: c.aides, jour: p.jour + jours });
    jours += 1;
    ouvrage = j.ouvrage;
    let made: ObjetFait | undefined;
    if (j.fini && plan.assemblage) {
      // V4-408 : le dernier jour jette la facture ; un ouvrage raté se reprend du début.
      const niveau = c.outil ? persoArtisan(ctx, inventaire).niveauDeMetier!(c.outil) : 0;
      const de = serverRng.nextInt(20) + 1;
      const craft = factureDeLOuvrage(de, niveau);
      const jet = `${de} au dé ${niveau < 0 ? "−" : "+"} ${Math.abs(niveau)} de métier : ${de + niveau}`;
      if (!craft) {
        ouvrage = raterLOuvrage(ouvrage);
        faits.push(ouvrageDit(plan, jours, false, `${plan.nom} est raté (${jet}) : l'ouvrage est à refaire${ouvrage.to_pay_cp ? `, et la moitié de la matière à racheter (${formatCpFr(ouvrage.to_pay_cp)})` : ""}.`));
        break;
      }
      made = objetFini({ make: plan.assemblage, craft, graine: seedFromId(ouvrage.id), artisan: ctx.entityId });
      faits.push(note(`${nomAssemble(BASES.get(plan.cle)?.nom ?? plan.nom, { made })}, ${FACTURE_LABELS_FR[craft]} (${jet}).`));
    }
    if (j.fini) {
      inventaire = livrerLOuvrage({ inventaire, ouvrage, plan, nouvelId: () => crypto.randomUUID(), ...(made ? { made } : {}), ...(plan.genre === "parchemin" ? { parchemin: valeursDuParchemin(ctx, plan) } : {}), composanteId: c.composanteId });
      faits.push(ouvrageDit(plan, jours, true, `${jours > 1 ? `${jours} journées de travail` : "Une journée de travail"} : ${plan.nom} est fini${quantiteLivree(plan, ouvrage) > 1 ? ` (${quantiteLivree(plan, ouvrage)})` : ""} et entre dans le sac.`));
      livre = true;
      break;
    }
    if (jours === p.demandes) {
      const reste = plan.jours - ouvrage.progress;
      faits.push(ouvrageDit(plan, jours, false, jours > 1 ? `${jours} journées de travail sur ${plan.nom} : ${reste} journée${reste > 1 ? "s" : ""} de travail restent.` : j.fait));
    }
  }
  for (const r of refusees) faits.push(note(`${r.nom} ne peut pas aider : ${r.raison}.`));
  if (!livre) inventaire = poserLOuvrage(inventaire, ouvrage);
  return { inventaire, jours, faits, livre };
}

export interface TourDeFabrication {
  /** Le temps du tour : 8 heures par journée faite, et les nuits entre deux journées ; `null` : aucune journée. */
  minutes: number | null;
  jours: number;
  faits: string[];
}

/** V4-345 : une arme ou une armure enchantée demande le beau métal ; la ville le sait ou non, là où le savoir vit. */
function savoirFaireIci(scene: SceneState, plan: PlanDOuvrage): { savoirFaire?: "present" | "absent" } {
  const ici = plan.outils.includes("smiths-tools") && scene.life?.locationId === scene.locationId ? savoirsDeLaPage(scene.life.settlement) : null;
  return ici ? { savoirFaire: ici.savoirs.some((s) => s.savoir === "fine_metal") ? "present" : "absent" } : {};
}

function tailleDeLaScene(scene: SceneState): TailleDeLieu | null {
  const s = scene.life && scene.life.locationId === scene.locationId ? scene.life.settlement : null;
  return s ? tailleDuLieu({ population: s.population, zone: s.zone }) : null;
}

/** Le nom de l'objet sans sa matière : « Épée longue » pour l'ouvrage « Épée longue d'acier ». */
const nomDeBase = (o: Ouvrage): string => (o.make ? BASES.get(o.key)?.nom : undefined) ?? o.label.replace(/\s*\(.*\)$/, "");

/**
 * V4-408 : la matière que la phrase choisit. Un reste de bête ou une matière altérée du sac qu'elle nomme en devient la
 * matière ; les autres s'achètent là où l'on en vend. `texte` : la phrase où le sac se cherche ensuite (le reste nommé).
 */
function choisirLaMatiere(
  supabase: TypedClient,
  p: { plan: PlanDOuvrage; inventaire: InventoryBlockData; ctx: CharacterActionContext; params: { scene: SceneState; texte: string; campaignId: string; callerId: string } }
): { ok: true; plan: PlanDOuvrage; texte: string } | { ok: false; raison: string } {
  const { plan, inventaire, ctx } = p;
  const { scene, texte } = p.params;
  const { material, traits } = lireLAssemblage(texte, BASES.get(plan.cle)?.nom ?? plan.nom);
  const voulus = traits.length > 0 ? { traits } : {};
  const fait = (make: Assemblage, dans = texte) => {
    const issue = planAssemble(plan, make);
    return issue.ok ? { ok: true as const, plan: issue.plan, texte: dans } : issue;
  };
  const agit = { worldId: ctx.worldId, campaignId: p.params.campaignId, userId: p.params.callerId, entityId: ctx.entityId, scene, inventaire, outils: plan.outils, coutCp: Math.max(1, plan.matieresCp) };

  const restes = inventaire.items.flatMap((i) => (i.qty > 0 && i.remains && i.remains.kind !== "fossil" ? [{ especes: i.remains.species, nom: itemLabel(i, ctx.ruleNameByKey) }] : []));
  const nomme = trouverParLeNom(texte, restes.map((r) => ({ ...r, noms: [r.nom] }))) ?? (material === "beast" ? restes[0] : undefined);
  if (nomme && (material === undefined || material === "beast")) {
    const dans = `${texte} ${nomme.nom}`;
    if (resteDeBetePourLOuvrage(supabase, { ...agit, texte: dans, magique: false })) return fait({ material: "beast", material_from: `beast:${nomme.especes}`, ...voulus }, dans);
  }
  if (material === "beast") return { ok: false, raison: `Rien dans le sac pour faire ${plan.nom} de la dépouille d'une bête.` };

  if ((material === undefined || material === "altered") && piedPourLOuvrage(supabase, { ...agit, texte }) && matiereConvient(TABLES_DU_BUTIN.matieres.get("altered")!, plan.cle)) return fait({ material: "altered", ...voulus });
  if (material === "altered") return { ok: false, raison: `Rien dans le sac que la phrase nomme ne donne de matière altérée pour ${plan.nom}.` };

  const m = TABLES_DU_BUTIN.matieres.get(material ?? matiereCourante(plan.cle))!;
  if (m.goods === null) return { ok: false, raison: `Cette matière (${m.name}) ne s'achète nulle part : il faut en trouver.` };
  if (tailleDeLaScene(scene) && !matiereEnVente(m, provenanceDeLaVille(scene.life!.settlement))) return { ok: false, raison: `Personne ici ne vend cette matière (${m.name}) : elle ne se trouve que là où l'on sait travailler le beau métal.` };
  return fait({ material: m.key, ...voulus });
}

/** Racheter la moitié de matière qu'un ouvrage raté a perdue. */
async function racheter(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; inventaire: InventoryBlockData; ouvrage: Ouvrage; nom: string; campaignId: string | null; userId: string }
): Promise<{ inventaire: InventoryBlockData; ouvrage: Ouvrage; fait: string } | { refus: string }> {
  const du = p.ouvrage.to_pay_cp ?? 0;
  const systeme = await readCurrencySystemForEntity(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId });
  const bourse = totalValueCp(p.inventaire.currency, systeme);
  if (bourse < du) return { refus: `Il faut racheter ${formatCpFr(du)} de matière pour ${p.nom} ; la bourse n'a que ${formatCpFr(bourse)}.` };
  const paye = await applyTrade(supabase, { entityId: p.ctx.entityId, trade: { give: splitCp(du).map((x) => ({ kind: "coins" as const, coin: x.coin, amount: x.amount })), receive: [] }, actorUserId: p.userId, system: systeme });
  if ("error" in paye || "status" in paye) return { refus: `La matière de ${p.nom} n'a pas pu être rachetée.` };
  const ouvrage = racheterLaMatiere(p.ouvrage);
  return { inventaire: poserLOuvrage(paye.block.data, ouvrage), ouvrage, fait: `Matière rachetée pour ${p.nom} : ${formatCpFr(du)}.` };
}

/** Les objets du ruleset, avec leurs noms anglais et français, pour lire la phrase. */
export async function catalogueDesObjets(supabase: TypedClient, rulesetId: string): Promise<{ cle: string; type: string; nom: string; noms: string[] }[]> {
  const chain = await walkRulesetChain(supabase, rulesetId);
  const parCle = new Map<string, { cle: string; type: string; nom: string; noms: string[] }>();
  for (const link of chain) {
    for (const e of await listRulesetEntries(supabase, link.rulesetId, { entryTypes: ["item", "magic_item"], locale: "fr" })) {
      if (parCle.has(e.entry_key)) continue;
      const raw = e.source_raw as { name?: unknown } | null;
      const en = typeof raw?.name === "string" ? raw.name : null;
      const fr = e.translated_name ?? null;
      parCle.set(e.entry_key, { cle: e.entry_key, type: e.entry_type, nom: fr ?? en ?? e.entry_key, noms: [fr, en].filter((n): n is string => !!n) });
    }
  }
  return [...parCle.values()];
}

/**
 * V4-275 — Une recette qu'un groupe peut donner : un objet magique commun ou
 * peu commun que les règles savent fabriquer et que le personnage n'a pas
 * encore, toujours le même pour ce groupe tant qu'il ne l'a pas donné.
 *
 * Coût, seulement quand une recette s'accorde : la liste des objets magiques,
 * puis quarante fiches tirées, lues d'un coup.
 */
export async function recetteADonner(supabase: TypedClient, p: { rulesetId: string; graine: number; connues: readonly string[] }): Promise<{ cle: string; nom: string } | null> {
  const noms = new Map<string, string>();
  for (const link of await walkRulesetChain(supabase, p.rulesetId)) {
    for (const e of await listRulesetEntries(supabase, link.rulesetId, { entryTypes: ["magic_item"], locale: "fr" })) {
      if (noms.has(e.entry_key) || p.connues.includes(e.entry_key)) continue;
      const brut = e.source_raw as { name?: unknown } | null;
      noms.set(e.entry_key, e.translated_name ?? (typeof brut?.name === "string" ? brut.name : e.entry_key));
    }
  }
  // La liste ne dit pas la rareté : une poignée d'objets tirés, leurs fiches lues d'un coup.
  const tires = [...noms].sort(([a], [b]) => deriveSeed(p.graine, a) - deriveSeed(p.graine, b)).slice(0, 40);
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, p.rulesetId, [...tires.map(([cle]) => cle), ...OUTILS]);
  for (const [cle, nom] of tires) {
    const fiche = blocs.get(cle);
    const rarete = fiche ? lireRarete(proprietes(fiche)?.rarity) : null;
    if (!fiche || (rarete !== "common" && rarete !== "uncommon")) continue;
    if (planDOuvrage(ficheAFabriquer({ cle, nom, fiche, base: null, blocsDesOutils: blocs })).ok) return { cle, nom };
  }
  return null;
}

/** La demande que la phrase désigne : l'objet (et sa base pour « une épée longue +1 »), ou le sort à recopier. */
async function demandeDeLaPhrase(supabase: TypedClient, ctx: CharacterActionContext, texte: string, parchemin: boolean): Promise<DemandeDOuvrage | null> {
  if (parchemin) {
    const sorts = [...(ctx.spellcastingData?.known ?? []).flatMap((k) => (k.ref.kind === "rule" ? [k.ref.key] : [])), ...ctx.sheet.grantedSpells.map((g) => g.key)];
    const trouve = trouverParLeNom(texte, [...new Set(sorts)].map((cle) => ({ cle, noms: [ctx.ruleNameByKey[cle] ?? cle] })));
    return trouve ? { sort: { cle: trouve.cle, nom: ctx.ruleNameByKey[trouve.cle] ?? trouve.cle } } : null;
  }
  const catalogue = await catalogueDesObjets(supabase, ctx.rulesetId);
  const bonus = bonusEcrit(texte);
  const ordinaires = catalogue.filter((c) => c.type === "item");
  if (bonus) {
    // « Une épée longue +1 » : la fiche générique Arme +1 (ou Armure +1), posée sur l'objet nommé.
    const base = trouverParLeNom(texte, ordinaires);
    if (base) {
      const blocs = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, base.cle);
      const genre = zArmorBlockData.safeParse(blocs?.blocksByType.get("armor")).success ? "armor" : zWeaponBlockData.safeParse(blocs?.blocksByType.get("weapon")).success ? "weapon" : null;
      const magique = genre ? catalogue.find((c) => c.cle === `${genre}-${bonus}`) : undefined;
      if (magique) return { cle: magique.cle, nom: magique.nom, base: { cle: base.cle, nom: base.nom } };
    }
  }
  const trouve = trouverParLeNom(texte, catalogue);
  return trouve ? { cle: trouve.cle, nom: trouve.nom } : null;
}

/** V4-430 — le tour qui touche à une gemme ; `null` : la phrase n'en parle pas, ou le sac n'en a pas (aucune lecture alors). */
async function tourDeGemme(supabase: TypedClient, p: { ctx: CharacterActionContext; scene: SceneState; texte: string; callerId: string }): Promise<TourDeFabrication | null> {
  const { ctx } = p;
  if (!ctx.inventoryData || !gesteDeLaPhrase(p.texte, ctx.inventoryData, ctx.ruleNameByKey)) return null;
  const charge = await loadInventory(supabase, ctx.entityId);
  const geste = charge ? gesteDeLaPhrase(p.texte, charge.data, ctx.ruleNameByKey) : null;
  if (!charge || !geste) return null;
  const perso = persoArtisan(ctx, charge.data);
  const joaillier = geste.kind !== "tailler" && !aLesOutilsDeJoaillier(perso) && (await joaillierIci(supabase, { worldId: ctx.worldId, scene: p.scene }));
  const issue = jouerUnGesteDeGemme({ inventaire: charge.data, geste, perso, joaillier, noms: ctx.ruleNameByKey });
  if ("refus" in issue) return { minutes: null, jours: 0, faits: [note(issue.refus)] };
  const ecrit = await writeInventory(supabase, charge, issue.inventaire, p.callerId);
  if ("error" in ecrit) {
    console.error("Geste de gemme non écrit", ctx.entityId, ecrit.error);
    return { minutes: null, jours: 0, faits: [note("Le sac a changé pendant le travail : rien n'a été compté, recommence.")] };
  }
  return { minutes: issue.minutes, jours: geste.kind === "tailler" ? 1 : 0, faits: [note(issue.fait)] };
}

/** V4-412 — le tour qui enchante, désenchante ou étudie un objet du sac ; `null` : la phrase n'en parle pas (aucune lecture alors). */
async function tourDEnchantement(supabase: TypedClient, p: { ctx: CharacterActionContext; scene: SceneState; texte: string; campaignId: string; callerId: string }): Promise<TourDeFabrication | null> {
  const geste = p.ctx.inventoryData ? enchantementDeLaPhrase(p.texte, p.ctx.inventoryData, p.ctx.ruleNameByKey) : null;
  if (!geste) return null;
  const issue = await jouerUnEnchantement(supabase, { ctx: p.ctx, geste, campaignId: p.campaignId, userId: p.callerId, scene: p.scene });
  if ("refus" in issue) return { minutes: null, jours: 0, faits: [note(issue.refus)] };
  return { minutes: (issue.jours - 1) * 24 * 60 + FABRICATION_SRD.minutesParJour, jours: issue.jours, faits: issue.faits.map(note) };
}

/**
 * Un tour solo qui fabrique : la phrase lue, l'ouvrage commencé ou repris,
 * les journées jouées une à une jusqu'au premier imprévu (une condition qui
 * manque, l'ouvrage fini, les jours demandés). `null` : la phrase ne parle
 * pas de fabriquer. Appelé AVANT que l'horloge avance ; le sac a été relevé
 * au début du tour, « Annuler ce tour » rend pièces, journées et objet.
 */
export async function tourDeFabrication(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; scene: SceneState; texte: string; campaignId: string; callerId: string }
): Promise<TourDeFabrication | null> {
  // V4-430 : tailler, sertir ou retirer une gemme du sac.
  const deGemme = params.scene.activeCombatId ? null : await tourDeGemme(supabase, params);
  if (deGemme) return deGemme;
  const magie = params.scene.activeCombatId ? null : await tourDEnchantement(supabase, params);
  if (magie) return magie;
  const lue = lireFabrication(params.texte);
  if (!lue) {
    // V4-408 : faire faire l'objet, ou aller le chercher.
    const commande = params.scene.activeCombatId ? null : await tourDeCommande(supabase, params);
    return commande ? { minutes: null, jours: 0, faits: commande } : null;
  }
  const { ctx, scene } = params;
  if (scene.activeCombatId) return { minutes: null, jours: 0, faits: [note("On ne fabrique rien en plein combat.")] };

  const charge = await loadInventory(supabase, ctx.entityId);
  let inventaire: InventoryBlockData = charge?.data ?? { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
  const ouvrages = inventaire.crafting?.works ?? [];
  const faits: string[] = [];

  // L'ouvrage visé : celui que nomme la phrase, sinon le seul en cours, sinon un nouveau.
  // V4-408 : une autre matière que celle de l'ouvrage en cours, c'est un autre ouvrage.
  const memeMatiere = (o: Ouvrage): boolean => {
    const dite = o.make ? lireLAssemblage(params.texte, nomDeBase(o)).material : undefined;
    return dite === undefined || dite === o.make!.material;
  };
  const nomme = trouverParLeNom(params.texte, ouvrages.filter(memeMatiere).map((o) => ({ o, noms: [o.label, nomDeBase(o)] })))?.o ?? null;
  let ouvrage: Ouvrage | null = nomme;
  let plan: PlanDOuvrage | null = null;
  // La phrase où l'on cherche les matières du sac.
  let texte = params.texte;
  if (!ouvrage && lue.kind === "continuer") {
    const dernier = [...ouvrages].sort((a, b) => (b.last_day ?? b.started_day) - (a.last_day ?? a.started_day))[0];
    // « Je continue mon ouvrage » sans le nommer : le dernier repris. Sans mot du métier, la phrase n'en parle pas.
    if (!dernier || !/ (ouvrage|travail|fabrication|forge|atelier|etabli|parchemin|potion) /.test(motsDe(params.texte))) return null;
    ouvrage = dernier;
  }
  if (ouvrage) {
    const lu = await planDeLaDemande(supabase, { rulesetId: ctx.rulesetId, demande: demandeDeLOuvrage(ctx, ouvrage) });
    if (!lu.ok) return { minutes: null, jours: 0, faits: [note(lu.raison)] };
    plan = lu.plan;
  } else {
    if (lue.kind === "continuer") return null;
    const demande = await demandeDeLaPhrase(supabase, ctx, params.texte, lue.kind === "parchemin");
    if (!demande) return { minutes: null, jours: 0, faits: [note(lue.kind === "parchemin" ? "Aucun sort que le personnage connaît ne porte ce nom : rien à recopier." : "Rien dans les règles de la partie ne porte ce nom : rien à fabriquer.")] };
    const lu = await planDeLaDemande(supabase, { rulesetId: ctx.rulesetId, demande });
    if (!lu.ok) return { minutes: null, jours: 0, faits: [note(lu.raison)] };
    plan = lu.plan;
    if (plan.genre === "objet" && BASES.has(plan.cle) && (await mondeAssemble(supabase, ctx.worldId))) {
      const choix = choisirLaMatiere(supabase, { plan, inventaire, ctx, params });
      if (!choix.ok) return { minutes: null, jours: 0, faits: [note(choix.raison)] };
      plan = choix.plan;
      texte = choix.texte;
    }
    // Un ouvrage du même objet déjà commencé se reprend plutôt que de payer deux fois.
    const meme = ouvrages.find((o) => o.key === plan!.cle && (o.spell ?? null) === (plan!.sort?.cle ?? null) && (o.base?.key ?? null) === (plan!.base?.cle ?? null) && o.make?.material === plan!.assemblage?.material);
    if (meme) ouvrage = meme;
  }

  const perso = persoArtisan(ctx, inventaire);
  const aides = await aidesDuSolo(supabase, { scene, ctx, plan, campaignId: params.campaignId });
  const premier = conditionsDuJour({ plan, perso, aides, ...(ouvrage?.tool ? { outilImpose: ouvrage.tool } : {}), ...(ouvrage?.max_helpers !== undefined ? { maxAides: ouvrage.max_helpers } : {}) });
  if (!premier.ok) return { minutes: null, jours: 0, faits: [note(phraseDuRefus(plan.nom, premier.raisons))] };

  // V4-408 : l'ouvrage raté reprend une fois la moitié de sa matière rachetée.
  if (ouvrage?.to_pay_cp) {
    if (!tailleDeLaScene(scene)) return { minutes: null, jours: 0, faits: [note(`${plan.nom} est à refaire, et aucun marchand ici ne vend de quoi (${formatCpFr(ouvrage.to_pay_cp)} de matière).`)] };
    const rachat = await racheter(supabase, { ctx, inventaire, ouvrage, nom: plan.nom, campaignId: params.campaignId, userId: params.callerId });
    if ("refus" in rachat) return { minutes: null, jours: 0, faits: [note(rachat.refus)] };
    ({ inventaire, ouvrage } = rachat);
    faits.push(note(rachat.fait));
  }

  // Un ouvrage nouveau : les matières se paient d'abord, auprès d'un commerce du lieu (ADR 0110).
  if (!ouvrage) {
    const taille = tailleDeLaScene(scene);
    const baseDuSac = plan.base ? inventaire.items.find((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === plan!.base!.cle && !i.magic && !i.made && i.qty > 0) : undefined;
    const cout = coutDuDepart(plan, baseDuSac !== undefined);
    // V4-77 : les plantes du sac sont de la matière (une potion de guérison, une antitoxine, un poison), au prix où elles s'achètent.
    const agit = { worldId: ctx.worldId, campaignId: params.campaignId, userId: params.callerId, entityId: ctx.entityId, scene };
    // V4-99 : un pied altéré que la phrase nomme en tient lieu, et peut donner plus de doses.
    const pied = plan.matieresATrouver ? null : piedPourLOuvrage(supabase, { ...agit, texte, inventaire, outils: plan.outils, coutCp: cout });
    const plantes = plan.matieresATrouver ? null : pied ?? await plantesPourLOuvrage(supabase, { ...agit, inventaire, outils: plan.outils, coutCp: cout });
    // V4-100 : le reste d'une bête altérée que la phrase nomme, même pour un objet magique dont les matières restent à trouver.
    const reliquat = pied ? null : resteDeBetePourLOuvrage(supabase, { ...agit, texte, inventaire, outils: plan.outils, magique: plan.matieresATrouver, coutCp: cout });
    const apport = reliquat ?? plantes;
    const deQuoi = reliquat ? "restes de bête" : pied ? "matières altérées" : "plantes du sac";
    const reste = cout - (apport?.valeurCp ?? 0);
    if (plan.matieresATrouver) {
      const dispo = matieresDisponibles({ graine: params.campaignId, lieuId: scene.locationId, taille, cle: plan.cle, jour: scene.time.day, essais: inventaire.crafting?.checks ?? [], recette: scene.savoir?.recettes.includes(plan.cle) ?? false, ...savoirFaireIci(scene, plan) });
      if (!dispo.ok) {
        if (dispo.essai && charge) {
          const ecrit = await writeInventory(supabase, charge, retenirLEssai(inventaire, dispo.essai), params.callerId);
          if ("error" in ecrit) console.error("Essai de matières non retenu", ctx.entityId, ecrit.error);
        }
        return { minutes: null, jours: 0, faits: [note(`Pas de matières pour ${plan.nom} : ${dispo.raison}.`)] };
      }
    } else if (!taille && reste > 0) {
      return { minutes: null, jours: 0, faits: [note(`Pas de matières pour ${plan.nom} : ${apport && apport.valeurCp > 0 ? `les ${deQuoi} en valent ${formatCpFr(apport.valeurCp)} sur ${formatCpFr(cout)}, et ` : ""}aucun marchand ici.`)] };
    }
    const systeme = await readCurrencySystemForEntity(supabase, { entityId: ctx.entityId, campaignId: params.campaignId });
    const bourse = totalValueCp(inventaire.currency, systeme);
    if (bourse < reste) return { minutes: null, jours: 0, faits: [note(`Les matières de ${plan.nom} coûtent ${formatCpFr(reste)}${reste < cout ? ` en plus des ${deQuoi}` : ""} ; la bourse n'en a que ${formatCpFr(bourse)}.`)] };
    if (apport && apport.valeurCp > 0) {
      const tri = await apport.payer();
      if (!tri) return { minutes: null, jours: 0, faits: [note(`Impossible de prendre les ${deQuoi} pour ${plan.nom} : le sac a changé, recommence.`)] };
      inventaire = (await loadInventory(supabase, ctx.entityId))?.data ?? inventaire;
      faits.push(...tri, note(`${reliquat ? "Restes de bête employés" : pied ? "Matières altérées prises" : "Plantes du sac prises"} pour ${plan.nom} : ${reliquat ? "ils" : "elles"} valent ${formatCpFr(apport.valeurCp)}.`));
    }
    if (reste > 0) {
      const paye = await applyTrade(supabase, { entityId: ctx.entityId, trade: { give: splitCp(reste).map((p) => ({ kind: "coins" as const, coin: p.coin, amount: p.amount })), receive: [] }, actorUserId: params.callerId, system: systeme });
      if ("error" in paye || "status" in paye) return { minutes: null, jours: 0, faits: [note(`Les matières de ${plan.nom} n'ont pas pu être payées.`)] };
      inventaire = paye.block.data;
    }
    ouvrage = nouvelOuvrage({ id: crypto.randomUUID(), plan, jour: scene.time.day, baseItemId: baseDuSac?.id ?? null });
    if (pied && pied.doses > 1) ouvrage = { ...ouvrage, doses: pied.doses };
    if (reste > 0 || cout === 0) faits.push(note(`Matières achetées pour ${plan.nom} : ${formatCpFr(reste)}${plan.base && !baseDuSac ? `, ${plan.base.nom} compris` : ""}.`));
  }

  const joue = jouerLesJournees({ ctx, inventaire, ouvrage, plan, aides, premier, demandes: Math.min(JOURS_MAX_PAR_TOUR, lue.jours ?? 1), jour: scene.time.day });
  inventaire = joue.inventaire;
  faits.push(...joue.faits);
  const jours = joue.jours;

  const actuel = await loadInventory(supabase, ctx.entityId);
  if (!actuel) {
    console.error("Fabrication : sac introuvable à l'écriture", ctx.entityId);
    return { minutes: null, jours: 0, faits: [note("Le sac du personnage est introuvable : rien n'a été fabriqué.")] };
  }
  const ecrit = await writeInventory(supabase, actuel, inventaire, params.callerId);
  if ("error" in ecrit) {
    console.error("Fabrication non écrite", ctx.entityId, ecrit.error);
    return { minutes: null, jours: 0, faits: [note("Le sac a changé pendant le travail : rien n'a été compté, recommence.")] };
  }
  const minutes = jours === 0 ? null : (jours - 1) * 24 * 60 + FABRICATION_SRD.minutesParJour;
  return { minutes, jours, faits };
}

// --- À la table --------------------------------------------------------------

export const zGesteDeFabrication = z.discriminatedUnion("kind", [
  /** Lire les ouvrages en cours, sans rien écrire (à l'ouverture de l'écran, jamais en sondage). */
  z.object({ kind: z.literal("voir") }).strict(),
  /** V4-212 : l'écran de l'atelier à l'ouverture : les ouvrages, ce que permettent les outils du sac, le droit de corriger. */
  z.object({ kind: z.literal("atelier") }).strict(),
  /** V4-212 : les objets magiques et les parchemins, lus seulement quand on déplie ce groupe (lecture plus lourde). */
  z.object({ kind: z.literal("magiques") }).strict(),
  /** V4-212 : les aides possibles d'un ouvrage, lues quand on déplie « Travailler ». */
  /** V4-212 (esquisse A) : les armes ou armures du jeu hors du sac, pour poser un objet +N sur une autre base. */
  z.object({ kind: z.literal("bases"), itemKey: z.string().min(1).max(120) }).strict(),
  /** V4-408 : ce que les ateliers d'ici demandent pour un objet, dans chaque matière. */
  z.object({ kind: z.literal("devis"), itemKey: z.string().min(1).max(120) }).strict(),
  z.object({ kind: z.literal("aides"), workId: z.string().min(1).max(64) }).strict(),
  /** Déclarer un ouvrage : un objet (et sa base pour un objet magique posé sur une arme ou une armure), ou un sort à recopier. */
  z.object({ kind: z.literal("declarer"), itemKey: z.string().min(1).max(120).optional(), baseKey: z.string().min(1).max(120).optional(), spellKey: z.string().min(1).max(120).optional(), /** V4-408 : la matière et les traits, dans un monde aux objets assemblés. */ make: zAssemblage.omit({ material_from: true }).strict().optional() }).strict(),
  /** Ajouter des journées de travail, entre deux séances ou pendant un temps mort, avec des aides de la table. */
  z.object({ kind: z.literal("jours"), workId: z.string().min(1).max(64), jours: z.number().int().min(1).max(JOURS_MAX_PAR_TOUR), aides: z.array(z.string().uuid()).max(10).optional() }).strict(),
  /** Le MJ corrige : l'outil d'un objet hors liste, le nombre d'aides, le travail fait. */
  z.object({ kind: z.literal("corriger"), workId: z.string().min(1).max(64), outil: z.string().min(1).max(120).nullable().optional(), maxAides: z.number().int().min(0).max(10).nullable().optional(), travailFait: z.number().int().min(0).max(100000).optional() }).strict(),
  z.object({ kind: z.literal("abandonner"), workId: z.string().min(1).max(64) }).strict(),
  /** V4-430 : une journée de taille, ou une gemme mise au chaton d'un objet ou retirée. */
  z.object({ kind: z.literal("tailler"), gemId: z.string().min(1).max(64) }).strict(),
  z.object({ kind: z.literal("sertir"), gemId: z.string().min(1).max(64), itemId: z.string().min(1).max(64) }).strict(),
  z.object({ kind: z.literal("dessertir"), itemId: z.string().min(1).max(64) }).strict(),
  /** V4-412 : ce qu'un objet du sac peut recevoir ou perdre de magie, lu quand on le choisit. */
  z.object({ kind: z.literal("enchantable"), itemId: z.string().min(1).max(64) }).strict(),
  z.object({ kind: z.literal("enchanter"), itemId: z.string().min(1).max(64), key: z.string().min(1).max(60), set: z.record(z.string().max(60), z.union([z.number(), z.string().max(120)])).optional() }).strict(),
  z.object({ kind: z.literal("desenchanter"), itemId: z.string().min(1).max(64), key: z.string().min(1).max(60) }).strict(),
  z.object({ kind: z.literal("etudier_magie"), itemId: z.string().min(1).max(64), key: z.string().min(1).max(60) }).strict(),
]);
export type GesteDeFabrication = z.infer<typeof zGesteDeFabrication>;

export type RefusDeGeste = "not_found" | "gm_only" | "work_not_found" | "invalid" | "conflict";

/** Un ouvrage tel que la fiche le montre : ce qu'il demande, ce qui est fait, et ce qui manque aujourd'hui. */
export interface OuvrageVu {
  id: string;
  nom: string;
  genre: Ouvrage["kind"];
  outils: string[];
  jours: number;
  fait: number;
  restants: number;
  matieresPayeesCp: number;
  /** Les raisons pour lesquelles le prochain jour ne compterait pas ; vide : il peut compter. */
  refus: string[];
  outilImpose: string | null;
  maxAides: number;
}

async function ouvrageVu(supabase: TypedClient, ctx: CharacterActionContext, o: Ouvrage): Promise<OuvrageVu | null> {
  const lu = await planDeLaDemande(supabase, { rulesetId: ctx.rulesetId, demande: demandeDeLOuvrage(ctx, o) });
  if (!lu.ok) return null;
  const c = conditionsDuJour({ plan: lu.plan, perso: persoArtisan(ctx, ctx.inventoryData), ...(o.tool ? { outilImpose: o.tool } : {}) });
  return {
    id: o.id,
    nom: o.label,
    genre: o.kind,
    outils: o.tool ? [o.tool] : lu.plan.outils,
    jours: lu.plan.jours,
    fait: o.progress,
    restants: Math.max(0, lu.plan.jours - o.progress),
    matieresPayeesCp: o.materials_paid_cp,
    refus: c.ok ? [] : c.raisons,
    outilImpose: o.tool ?? null,
    maxAides: o.max_helpers ?? FABRICATION_SRD.aidesParDefaut,
  };
}

function demandeDeLOuvrage(ctx: CharacterActionContext, o: Ouvrage): DemandeDOuvrage {
  if (o.kind === "parchemin" && o.spell) return { sort: { cle: o.spell, nom: ctx.ruleNameByKey[o.spell] ?? o.spell } };
  return { cle: o.key, nom: nomDeBase(o), ...(o.make ? { make: o.make } : {}), ...(o.base ? { base: { cle: o.base.key, nom: ctx.ruleNameByKey[o.base.key] ?? o.base.key } } : {}) };
}

/** Les ouvrages en cours de la fiche (lecture à l'ouverture, jamais en sondage : la fiche, puis trois lectures par ouvrage). */
export async function ouvragesDeLaFiche(supabase: TypedClient, params: { entityId: string; campaignId: string | null; locale: Locale }): Promise<OuvrageVu[] | "not_found"> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return "not_found";
  const vus = await Promise.all((ctx.inventoryData?.crafting?.works ?? []).map((o) => ouvrageVu(supabase, ctx, o)));
  return vus.filter((v): v is OuvrageVu => v !== null);
}

async function nomsDesCles(supabase: TypedClient, rulesetId: string, cles: string[]): Promise<Map<string, string>> {
  const noms = new Map<string, string>();
  const chain = await walkRulesetChain(supabase, rulesetId);
  for (const link of chain) {
    const restantes = cles.filter((c) => !noms.has(c));
    if (restantes.length === 0) break;
    for (const e of await listRulesetEntriesByKeys(supabase, link.rulesetId, restantes)) {
      const raw = e.source_raw as { name?: unknown } | null;
      if (typeof raw?.name === "string") noms.set(e.entry_key, raw.name);
    }
  }
  return noms;
}

/**
 * V4-89 — un geste de fabrication à la table : la personne qui joue (ou le MJ) déclare un ouvrage et y ajoute
 * des journées ; le MJ seul corrige l'outil, le nombre d'aides ou le travail fait. Le droit d'écrire la fiche est
 * vérifié par la route (`canEditEntity`, règle 22). À la table, le MJ juge si les matières se trouvent (SRD) :
 * aucun tirage ; les matières se paient de la bourse au départ. Rend les faits en mots.
 */
export async function jouerUnGesteDeFabrication(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; userId: string; locale: Locale; geste: GesteDeFabrication }
): Promise<{ faits: string[]; ouvrages: OuvrageVu[] } | { error: RefusDeGeste } | { refus: string }> {
  if (params.geste.kind === "atelier" || params.geste.kind === "enchantable" || params.geste.kind === "magiques" || params.geste.kind === "bases" || params.geste.kind === "devis" || params.geste.kind === "aides") return { error: "invalid" };
  if (params.geste.kind === "voir") {
    const vus = await ouvragesDeLaFiche(supabase, params);
    return vus === "not_found" ? { error: "not_found" } : { faits: [], ouvrages: vus };
  }
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  if (params.geste.kind === "enchanter" || params.geste.kind === "desenchanter" || params.geste.kind === "etudier_magie") {
    // V4-412 : le geste écrit lui-même le sac et la réserve ; à la table, le MJ compte les journées.
    const issue = await jouerUnEnchantement(supabase, { ctx, geste: params.geste, campaignId: params.campaignId, userId: params.userId });
    if ("refus" in issue) return { refus: issue.refus };
    const vus = await Promise.all((issue.inventaire.crafting?.works ?? []).map((o) => ouvrageVu(supabase, { ...ctx, inventoryData: issue.inventaire }, o)));
    return { faits: issue.faits.map(note), ouvrages: vus.filter((v): v is OuvrageVu => v !== null) };
  }
  const charge = await loadInventory(supabase, ctx.entityId);
  let inventaire: InventoryBlockData = charge?.data ?? { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
  const g = params.geste;
  const faits: string[] = [];
  const ouvrages = inventaire.crafting?.works ?? [];
  const trouve = "workId" in g ? ouvrages.find((o) => o.id === g.workId) : undefined;
  if ("workId" in g && !trouve) return { error: "work_not_found" };

  if (g.kind === "tailler" || g.kind === "sertir" || g.kind === "dessertir") {
    // À la table, le MJ sait s'il y a un joaillier : les outils du sac suffisent, sans eux la fiche refuse.
    const issue = jouerUnGesteDeGemme({ inventaire, geste: g, perso: persoArtisan(ctx, inventaire), joaillier: false, noms: ctx.ruleNameByKey });
    if ("refus" in issue) return { refus: issue.refus };
    inventaire = issue.inventaire;
    faits.push(note(issue.fait));
  } else if (g.kind === "corriger" || g.kind === "abandonner") {
    if (g.kind === "corriger") {
      const mj = params.campaignId ? await isCampaignGm(supabase, { campaignId: params.campaignId, userId: params.userId }) : false;
      if (!mj) return { error: "gm_only" };
      const o = trouve!;
      const corrige: Ouvrage = { ...o };
      if (g.outil !== undefined) {
        if (g.outil === null) delete corrige.tool;
        else corrige.tool = g.outil;
      }
      if (g.maxAides !== undefined) {
        if (g.maxAides === null) delete corrige.max_helpers;
        else corrige.max_helpers = g.maxAides;
      }
      if (g.travailFait !== undefined) corrige.progress = g.travailFait;
      inventaire = poserLOuvrage(inventaire, corrige);
      faits.push(note(`Le MJ corrige l'ouvrage ${o.label}.`));
    } else {
      inventaire = abandonnerLOuvrage(inventaire, trouve!.id);
      faits.push(note(`${ctx.entityName} abandonne ${trouve!.label} ; les matières payées sont perdues.`));
    }
  } else if (g.kind === "declarer") {
    const cles = [g.itemKey, g.baseKey, g.spellKey].filter((c): c is string => !!c);
    if (cles.length === 0 || (g.spellKey && g.itemKey)) return { error: "invalid" };
    const noms = await nomsDesCles(supabase, ctx.rulesetId, cles);
    const nom = (c: string) => ctx.ruleNameByKey[c] ?? noms.get(c) ?? c;
    const demande: DemandeDOuvrage = g.spellKey ? { sort: { cle: g.spellKey, nom: nom(g.spellKey) } } : { cle: g.itemKey!, nom: nom(g.itemKey!), ...(g.baseKey ? { base: { cle: g.baseKey, nom: nom(g.baseKey) } } : {}) };
    if (!("sort" in demande) && !g.baseKey && BASES.has(demande.cle) && (await mondeAssemble(supabase, ctx.worldId))) demande.make = g.make ?? { material: matiereCourante(demande.cle) };
    if ("sort" in demande && !canCastSpell(ctx.spellcastingData?.known, ctx.sheet.grantedSpells, demande.sort.cle)) return { refus: `${ctx.entityName} ne connaît pas ${demande.sort.nom}.` };
    const lu = await planDeLaDemande(supabase, { rulesetId: ctx.rulesetId, demande });
    if (!lu.ok) return { refus: lu.raison };
    const plan = lu.plan;
    if (ouvrages.some((o) => o.key === plan.cle && (o.spell ?? null) === (plan.sort?.cle ?? null) && (o.base?.key ?? null) === (plan.base?.cle ?? null) && o.make?.material === plan.assemblage?.material)) return { refus: `${plan.nom} est déjà en cours : ajoutes-y des journées.` };
    const c = conditionsDuJour({ plan, perso: persoArtisan(ctx, inventaire) });
    if (!c.ok) return { refus: phraseDuRefus(plan.nom, c.raisons) };
    const baseDuSac = plan.base ? inventaire.items.find((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === plan.base!.cle && !i.magic && !i.made && i.qty > 0) : undefined;
    const cout = coutDuDepart(plan, baseDuSac !== undefined);
    const systeme = await readCurrencySystemForEntity(supabase, { entityId: ctx.entityId, campaignId: params.campaignId });
    const bourse = totalValueCp(inventaire.currency, systeme);
    if (bourse < cout) return { refus: `Les matières de ${plan.nom} coûtent ${formatCpFr(cout)} ; la bourse n'en a que ${formatCpFr(bourse)}.` };
    if (cout > 0) {
      const paye = await applyTrade(supabase, { entityId: ctx.entityId, trade: { give: splitCp(cout).map((p) => ({ kind: "coins" as const, coin: p.coin, amount: p.amount })), receive: [] }, actorUserId: params.userId, system: systeme });
      if ("error" in paye || "status" in paye) return { error: "conflict" };
      inventaire = paye.block.data;
    }
    const jour = Math.max(0, ...ouvrages.map((o) => o.last_day ?? o.started_day));
    inventaire = poserLOuvrage(inventaire, nouvelOuvrage({ id: crypto.randomUUID(), plan, jour, baseItemId: baseDuSac?.id ?? null }));
    faits.push(note(`${ctx.entityName} commence ${plan.nom} : ${formatCpFr(cout)} de matières, ${plan.jours} journée${plan.jours > 1 ? "s" : ""} de travail.`));
  } else {
    const o = trouve!;
    const lu = await planDeLaDemande(supabase, { rulesetId: ctx.rulesetId, demande: demandeDeLOuvrage(ctx, o) });
    if (!lu.ok) return { refus: lu.raison };
    // Les aides : d'autres fiches de la table, chacune avec ses propres maîtrises.
    const aides: Artisan[] = [];
    for (const id of new Set(g.aides ?? [])) {
      if (id === ctx.entityId) continue;
      const a = await resolveCharacterActionContext(supabase, id, params.campaignId, params.locale);
      if (a && a.worldId === ctx.worldId) aides.push(persoArtisan(a, a.inventoryData));
    }
    let repris = o;
    if (o.to_pay_cp) {
      const c = conditionsDuJour({ plan: lu.plan, perso: persoArtisan(ctx, inventaire), ...(o.tool ? { outilImpose: o.tool } : {}) });
      if (!c.ok) return { refus: phraseDuRefus(lu.plan.nom, c.raisons) };
      const rachat = await racheter(supabase, { ctx, inventaire, ouvrage: o, nom: lu.plan.nom, campaignId: params.campaignId, userId: params.userId });
      if ("refus" in rachat) return { refus: rachat.refus };
      ({ inventaire, ouvrage: repris } = rachat);
      faits.push(note(rachat.fait));
    }
    const joue = jouerLesJournees({ ctx, inventaire, ouvrage: repris, plan: lu.plan, aides, premier: null, demandes: g.jours, jour: (o.last_day ?? o.started_day) + 1 });
    if (joue.jours === 0) return { refus: joue.faits.join(" ") };
    inventaire = joue.inventaire;
    faits.push(...joue.faits);
  }

  const actuel = await loadInventory(supabase, ctx.entityId);
  if (!actuel) return { error: "not_found" };
  const ecrit = await writeInventory(supabase, actuel, inventaire, params.userId);
  if ("error" in ecrit) return { error: "conflict" };
  const apres = { ...ctx, inventoryData: inventaire };
  const vus = await Promise.all((inventaire.crafting?.works ?? []).map((o) => ouvrageVu(supabase, apres, o)));
  return { faits, ouvrages: vus.filter((v): v is OuvrageVu => v !== null) };
}

// --- L'écran de l'atelier (V4-212) -------------------------------------------

/** Une ligne de la liste « Fabriquer » : ce que l'objet coûte, combien de jours, et pourquoi il est refusé aujourd'hui. */
export interface LigneAFabriquer {
  cle: string;
  nom: string;
  genre: GenreDOuvrage;
  /** Les matières à payer au départ, en cuivre. */
  prixCp: number;
  jours: number;
  quantite: number;
  /** Les raisons en mots ; vide : la ligne est jouable. */
  refus: string[];
  rarete?: string | null;
  /** L'objet de base (arme ou armure du sac) d'un objet magique posé dessus. */
  baseCle?: string;
  sortCle?: string;
  /** La phrase que le solo envoie au tour pour commencer cet ouvrage. */
  phrase: string;
  /** Une arme ou une armure +N : ce qu'elle reçoit. Ses `variantes` sont les bases du sac ; d'autres se lisent à la demande (geste `bases`). */
  recoit?: "weapon" | "armor";
  variantes?: LigneAFabriquer[];
  /** V4-408 : un objet assemblé : ses matières (la courante d'abord), chacune avec son coût, son temps et ses refus, et ses traits. */
  choix?: ChoixDAssemblage;
  /** Une variante : le nom de sa base, et si elle est déjà dans le sac (sinon son prix s'ajoute aux matières). */
  baseNom?: string;
  dansLeSac?: boolean;
}

export interface ChoixDAssemblage {
  /** `mots` : la matière telle que la phrase la dit (« en acier »). */
  matieres: { cle: string; nom: string; mots: string; prixCp: number; jours: number; refus: string[] }[];
  traits: { cle: string; nom: string; texte: string }[];
  /** Ce que le personnage ajoute au dé du dernier jour ; en dessous de 10 au total, l'ouvrage est raté. */
  metier: number;
}

export interface GroupeAFabriquer {
  id: string;
  titre: string;
  lignes: LigneAFabriquer[];
}

export interface AideVue {
  id: string;
  nom: string;
  ok: boolean;
  raison: string | null;
}

export interface AtelierVu {
  ouvrages: OuvrageVu[];
  /** Le MJ de la campagne corrige les ouvrages. */
  mj: boolean;
  /** Les outils du SRD, pour que le MJ en impose un à un objet hors liste. */
  outilsSrd: { cle: string; nom: string }[];
  groupes: GroupeAFabriquer[];
  /** V4-295 : en solo, le commerce que le personnage tient ici, ou ceux qu'il peut ouvrir dans ses murs. */
  commerce: LigneDeCommerce[];
  /** V4-408 : en solo, ce qu'on a commandé, et ce que les ateliers d'ici prennent. */
  commandes: CommandesVues;
  /** V4-430 : les gemmes du sac, à tailler ou à sertir ; `null` : il n'y en a pas. */
  gemmes: GemmesDeLAtelier | null;
  /** V4-412 : ce qui peut s'enchanter dans le sac ; `null` : la magie vient des règles, ou la personne n'a jamais canalisé. */
  aEnchanter: ObjetsAEnchanter;
}

function ligneDuPlan(plan: PlanDOuvrage, perso: PersoArtisan, extra: { phrase: string; rarete?: string | null; baseCle?: string; baseNom?: string; dansLeSac?: boolean; sortCle?: string }): LigneAFabriquer {
  const c = conditionsDuJour({ plan, perso });
  return {
    cle: plan.cle,
    nom: plan.nom,
    genre: plan.genre,
    // Ce que coûte le départ : les matières, plus la base d'un objet +N si elle n'est pas dans le sac.
    prixCp: coutDuDepart(plan, extra.dansLeSac ?? false),
    jours: plan.jours,
    quantite: plan.quantite,
    refus: c.ok ? [] : c.raisons,
    ...(extra.rarete !== undefined ? { rarete: extra.rarete } : {}),
    ...(extra.baseCle ? { baseCle: extra.baseCle } : {}),
    ...(extra.baseNom ? { baseNom: extra.baseNom } : {}),
    ...(extra.dansLeSac !== undefined ? { dansLeSac: extra.dansLeSac } : {}),
    ...(extra.sortCle ? { sortCle: extra.sortCle } : {}),
    phrase: extra.phrase,
  };
}

/** V4-408 : les matières d'une base et ses traits. Ce qui ne s'achète pas (la dépouille, le fer d'étoile) se dit dans le fil, avec l'objet du sac. */
function choixDAssemblage(plan: PlanDOuvrage, perso: PersoArtisan, scene: SceneState | null): ChoixDAssemblage | null {
  const base = BASES.get(plan.cle);
  const outil = plan.outils.find((o) => perso.outilsPossedes.includes(o));
  if (!base || !outil) return null;
  const ici = scene && tailleDeLaScene(scene) ? provenanceDeLaVille(scene.life!.settlement) : null;
  const courante = matiereCourante(base.key);
  const matieres = matieresPour(base.key).flatMap((m) => {
    const issue = m.goods === null ? null : planAssemble(plan, { material: m.key });
    if (!issue?.ok) return [];
    const c = conditionsDuJour({ plan: issue.plan, perso });
    return [{ cle: m.key, nom: m.name, mots: direLAssemblage({ material: m.key }), prixCp: issue.plan.matieresCp, jours: issue.plan.jours, refus: [...(c.ok ? [] : c.raisons), ...(ici && !matiereEnVente(m, ici) ? ["cette matière ne se vend pas ici"] : [])] }];
  });
  return {
    matieres: matieres.sort((a, b) => Number(b.cle === courante) - Number(a.cle === courante)),
    traits: traitsPour(base).map((t) => ({ cle: t.key, nom: t.name, texte: t.text })),
    metier: perso.niveauDeMetier?.(outil) ?? 0,
  };
}

/** Une arme ou une armure +N posée sur chacune de ces bases : une variante par base, avec son coût et ses refus. */
function variantesSurBases(p: {
  cle: string;
  nom: string;
  fiche: ResolvedEntryBlocks;
  rarete: string | null;
  bases: readonly string[];
  blocs: ReadonlyMap<string, ResolvedEntryBlocks>;
  nomDe: (cle: string) => string;
  perso: PersoArtisan;
  dansLeSac: boolean;
}): LigneAFabriquer[] {
  const bonus = /^(?:weapon|armor)-([123])$/.exec(p.cle)?.[1];
  const variantes: LigneAFabriquer[] = [];
  for (const b of p.bases) {
    const issue = planDOuvrage(ficheAFabriquer({ cle: p.cle, nom: p.nom, fiche: p.fiche, base: { cle: b, nom: p.nomDe(b), blocs: p.blocs.get(b) }, blocsDesOutils: p.blocs }));
    if (issue.ok) variantes.push(ligneDuPlan(issue.plan, p.perso, { phrase: bonus ? `Je fabrique ${p.nomDe(b)} +${bonus} pendant 1 jour.` : "", rarete: p.rarete, baseCle: b, baseNom: p.nomDe(b), dansLeSac: p.dansLeSac }));
  }
  return variantes;
}

/** Les noms français des objets d'après leurs clés, sinon les noms anglais de la fiche. */
async function nomsFrancais(supabase: TypedClient, rulesetId: string, cles: string[]): Promise<Map<string, string>> {
  const noms = new Map<string, string>();
  for (const link of await walkRulesetChain(supabase, rulesetId)) {
    const restantes = cles.filter((c) => !noms.has(c));
    if (restantes.length === 0) break;
    const lignes = await listRulesetEntriesByKeys(supabase, link.rulesetId, restantes);
    const traductions = new Map((await listTranslationsForEntries(supabase, lignes.map((l) => l.id), "fr")).map((t) => [t.entry_id, t.name]));
    for (const e of lignes) {
      const en = (e.source_raw as { name?: unknown } | null)?.name;
      const nom = traductions.get(e.id) ?? (typeof en === "string" ? en : null);
      if (nom) noms.set(e.entry_key, nom);
    }
  }
  return noms;
}

/**
 * V4-212 — L'écran de l'atelier, à l'ouverture : les ouvrages en cours et, par outil du sac, ce que sa liste
 * « Artisanat » permet de fabriquer, avec le coût, les jours et la raison d'un refus. Coût (docs/QUOTAS.md) :
 * la fiche et le sac, trois lectures par ouvrage, puis (si le sac porte un outil) les fiches des outils, celles de
 * leurs objets et leurs noms français ; en campagne, ce que lit « Ton commerce » (V4-295). Lu à l'ouverture de l'onglet seulement, jamais en sondage.
 */
export async function atelierDeLaFiche(supabase: TypedClient, params: { entityId: string; campaignId: string | null; userId: string; locale: Locale }): Promise<AtelierVu | "not_found"> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return "not_found";
  const perso = persoArtisan(ctx, ctx.inventoryData);
  const [vus, mj, commerce, assemble, scene] = await Promise.all([
    Promise.all((ctx.inventoryData?.crafting?.works ?? []).map((o) => ouvrageVu(supabase, ctx, o))),
    params.campaignId ? isCampaignGm(supabase, { campaignId: params.campaignId, userId: params.userId }) : Promise.resolve(false),
    params.campaignId ? lireTonCommerce(supabase, { campaignId: params.campaignId, userId: params.userId, entityId: params.entityId, outils: ctx.sheet.toolProficiencies }) : Promise.resolve([]),
    mondeAssemble(supabase, ctx.worldId),
    params.campaignId ? getSceneState(supabase, params.campaignId) : Promise.resolve(null),
  ]);
  const groupes: GroupeAFabriquer[] = [];
  const outilsDuSac = OUTILS.filter((o) => perso.outilsPossedes.includes(o));
  if (outilsDuSac.length > 0) {
    const blocsDesOutils = await resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, OUTILS);
    const cles = [...new Set(outilsDuSac.flatMap((o) => proprietes(blocsDesOutils.get(o))?.crafts ?? []))];
    if (cles.length > 0) {
      const [blocs, noms] = await Promise.all([resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, cles), nomsFrancais(supabase, ctx.rulesetId, cles)]);
      for (const o of outilsDuSac) {
        const lignes: LigneAFabriquer[] = [];
        for (const cle of proprietes(blocsDesOutils.get(o))?.crafts ?? []) {
          const fiche = blocs.get(cle);
          if (!fiche) continue;
          const nom = noms.get(cle) ?? cle;
          const issue = planDOuvrage(ficheAFabriquer({ cle, nom, fiche, base: null, blocsDesOutils }));
          if (!issue.ok) continue;
          const choix = assemble ? choixDAssemblage(issue.plan, perso, scene) : null;
          lignes.push({ ...ligneDuPlan(issue.plan, perso, { phrase: `Je fabrique ${issue.plan.nom} pendant 1 jour.` }), ...(choix ? { choix } : {}) });
        }
        if (lignes.length > 0) groupes.push({ id: o, titre: libelleDOutil(o), lignes });
      }
    }
  }
  const pierres = ctx.inventoryData?.items.some((i) => i.gem || i.made?.gem) === true;
  const joaillier = pierres && scene !== null && !aLesOutilsDeJoaillier(perso) && (await joaillierIci(supabase, { worldId: ctx.worldId, scene }));
  const gemmes = gemmesDeLAtelier({ inventaire: ctx.inventoryData ?? undefined, perso, joaillier, noms: ctx.ruleNameByKey });
  return { gemmes, aEnchanter: objetsAEnchanter(ctx), ouvrages: vus.filter((v): v is OuvrageVu => v !== null), mj, outilsSrd: ACTIONS_SRD.outils.map((o) => ({ cle: o.cle, nom: libelleDOutil(o.cle) })), groupes, commerce, commandes: commandesVues(ctx.inventoryData, scene, assemble) };
}

/** V4-412 : ce qu'on peut faire de la magie d'un objet du sac, lu quand on le choisit. */
export async function enchantableDeLaFiche(supabase: TypedClient, params: { entityId: string; campaignId: string | null; itemId: string; locale: Locale }): Promise<EnchantementVu | "not_found"> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  return (ctx && (await enchantementsPossibles(supabase, { ctx, campaignId: params.campaignId, itemId: params.itemId }))) ?? "not_found";
}

/** V4-408 : le devis des ateliers d'ici pour une base, lu quand on la choisit (le réglage du monde et la scène). `null` : aucun atelier ici. */
export async function devisDUnObjet(supabase: TypedClient, params: { campaignId: string | null; itemKey: string }): Promise<DevisVus | null> {
  const scene = params.campaignId ? await getSceneState(supabase, params.campaignId) : null;
  return scene ? devisDIci(scene, params.itemKey) : null;
}

/**
 * V4-212 — Les parchemins (un par sort connu) et les objets magiques du ruleset, lus quand on déplie ce groupe :
 * la liste des objets magiques puis leurs fiches par paquets (de l'ordre de la centaine de lectures groupées).
 */
export async function magiquesDeLaFiche(supabase: TypedClient, params: { entityId: string; campaignId: string | null; locale: Locale }): Promise<GroupeAFabriquer[] | "not_found"> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return "not_found";
  const perso = persoArtisan(ctx, ctx.inventoryData);
  const items = ctx.inventoryData?.items ?? [];
  const cleDuSac = (i: InventoryItem) => ("ref" in i && i.ref.kind === "rule" ? i.ref.key : null);
  const clesDuSac = [...new Set(items.filter((i) => i.qty > 0).flatMap((i) => (cleDuSac(i) ? [cleDuSac(i)!] : [])))];
  const sortsConnus = [...new Set([...(ctx.spellcastingData?.known ?? []).flatMap((k) => (k.ref.kind === "rule" ? [k.ref.key] : [])), ...ctx.sheet.grantedSpells.map((g) => g.key)])];

  const catalogue: { cle: string; nom: string }[] = [];
  for (const link of await walkRulesetChain(supabase, ctx.rulesetId)) {
    for (const e of await listRulesetEntries(supabase, link.rulesetId, { entryTypes: ["magic_item"], locale: "fr" })) {
      if (catalogue.some((c) => c.cle === e.entry_key) || e.entry_key === FABRICATION_SRD.parchemin.cle) continue;
      const en = (e.source_raw as { name?: unknown } | null)?.name;
      catalogue.push({ cle: e.entry_key, nom: e.translated_name ?? (typeof en === "string" ? en : e.entry_key) });
    }
  }
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, [...catalogue.map((c) => c.cle), ...sortsConnus, ...clesDuSac, ...OUTILS]);
  const groupes: GroupeAFabriquer[] = [];

  const parchemins: LigneAFabriquer[] = [];
  for (const cle of sortsConnus) {
    const casting = zSpellCastingBlockData.safeParse(blocs.get(cle)?.blocksByType.get("spell_casting"));
    if (!casting.success) continue;
    const nom = ctx.ruleNameByKey[cle] ?? cle;
    const issue = planDOuvrage({ genre: "parchemin", sort: { cle, nom, niveau: casting.data.level, ...(casting.data.material ? { materiel: casting.data.material } : {}) } });
    if (issue.ok) parchemins.push(ligneDuPlan(issue.plan, perso, { phrase: `Je recopie ${nom} sur un parchemin pendant 1 jour.`, sortCle: cle }));
  }
  parchemins.sort((a, b) => a.jours - b.jours || a.nom.localeCompare(b.nom, "fr"));
  if (parchemins.length > 0) groupes.push({ id: "parchemins", titre: "Parchemins de sort", lignes: parchemins });

  const nomsDuSac = (cle: string) => ctx.ruleNameByKey[cle] ?? cle;
  const basesDuSac = (genre: "weapon" | "armor") => clesDuSac.filter((c) => (genre === "weapon" ? zWeaponBlockData : zArmorBlockData).safeParse(blocs.get(c)?.blocksByType.get(genre)).success);
  const magiques: LigneAFabriquer[] = [];
  for (const { cle, nom } of catalogue) {
    const fiche = blocs.get(cle);
    if (!fiche) continue;
    const brute = ficheAFabriquer({ cle, nom, fiche, base: null, blocsDesOutils: blocs });
    const recoit = brute.genre === "magique" ? brute.recoit : null;
    const rarete = proprietes(fiche)?.rarity ?? null;
    if (!recoit) {
      const issue = planDOuvrage(brute);
      if (issue.ok) magiques.push(ligneDuPlan(issue.plan, perso, { phrase: `Je fabrique ${nom} pendant 1 jour.`, rarete }));
      continue;
    }
    // Une arme ou une armure +N : la ligne porte les bases du sac ; une autre base se lit à la demande (geste `bases`).
    const variantes = variantesSurBases({ cle, nom, fiche, rarete, bases: basesDuSac(recoit), blocs, nomDe: nomsDuSac, perso, dansLeSac: true });
    magiques.push({ cle, nom, genre: "magique", prixCp: variantes[0]?.prixCp ?? 0, jours: variantes[0]?.jours ?? 0, quantite: 1, refus: [], rarete, phrase: "", recoit, variantes });
  }
  magiques.sort((a, b) => (a.recoit ? 1 : 0) - (b.recoit ? 1 : 0) || a.prixCp - b.prixCp || a.nom.localeCompare(b.nom, "fr"));
  // V4-275 : les recettes obtenues d'un groupe, devant tout le reste.
  const recettes = new Set(params.campaignId ? ((await getSceneState(supabase, params.campaignId))?.savoir?.recettes ?? []) : []);
  const apprises = magiques.filter((l) => recettes.has(l.cle));
  if (apprises.length > 0) groupes.unshift({ id: "recettes", titre: "Mes recettes (matières trouvées chez tout marchand)", lignes: apprises });
  if (magiques.length > 0) groupes.push({ id: "magiques", titre: "Objets magiques", lignes: magiques });
  return groupes;
}

/**
 * V4-212 — Qui peut aider à cet ouvrage : les autres personnages de la campagne, chacun avec ses maîtrises (une
 * fiche calculée par personne, lue quand on déplie « Travailler » seulement). Les aides de la fiche sont aussi
 * jugées au moment de travailler : cette liste ne fait que les griser d'avance.
 */
export async function aidesPossiblesDeLOuvrage(supabase: TypedClient, params: { entityId: string; campaignId: string | null; workId: string; locale: Locale }): Promise<AideVue[] | "not_found" | "work_not_found"> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return "not_found";
  const o = (ctx.inventoryData?.crafting?.works ?? []).find((w) => w.id === params.workId);
  if (!o) return "work_not_found";
  if (!params.campaignId) return [];
  const lu = await planDeLaDemande(supabase, { rulesetId: ctx.rulesetId, demande: demandeDeLOuvrage(ctx, o) });
  if (!lu.ok) return [];
  const c = conditionsDuJour({ plan: lu.plan, perso: persoArtisan(ctx, ctx.inventoryData), ...(o.tool ? { outilImpose: o.tool } : {}) });
  const outil = c.ok ? c.outil : (o.tool ?? lu.plan.outils[0] ?? null);
  const autres = (await listCampaignCharacters(supabase, params.campaignId)).map((l) => l.entity_id).filter((id) => id !== ctx.entityId).slice(0, 8);
  const aides: AideVue[] = [];
  for (const id of autres) {
    const a = await resolveCharacterActionContext(supabase, id, params.campaignId, params.locale);
    if (!a || a.worldId !== ctx.worldId) continue;
    const manque = maitriseQuiManque(lu.plan, persoArtisan(a, a.inventoryData), outil);
    aides.push({ id: a.entityId, nom: a.entityName, ok: manque === null, raison: manque ? `il lui manque ${manque}` : null });
  }
  return aides;
}

/**
 * V4-212 (esquisse A) — Les autres bases d'un objet +N : les armes (ou armures) ordinaires du jeu qui ne sont pas
 * dans le sac, chacune avec le coût total (la base s'achète au départ avec les matières). Lu quand on choisit
 * « Une autre arme… » : la liste des objets puis leurs fiches par paquets (lecture plus lourde, jamais en sondage).
 */
export async function autresBasesDeLaFiche(supabase: TypedClient, params: { entityId: string; campaignId: string | null; itemKey: string; locale: Locale }): Promise<LigneAFabriquer[] | "not_found" | "invalid"> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return "not_found";
  const perso = persoArtisan(ctx, ctx.inventoryData);
  const clesDuSac = new Set((ctx.inventoryData?.items ?? []).flatMap((i) => ("ref" in i && i.ref.kind === "rule" && i.qty > 0 ? [i.ref.key] : [])));
  const catalogue = new Map<string, string>();
  for (const link of await walkRulesetChain(supabase, ctx.rulesetId)) {
    for (const e of await listRulesetEntries(supabase, link.rulesetId, { entryTypes: ["item"], locale: "fr" })) {
      if (catalogue.has(e.entry_key) || clesDuSac.has(e.entry_key)) continue;
      const en = (e.source_raw as { name?: unknown } | null)?.name;
      catalogue.set(e.entry_key, e.translated_name ?? (typeof en === "string" ? en : e.entry_key));
    }
  }
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, [params.itemKey, ...catalogue.keys(), ...OUTILS]);
  const fiche = blocs.get(params.itemKey);
  const props = proprietes(fiche);
  const recoit = props?.receives === "weapon" || props?.receives === "armor" ? props.receives : null;
  if (!fiche || !recoit) return "invalid";
  const bases = [...catalogue.keys()].filter((c) => (recoit === "weapon" ? zWeaponBlockData : zArmorBlockData).safeParse(blocs.get(c)?.blocksByType.get(recoit)).success);
  const nom = ctx.ruleNameByKey[params.itemKey] ?? [...(await nomsFrancais(supabase, ctx.rulesetId, [params.itemKey])).values()][0] ?? params.itemKey;
  const variantes = variantesSurBases({ cle: params.itemKey, nom, fiche, rarete: props?.rarity ?? null, bases, blocs, nomDe: (c) => catalogue.get(c) ?? c, perso, dansLeSac: false });
  return variantes.sort((a, b) => a.prixCp - b.prixCp || (a.baseNom ?? "").localeCompare(b.baseNom ?? "", "fr"));
}
