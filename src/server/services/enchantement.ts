import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { BASES } from "@/src/core/butin/bases";
import { competencesPour, defaireDansLeSac, enchanterDansLeSac, joursDEtude, lireLaCible, lireUnEnchantement, magieDeLaCible, matieresDEnchanter, nomDuReglage, PHRASES_D_ENCHANTEMENT, prixDeDefaire, prixDEnchanter, raterLEnchantement, sortDeLaPropriete, type GesteDEnchantement, type Mage, type PrixDuGeste } from "@/src/core/butin/enchanter";
import { nomDeGemme } from "@/src/core/butin/gemmes";
import { baseDe } from "@/src/core/butin/objetAssemble";
import { lirePropriete, reglagesPossibles, type Propriete, type Reglages } from "@/src/core/butin/proprietes";
import { posesDeBase } from "@/src/core/butin/refus";
import { TABLES_DU_BUTIN } from "@/src/core/butin/tables";
import { totalValueCp } from "@/src/core/rules/currency";
import { splitCp } from "@/src/core/rules/tradeIntent";
import { renfortDuLieu } from "@/src/core/rules/lieuxDeMagie";
import { cleDeRecette, ddDuCout, heuresPourApprendre, lireLeSort, recetteDuSort } from "@/src/core/rules/recettes";
import type { SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { PratiqueGardee } from "@/src/core/schemas/pratique";
import { slugify } from "@/src/core/slug/slug";
import { ENCHANTER_FR, refusDEnchanterFr } from "@/src/i18n/enchanterFr";
import { rulesetOuvertA } from "@/src/server/repos/rules";
import { getOrInitializeRuntimeState, itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { surPlace } from "@/src/server/services/lieuxDeMagie";
import { jetDeMagie, pratiquerLaMagie, reserveDeMagie } from "@/src/server/services/magieDuMonde";
import { ecrireLeSort, savoirLeSort } from "@/src/server/services/recettes";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-412 (specs/butin-procedural.md §10) — enchanter un objet ou une gemme, en défaire la magie, en étudier la recette :
 * le même geste depuis une phrase du solo et depuis l'Atelier. Les règles sont dans `core/butin/enchanter.ts` ; ici, les
 * dés (règle 8), la réserve, la bourse et les écritures. Seulement quand la magie vient du monde.
 *
 * Coût (docs/QUOTAS.md) : rien si la phrase n'en parle pas. Un geste : le sac, l'état de jeu, le lieu ; écrits, le sac, la
 * bourse s'il y a des matières, l'état, un jet au journal, et la fiche du sort (quatre écritures) qu'une étude révèle.
 */
type Refus = { refus: string };
export type IssueDEnchantement = { jours: number; faits: string[]; inventaire: InventoryBlockData } | Refus;

const nouvelId = () => crypto.randomUUID();
const parmi = (faces: number): number => serverRng.nextInt(faces);
const nomDe = (i: InventoryItem, noms: Record<string, string>): string => (i.gem ? nomDeGemme(i.gem) : itemLabel(i, noms));
/** Le nom de sa base suffit à désigner un objet ; le nom entier passe devant. */
const nomsDe = (noms: Record<string, string>) => (i: InventoryItem): string[] => [nomDe(i, noms), i.gem ? (TABLES_DU_BUTIN.gemmes.get(i.gem.kind)?.name ?? "") : (BASES.get(baseDe(i) ?? "")?.nom ?? "")].filter(Boolean);

/** Ce que la phrase demande, d'après le sac ; `null` : elle n'en parle pas. */
export const enchantementDeLaPhrase = (texte: string, inv: InventoryBlockData, noms: Record<string, string>): GesteDEnchantement | null => lireUnEnchantement(texte, inv, nomsDe(noms));

function mageDe(ctx: CharacterActionContext): Mage | null {
  const c = ctx.competences;
  return c?.magie ? { catalogue: c.catalogue, lecteur: c.lecteur, renfort: renfortDuLieu(c.magie.lieu) } : null;
}

export async function jouerUnEnchantement(supabase: TypedClient, p: { ctx: CharacterActionContext; geste: GesteDEnchantement; campaignId: string | null; userId: string; scene?: SceneState | null }): Promise<IssueDEnchantement> {
  const { geste } = p;
  const ctx = await surPlace(supabase, p.ctx, { campaignId: p.campaignId, ...(p.scene === undefined ? {} : { scene: p.scene }) });
  const mage = mageDe(ctx);
  if (!mage) return { refus: ENCHANTER_FR.magieDesRegles };
  const [sac, reserve] = await Promise.all([loadInventory(supabase, ctx.entityId), p.campaignId ? reserveDeMagie(supabase, ctx) : Promise.resolve(null)]);
  const item = sac?.data.items.find((i) => i.id === geste.itemId);
  if (!sac || !item) return { refus: refusDEnchanterFr({ cause: "gone" }, "") };
  if (!reserve) return { refus: ENCHANTER_FR.jamaisPratique };
  const objet = nomDe(item, ctx.ruleNameByKey);
  if (geste.kind === "etudier_magie") return etudier(supabase, { ...p, ctx, mage, inventaire: sac.data, objet });

  const payable = (prix: PrixDuGeste): string | null => (prix.tropHaut !== null ? ENCHANTER_FR.tropHaut(prix.tropHaut) : reserve.reste < prix.points ? ENCHANTER_FR.sansPoints(prix.points, reserve.reste) : null);
  const depenser = async (prix: PrixDUnGesteFait) => {
    await noter(supabase, { ctx, campaignId: p.campaignId!, userId: p.userId, note: prix.note, points: { key: reserve.key, total: reserve.depenses + prix.points }, ...(prix.appris ? { appris: prix.appris } : {}) });
    await pratiquerLaMagie(supabase, ctx, prix.competences);
  };

  if (geste.kind === "desenchanter") {
    const issue = defaireDansLeSac(sac.data, geste.itemId, geste.key, nouvelId);
    if ("refus" in issue) return { refus: refusDEnchanterFr(issue.refus, objet) };
    const portee = magieDeLaCible(lireLaCible(sac.data, geste.itemId) as Exclude<ReturnType<typeof lireLaCible>, { refus: unknown }>).find((m) => m.key === geste.key)!;
    const prix = prixDeDefaire(mage, portee.poids, portee.element);
    const refus = payable(prix);
    if (refus) return { refus };
    const ecrit = await writeInventory(supabase, sac, issue.inventaire, p.userId);
    if ("error" in ecrit) return { refus: ENCHANTER_FR.change };
    await depenser({ ...prix, note: `Désenchanter ${objet}` });
    return { jours: prix.jours, faits: [ENCHANTER_FR.defait({ objet, nom: portee.nom, jours: prix.jours })], inventaire: ecrit.block.data };
  }

  // Tout ce qui se refuse se refuse avant le moindre dé, et ne coûte rien.
  const essai = enchanterDansLeSac(sac.data, geste, nouvelId);
  if ("refus" in essai) return { refus: refusDEnchanterFr(essai.refus, objet) };
  const propriete = TABLES_DU_BUTIN.proprietes.get(geste.key)!;
  const [nom, texte] = [nomDuReglage(propriete, geste.set), lirePropriete(propriete, geste.set).texte];
  const prix = prixDEnchanter(mage, propriete, geste.set);
  const refus = payable(prix);
  if (refus) return { refus };
  const cout = matieresDEnchanter(sac.data, essai.inventaire, geste.itemId);
  const systeme = await readCurrencySystemForEntity(supabase, { entityId: ctx.entityId, campaignId: p.campaignId });
  const bourse = totalValueCp(sac.data.currency, systeme);
  if (bourse < cout) return { refus: ENCHANTER_FR.bourse(cout, bourse) };
  const sue = (await enchantementsSus(supabase, ctx)).includes(geste.key);
  const faits: string[] = [];
  if (cout > 0) {
    const paye = await applyTrade(supabase, { entityId: ctx.entityId, trade: { give: splitCp(cout).map((x) => ({ kind: "coins" as const, coin: x.coin, amount: x.amount })), receive: [] }, actorUserId: p.userId, system: systeme });
    if ("error" in paye || "status" in paye) return { refus: ENCHANTER_FR.change };
    faits.push(ENCHANTER_FR.matieres(cout));
  }
  // Qui en sait la recette la pose sans jet ; sinon, le jet qui découvre une recette.
  const jet = sue ? null : await jetDeMagie(supabase, ctx, ctx.competences!.lecteur.test("arcana"), ddDuCout(prix.cout), `Arcanes pour enchanter ${objet}`);
  if (jet) faits.push(ENCHANTER_FR.essai(ctx.entityName, nom, jet.total, ddDuCout(prix.cout), jet.reussi));
  const reussi = jet?.reussi ?? true;
  // La bourse vient de changer le sac : on repart de ce qui est écrit.
  const actuel = cout > 0 ? await loadInventory(supabase, ctx.entityId) : sac;
  const rate = actuel && !reussi ? raterLEnchantement(actuel.data, geste.itemId, parmi, nouvelId) : null;
  const pose = rate ?? (actuel && enchanterDansLeSac(actuel.data, geste, nouvelId));
  const defaut = rate?.defaut?.name ?? null;
  if (!actuel || !pose || "refus" in pose) return { refus: ENCHANTER_FR.change };
  const ecrit = await writeInventory(supabase, actuel, pose.inventaire, p.userId);
  if ("error" in ecrit) {
    console.error("[V4-412] Enchantement non écrit", ctx.entityId, ecrit.error);
    return { refus: ENCHANTER_FR.change };
  }
  await depenser({ ...prix, note: `Enchanter ${objet}`, ...(reussi && !sue ? { appris: { enchantement: geste.key } } : {}) });
  faits.push(reussi ? ENCHANTER_FR.pose({ objet, nom, texte, jours: prix.jours, points: prix.points }) : ENCHANTER_FR.rate({ objet, defaut: defaut, gemme: item.gem !== undefined }));
  return { jours: prix.jours, faits, inventaire: ecrit.block.data };
}

interface PrixDUnGesteFait {
  points: number;
  competences: readonly string[];
  note: string;
  appris?: Appris;
}
interface Appris {
  enchantement: string;
  /** Le sort tiré de l'objet, et ses heures d'étude. */
  sort?: { cle: string; cout: number };
}

const enchantementsSus = async (supabase: TypedClient, ctx: CharacterActionContext): Promise<string[]> => (await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId)).practice?.enchants ?? [];

/** Ce qu'on retient de l'essai : les points partis, la recette apprise. */
async function noter(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; userId: string; note: string; points?: { key: string; total: number }; appris?: Appris }): Promise<void> {
  const { state } = await getOrInitializeRuntimeState(supabase, p.ctx, { persist: true });
  const pratique: PratiqueGardee = state.practice ?? { hours: {} };
  const { appris } = p;
  const heures = appris?.sort ? { [cleDeRecette(appris.sort.cle)]: Math.max(pratique.hours[cleDeRecette(appris.sort.cle)] ?? 0, heuresPourApprendre(appris.sort.cout)) } : {};
  await applyRuntimeStateChange(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    patch: {
      ...(p.points ? { resources: { [p.points.key]: p.points.total } } : {}),
      ...(appris ? { practice: { ...pratique, hours: { ...pratique.hours, ...heures }, enchants: [...new Set([...(pratique.enchants ?? []), appris.enchantement])] } } : {}),
    },
    note: p.note,
    actor: "player",
    actorUserId: p.userId,
  });
}

/** Des journées penché·e sur un objet : on en sort avec la recette, et le sort quand elle se lance. */
async function etudier(supabase: TypedClient, p: { ctx: CharacterActionContext; mage: Mage; inventaire: InventoryBlockData; objet: string; geste: GesteDEnchantement; campaignId: string | null; userId: string }): Promise<IssueDEnchantement> {
  const { ctx, objet } = p;
  const cible = lireLaCible(p.inventaire, p.geste.itemId);
  if ("refus" in cible) return { refus: refusDEnchanterFr(cible.refus, objet) };
  const portee = magieDeLaCible(cible).find((m) => m.key === p.geste.key);
  if (!portee) return { refus: refusDEnchanterFr({ cause: "not_there" }, objet) };
  if (portee.defaut) return { refus: ENCHANTER_FR.etudeDUnDefaut };
  const propriete = TABLES_DU_BUTIN.proprietes.get(portee.key)!;
  if ((await enchantementsSus(supabase, ctx)).includes(portee.key)) return { refus: ENCHANTER_FR.dejaSu(portee.nom) };
  const jours = joursDEtude(portee.poids);
  const lu = sortDeLaPropriete(p.mage, propriete, portee.set);
  const appris = lu ? await inscrire(supabase, ctx, lu, p.userId) : null;
  await noter(supabase, { ctx, campaignId: p.campaignId!, userId: p.userId, note: `Étude de ${objet}`, appris: { enchantement: portee.key, ...(appris ? { sort: { cle: appris.cle, cout: appris.cout } } : {}) } });
  await pratiquerLaMagie(supabase, ctx, competencesPour(p.mage, propriete.intent, portee.element));
  return { jours, faits: [ENCHANTER_FR.etudie({ objet, nom: portee.nom, jours, sort: appris?.nom ?? null, fermees: lu !== null && appris === null })], inventaire: p.inventaire };
}

/** Le sort tiré de l'objet entre parmi ceux qu'on sait lancer ; `null` : les règles de cette partie sont fermées à qui joue, ou ne le connaissent pas. */
async function inscrire(supabase: TypedClient, ctx: CharacterActionContext, lu: NonNullable<ReturnType<typeof sortDeLaPropriete>>, userId: string): Promise<{ cle: string; nom: string; cout: number } | null> {
  const cle = "cle" in lu ? lu.cle : slugify(lu.nom);
  const deja = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, cle);
  const fiche = deja ? lireLeSort(cle, deja.blocksByType) : null;
  const cout = "cle" in lu ? (fiche ? recetteDuSort(ctx.competences!.catalogue, fiche).cost : 1) : lu.sort.cout;
  if (fiche) return (await savoirLeSort(supabase, ctx, cle, userId)) ? { cle, nom: "cle" in lu ? (ctx.ruleNameByKey[cle] ?? cle) : lu.nom, cout } : null;
  if ("cle" in lu || !(await rulesetOuvertA(supabase, ctx.rulesetId, userId))) return null;
  const ecrite = await ecrireLeSort(supabase, ctx, lu.nom, lu.sort, ENCHANTER_FR.origine(ctx.entityName));
  return (await savoirLeSort(supabase, ctx, ecrite, userId)) ? { cle: ecrite, nom: lu.nom, cout } : null;
}

// --- L'écran de l'Atelier -----------------------------------------------------

/** Les choses du sac qui peuvent recevoir ou perdre de la magie ; `null` : la magie ne vient pas du monde, ou la personne n'a jamais canalisé. */
export type ObjetsAEnchanter = { itemId: string; nom: string }[] | null;
export function objetsAEnchanter(ctx: CharacterActionContext): ObjetsAEnchanter {
  const mage = mageDe(ctx);
  if (!mage || !ctx.competences!.catalogue.some((c) => c.roles?.includes("channeling") && (ctx.competences!.lecteur.propres[c.key] ?? 0) > 0)) return null;
  const objets = (ctx.inventoryData?.items ?? []).filter((i) => i.qty > 0 && (i.gem !== undefined || posesDe(i).length > 0));
  return objets.length > 0 ? objets.map((i) => ({ itemId: i.id, nom: nomDe(i, ctx.ruleNameByKey) })) : null;
}
const posesDe = (i: InventoryItem) => { const base = BASES.get(baseDe(i) ?? ""); return base ? posesDeBase(base.key, base.arme, base.armure) : []; };

export interface ChoixDEnchantement {
  key: string;
  set?: Reglages;
  nom: string;
  texte: string;
  /** Les noms des compétences engagées (« Blesser + Feu »). */
  competences: string;
  prix: string;
  matieresCp: number;
  /** On en sait la recette : aucun jet. Sinon, le degré de difficulté du jet d'Arcanes. */
  sue: boolean;
  dd: number;
  refus: string | null;
  phrase: string;
}
export interface MagiePortee {
  key: string;
  nom: string;
  texte: string;
  defaire: { prix: string; refus: string | null; phrase: string };
  /** `null` : rien à en apprendre (un défaut, une recette déjà sue). */
  etudier: { jours: number; phrase: string } | null;
}
export interface EnchantementVu {
  itemId: string;
  gemme: boolean;
  /** Pourquoi rien ne s'y pose, en mots. */
  refus: string | null;
  arcanes: number;
  reste: number;
  portees: MagiePortee[];
  choix: ChoixDEnchantement[];
}

/** Ce qu'on peut faire d'un objet, lu quand on le choisit : la fiche, le lieu et l'état de jeu. Ce qui est hors de portée même en rituel n'y est pas. */
export async function enchantementsPossibles(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string | null; itemId: string }): Promise<EnchantementVu | null> {
  const ctx = await surPlace(supabase, p.ctx, { campaignId: p.campaignId });
  const mage = mageDe(ctx);
  const inv = ctx.inventoryData;
  const item = inv?.items.find((i) => i.id === p.itemId);
  if (!mage || !inv || !item) return null;
  const objet = nomDe(item, ctx.ruleNameByKey);
  const cible = lireLaCible(inv, item.id);
  const [reserve, sues] = await Promise.all([p.campaignId ? reserveDeMagie(supabase, ctx) : Promise.resolve(null), enchantementsSus(supabase, ctx)]);
  const vue = { itemId: item.id, gemme: item.gem !== undefined, arcanes: ctx.competences!.lecteur.test("arcana").level, reste: reserve?.reste ?? 0 };
  if ("refus" in cible) return { ...vue, refus: refusDEnchanterFr(cible.refus, objet), portees: [], choix: [] };
  const refusDuPrix = (x: PrixDuGeste): string | null => (x.tropHaut !== null ? ENCHANTER_FR.tropHaut(x.tropHaut) : x.points > vue.reste ? ENCHANTER_FR.sansPoints(x.points, vue.reste) : null);
  const nomDeLaCompetence = new Map(mage.catalogue.map((c) => [c.key, c.name]));
  const poses = cible.sorte === "objet" ? posesDe(item) : null;

  const choisir = (x: Propriete): ChoixDEnchantement[] =>
    reglagesPossibles(x.settings).flatMap((set) => {
      const prix = prixDEnchanter(mage, x, set);
      if (prix.tropHaut !== null) return [];
      const essai = enchanterDansLeSac(inv, { itemId: item.id, key: x.key, set }, () => "essai");
      const nom = nomDuReglage(x, set);
      return [{
        key: x.key,
        ...(Object.keys(set).length > 0 ? { set } : {}),
        nom,
        texte: lirePropriete(x, set).texte,
        competences: prix.competences.map((k) => nomDeLaCompetence.get(k) ?? k).join(" + "),
        prix: ENCHANTER_FR.prix(prix),
        matieresCp: "refus" in essai ? 0 : matieresDEnchanter(inv, essai.inventaire, item.id),
        sue: sues.includes(x.key),
        dd: ddDuCout(prix.cout),
        refus: "refus" in essai ? refusDEnchanterFr(essai.refus, objet) : refusDuPrix(prix),
        phrase: PHRASES_D_ENCHANTEMENT.enchanter(objet, nom),
      }];
    });
  return {
    ...vue,
    refus: null,
    portees: magieDeLaCible(cible).map((m) => {
      const prix = prixDeDefaire(mage, m.poids, m.element);
      return {
        key: m.key,
        nom: m.nom,
        texte: m.texte,
        defaire: { prix: ENCHANTER_FR.prix(prix), refus: m.eveil ? refusDEnchanterFr({ cause: "awakened" }, objet) : refusDuPrix(prix), phrase: PHRASES_D_ENCHANTEMENT.desenchanter(objet, m.nom) },
        etudier: m.defaut || sues.includes(m.key) ? null : { jours: joursDEtude(m.poids), phrase: PHRASES_D_ENCHANTEMENT.etudier_magie(objet, m.nom) },
      };
    }),
    choix: [...TABLES_DU_BUTIN.proprietes.values()].filter((x) => !poses || x.tags.some((t) => poses.includes(t))).flatMap(choisir),
  };
}
