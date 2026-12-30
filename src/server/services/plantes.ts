import "server-only";
import { ref } from "@/src/core/plume/fait";
import { dire, lePersonnage } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import { PLANTS } from "@/src/core/nature/catalogue";
import { MATERIEL_D_HERBORISTE, ddPourReconnaitre } from "@/src/core/nature/reconnaitre";
import { estUnPied, type TrouvailleVue } from "@/src/core/nature/recolte";
import {
  ajouterAuSac, connaitLesPlantes, estUnPiedDuSac, gesteSurUnePlante, retirerDuSac, revelerDansLeSac, tirerLesFausses, vraiePlante, type SacEtSecrets, type SecretsDuSac, type VraiePlante,
} from "@/src/core/nature/sac";
import { matiereDuSac, poisonDeLaPlante, usagePourLOuvrage } from "@/src/core/nature/usages";
import { exposerAuPoison, minuteDeJeu, type Poison } from "@/src/core/rules/afflictions";
import { ligneNommeeDansLaPhrase, lireSecret } from "@/src/core/rules/identification";
import { testAvecOutil } from "@/src/core/rules/outils";
import type { SceneState } from "@/src/core/rules/scene";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { usesProficiency } from "@/src/core/rules/sheet";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { metierDesEntrees } from "@/src/core/worldgen/lifeArchetype";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listItemSecrets, upsertItemSecret } from "@/src/server/repos/inventoryItemSecrets";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { jetsDuPorteur, jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { apprendreUneEspece, type QuiApprend } from "@/src/server/services/pagesDeLaNature";
import { serverRng } from "@/src/server/services/rng";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-77 (specs/faune-et-flore.md §5) — ce qu'on fait des plantes du sac :
 * les manger, y goûter, les étudier, les montrer à qui s'y connaît. Une plante
 * toxique est un poison du SRD (`usages.ts`) ; ses effets apprennent ce
 * qu'elle était. La vraie nature ne sort d'ici que sue (règle 5).
 *
 * Coût (docs/QUOTAS.md) : rien pour une phrase qui ne parle pas d'une plante
 * du sac. Un geste : les secrets du sac (une lecture), le sac (une lecture,
 * une écriture), et si la plante se fait connaître les pages d'espèces et les
 * trouvailles du monde (deux lectures, deux à quatre écritures). La montrer :
 * les noms et les infobox des présents (deux lectures). Un poison : les
 * porteurs et leurs effets, comme une dose bue (V4-94).
 */

const de = (faces: number) => serverRng.nextInt(faces) + 1;
export const nouvelId = () => crypto.randomUUID();

/** Qui agit : la fiche, sa campagne, la personne qui joue, l'heure du jeu. */
export interface QuiAgit extends QuiApprend {
  entityId: string;
  scene: Pick<SceneState, "time" | "locationId">;
}

export async function secretsDuSac(supabase: TypedClient, entityId: string): Promise<SecretsDuSac> {
  return new Map((await listItemSecrets(supabase, entityId)).flatMap((r) => {
    const s = lireSecret(r.secret);
    return s ? [[r.item_id, s] as const] : [];
  }));
}

/** Les secrets d'abord : une ligne ne doit jamais paraître sûre au moteur alors qu'elle ne l'est pas. */
export async function changerLeSac<T>(supabase: TypedClient, p: { entityId: string; userId: string }, changer: (sac: SacEtSecrets, secrets: SecretsDuSac) => { sac: SacEtSecrets; rendu: T } | null): Promise<T | null> {
  const [charge, secrets] = await Promise.all([loadInventory(supabase, p.entityId), secretsDuSac(supabase, p.entityId)]);
  if (!charge) return null;
  const r = changer({ inv: charge.data, secrets: new Map() }, secrets);
  if (!r) return null;
  for (const [itemId, secret] of r.sac.secrets) await upsertItemSecret(supabase, { entityId: p.entityId, itemId, secret: secret as unknown as Json });
  if (r.sac.inv !== charge.data) {
    const ecrit = await writeInventory(supabase, charge, r.sac.inv, p.userId);
    if ("error" in ecrit) {
      console.error("Sac non écrit après un geste sur une plante", p.entityId, ecrit.error);
      return null;
    }
  }
  return r.rendu;
}

// ——— Le test de Nature ———

/** Intelligence (Nature), dés du serveur ; avec le matériel d'herboriste au sac, la règle des outils (SRD). */
export function testDeNature(ctx: Pick<CharacterActionContext, "sheet" | "inventoryData">, d20: () => number = () => de(20)): { total: number; materiel: boolean } {
  const materiel = (ctx.inventoryData?.items ?? []).some((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === MATERIEL_D_HERBORISTE && i.qty > 0);
  const nature = ctx.sheet.skills.nature;
  if (!materiel) return { total: d20() + nature.mod, materiel };
  const outil = testAvecOutil({ bonusDeBase: ctx.sheet.abilities.int.mod, bonusDeMaitrise: ctx.sheet.proficiencyBonus, outilMaitrise: ctx.sheet.toolProficiencies.includes(MATERIEL_D_HERBORISTE), competenceMaitrisee: usesProficiency(nature) });
  const jet = outil.avantage ? Math.max(d20(), d20()) : d20();
  return { total: jet + Math.max(nature.mod, outil.bonus), materiel };
}

// ——— Le poison, et ce qu'il apprend ———

/** « de la » ou « du » ne se devine pas : le nom reste seul, entre guillemets. */
const cetait = (v: Pick<VraiePlante, "species" | "label">, sosie: string | null, circonstances?: readonly ["en_preparant"]) =>
  dire({ sorte: sosie ? "sosie_devoile" : "plante_nommee", moyen: { cle: v.species, nom: v.label }, ...(sosie ? { texte: sosie } : {}), ...(circonstances ? { circonstances } : {}) });

/** Une plante toxique entre dans le corps : le poison des règles, ses dés, ses états. Rien pour une plante sans danger. */
async function subirLaPlante(supabase: TypedClient, p: QuiAgit & { species: string; label: string; aPeine: boolean }): Promise<string[]> {
  const poison = poisonDeLaPlante(p.species, p.label);
  return poison ? subirUnPoison(supabase, { ...p, poison }) : [];
}

export async function subirUnPoison(supabase: TypedClient, p: QuiAgit & { poison: Poison; aPeine: boolean }): Promise<string[]> {
  const { poison } = p;
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const pj = porteurs.find((x) => x.cle === p.entityId);
  if (!pj) {
    console.error("Plante toxique sans porteur", p.entityId);
    return [];
  }
  const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: p.worldId, porteur: pj, moteur: MOTEUR_DES_AFFLICTIONS });
  const pose = { porteur: pj.cle, source: pj.cle, qui: pj.nom, round: null, maintenant: minuteDeJeu(p.scene.time), ...(p.aPeine ? { dosePartielle: true } : {}) };
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.userId, combatId, porteurs: [pj], consequence: exposerAuPoison(poison, pose, jets), avant: [], note: poison.nom, moteur: MOTEUR_DES_AFFLICTIONS });
}

/** Une plante se fait connaître : sa page, et les lieux où on l'avait prise pour une autre. */
async function apprendre(supabase: TypedClient, p: QuiAgit, ligne: Pick<InventoryItem, "wild" | "qty">, v: VraiePlante): Promise<void> {
  const sosie = ligne.wild?.known && ligne.wild.species && v.place ? { sosie: { species: ligne.wild.species, place: v.place, toutEtaitFaux: v.portions >= ligne.qty } } : {};
  await apprendreUneEspece(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.userId, species: v.species, label: v.label, ...sosie });
}

// ——— La récolte ———

interface RepasDeTrouvailles {
  restes: TrouvailleVue[];
  /** Le sosie avalé, et la ligne d'où il venait. */
  avale: { vraie: VraiePlante; ligne: Pick<InventoryItem, "wild" | "qty">; nom: string } | null;
}

/** Ce qu'on mange sur place, au hasard du tas : une portion d'un sosie peut s'y trouver. */
export function mangerLesTrouvailles(trouvailles: readonly TrouvailleVue[], mange: ReadonlyMap<string, number>, lieu: string, des: (faces: number) => number = de): RepasDeTrouvailles {
  let avale: RepasDeTrouvailles["avale"] = null;
  const restes = trouvailles.map((t): TrouvailleVue => {
    const n = estUnPied(t) ? 0 : (mange.get(t.key) ?? 0);
    const f = t.fausses;
    const prises = f ? tirerLesFausses(n, t.portions, f.portions, des) : 0;
    if (f && prises > 0) avale = { vraie: { ...f, place: lieu }, nom: t.nom, ligne: { qty: t.portions, wild: { family: t.family, known: true, species: t.key } } };
    const { fausses, ...reste } = t;
    void fausses;
    return { ...reste, portions: t.portions - n, ...(f && f.portions > prises ? { fausses: { ...f, portions: f.portions - prises, place: lieu } } : {}) };
  });
  return { restes, avale };
}

/** La récolte entre au sac ; un sosie avalé fait son effet, et le reste du tas se trie. */
export async function rangerLesTrouvailles(supabase: TypedClient, p: QuiAgit & { repas: RepasDeTrouvailles }): Promise<string[]> {
  const { restes, avale } = p.repas;
  if (!avale && !restes.some((t) => t.portions > 0)) return [];
  const range = await changerLeSac(supabase, p, (sac, secrets) => {
    let apres = ajouterAuSac(sac, restes, secrets, nouvelId);
    if (avale) apres = trierLesFausses(apres, avale.vraie.species, secrets);
    return { sac: apres, rendu: true };
  });
  const faits = range === null ? ["La récolte n'a pas pu être rangée dans le sac."] : [];
  if (avale) {
    faits.push(...(await subirLaPlante(supabase, { ...p, species: avale.vraie.species, label: avale.vraie.label, aPeine: false })), cetait(avale.vraie, avale.nom));
    await apprendre(supabase, p, avale.ligne, avale.vraie);
  }
  return faits;
}

/** Cette plante est sue : toutes les lignes du sac qui la cachaient se trient. */
function trierLesFausses(sac: SacEtSecrets, species: string, secrets: SecretsDuSac): SacEtSecrets {
  return sac.inv.items.reduce((s, i) => (vraiePlante(i, new Map([...secrets, ...s.secrets]))?.species === species ? revelerDansLeSac(s, i.id, secrets, nouvelId) : s), sac);
}

// ——— Manger ce qu'on porte ———

/** Mange des portions d'une ligne du sac, sosie compris ; rend ce que ça a coûté, ou `null` si le sac n'a pas pu s'écrire. */
export async function mangerDuSac(supabase: TypedClient, p: QuiAgit & { itemId: string; portions: number; aPeine?: boolean }): Promise<string[] | null> {
  const r = await changerLeSac(supabase, p, (sac, secrets) => {
    const ligne = sac.inv.items.find((i) => i.id === p.itemId);
    if (!ligne?.wild) return null;
    const v = vraiePlante(ligne, secrets);
    // Goûter pour savoir : on goûte ce dont on doute, jamais la bonne plante du tas.
    const prises = !v ? 0 : p.aPeine || !ligne.wild.known ? Math.min(p.portions, v.portions) : tirerLesFausses(p.portions, ligne.qty, v.portions, de);
    const apres = retirerDuSac(sac, ligne.id, p.portions, prises, secrets, nouvelId);
    return { sac: v && prises > 0 ? trierLesFausses(apres, v.species, secrets) : apres, rendu: { ligne, v: prises > 0 ? v : null } };
  });
  if (!r) return null;
  const nom = "label" in r.ligne ? r.ligne.label : "";
  const known = r.ligne.wild!.known;
  // Une plante qu'on sait toxique, avalée en connaissance de cause.
  const avalee = r.v ?? (known && r.ligne.wild!.species ? { species: r.ligne.wild!.species, label: nom, portions: 0 } : null);
  if (!avalee) return [];
  const faits = await subirLaPlante(supabase, { ...p, species: avalee.species, label: avalee.label, aPeine: p.aPeine ?? false });
  if (r.v) {
    faits.push(cetait(r.v, known ? nom : null));
    await apprendre(supabase, p, r.ligne, r.v);
  }
  return faits;
}

// ——— La matière d'un ouvrage ———

/**
 * Les herbes d'une potion, les toxiques d'un poison : ce que le sac en donne
 * vers `coutCp`, à leur prix d'achat. Rien n'est écrit : `payer` les prend. En
 * les préparant on voit les sosies du tas, qui n'entrent pas dans l'ouvrage.
 */
export async function plantesPourLOuvrage(supabase: TypedClient, p: QuiAgit & { inventaire: InventoryBlockData; outils: readonly string[]; coutCp: number }): Promise<{ valeurCp: number; payer: () => Promise<string[] | null> }> {
  const usage = usagePourLOuvrage(p.outils);
  const rien = { valeurCp: 0, payer: async () => [] };
  if (!usage || !p.inventaire.items.some((i) => i.wild?.known && i.wild.uses?.includes(usage))) return rien;
  const choisies = matiereDuSac(p.inventaire, usage, p.coutCp, await secretsDuSac(supabase, p.entityId));
  if (choisies.prises.length === 0) return rien;
  return {
    valeurCp: choisies.valeurCp,
    payer: async () => {
      const vues = await changerLeSac(supabase, p, (sac, secrets) => {
        // Le tas d'abord trié : une ligne triée change d'identifiant, on la retrouve par son espèce.
        const sosies = choisies.prises.flatMap(({ itemId }) => {
          const ligne = sac.inv.items.find((i) => i.id === itemId);
          const v = ligne ? vraiePlante(ligne, secrets) : null;
          return ligne && v ? [{ ligne, v }] : [];
        });
        let apres = sosies.reduce((s, { v }) => trierLesFausses(s, v.species, secrets), sac);
        for (const c of choisies.prises) {
          const ligne = apres.inv.items.find((i) => i.wild?.known && !estUnPiedDuSac(i) && i.wild.species === c.species);
          if (!ligne || ligne.qty < c.portions) return null;
          apres = retirerDuSac(apres, ligne.id, c.portions, 0, secrets, nouvelId);
        }
        return { sac: apres, rendu: sosies };
      });
      if (!vues) return null;
      const faits: string[] = [];
      for (const { ligne, v } of vues) {
        faits.push(cetait(v, "label" in ligne ? ligne.label : null, ["en_preparant"]));
        await apprendre(supabase, p, ligne, v);
      }
      return faits;
    },
  };
}

// ——— Les gestes du tour ———

/** Qui est là, et son métier (ou ce qu'on voit d'une silhouette). Deux lectures s'il y a des présents. */
export async function gensDIci(supabase: TypedClient, scene: SceneState, pj: string): Promise<{ nom: string; metier: string }[]> {
  const croquis = esquissesIci(scene).map((s) => ({ nom: s.name, metier: `${s.name} ${s.trait}` }));
  const ids = [...new Set(presentsIci(scene).map((x) => x.entityId))].filter((id) => id !== pj);
  if (ids.length === 0) return croquis;
  const [fiches, infobox] = await Promise.all([listEntitiesByIds(supabase, ids), listBlocksByTypeForEntities(supabase, ids, "infobox")]);
  const metier = (id: string) => infobox.filter((b) => b.entity_id === id).flatMap((b) => {
    const lu = zInfoboxBlockData.safeParse(b.data);
    return lu.success ? [metierDesEntrees(lu.data.entries) ?? ""] : [];
  }).join(" ");
  return [...croquis, ...fiches.map((f) => ({ nom: f.name, metier: `${f.name} ${metier(f.id)}` }))];
}

/**
 * « Je goûte les baies noires », « je mange les champignons », « j'étudie la
 * plante », « je montre mes herbes à l'herboriste ». Rend les faits, ou `null`
 * si la phrase ne parle pas d'une plante du sac.
 */
export async function gesteDePlanteSolo(supabase: TypedClient, p: QuiAgit & { ctx: CharacterActionContext; scene: SceneState; texte: string }): Promise<string[] | null> {
  const lu = gesteSurUnePlante(p.texte, p.ctx.inventoryData?.items ?? [], ligneNommeeDansLaPhrase);
  // V4-99 : un pied altéré se joue à part (`piedsAlteres.ts`).
  if (!lu || lu.geste === "employer" || p.scene.activeCombatId) return null;

  if (lu.geste === "montrer") {
    const qui = (await gensDIci(supabase, p.scene, p.entityId)).find((g) => connaitLesPlantes(g.metier))?.nom;
    if (!qui) return [dire({ sorte: "personne_ne_connait_les_plantes" })];
    const vues = await changerLeSac(supabase, p, (sac, secrets) => {
      const lignes = sac.inv.items.flatMap((i) => {
        const v = vraiePlante(i, secrets);
        return v ? [{ ligne: i, v }] : [];
      });
      return { sac: lignes.reduce((s, { v }) => trierLesFausses(s, v.species, secrets), sac), rendu: lignes };
    });
    if (!vues || vues.length === 0) return [dire({ sorte: "recolte_deja_nommee", acteur: ref("", qui), cible: lePersonnage(p.ctx) })];
    const faits: string[] = [];
    for (const { ligne, v } of vues) {
      faits.push(dire({ sorte: "plante_reconnue", acteur: ref("", qui), cible: lePersonnage(p.ctx), moyen: { cle: v.species, nom: v.label }, ...(ligne.wild!.known && "label" in ligne ? { texte: ligne.label } : {}) }));
      await apprendre(supabase, p, ligne, v);
    }
    return faits;
  }

  if (!lu.ligne) return lu.geste === "manger" ? null : [dire({ sorte: "pas_de_plante_inconnue", acteur: lePersonnage(p.ctx) })];
  const vue = "label" in lu.ligne ? lu.ligne.label : "la plante";

  if (lu.geste === "etudier") {
    if (lu.ligne.wild!.known) return null;
    // Une étude par plante et par jour : le même jour, les mêmes dés, donc la même réponse.
    const rng = new SeededRng(deriveSeed(p.scene.time.day, "etude-d-une-plante", p.campaignId, lu.ligne.id));
    const jet = testDeNature(p.ctx, () => rng.nextInt(20) + 1);
    const ligneId = lu.ligne.id;
    const v = await changerLeSac(supabase, p, (sac, secrets) => {
      const ligne = sac.inv.items.find((i) => i.id === ligneId);
      const vraie = ligne ? vraiePlante(ligne, secrets) : null;
      const rarete = PLANTS.find((x) => x.key === vraie?.species)?.wild?.rarity;
      if (!ligne || !vraie || !rarete || jet.total < ddPourReconnaitre(rarete, jet.materiel)) return null;
      return { sac: trierLesFausses(sac, vraie.species, secrets), rendu: { ligne, vraie } };
    });
    if (!v) return [dire({ sorte: "etude_de_plante_vaine", acteur: lePersonnage(p.ctx), moyen: { cle: "", nom: vue.toLowerCase() } })];
    await apprendre(supabase, p, v.ligne, v.vraie);
    return [dire({ sorte: "plante_identifiee", acteur: lePersonnage(p.ctx), moyen: { cle: v.vraie.species, nom: v.vraie.label } })];
  }

  const aPeine = lu.geste === "gouter";
  const faits = await mangerDuSac(supabase, { ...p, itemId: lu.ligne.id, portions: 1, aPeine });
  if (faits === null) return ["Le sac n'a pas pu être mis à jour : rien n'a été mangé."];
  return [dire({ sorte: aPeine ? "portion_goutee" : "portion_mangee", acteur: lePersonnage(p.ctx), moyen: { cle: "", nom: vue } }), ...faits];
}
