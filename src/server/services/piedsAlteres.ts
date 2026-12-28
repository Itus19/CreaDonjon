import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { SeededRng } from "@/src/core/dice/rng";
import { DD_DE_L_ALTERATION, alteration } from "@/src/core/nature/alterations";
import { denreeAlteree, ouvrirUnLot, portionAuSac } from "@/src/core/economie/denreesAlterees";
import { portionEnLivres } from "@/src/core/nature/recolte";
import { LOTS_FR, portionAltereeFr } from "@/src/i18n/denreesFr";
import { sertTelleQuelle, type CleDAlteration } from "@/src/core/nature/clesDAlteration";
import { matiereDesRestes } from "@/src/core/nature/betesAlterees";
import { normaliser } from "@/src/core/nature/lexique";
import { MATIERES_D_UNE_PORTION_CP, REGLES_DES_PLANTES, poisonDeLAlteration } from "@/src/core/nature/reglesDesPlantes";
import { alterationCachee, connaitLesPlantes, estUnPiedDuSac, gesteSurUnePlante, lotAOuvrir, retirerDuSac, revelerLAlteration, type SacEtSecrets, type SecretsDuSac } from "@/src/core/nature/sac";
import { connaitLaMagie } from "@/src/core/nature/terreMarquee";
import { consequenceVide } from "@/src/core/rules/afflictions";
import { runEffectList } from "@/src/core/rules/effectList";
import { trouverParLeNom } from "@/src/core/rules/fabrication";
import { ligneNommeeDansLaPhrase } from "@/src/core/rules/identification";
import type { SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { dateDuJour } from "@/src/server/services/comptoir";
import { apprendreUneAlteration } from "@/src/server/services/pagesDeLaNature";
import { changerLeSac, gensDIci, nouvelId, secretsDuSac, subirUnPoison, type QuiAgit } from "@/src/server/services/plantes";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-99 (specs/faune-et-flore.md §3.8) — ce qu'on fait d'un pied altéré par la
 * magie qu'on porte : le manger, l'appliquer ou le brûler, l'étudier, le
 * montrer, en faire la matière d'un ouvrage. Ses effets passent par les règles
 * de `reglesDesPlantes.ts` et l'exécuteur commun ; s'en servir, c'est aussi
 * apprendre ce qu'il était, et la page de l'espèce le garde.
 *
 * Coût (docs/QUOTAS.md) : rien si le sac n'a pas de pied altéré ou si la
 * phrase n'en parle pas. Un geste : le sac et ses secrets (deux lectures, une
 * écriture), et ce qu'on apprend sur la page de l'espèce (une lecture, une
 * écriture). S'en servir : les porteurs et leurs effets, comme une dose bue ;
 * un soin, la fiche.
 */
interface Pied {
  ligne: InventoryItem;
  altered: CleDAlteration;
  label: string;
  /** Il était étrange, et vient de dire ce qu'il était. */
  appris: boolean;
}

const labelDe = (i: InventoryItem) => ("label" in i ? i.label : "");

/** Ce que ce pied est, su ou caché ; `null` : un secret perdu. */
function lireLePied(ligne: InventoryItem, secrets: SecretsDuSac): Pied | null {
  if (ligne.wild?.altered) return { ligne, altered: ligne.wild.altered, label: labelDe(ligne), appris: false };
  const cache = alterationCachee(ligne, secrets);
  return cache ? { ligne, ...cache, appris: true } : null;
}

/** Toutes les lignes étranges de cette espèce se savent d'un coup : dans un monde, elles sont les mêmes. */
function revelerLEspece(sac: SacEtSecrets, species: string | undefined, secrets: SecretsDuSac): SacEtSecrets {
  return sac.inv.items.reduce((s, i) => (i.wild?.sign && i.wild.species === species ? revelerLAlteration(s, i.id, secrets, nouvelId) : s), sac);
}

type Ici = QuiAgit & { calendrier: CalendarConfig };

async function apprendre(supabase: TypedClient, p: Ici, pied: Pied): Promise<void> {
  if (!pied.ligne.wild?.species) return;
  const day = p.scene.time.day;
  await apprendreUneAlteration(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.userId, species: pied.ligne.wild.species, altered: pied.altered, label: pied.label, day, date: dateDuJour(day, p.calendrier) });
}

/** Les effets d'une portion : un poison, un soin, un effet qui dure, un niveau d'Épuisement. Dés du serveur (règle 8). */
async function faireEffet(supabase: TypedClient, p: Ici & { nom: string; pied: Pied; aPeine: boolean }): Promise<string[]> {
  const regle = REGLES_DES_PLANTES[p.pied.altered];
  const poison = poisonDeLAlteration(p.pied.altered, p.pied.label);
  if (poison) return subirUnPoison(supabase, { ...p, poison });
  const { charge } = regle;
  if (!charge) return [];
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const pj = porteurs.find((x) => x.cle === p.entityId);
  if (!pj) {
    console.error("Plante altérée sans porteur", p.entityId);
    return [];
  }
  const joue = runEffectList({
    effects: charge.effects, durableEffects: charge.durable_effects, actorId: pj.cle, targetIds: [pj.cle], ctx: { actors: { [pj.cle]: { conditions: [], features: [], numbers: {} } } },
    originId: `plante-alteree:${p.pied.altered}`, currentTurn: null, round: null, rng: serverRng, locale: "fr",
  });
  if (!joue.ok) {
    console.error("Règle d'une plante altérée refusée", p.pied.altered, joue.reason, joue.detail);
    return [];
  }
  const faits: string[] = [];
  const soins = joue.effects.filter((e) => e.action === "heal");
  const note = p.pied.label;
  if (soins.length > 0) {
    const fiche = await MOTEUR_DES_AFFLICTIONS.fiche(supabase, p.entityId, p.campaignId);
    if (fiche) {
      await MOTEUR_DES_AFFLICTIONS.appliquer(supabase, { campaignId: p.campaignId, callerId: p.userId, actor: { entityId: p.entityId, name: fiche.name, hpMax: fiche.hpMax, speed: fiche.speed }, scene: null, spend: null, effects: soins, note, fromEventId: null, combatId });
      faits.push(`${note} soigne ${p.nom} de ${soins.reduce((s, e) => s + e.amount, 0)} points de vie.`);
    }
  }
  const consequence = { ...consequenceVide(), poser: joue.applied.map((e) => ({ ...e, ruleKey: `plante-alteree:${p.pied.altered}` })), epuisement: regle.epuisement ? [{ porteur: pj.cle, niveaux: regle.epuisement }] : [] };
  if (consequence.poser.length > 0) consequence.faits.push(`L'effet de ${note} commence pour ${p.nom}.`);
  if (regle.epuisement) consequence.faits.push(`${p.nom} en sort à bout de forces : Épuisement +${regle.epuisement}.`);
  if (consequence.faits.length > 0) faits.push(...(await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.userId, combatId, porteurs: [pj], consequence, avant: [], note, moteur: MOTEUR_DES_AFFLICTIONS })));
  return faits;
}

const cetait = (pied: Pied) => `Cette plante étrange est « ${pied.label} » : ${alteration(pied.altered).sign}.`;

/**
 * « Je mange la givrelle », « je frotte l'ortie étrange sur mes bras »,
 * « j'étudie la plante étrange », « je montre mes herbes à la druidesse ».
 * `null` : la phrase ne parle pas d'un pied altéré du sac.
 */
export async function gesteSurUnPiedSolo(supabase: TypedClient, p: Ici & { ctx: CharacterActionContext; scene: SceneState; texte: string }): Promise<string[] | null> {
  if (p.scene.activeCombatId) return null;
  const ouvert = await ouvrirUnLotAltere(supabase, p);
  if (ouvert && (!ouvert.inv || !ouvert.consomme)) return ouvert.faits;
  const items = (ouvert?.inv ?? p.ctx.inventoryData)?.items ?? [];
  const faits = await gesteSurUnPied(supabase, { ...p, items });
  return ouvert ? [...ouvert.faits, ...(faits ?? [])] : faits;
}

/** V4-103 — un lot de denrée altérée s'ouvre en portions (une lecture et une écriture du sac). `null` : la phrase n'en ouvre pas ; `inv` à `null` : le sac n'a pas pu s'écrire. */
async function ouvrirUnLotAltere(supabase: TypedClient, p: Ici & { ctx: CharacterActionContext; texte: string }): Promise<{ inv: InventoryBlockData | null; consomme: boolean; faits: string[] } | null> {
  const lu = lotAOuvrir(p.texte, p.ctx.inventoryData?.items ?? []);
  if (!lu) return null;
  const denree = denreeAlteree(lu.ligne.trade_good!)!;
  const label = portionAltereeFr(denree.cle);
  const inv = await changerLeSac(supabase, p, (sac) => {
    const apres = ouvrirUnLot(sac.inv, lu.ligne.id, { label, id: nouvelId(), poidsLb: portionEnLivres(portionAuSac(denree).family) });
    return apres ? { sac: { ...sac, inv: apres }, rendu: apres } : null;
  });
  const faits = inv ? [`${p.ctx.entityName} ouvre « ${labelDe(lu.ligne)} » : ${denree.portions} portions de ${label.toLowerCase()}.`] : ["Le sac n'a pas pu être mis à jour : rien n'a été ouvert."];
  return { inv, consomme: lu.consomme, faits };
}

async function gesteSurUnPied(supabase: TypedClient, p: Ici & { ctx: CharacterActionContext; scene: SceneState; texte: string; items: readonly InventoryItem[] }): Promise<string[] | null> {
  const { items } = p;
  if (!items.some(estUnPiedDuSac)) return null;
  const lu = gesteSurUnePlante(p.texte, items, ligneNommeeDansLaPhrase);
  if (!lu) return null;
  const nom = p.ctx.entityName;

  if (lu.geste === "montrer") {
    if (!items.some((i) => i.wild?.sign)) return null;
    const qui = (await gensDIci(supabase, p.scene, p.entityId)).find((g) => connaitLesPlantes(g.metier) || connaitLaMagie(g.metier))?.nom;
    if (!qui) return null;
    const vus = await changerLeSac(supabase, p, (sac, secrets) => {
      const parEspece = new Map(sac.inv.items.flatMap((i) => (i.wild?.sign ? [lireLePied(i, secrets)] : [])).flatMap((x) => (x ? [[x.ligne.wild!.species, x] as const] : [])));
      return parEspece.size > 0 ? { sac: [...parEspece.keys()].reduce((s, e) => revelerLEspece(s, e, secrets), sac), rendu: [...parEspece.values()] } : null;
    });
    if (!vus) return null;
    for (const pied of vus) await apprendre(supabase, p, pied);
    return vus.map((pied) => `${qui} s'arrête devant « ${labelDe(pied.ligne)} » : la magie l'a changée, c'est « ${pied.label} ».`);
  }

  const visee = lu.ligne;
  if (!visee || !estUnPiedDuSac(visee)) return null;

  if (lu.geste === "etudier") {
    if (!visee.wild!.sign) return null;
    // Une étude par plante et par jour : le même jour, les mêmes dés, donc la même réponse.
    const total = new SeededRng(deriveSeed(p.scene.time.day, "etude-d-un-pied-altere", p.campaignId, visee.id)).nextInt(20) + 1 + p.ctx.sheet.skills.arcana.mod;
    const pied =
      total < DD_DE_L_ALTERATION
        ? null
        : await changerLeSac(supabase, p, (sac, secrets) => {
            const ligne = sac.inv.items.find((i) => i.id === visee.id);
            const x = ligne ? lireLePied(ligne, secrets) : null;
            return x ? { sac: revelerLEspece(sac, x.ligne.wild!.species, secrets), rendu: x } : null;
          });
    if (!pied) return [`${nom} étudie « ${labelDe(visee)} » sans comprendre ce que la magie y a fait.`];
    await apprendre(supabase, p, pied);
    return [`${nom} étudie la plante (Arcanes ${total}). ${cetait(pied)}`];
  }

  // Ce qu'on sait sans effet direct ne se gaspille pas : il se prépare ou se vend.
  const connue = visee.wild!.altered;
  if (connue && !sertTelleQuelle(connue) && lu.geste === "employer") return [`« ${labelDe(visee)} » ne fait rien telle quelle : elle se prépare à l'atelier, ou se vend.`];
  const pied = await changerLeSac(supabase, p, (sac, secrets) => {
    const ligne = sac.inv.items.find((i) => i.id === visee.id);
    const x = ligne ? lireLePied(ligne, secrets) : null;
    if (!x) return null;
    // Les autres pieds de la même espèce se savent en même temps.
    return { sac: revelerLEspece(retirerDuSac(sac, x.ligne.id, 1, 0, secrets, nouvelId), x.ligne.wild!.species, secrets), rendu: x };
  });
  if (!pied) return ["Le sac n'a pas pu être mis à jour : rien n'a été pris."];
  const geste = lu.geste === "gouter" ? "goûte" : lu.geste === "manger" ? "mange" : "emploie";
  const faits = [`${nom} ${geste} une portion : ${labelDe(visee)}.`, ...(await faireEffet(supabase, { ...p, nom, pied, aPeine: lu.geste === "gouter" }))];
  if (pied.appris) {
    faits.push(cetait(pied));
    await apprendre(supabase, p, pied);
  }
  return faits;
}

/** La phrase fait-elle manger un pied qui nourrit pour la journée ? Une lecture des secrets s'il est encore étrange. */
export async function unPiedNourrit(supabase: TypedClient, p: { entityId: string; items: readonly InventoryItem[]; texte: string }): Promise<boolean> {
  const lot = lotAOuvrir(p.texte, p.items);
  if (lot) return lot.consomme && REGLES_DES_PLANTES[denreeAlteree(lot.ligne.trade_good!)!.propriete].nourrit === true;
  if (!p.items.some(estUnPiedDuSac)) return false;
  const lu = gesteSurUnePlante(p.texte, p.items, ligneNommeeDansLaPhrase);
  if (!lu?.ligne || (lu.geste !== "manger" && lu.geste !== "gouter") || !estUnPiedDuSac(lu.ligne)) return false;
  const pied = lireLePied(lu.ligne, lu.ligne.wild!.altered ? new Map() : await secretsDuSac(supabase, p.entityId));
  return pied !== null && REGLES_DES_PLANTES[pied.altered].nourrit === true;
}

// ——— La matière d'un ouvrage ———

/** Le pied que la phrase nomme pour ce qu'il est : « avec la givrelle », « avec le chanvre altéré ». Le nom de l'espèce seul désigne l'ordinaire. */
function piedNomme(texte: string, items: readonly InventoryItem[]): InventoryItem | null {
  const phrase = normaliser(texte);
  const pieds = items.filter((i) => {
    const nom = i.wild?.altered && i.qty > 0 ? alteration(i.wild.altered).name : undefined;
    return nom === undefined ? false : nom === null ? /\balter/.test(phrase) : phrase.includes(normaliser(nom));
  });
  const id = ligneNommeeDansLaPhrase(texte, pieds.map((i) => ({ id: i.id, nom: labelDe(i) })));
  return pieds.find((i) => i.id === id) ?? null;
}

/** V4-103 — un lot de matière altérée (« en fer d'épine ») : le lot entier fait un ouvrage, comme une portion de pied. */
function lotNomme(texte: string, items: readonly InventoryItem[]): InventoryItem | null {
  const phrase = normaliser(texte);
  return items.find((i) => {
    const d = i.qty > 0 && i.trade_good ? denreeAlteree(i.trade_good) : null;
    return d !== null && d.portions === null && phrase.includes(normaliser(LOTS_FR[d.cle]!.termes[0]!));
  }) ?? null;
}

/**
 * Une portion d'un pied altéré tient lieu des matières de l'ouvrage, si la
 * phrase la nomme et que l'outil s'y prête. `null` : non, le sac et la bourse
 * paient comme d'habitude.
 */
export function piedPourLOuvrage(supabase: TypedClient, p: QuiAgit & { texte: string; inventaire: InventoryBlockData; outils: readonly string[]; coutCp: number }): { valeurCp: number; doses: number; payer: () => Promise<string[] | null> } | null {
  const ligne = piedNomme(p.texte, p.inventaire.items) ?? lotNomme(p.texte, p.inventaire.items);
  const propriete = ligne?.wild?.altered ?? (ligne?.trade_good ? denreeAlteree(ligne.trade_good)?.propriete : undefined);
  const regle = propriete ? REGLES_DES_PLANTES[propriete].ouvrage : undefined;
  if (!ligne || !regle || p.coutCp <= 0 || !p.outils.some((o) => regle.outils.includes(o))) return null;
  return {
    valeurCp: Math.min(p.coutCp, MATIERES_D_UNE_PORTION_CP),
    doses: regle.doses,
    payer: () =>
      changerLeSac(supabase, p, (sac, secrets) =>
        sac.inv.items.some((i) => i.id === ligne.id) ? { sac: retirerDuSac(sac, ligne.id, 1, 0, secrets, nouvelId), rendu: [ligne.wild ? `Une portion de « ${labelDe(ligne)} » entre dans l'ouvrage.` : `« ${labelDe(ligne)} » entre dans l'ouvrage.`] } : null
      ),
  };
}

/** V4-100 — le reste d'une bête altérée que la phrase nomme : une matière d'ouvrage, jamais prise d'office. */
export function resteDeBetePourLOuvrage(supabase: TypedClient, p: QuiAgit & { texte: string; inventaire: InventoryBlockData; outils: readonly string[]; magique: boolean; coutCp: number }): { valeurCp: number; payer: () => Promise<string[] | null> } | null {
  const ligne = trouverParLeNom(p.texte, p.inventaire.items.flatMap((i) => (i.remains && i.qty > 0 ? [{ i, noms: [labelDe(i)] }] : [])))?.i;
  const valeurCp = ligne?.remains ? matiereDesRestes(ligne.remains, p) : null;
  if (!ligne || valeurCp === null) return null;
  return {
    valeurCp,
    payer: () =>
      changerLeSac(supabase, p, (sac, secrets) =>
        sac.inv.items.some((i) => i.id === ligne.id) ? { sac: retirerDuSac(sac, ligne.id, 1, 0, secrets, nouvelId), rendu: [`« ${labelDe(ligne)} » entre dans l'ouvrage.`] } : null
      ),
  };
}
