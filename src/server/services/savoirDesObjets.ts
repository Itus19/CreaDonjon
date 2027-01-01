import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lireDefaut, lirePropriete } from "@/src/core/butin/proprietes";
import { parleDEnchanter } from "@/src/core/butin/enchanter";
import { BASES } from "@/src/core/butin/bases";
import type { ObjetFait } from "@/src/core/butin/recette";
import { deDuJour, etudier, gesteDeSavoir, inconnuesDe, manifester, reconnaitre, savoirDuSac, type Occasion } from "@/src/core/butin/savoir";
import { TABLES_DU_BUTIN } from "@/src/core/butin/tables";
import { ligneNommeeDansLaPhrase, ligneVueParLeJoueur } from "@/src/core/rules/identification";
import { niveauDeMetier } from "@/src/core/rules/outils";
import { paroleDesInscriptions } from "@/src/core/rules/inscriptions";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { PAGE_DE_PROPRIETE_FR, SAVOIR_FR } from "@/src/i18n/butinFr";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { apprendreLaNature } from "@/src/server/services/artefactsJouables";
import { createBlockWithData } from "@/src/server/services/blocks";
import { itemLabel, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { discoverEntity } from "@/src/server/services/discoveries";
import { createEntity } from "@/src/server/services/entities";
import { loadInventory, writeInventory, type InventoryActionOutcome, type LoadedInventory } from "@/src/server/services/sacEcriture";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-407 (specs/butin-procedural.md §9) — apprendre un objet assemblé morceau par morceau, côté serveur : l'étudier, le
 * jauger, s'en servir jusqu'à ce qu'il se montre. Les règles vivent dans `core/butin/savoir.ts` ; `writeInventory` porte
 * ce qu'on a reconnu sur tout le sac.
 *
 * Coût (docs/QUOTAS.md) : rien sans objet assemblé inconnu dans le sac déjà lu. Un geste : le sac (une lecture, une
 * écriture s'il change). Une propriété reconnue pour la première fois : la liste des pages de propriétés du monde, et
 * trois écritures pour la sienne.
 */

type Assemble = InventoryItem & { made: ObjetFait };
const estAssemble = (i: InventoryItem): i is Assemble => i.made !== undefined;
const aApprendre = (i: InventoryItem): i is Assemble => estAssemble(i) && inconnuesDe(i.made).length > 0;

/** Qui apprend, et où : la partie peut manquer (une fiche hors campagne), la page n'est alors découverte par personne. */
export interface QuiEtudie {
  worldId: string;
  campaignId: string | null;
  entityId: string;
  userId: string;
  ruleNameByKey: Record<string, string>;
}

/** Le nom de l'objet, tel que le personnage le voit. */
const nomVu = (i: InventoryItem, noms: Record<string, string>): string => {
  const nom = itemLabel(ligneVueParLeJoueur(i, new Map()), noms) || "l'objet";
  return `« ${nom} »`;
};

interface ChoseSue { cle: string; nom: string; texte: string; defaut: boolean }
/** Ce que disent les propriétés et les défauts de ces clés, avec les réglages de cet objet. */
function chosesDe(made: ObjetFait, cles: readonly string[]): ChoseSue[] {
  return cles.flatMap((cle): ChoseSue[] => {
    const p = made.props?.find((x) => x.key === cle);
    const fiche = p && TABLES_DU_BUTIN.proprietes.get(cle);
    if (fiche) return [{ cle, nom: fiche.name, texte: lirePropriete(fiche, p.set).texte, defaut: false }];
    const d = made.flaws?.find((x) => x.key === cle);
    const defaut = d && TABLES_DU_BUTIN.defauts.get(cle);
    return defaut ? [{ cle, nom: defaut.name, texte: lireDefaut(defaut, d.set).texte, defaut: true }] : [];
  });
}

/** Le genre des pages « propriété d'objet » du wiki. */
const GENRE_DE_PAGE = "item_property";

/** Une propriété apprise a sa page dans le wiki de la partie, une seule par monde. Une page qui échoue se dit au journal du serveur : le savoir, lui, est au sac. */
async function noterDansLeWiki(supabase: TypedClient, p: QuiEtudie, choses: readonly ChoseSue[]): Promise<void> {
  if (choses.length === 0) return;
  try {
    const pages = new Map((await listEntitiesByKinds(supabase, p.worldId, [GENRE_DE_PAGE])).map((e) => [e.name, e.id]));
    for (const c of choses) {
      const nom = PAGE_DE_PROPRIETE_FR.nom(c.nom, c.defaut);
      let id = pages.get(nom);
      if (!id) {
        id = (await createEntity(supabase, { worldId: p.worldId, createdBy: p.userId, name: nom, entityKind: GENRE_DE_PAGE, aliases: [] })).id;
        const segment = { id: "savoir", blockType: "paragraph" as const, visibility: null, align: "left" as const, content: [{ t: "text" as const, v: PAGE_DE_PROPRIETE_FR.texte(c.texte, c.defaut) }] };
        const bloc = await createBlockWithData(supabase, { entityId: id, blockType: "text", label: PAGE_DE_PROPRIETE_FR.bloc, visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data: { __v: 1, dropCap: false, segments: [segment] } });
        if (!bloc.ok) console.error("[V4-407] Page de propriété née sans son texte", id);
      }
      if (p.campaignId) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: id, level: "known" });
    }
  } catch (e) {
    console.error("[V4-407] Page de propriété non écrite", p.worldId, e);
  }
}

/** Écrit ce qu'on vient de reconnaître sur cette ligne ; le reste du sac suit (`writeInventory`), et le wiki. */
async function ecrireLeSavoir(supabase: TypedClient, p: QuiEtudie, sac: LoadedInventory, item: Assemble, cles: readonly string[]): Promise<InventoryActionOutcome | null> {
  const deja = savoirDuSac(sac.data);
  const made = reconnaitre(item.made, new Set(cles));
  const ecrit = await writeInventory(supabase, sac, { ...sac.data, items: sac.data.items.map((i) => (i.id === item.id ? sansInconnu({ ...i, made } as InventoryItem) : i)) }, p.userId);
  if ("error" in ecrit) {
    console.error("[V4-407] Savoir non écrit", item.id, ecrit.error);
    return null;
  }
  await noterDansLeWiki(supabase, p, chosesDe(item.made, cles.filter((c) => !deja.has(c))));
  // V4-411 : un artefact dont on sait tout le dit sur sa page.
  if (item.artefact && inconnuesDe(made).length === 0) await apprendreLaNature(supabase, { worldId: p.worldId, userId: p.userId, item: { ...item, made } as InventoryItem });
  return ecrit;
}

/** Plus rien d'inconnu : la ligne n'est plus « non identifiée ». */
function sansInconnu(i: InventoryItem): InventoryItem {
  if (i.identified !== false || inconnuesDe(i.made).length > 0) return i;
  const { identified, ...ligne } = i;
  void identified;
  return ligne as InventoryItem;
}

const PANNE = "Le sac a changé entre-temps : le savoir n'a pas pu être retenu, recommence.";

/** Étudier un objet du sac (Arcanes) : en passant, ou une heure dessus. `null` : la ligne n'a rien d'assemblé à apprendre. */
export async function etudierUnObjet(
  supabase: TypedClient,
  p: QuiEtudie & { sac: LoadedInventory; itemId: string; arcanes: number; jour: number; posement: boolean; jet?: number | null },
): Promise<{ fait: string; block: InventoryActionOutcome["block"] | null } | null> {
  const item = p.sac.data.items.find((i) => i.id === p.itemId);
  if (!item || !aApprendre(item)) return null;
  const nom = nomVu(item, p.ruleNameByKey);
  const r = etudier(item, p);
  if (r.trouvees.length === 0) return { fait: SAVOIR_FR.rienReconnu(nom, r.total), block: null };
  const ecrit = await ecrireLeSavoir(supabase, p, p.sac, item, r.trouvees);
  return ecrit ? { fait: SAVOIR_FR.reconnu(nom, chosesDe(item.made, r.trouvees), "etude"), block: ecrit.block } : { fait: PANNE, block: null };
}

/** Le sort Identification, en solo : tout ce que l'objet fait. Son inscription, elle, reste à lire. */
export async function reconnaitreParLeSort(supabase: TypedClient, p: QuiEtudie & { sac: LoadedInventory; itemId: string }): Promise<{ fait: string; block: InventoryActionOutcome["block"] | null } | null> {
  const item = p.sac.data.items.find((i) => i.id === p.itemId);
  if (!item || !aApprendre(item)) return null;
  const cles = inconnuesDe(item.made);
  const ecrit = await ecrireLeSavoir(supabase, p, p.sac, item, cles);
  return ecrit ? { fait: SAVOIR_FR.reconnu(nomVu(item, p.ruleNameByKey), chosesDe(item.made, cles), "sort"), block: ecrit.block } : { fait: PANNE, block: null };
}

/** Les outils des métiers qui savent juger cet objet. */
function outilsPourJuger(cle: string | null): readonly string[] {
  const base = cle ? BASES.get(cle) : undefined;
  if (base?.arme) return ["smiths-tools", "woodcarvers-tools"];
  if (base?.armure || cle === "shield") return ["smiths-tools", "leatherworkers-tools", "woodcarvers-tools"];
  return ["jewelers-tools", "weavers-tools", "woodcarvers-tools"];
}
const DD_POUR_JAUGER = 10;

/** Jauger (le métier de la base) : la matière, la facture et les traits se voient ; la main sûre sent aussi ce qui reste caché. */
function jauger(item: Assemble, ctx: CharacterActionContext, jour: number): string {
  const cle = "ref" in item && item.ref.kind === "rule" ? item.ref.key : null;
  const total = deDuJour(item, "jauger", jour) + Math.max(...outilsPourJuger(cle).map((o) => niveauDeMetier(ctx.sheet, o)));
  const { made } = item;
  const vu = SAVOIR_FR.jauge({
    objet: nomVu(item, ctx.ruleNameByKey),
    matiere: TABLES_DU_BUTIN.matieres.get(made.material)?.name ?? made.material,
    facture: made.craft,
    traits: (made.traits ?? []).flatMap((t) => TABLES_DU_BUTIN.traits.get(t.split(":")[0]!)?.name ?? []),
  });
  const reste = (l: readonly { known?: true }[] | undefined) => (l ?? []).filter((x) => !x.known).length;
  return `${vu} ${total >= DD_POUR_JAUGER ? SAVOIR_FR.resteAReconnaitre(reste(made.props), reste(made.flaws)) : SAVOIR_FR.mainPeuSure}`;
}

/**
 * Le tour solo : « je jauge l'épée », « j'examine l'anneau ». La phrase doit nommer un objet du sac. `null` : elle ne parle
 * pas d'un objet assemblé. Lire son inscription passe par `etudes.ts`, comme toute inscription.
 */
export async function gesteDeSavoirSolo(supabase: TypedClient, p: { ctx: CharacterActionContext; texte: string; campaignId: string; userId: string; jour: number; jet: number | null; posement: boolean }): Promise<string | null> {
  const { ctx } = p;
  const assembles = (ctx.inventoryData?.items ?? []).filter(estAssemble);
  const geste = assembles.length > 0 && !paroleDesInscriptions(p.texte) ? gesteDeSavoir(p.texte) : null;
  if (geste !== "jauger" && geste !== "reconnaitre") return null;
  const nommee = ligneNommeeDansLaPhrase(p.texte, assembles.map((i) => ({ id: i.id, nom: itemLabel(ligneVueParLeJoueur(i, new Map()), ctx.ruleNameByKey) })));
  const item = assembles.find((i) => i.id === nommee);
  if (!item) return null;
  if (geste === "jauger") return jauger(item, ctx, p.jour);
  // V4-412 : « j'étudie l'enchantement » d'un objet déjà reconnu en cherche la recette (`enchantement.ts`).
  if (!aApprendre(item)) return parleDEnchanter(p.texte) ? null : SAVOIR_FR.rienDInconnu(nomVu(item, ctx.ruleNameByKey));
  const sac = await loadInventory(supabase, ctx.entityId);
  if (!sac) return null;
  const qui = { worldId: ctx.worldId, campaignId: p.campaignId, entityId: ctx.entityId, userId: p.userId, ruleNameByKey: ctx.ruleNameByKey };
  return (await etudierUnObjet(supabase, { ...qui, sac, itemId: item.id, arcanes: ctx.sheet.skills.arcana.mod, jour: p.jour, posement: p.posement, jet: p.jet }))?.fait ?? null;
}

/** Un repos pris depuis la fiche. Coût : le sac ; la fiche en plus, seulement si quelque chose d'inconnu s'y montre. */
export async function manifesterApresUnRepos(supabase: TypedClient, p: { entityId: string; campaignId: string | null; userId: string }): Promise<string[]> {
  const sac = await loadInventory(supabase, p.entityId);
  if (!sac?.data.items.some((i) => aApprendre(i) && manifester(i, "repos").item !== i)) return [];
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, "fr");
  return ctx ? (await noterLesManifestations(supabase, { ctx, campaignId: p.campaignId, userId: p.userId, occasion: "repos" })).faits : [];
}

/**
 * Des objets ont servi : une touche avec cette arme (`itemId`), ou un repos avec tout ce qu'on porte. Ce qui se montre
 * pour la troisième fois est reconnu. `faits` vide : rien de nouveau à dire. `inventaireAvant` : le sac d'avant, pour
 * « Annuler ce tour » ; absent si rien n'a été écrit.
 */
export async function noterLesManifestations(
  supabase: TypedClient,
  p: { ctx: Pick<CharacterActionContext, "worldId" | "entityId" | "inventoryData" | "ruleNameByKey">; campaignId: string | null; userId: string; occasion: Occasion; itemId?: string | null },
): Promise<{ faits: string[]; inventaireAvant?: CharacterActionContext["inventoryData"] }> {
  const { ctx } = p;
  const vise = (i: InventoryItem) => p.occasion === "repos" || i.id === p.itemId;
  const seMontrent = (items: readonly InventoryItem[]) => items.flatMap((i) => { const r = vise(i) && aApprendre(i) ? manifester(i, p.occasion) : null; return r && r.item !== i ? [{ avant: i as Assemble, ...r }] : []; });
  // Le sac déjà lu dit s'il y a quelque chose à écrire : la plupart des coups n'écrivent rien.
  if (seMontrent(ctx.inventoryData?.items ?? []).length === 0) return { faits: [] };
  try {
    const sac = await loadInventory(supabase, ctx.entityId);
    const bougent = seMontrent(sac?.data.items ?? []);
    if (!sac || bougent.length === 0) return { faits: [] };
    const deja = savoirDuSac(sac.data);
    const apres = new Map(bougent.map((b) => [b.avant.id, sansInconnu(b.item)]));
    const ecrit = await writeInventory(supabase, sac, { ...sac.data, items: sac.data.items.map((i) => apres.get(i.id) ?? i) }, p.userId);
    if ("error" in ecrit) {
      console.error("[V4-407] Manifestation non écrite", ctx.entityId, ecrit.error);
      return { faits: [] };
    }
    const reconnues = bougent.filter((b) => b.reconnues.length > 0);
    const neuves = new Map(reconnues.flatMap((b) => chosesDe(b.avant.made, b.reconnues.filter((c) => !deja.has(c)))).map((c) => [c.cle, c]));
    await noterDansLeWiki(supabase, { worldId: ctx.worldId, campaignId: p.campaignId, entityId: ctx.entityId, userId: p.userId, ruleNameByKey: ctx.ruleNameByKey }, [...neuves.values()]);
    return { faits: reconnues.map((b) => SAVOIR_FR.reconnu(nomVu(b.avant, ctx.ruleNameByKey), chosesDe(b.avant.made, b.reconnues), "usage")), inventaireAvant: ctx.inventoryData };
  } catch (e) {
    console.error("[V4-407] Manifestation impossible", ctx.entityId, e);
    return { faits: [] };
  }
}
