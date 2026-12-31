import "server-only";
import { droitsDuPersonnage } from "@/src/server/services/droitsDeGuilde";
import { valeurDe as valeurAssemblee } from "@/src/core/butin/objetAssemble";
import { ligneDeliee } from "@/src/core/rules/harmonisation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { itemCostPrice, priceCp } from "@/src/core/rules/priceList";
import { BETES_DE_SOMME } from "@/src/core/economie/negoce";
import { bienASaisir } from "@/src/core/fonctions/posseder";
import { villeDesFonctions } from "@/src/core/fonctions/ville";
import { gageDuJour, villeDesServices } from "@/src/core/economie/services";
import { aInteret, betesASaisir, creancierNomme, emprunter, enCachette, nouveauCredit, offresDePret, paroleDeCredit, passerLesEcheances, preter, rembourser, saisieDuJour, sommeDite, termeDit, type Debiteur, type Demande } from "@/src/core/rules/credit";
import type { Credit } from "@/src/core/rules/creditEtat";
import { SEUIL_D_AMITIE } from "@/src/core/rules/releve";
import type { SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { conditionDe, graineDeLaCondition } from "@/src/core/worldgen/condition";
import { dettesDeCorpsAdmises, statutDeLUsure } from "@/src/core/worldgen/credit";
import { travailDeLaPage } from "@/src/core/worldgen/travailEnVille";
import { valeurDe } from "@/src/core/worldgen/valeurs";
import { phraseDeSaisie } from "@/src/i18n/biensFr";
import { CREDIT_FR, lignesDuCredit, phraseDeLaSuiteDuCredit, phraseDesOffres, type LigneDeCredit } from "@/src/i18n/creditFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { ecrireHautsFaits } from "@/src/server/services/hautsFaits";
import { presentNomme } from "@/src/server/services/biens";
import { poserLesTenues } from "@/src/server/services/registreDesBiens";
import { modifierLeSac, rangerUneLigne } from "@/src/server/services/inventoryActions";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Sac = Pick<CharacterActionContext, "inventoryData" | "costByKey" | "ruleNameByKey">;
type Suite = { scene: SceneState; faits: string[] };

/**
 * V4-335 (`specs/societes.md` §5.8) — le crédit en jeu, côté serveur. Les
 * règles vivent dans `worldgen/credit.ts` et `rules/credit.ts`, l'état dans la
 * scène (`credits`) : « Annuler ce tour » le remet. On ne prête et n'emprunte
 * que là où l'on sait comment la ville travaille ; les prêts déjà faits, eux,
 * courent partout.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const poser = (scene: SceneState, pc: string, c: Credit): SceneState => ({ ...scene, credits: { ...(scene.credits ?? {}), [pc]: c } });
const PAROLE_HAUTE = 0.25;
/** Ce que coûte à une amitié d'avoir payé pour quelqu'un (sur 100). */
const RANCUNE_DE_LA_CAUTION = -20;

/** Il sert un créancier : ses journées ne sont plus à lui. */
export const enServitude = (scene: SceneState, pc: string): boolean => scene.credits?.[pc]?.servitude !== undefined;

const pageDIci = (scene: SceneState): { cityId: string; ville: SettlementBlockData } | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement } : null;
};
const villeDuCredit = (scene: SceneState) => {
  const ici = pageDIci(scene);
  return ici && travailDeLaPage(ici.ville) ? ici : null;
};

/** La condition de qui doit au personnage, lue comme partout : son métier et sa ville. */
async function lesDebiteurs(supabase: TypedClient, ville: SettlementBlockData, ids: string[]): Promise<Map<string, Debiteur>> {
  if (ids.length === 0) return new Map();
  const fiches = await listBlocksByTypeForEntities(supabase, ids, "personality");
  return new Map(
    ids.map((id) => {
      const routine = (fiches.find((f) => f.entity_id === id)?.data as { routine?: unknown } | undefined)?.routine;
      const { aisance, travail } = conditionDe({ seed: graineDeLaCondition(ville, id), archetype: typeof routine === "string" ? routine : null }, ville);
      return [id, { aisance, travail }];
    }),
  );
}

/** Ce qu'une ligne du sac vaut neuve ; `null` : sans prix connu. */
function prixNeuf(sac: Sac, ligne: InventoryItem): { key: string; cp: number } | null {
  const ref = (ligne as { ref?: { kind: string; key?: string } }).ref;
  const cout = ref?.kind === "rule" && ref.key ? sac.costByKey[ref.key] : null;
  const prix = cout ? itemCostPrice({ value: cout.quantity, unit: cout.unit }) : null;
  return prix ? { key: ref!.key!, cp: valeurAssemblee(ligne, priceCp(prix)) } : null;
}
const sesBetes = (sac: Sac) =>
  (sac.inventoryData?.items ?? []).flatMap((i) => {
    const prix = prixNeuf(sac, i);
    return prix && BETES_DE_SOMME[prix.key] !== undefined ? [{ id: i.id, nom: itemLabel(i, sac.ruleNameByKey), qty: i.qty, prixCp: prix.cp }] : [];
  });

/**
 * Chaque minuit passé : les échéances. Coût (docs/QUOTAS.md) : rien les tours
 * sans minuit, ni pour qui n'a pas de prêt ; sinon la bourse, et le jour d'un
 * terme, une révision du sac ou un souvenir.
 */
export async function vivreSesPrets(supabase: TypedClient, p: QuiJoue & { scene: SceneState; fiche: Sac }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const jour = scene.time.day;
  const avant = scene.credits?.[pc];
  if (!avant || avant.jour >= jour || scene.activeCombatId || (avant.prets.length === 0 && !avant.servitude)) return { scene, faits: [] };
  const ici = pageDIci(scene);
  const doivent = ici ? avant.prets.flatMap((x) => (!x.du && x.avec?.id && x.cityId === ici.cityId && jour >= x.terme ? [x.avec.id] : [])) : [];
  const echu = avant.prets.some((x) => x.du && jour >= x.terme);
  const bourse = echu ? await lireLaBourse(supabase, p) : 0;
  // §5.9 : la bourse ne suffit pas, on prend les bêtes ; ce qu'on en tire au-delà de la dette lui reste.
  const saisies = echu && ici ? betesASaisir(sesBetes(p.fiche), saisieDuJour(avant, { jour, cityId: ici.cityId }) - bourse) : [];
  const betesCp = saisies.reduce((s, b) => s + b.cp, 0);
  // V4-294 : les bêtes ne suffisent pas non plus, on prend un bien d'ici.
  const bien = echu && ici ? bienASaisir(scene.fonctions?.[pc] ?? [], villeDesFonctions(ici.ville), ici.cityId, saisieDuJour(avant, { jour, cityId: ici.cityId }) - bourse - betesCp) : null;
  const tireCp = betesCp + (bien?.cp ?? 0);
  const r = passerLesEcheances(avant, {
    jour,
    cityId: ici?.cityId ?? null,
    bourseCp: bourse + tireCp,
    servitude: ici !== null && dettesDeCorpsAdmises(ici.ville),
    paroleHaute: (valeurDe(ici?.ville.history_present, "oath") ?? 0) >= PAROLE_HAUTE,
    gageDuJourCp: gageDuJour(ici ? villeDesServices(ici.ville) : null, false),
    debiteurs: ici ? await lesDebiteurs(supabase, ici.ville, doivent) : new Map(),
  });
  // La bourse n'a pas pu bouger : rien n'est compté, le prochain minuit rattrapera.
  if (!(await bouger(supabase, p, r.mouvementCp + tireCp))) return { scene, faits: [] };
  if (saisies.length > 0) {
    const pris = (id: string) => saisies.filter((b) => b.id === id).length;
    const ecrit = await modifierLeSac(supabase, { entityId: pc, actorUserId: p.callerId, changer: (inv) => ({ ...inv, items: inv.items.flatMap((i) => (i.qty > pris(i.id) ? [{ ...i, qty: i.qty - pris(i.id) }] : pris(i.id) > 0 ? [] : [i])) }) });
    if (!ecrit || "error" in ecrit) {
      console.error("Bêtes non saisies", pc, ecrit);
      await bouger(supabase, p, -(r.mouvementCp + tireCp));
      return { scene, faits: [] };
    }
  }
  for (const s of r.suites) {
    if (s.quoi !== "defaut") continue;
    if (s.etape.quoi === "surety_pays" && s.pret.caution) {
      const ecrit = await addAttitudeEvent(supabase, { sourceEntityId: s.pret.caution.id, targetEntityId: pc, summary: "A dû payer une dette à la place du personnage.", deltas: { friendship_hostility: RANCUNE_DE_LA_CAUTION }, occurredAtIngame: null, origin: "system", sessionEventId: p.sessionEventId });
      if (!ecrit.ok) console.error("Rancune de la caution non écrite", ecrit.reason);
    }
    if (s.etape.quoi === "flight" && ici?.cityId === s.pret.cityId && p.sessionEventId)
      await ecrireHautsFaits(supabase, { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: pc, pcName: p.pcName, placeId: scene.locationId, hour: jour * 24 + scene.time.hour, presentIds: [], anonymousWitnesses: 1 }, [
        { kind: "escroquerie", gravity: "mineur", victimId: null, victimeTemoin: false, phrase: "n'a pas rendu l'argent qu'on lui avait prêté" },
      ]);
  }
  const sansLeBien = bien ? poserLesTenues(scene, pc, (scene.fonctions?.[pc] ?? []).filter((t) => t !== bien.tenue), [bien.tenue]) : scene;
  return { scene: poser(sansLeBien, pc, r.credit), faits: [...(saisies.length > 0 ? [note(CREDIT_FR.betes(saisies))] : []), ...(bien ? [note(phraseDeSaisie(bien.tenue.fonction, bien.cp))] : []), ...r.suites.map((s) => note(phraseDeLaSuiteDuCredit(s)))] };
}

const simple = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** L'objet du sac que la phrase met en gage : le nom le plus long qu'elle contient, et ce qu'il vaut neuf. */
function gageNomme(sac: Sac, texte: string): Demande["gage"] | "sans_valeur" {
  if (!/\bgage\b/.test(simple(texte))) return null;
  const t = simple(texte);
  const vus = (sac.inventoryData?.items ?? [])
    .map((ligne) => ({ ligne, nom: itemLabel(ligne, sac.ruleNameByKey) }))
    .filter((x) => x.nom && x.ligne.qty >= 1 && t.includes(simple(x.nom)))
    .sort((a, b) => b.nom.length - a.nom.length);
  const objet = vus.find((x) => !x.ligne.conjured && !x.ligne.conjured_by && !x.ligne.crafted);
  if (!objet) return "sans_valeur";
  const prix = prixNeuf(sac, objet.ligne);
  return prix ? { ligne: objet.ligne, nom: objet.nom, valeurCp: prix.cp } : "sans_valeur";
}


async function repondraitDeLui(supabase: TypedClient, p: QuiJoue & { scene: SceneState }, id: string): Promise<boolean> {
  const [a] = await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [id], targetEntityId: p.pcEntityId });
  const brut = (a?.axes as Record<string, unknown> | undefined)?.friendship_hostility;
  return (amitieDansLaScene(p.scene, id, typeof brut === "number" ? brut : null) ?? 0) >= SEUIL_D_AMITIE;
}

/**
 * Ce que le personnage dit d'un prêt : il en cherche un, emprunte, prête ou
 * rend. Coût : rien si la phrase n'en dit rien ; sinon la bourse, une lecture
 * des présents quand quelqu'un est nommé, et une révision du sac.
 */
export async function repondreAuCredit(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string; fiche: Sac }): Promise<Suite> {
  const { scene, pcEntityId: pc, texte } = p;
  const rien = { scene, faits: [] };
  const parole = scene.activeCombatId || scene.voyage ? null : paroleDeCredit(texte);
  if (!parole) return rien;
  const jour = scene.time.day;
  const c = scene.credits?.[pc] ?? nouveauCredit(jour);
  const seulement = (t: string): Suite => ({ scene, faits: [note(t)] });

  if (parole === "rembourser") {
    const cityId = villeDeLaScene(scene);
    const dus = c.prets.filter((x) => x.du && x.cityId === cityId);
    if (dus.length === 0) return c.prets.length > 0 ? seulement(CREDIT_FR.rienARendre) : rien;
    const nomme = dus.find((x) => x.avec && texte.includes(x.avec.nom)) ?? dus.find((x) => x.gage && simple(texte).includes(simple(x.gage.nom)));
    const pret = nomme ?? [...dus].sort((a, b) => a.terme - b.terme)[0]!;
    const r = rembourser(c, pret, Math.min(sommeDite(texte) ?? Infinity, await lireLaBourse(supabase, p)));
    if (!r) return seulement(CREDIT_FR.bourseVide);
    if (!(await bouger(supabase, p, -r.payeCp))) return rien;
    if (r.fini && pret.gage) {
      const rendu = await rangerUneLigne(supabase, { entityId: pc, ligne: pret.gage.ligne, actorUserId: p.callerId, provenance: { locationId: scene.locationId, jour } });
      if ("error" in rendu) {
        // Le gage n'a pas pu revenir : l'argent non plus ne part pas.
        console.error("Gage non rendu", pc, rendu.error);
        await bouger(supabase, p, r.payeCp);
        return rien;
      }
    }
    return { scene: poser(scene, pc, r.credit), faits: [note(CREDIT_FR.rembourse(pret, r.payeCp, r.fini))] };
  }

  const ici = villeDuCredit(scene);
  if (!ici) return rien;
  const { cityId, ville } = ici;
  if (parole === "preter") return preterAQuelquUn(supabase, p, { cityId, ville, c });

  const cache = enCachette(texte);
  const marque = c.marques.includes(cityId);
  const metier = scene.metiers?.[pc];
  const { usure, offres } = offresDePret(ville, {
    parente: scene.maisons?.[pc]?.toits.some((t) => t.cityId === cityId) ?? false,
    deGuilde: metier?.recu.some((r) => r.cityId === cityId && travailDeLaPage(ville)!.regimes.some((x) => x.secteur === r.secteur && x.regime.owner === "guild")) ?? false,
    coffre: (await droitsDuPersonnage(supabase, { campaignId: p.campaignId, worldId: p.worldId, pcEntityId: pc, cityId, ville })).includes("chest_credit"),
    marque,
  });
  if (parole === "demande") return seulement(phraseDesOffres(usure, offres, { cache, marque }));

  const gage = gageNomme(p.fiche, texte);
  if (gage === "sans_valeur") return seulement(CREDIT_FR.refus("surete"));
  const caution = /\b(?:caution|se porte garante?|repond(?:ra)? (?:de|pour) moi|garante?)\b/.test(simple(texte)) ? await presentNomme(supabase, p) : null;
  if (caution && !(await repondraitDeLui(supabase, p, caution.id))) return seulement(CREDIT_FR.cautionRefuse(caution.nom));
  const r = emprunter(c, offres, { montantCp: sommeDite(texte), terme: termeDit(texte), gage: gage && { ...gage, ligne: ligneDeliee({ ...gage.ligne, qty: 1, equipped: false }) }, caution, cache, chez: creancierNomme(texte) }, { cityId, jour });
  // Un refus dit aussi qui prête, et à quel prix : la phrase suivante peut choisir.
  if (typeof r === "string") return seulement(`${CREDIT_FR.refus(r)} ${phraseDesOffres(usure, offres, { cache, marque })}`);
  if (gage) {
    const retire = await modifierLeSac(supabase, { entityId: pc, actorUserId: p.callerId, changer: (inv) => ({ ...inv, items: inv.items.flatMap((i) => (i.id !== gage.ligne.id ? [i] : i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [])) }) });
    if (!retire || "error" in retire) return rien;
  }
  if (!(await bouger(supabase, p, r.pret.principalCp))) {
    if (gage) await rangerUneLigne(supabase, { entityId: pc, ligne: r.pret.gage!.ligne, actorUserId: p.callerId, provenance: { locationId: scene.locationId, jour } });
    return rien;
  }
  return { scene: poser(scene, pc, r.credit), faits: [note(CREDIT_FR.emprunte(r.pret, jour))] };
}

async function preterAQuelquUn(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }, ici: { cityId: string; ville: SettlementBlockData; c: Credit }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const seulement = (t: string): Suite => ({ scene, faits: [note(t)] });
  const montantCp = sommeDite(p.texte);
  const avec = montantCp === null ? null : await presentNomme(supabase, p);
  // Prêter une corde ou un livre n'est pas l'affaire du moteur : sans somme dite, il se tait.
  if (montantCp === null) return { scene, faits: [] };
  if (!avec) return seulement(CREDIT_FR.combien);
  const d = (await lesDebiteurs(supabase, ici.ville, [avec.id])).get(avec.id)!;
  if (d.aisance === "comfortable" || d.aisance === "wealthy") return seulement(CREDIT_FR.pasBesoin(avec.nom));
  if ((await lireLaBourse(supabase, p)) < montantCp) return seulement(CREDIT_FR.pasDeQuoiPreter);
  const r = preter(ici.c, { avec, montantCp, terme: termeDit(p.texte), interet: aInteret(p.texte), usure: statutDeLUsure(ici.ville), cityId: ici.cityId, jour: scene.time.day });
  if (r === "plein") return seulement(CREDIT_FR.refus("plein"));
  if (r === "defendu") return seulement(CREDIT_FR.defendu);
  if (r === "deja") return seulement(CREDIT_FR.deja(avec.nom));
  if (!(await bouger(supabase, p, -montantCp))) return { scene, faits: [] };
  return { scene: poser(scene, pc, r.credit), faits: [note(CREDIT_FR.prete(r.pret, scene.time.day))] };
}

/**
 * La carte « Ce que tu dois » : ses prêts, ses ardoises, ce qu'on lui doit.
 * Coût : la scène et les noms des lieux. Lu à l'ouverture du volet, jamais en
 * sondage (docs/QUOTAS.md).
 */
export async function lireCeQueTuDois(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeCredit[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const ici = villeDuCredit(scene);
  const lignes = (villeDe: (id: string) => string) => lignesDuCredit(scene.credits?.[qui.entityId] ?? null, { jour: scene.time.day, ardoises: scene.tabs ?? [], ici: ici && { cityId: ici.cityId, usure: statutDeLUsure(ici.ville) }, villeDe });
  const ids: string[] = [];
  if (lignes((id) => (ids.push(id), id)).length === 0) return [];
  const noms = new Map((await listEntitiesByIds(supabase, [...new Set(ids)])).map((e) => [e.id, e.name]));
  return lignes((id) => noms.get(id) ?? "Quelque part");
}
