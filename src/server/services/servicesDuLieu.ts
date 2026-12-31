import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { abilityModifier } from "@/src/core/rules/combat";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { incantationDuPnj, type IncantationPnj } from "@/src/core/rules/npcSpells";
import { offreDeSortPaye, tailleDuLieu, vendSesSorts, TAILLE_LIBELLE_FR } from "@/src/core/rules/sortsPayants";
import { engager, ficheDeGages, tacheDuMetier, TACHE_LIBELLE_FR, type Engagement } from "@/src/core/rules/gages";
import type { TradeHireEntry, TradeSpellServiceEntry } from "@/src/core/rules/tradeIntent";
import type { TailleDeLieu } from "@/src/core/rules/servicesSrd";
import { gageDuJour, villeDesServices, type VilleDesServices } from "@/src/core/economie/services";
import { accueilDuLieu, direLAccueil, foiEcrite, lireLaFoi, PRIX_SELON_L_ACCUEIL } from "@/src/core/worldgen/lieuxDeCulte";
import { metierDesEntrees, archetypeDeVie } from "@/src/core/worldgen/lifeArchetype";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zInfoboxBlockData, type InfoboxEntry } from "@/src/core/schemas/blocks/infobox";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { chargerSortsDesPnj, type MecaniqueSort } from "@/src/server/services/npcSpellCasting";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/** Ce qui s'engage et ce qui se paie ici, avec ce qu'il faut au serveur pour le jouer. */
export interface ServicesDuLieu {
  hires: TradeHireEntry[];
  engages: TradeHireEntry[];
  spellServices: TradeSpellServiceEntry[];
  /** Les archétypes de vie lus, par entité (pour `engager`). */
  archetypes: Map<string, string | null>;
  /** La Force et la Perception passive des présents qui ont une fiche allégée (pour leur tâche). */
  fiches: Map<string, { force: number; perceptionPassive: number }>;
  /** L'incantation de chaque lanceur, et la mécanique de ses sorts. */
  incantations: Map<string, IncantationPnj>;
  /** Le modificateur de la caractéristique d'incantation de chaque lanceur (le « MOD » des formules du SRD). */
  modsIncantation: Map<string, number>;
  mecaniques: Map<string, MecaniqueSort>;
  taille: TailleDeLieu;
  /** V4-349 : ce qui fixe ici le gage du jour ; `null` au réglage simple, ou hors d'une ville. */
  ville: VilleDesServices | null;
}

/** Un sort qui frappe ou blesse ne se vend pas comme un service : on paie pour un soin, une protection, un rituel. */
export function sortVendable(m: MecaniqueSort): boolean {
  if (m.genre === "attack" || m.genre === "damage") return false;
  return !(m.genre === "save" && m.typeDegats);
}

const VIDE = (taille: TailleDeLieu): ServicesDuLieu => ({ hires: [], engages: [], spellServices: [], archetypes: new Map(), fiches: new Map(), incantations: new Map(), modsIncantation: new Map(), mecaniques: new Map(), taille, ville: null });

/**
 * V4-97 — Les personnes à gages et les sorts payants de la scène, construits
 * par le serveur : la barre d'intention les reçoit pour lire la phrase, et le
 * règlement les reconstruit (un prix qui viendrait du client ne vaut rien).
 *
 * Le métier vient de l'archétype de vie : celui que la vie de la ville
 * connaît (`life.workers`), sinon celui de la fiche (`routine`), sinon celui
 * que suggère le métier de l'infobox. La taille du lieu vient de la ville de
 * la scène ; hors d'une ville, on la tient pour un village. V4-326 : dans un
 * lieu dont la page dit la foi, une prêtresse ou un prêtre fait payer moins
 * cher les siens, plus cher les autres, ou refuse (`lieuxDeCulte.ts`) ; la foi
 * du personnage est l'entrée « Foi » (ou « Religion ») de son infobox.
 *
 * Coût (docs/QUOTAS.md) : rien sans présent ; sinon les noms et les blocs
 * personnalité, infobox et fiche allégée des présents (deux lectures ; ceux du lieu et du personnage viennent avec), et,
 * s'il y a un lanceur, ce que le personnage sait de sa magie, puis la partie, le ruleset et les fiches de ses sorts.
 */
export async function servicesDuLieu(
  supabase: TypedClient,
  params: { scene: SceneState | null; campaignId: string | null; pcEntityId: string; userId: string; locale: Locale }
): Promise<ServicesDuLieu> {
  const scene = params.scene;
  const settlement = scene?.life && scene.life.locationId === scene.locationId ? scene.life.settlement : null;
  const taille: TailleDeLieu = settlement ? tailleDuLieu({ population: settlement.population, zone: settlement.zone }) : "village";
  const ville = settlement ? villeDesServices(settlement) : null;
  if (!scene || !params.campaignId || scene.activeCombatId) return VIDE(taille);
  const ids = [...new Set(presentsIci(scene).map((p) => p.entityId).filter((id) => id !== params.pcEntityId))];
  if (ids.length === 0) return VIDE(taille);

  const [entites, blocs] = await Promise.all([listEntitiesByIds(supabase, ids), listBlocksByTypesForEntities(supabase, [...ids, scene.locationId, params.pcEntityId], ["personality", "infobox", "statblock"])]);
  const noms = new Map(entites.map((e) => [e.id, e.name]));
  const routines = new Map<string, string | null>();
  const infoboxes = new Map<string, InfoboxEntry[]>();
  const incantations = new Map<string, IncantationPnj>();
  const modsIncantation = new Map<string, number>();
  const fiches = new Map<string, { force: number; perceptionPassive: number }>();
  const desPresents = new Set(ids);
  for (const b of blocs) {
    // Du lieu et du personnage, seule l'infobox sert (leur foi, V4-326).
    if (!desPresents.has(b.entity_id) && b.block_type !== "infobox") continue;
    if (b.block_type === "personality") {
      const lu = zPersonalityBlockData.safeParse(b.data);
      if (lu.success) routines.set(b.entity_id, lu.data.routine);
    } else if (b.block_type === "infobox") {
      const lu = zInfoboxBlockData.safeParse(b.data);
      if (lu.success) infoboxes.set(b.entity_id, [...(infoboxes.get(b.entity_id) ?? []), ...lu.data.entries]);
    } else if (b.block_type === "statblock") {
      const lu = zStatblockBlockData.safeParse(b.data);
      if (lu.success) fiches.set(b.entity_id, ficheDeGages(lu.data));
      const inc = lu.success ? incantationDuPnj(lu.data.actions) : null;
      if (lu.success && inc && inc.sorts.length > 0) {
        incantations.set(b.entity_id, inc);
        modsIncantation.set(b.entity_id, abilityModifier(lu.data.abilities[inc.caracteristique]));
      }
    }
  }
  const archetypes = new Map<string, string | null>();
  const parVie = new Map((scene.life?.workers ?? []).map((w) => [w.entityId, w.archetype ?? null]));
  for (const id of ids) {
    archetypes.set(id, parVie.get(id) ?? archetypeDeVie({ routine: routines.get(id) ?? null, metier: metierDesEntrees(infoboxes.get(id) ?? []) }).key);
  }

  const dejaEngages = scene.gages?.[params.pcEntityId] ?? [];
  const engages: TradeHireEntry[] = dejaEngages.filter((e) => noms.has(e.entityId)).map((e) => entree(e.entityId, e.nom, TACHE_LIBELLE_FR[e.tache], e.parJourCp));
  const hires: TradeHireEntry[] = ids.flatMap((id) => {
    const metier = tacheDuMetier(archetypes.get(id) ?? null);
    if (!metier || dejaEngages.some((e) => e.entityId === id)) return [];
    const parJourCp = gageDuJour(ville, metier.qualifiee);
    return [entree(id, noms.get(id) ?? "", TACHE_LIBELLE_FR[metier.tache], parJourCp)];
  });

  // Règle 5 : seuls les lanceurs dont le personnage connaît la magie (ou une prêtresse) montrent leurs sorts.
  const facettes = incantations.size > 0 ? await listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [...incantations.keys()], userId: params.userId }) : new Map<string, Set<string>>();
  for (const id of [...incantations.keys()]) {
    if (!vendSesSorts({ archetype: archetypes.get(id) ?? null, facettes: facettes.get(id) ?? new Set() })) incantations.delete(id);
  }
  const mecaniques = incantations.size > 0 ? await chargerSortsDesPnj(supabase, { campaignId: params.campaignId, incantations: [...incantations.values()], locale: params.locale }) : new Map<string, MecaniqueSort>();
  // V4-326 : au temple ou dans une chapelle, le clergé reçoit selon la foi du lieu et celle du personnage.
  const fois = settlement?.history_present?.faiths ?? [];
  const foiDuLieu = lireLaFoi(foiEcrite(infoboxes.get(scene.locationId) ?? []), fois);
  const foiDuPersonnage = lireLaFoi(foiEcrite(infoboxes.get(params.pcEntityId) ?? []), fois);
  const accueil = foiDuLieu ? accueilDuLieu(foiDuLieu, foiDuPersonnage) : null;
  const dit = foiDuLieu && accueil ? direLAccueil(accueil, foiDuLieu, foiDuPersonnage) : null;
  const spellServices: TradeSpellServiceEntry[] = [...incantations].flatMap(([id, inc]) =>
    inc.sorts.flatMap((s) => {
      const m = mecaniques.get(s.key);
      if (!m || !sortVendable(m)) return [];
      const niveau = s.niveauLance ?? m.niveau;
      const duClerge = accueil !== null && archetypes.get(id) === "pretre";
      const offre = offreDeSortPaye({ niveau, taille, ...(duClerge && accueil !== "ferme" ? { facteur: PRIX_SELON_L_ACCUEIL[accueil] } : {}), ...(m.material?.cost_gp ? { composanteCoutPo: m.material.cost_gp } : {}) });
      return [
        {
          id: `${id}|${s.key}`,
          label: m.nom,
          terms: [m.nom],
          casterTargetId: `entity:${id}`,
          casterLabel: noms.get(id) ?? "",
          niveau,
          priceCp: offre.ok && !(duClerge && accueil === "ferme") ? offre.prixCp : null,
          ailleurs: offre.ok ? null : TAILLE_LIBELLE_FR[offre.lieuMin],
          ...(duClerge && dit && offre.ok ? (accueil === "ferme" ? { refus: dit } : { raisonDuPrix: dit }) : {}),
        },
      ];
    })
  );
  return { hires, engages, spellServices, archetypes, fiches, incantations, modsIncantation, mecaniques, taille, ville };
}

function entree(id: string, nom: string, tache: string, parJourCp: number): TradeHireEntry {
  return { id, label: nom, terms: nom ? [nom] : [], targetId: `entity:${id}`, tache, parJourCp };
}

/** Engager pour de bon : la règle du noyau, avec l'attitude que le moteur connaît. */
export function engagerIci(p: { services: ServicesDuLieu; entityId: string; nom: string; amitie: number | null; jour: number; engages: readonly Engagement[] }) {
  return engager({ entityId: p.entityId, nom: p.nom, archetype: p.services.archetypes.get(p.entityId) ?? null, amitie: p.amitie, jour: p.jour, engages: p.engages, fiche: p.services.fiches.get(p.entityId) ?? null, ville: p.services.ville });
}
