import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { BASES, type BaseDeButin } from "@/src/core/butin/bases";
import { devisDeLAtelier, etatDeLaCommande, facturePromise, lireCommandeDAtelier, niveauDeLAtelier, type Devis } from "@/src/core/butin/commande";
import { traitsDeLaFacture } from "@/src/core/butin/objetAssemble";
import { direLAssemblage, matieresPour, objetFini, traitsPour } from "@/src/core/butin/ouvrage";
import { provenanceDeLaVille, type Provenance } from "@/src/core/butin/provenance";
import { famillesDeBase } from "@/src/core/butin/tables";
import { totalValueCp } from "@/src/core/rules/currency";
import { COMMANDES_MAX, type Assemblage, type CommandeDAtelier } from "@/src/core/rules/fabricationOuvrage";
import { seedFromId } from "@/src/core/rules/priceList";
import { villeDIci, type SceneState } from "@/src/core/rules/scene";
import { splitCp } from "@/src/core/rules/tradeIntent";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { FACTURE_LABELS_FR, nomAssemble } from "@/src/i18n/butinFr";
import { formatCpFr } from "@/src/i18n/fr";
import { getEntityNames } from "@/src/server/repos/remotePlay";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { dire } from "@/src/server/services/recueilDesFaits";
import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-408 (specs/butin-procedural.md §10) — commander un objet à un atelier de la ville, en solo : payé d'avance, fait au
 * niveau de ses artisans, à venir chercher au jour dit. Les règles vivent dans `src/core/butin/commande.ts`.
 *
 * Coût (docs/QUOTAS.md) : rien les tours qui n'en parlent pas. Une commande : le réglage du monde, le sac, la monnaie, le
 * nom de la ville, et deux écritures du sac. La retirer : le sac lu et écrit une fois.
 */

const note = (texte: string): string => dire({ sorte: "fabrication_note", texte });
const jours = (n: number): string => `${n} jour${n > 1 ? "s" : ""}`;

interface VilleDesAteliers {
  siteId: string;
  graine: number;
  ici: Provenance;
}
/** La ville où l'on est, et ce que ses ateliers savent faire ; `null` : hors d'une ville. */
function ateliersDIci(scene: SceneState): VilleDesAteliers | null {
  const siteId = villeDIci(scene);
  const ville = scene.life && scene.life.locationId === scene.locationId ? scene.life.settlement : null;
  return siteId && ville ? { siteId, graine: ville.seed, ici: provenanceDeLaVille(ville) } : null;
}
const devisIci = (v: VilleDesAteliers, base: BaseDeButin, make: Assemblage) =>
  devisDeLAtelier({ base, prixCp: base.prixCp, make, niveau: niveauDeLAtelier(v.graine, famillesDeBase(base.key)[0]!, v.ici), ici: v.ici });

const nomDeLaCommande = (c: Pick<CommandeDAtelier, "key" | "make" | "craft">): string =>
  nomAssemble(BASES.get(c.key)?.nom ?? c.key, { made: objetFini({ make: c.make, craft: c.craft, graine: 0 }) });

/**
 * « Je commande une épée longue en acier à la forge », « je retire ma commande ». `null` : la phrase n'en parle pas, ou le
 * sac n'attend rien. Le sac a été relevé au début du tour : « Annuler ce tour » rend les pièces et défait la commande.
 */
export async function tourDeCommande(supabase: TypedClient, p: { ctx: CharacterActionContext; scene: SceneState; texte: string; campaignId: string; callerId: string }): Promise<string[] | null> {
  const lue = lireCommandeDAtelier(p.texte);
  if (!lue) return null;
  const { ctx, scene } = p;
  const commandes = ctx.inventoryData?.crafting?.orders ?? [];
  if (lue.kind === "retirer") return commandes.length > 0 ? retirer(supabase, p) : null;

  if (((await lireLesReglagesDuMonde(supabase, ctx.worldId))?.butin ?? "manual") !== "assembled") {
    return [note("Les ateliers de ce monde ne vendent que des pièces ordinaires : elles s'achètent à l'étal, sans commande.")];
  }
  const ville = ateliersDIci(scene);
  if (!ville) return [note("Aucun atelier ici : une commande se passe en ville.")];
  if (commandes.length >= COMMANDES_MAX) return [note("Trop de commandes attendent déjà : va d'abord les chercher.")];
  const r = devisIci(ville, lue.base, lue.make);
  if (!r.ok) return [note(`La commande n'est pas prise : ${r.raison}.`)];
  const { devis } = r;
  const nom = nomDeLaCommande({ key: lue.base.key, ...devis });
  const systeme = await readCurrencySystemForEntity(supabase, { entityId: ctx.entityId, campaignId: p.campaignId });
  const bourse = totalValueCp((await loadInventory(supabase, ctx.entityId))?.data.currency ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, systeme);
  if (bourse < devis.prixCp) return [note(`${nom} coûte ${formatCpFr(devis.prixCp)}, à payer d'avance ; la bourse n'en a que ${formatCpFr(bourse)}.`)];
  const paye = await applyTrade(supabase, { entityId: ctx.entityId, trade: { give: splitCp(devis.prixCp).map((x) => ({ kind: "coins" as const, coin: x.coin, amount: x.amount })), receive: [] }, actorUserId: p.callerId, system: systeme });
  if ("error" in paye || "status" in paye) return [note(`${nom} n'a pas pu être payé : la commande n'est pas prise.`)];

  const nomsDesVilles = await getEntityNames(supabase, [scene.life!.cityId ?? scene.life!.locationId]);
  const town = [...nomsDesVilles.values()][0]?.slice(0, 120);
  const commande: CommandeDAtelier = {
    id: crypto.randomUUID(), key: lue.base.key, make: devis.make, craft: devis.craft, paid_cp: devis.prixCp,
    ordered_day: scene.time.day, ready_day: scene.time.day + devis.delai, site_id: ville.siteId, ...(town ? { town } : {}),
  };
  const ecrit = await changerLesCommandes(supabase, p, (inv) => ({ ...inv, crafting: { ...(inv.crafting ?? { works: [] }), orders: [...(inv.crafting?.orders ?? []), commande] } }));
  if (!ecrit) return [note(`Le sac a changé pendant la commande de ${nom} : elle n'est pas notée, annule ce tour pour reprendre ton argent.`)];
  const perdus = (lue.make.traits?.length ?? 0) - (devis.make.traits?.length ?? 0);
  return [
    note(`Commande passée et payée ${formatCpFr(devis.prixCp)} : ${nom}, ${FACTURE_LABELS_FR[devis.craft]}, à venir chercher ici dans ${jours(devis.delai)}.${perdus > 0 ? ` L'atelier ne sait pas faire ${perdus > 1 ? "tous les traits demandés" : "le trait demandé"}.` : ""}`),
  ];
}

/** Ce qui est prêt ici entre dans le sac ; le reste se dit en mots. */
async function retirer(supabase: TypedClient, p: { ctx: CharacterActionContext; scene: SceneState; callerId: string }): Promise<string[]> {
  const siteId = villeDIci(p.scene);
  const jour = p.scene.time.day;
  const commandes = p.ctx.inventoryData?.crafting?.orders ?? [];
  const etats = commandes.map((c) => ({ c, etat: etatDeLaCommande(c, jour, siteId) }));
  const pretes = etats.filter((x) => x.etat === "prete").map((x) => x.c);
  const faits = etats.flatMap(({ c, etat }) =>
    etat === "prete" ? [] : [note(etat === "attente" ? `${nomDeLaCommande(c)} n'est pas prêt : encore ${jours(c.ready_day - jour)}.` : `${nomDeLaCommande(c)} t'attend à l'atelier${c.town ? ` de ${c.town}` : ", dans une autre ville"}.`)],
  );
  if (pretes.length === 0) return faits;
  const ids = new Set(pretes.map((c) => c.id));
  const ecrit = await changerLesCommandes(supabase, p, (inv) => ({
    ...inv,
    items: [
      ...inv.items,
      ...(inv.crafting?.orders ?? []).filter((c) => ids.has(c.id)).map((c) => ({
        id: crypto.randomUUID(),
        ref: { kind: "rule" as const, key: c.key },
        qty: 1,
        made: objetFini({ make: c.make, craft: c.craft, graine: seedFromId(c.id), origine: `town:${c.site_id}` }),
      })),
    ],
    crafting: { ...(inv.crafting ?? { works: [] }), orders: (inv.crafting?.orders ?? []).filter((c) => !ids.has(c.id)) },
  }));
  if (!ecrit) return [note("Le sac a changé entre-temps : la commande reste à l'atelier, recommence.")];
  return [...pretes.map((c) => note(`L'atelier remet ${nomDeLaCommande(c)}, déjà payé : l'objet est dans le sac.`)), ...faits];
}

async function changerLesCommandes(supabase: TypedClient, p: { ctx: CharacterActionContext; callerId: string }, f: (inv: InventoryBlockData) => InventoryBlockData): Promise<boolean> {
  const charge = await loadInventory(supabase, p.ctx.entityId);
  if (!charge) return false;
  const ecrit = await writeInventory(supabase, charge, f(charge.data), p.callerId);
  if ("error" in ecrit) console.error("Commande d'atelier non écrite", p.ctx.entityId, ecrit.error);
  return !("error" in ecrit);
}

// --- L'écran ------------------------------------------------------------------

/** Ce que l'onglet Atelier montre des commandes : celles qui attendent, et ce qu'on peut commander ici. */
export interface CommandesVues {
  enCours: { id: string; nom: string; etat: "attente" | "prete" | "ailleurs"; jours: number; ville: string | null }[];
  /** Les bases que les ateliers d'ici prennent ; vide : pas en ville, ou un monde sans objets assemblés. */
  bases: { cle: string; nom: string }[];
}
export function commandesVues(inventaire: InventoryBlockData | undefined, scene: SceneState | null, assemble: boolean): CommandesVues {
  const siteId = scene ? villeDIci(scene) : null;
  const jour = scene?.time.day ?? 0;
  const ici = scene && assemble ? ateliersDIci(scene) : null;
  return {
    enCours: (inventaire?.crafting?.orders ?? []).map((c) => ({ id: c.id, nom: nomDeLaCommande(c), etat: etatDeLaCommande(c, jour, siteId), jours: Math.max(0, c.ready_day - jour), ville: c.town ?? null })),
    bases: ici ? [...BASES.values()].map((b) => ({ cle: b.key, nom: b.nom })).sort((a, b) => a.nom.localeCompare(b.nom, "fr")) : [],
  };
}

/** Le devis d'une base dans chaque matière, et les traits qu'on peut demander. */
export interface DevisVus {
  matieres: { cle: string; nom: string; /** La matière telle que la phrase la dit. */ mots: string; devis: Pick<Devis, "prixCp" | "delai"> | null; raison: string | null }[];
  /** Ce que l'atelier promet : sa facture en mots, et combien de traits elle porte (un trait ne change ni prix ni délai). */
  facture: string;
  traits: { cle: string; nom: string; texte: string }[];
  traitsMax: number;
}
export function devisDIci(scene: SceneState, itemKey: string): DevisVus | null {
  const v = ateliersDIci(scene);
  const base = BASES.get(itemKey);
  if (!v || !base) return null;
  const craft = facturePromise(niveauDeLAtelier(v.graine, famillesDeBase(base.key)[0]!, v.ici));
  return {
    matieres: matieresPour(base.key).map((m) => {
      const r = devisIci(v, base, { material: m.key });
      return { cle: m.key, nom: m.name, mots: direLAssemblage({ material: m.key }), devis: r.ok ? { prixCp: r.devis.prixCp, delai: r.devis.delai } : null, raison: r.ok ? null : r.raison };
    }),
    facture: FACTURE_LABELS_FR[craft],
    traits: traitsPour(base).map((t) => ({ cle: t.key, nom: t.name, texte: t.text })),
    traitsMax: traitsDeLaFacture(craft),
  };
}
