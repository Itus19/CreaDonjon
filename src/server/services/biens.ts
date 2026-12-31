import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { npcNomme } from "@/src/core/ai/npcAddressed";
import { landlordDeLaPage, loyerDe } from "@/src/core/economie/logement";
import type { CompteDeSaison, Talent } from "@/src/core/fonctions/comptes";
import { cranDe, type Fonction, type FonctionTenue } from "@/src/core/fonctions/fonction";
import {
  bienDontIlParle, biensEnVente, gestesDuBien, louer, marcher, MURS, paroleDeBien, peutLouer, pourLouer, prixDeRevente, reglerLeBien, reprendre, vivreUnBien,
  type BienEnVente, type GesteDeBien, type Locataire,
} from "@/src/core/fonctions/posseder";
import { prendre, rangDeSaison, rendre } from "@/src/core/fonctions/registre";
import { ceQuiManque, exigencesDe, villeDesFonctions, type Exigence, type VilleDesFonctions } from "@/src/core/fonctions/ville";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { conditionDe, graineDeLaCondition } from "@/src/core/worldgen/condition";
import { financesDeLaPage, villeDevantLaLoiDeLaPage } from "@/src/core/worldgen/financesEnVille";
import { givenName } from "@/src/core/worldgen/history/noms";
import { droitsDe } from "@/src/core/worldgen/regimeAxes";
import { SeededRng } from "@/src/core/dice/rng";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { BIENS_FR, LES_OCCUPANTS, LOCATAIRE_SANS_NOM, nomDuBien, phraseDeLaPerte, phraseDeLImpaye, phraseDOccupation, phraseDuGeste, phraseDuRendu, refusDeLaLoi, texteAVendre, texteDuBien, type LigneDeBien } from "@/src/i18n/biensFr";
import { phraseDesSaisons } from "@/src/i18n/fonctionsFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { appartenanceDuPersonnage } from "@/src/server/services/devoirs";
import { ecrireHautsFaits } from "@/src/server/services/hautsFaits";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { poserLesTenues, tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Suite = { scene: SceneState; faits: string[] };

/**
 * V4-294 (`specs/societes.md` §12.3) — posséder, côté serveur : ce que le
 * personnage dit de ses biens, et sa carte. Les
 * règles sont dans `core/fonctions/posseder.ts`. Tout vit dans la scène :
 * « Annuler ce tour » le défait, et la bourse avec.
 *
 * Coût (docs/QUOTAS.md) : une phrase qui ne parle d'aucun bien ne lit rien.
 * Sinon le calendrier et la bourse, l'appartenance là où la loi décide, et une
 * révision du sac quand de l'argent bouge.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });

const pageDIci = (scene: SceneState): { cityId: string; ville: SettlementBlockData; v: VilleDesFonctions } | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement, v: villeDesFonctions(scene.life.settlement) } : null;
};

/** La personne présente que la phrase nomme ; `null` : personne. */
export async function presentNomme(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }): Promise<{ id: string; nom: string } | null> {
  const ids = presentsIci(p.scene).map((x) => x.entityId).filter((id) => id !== p.pcEntityId);
  if (ids.length === 0) return null;
  const gens = await listEntitiesByIds(supabase, ids);
  const id = npcNomme(p.texte, gens);
  const cible = gens.find((g) => g.id === id);
  return cible ? { id: cible.id, nom: cible.name } : null;
}

/** Le prénom de quelqu'un d'ici, dans la langue de la ville (V4-37) ; la même graine donne la même personne. */
export const nomDIci = (ville: SettlementBlockData, graine: number): string => givenName(new SeededRng(deriveSeed(graine, "nom")), ville.history_present?.tongue);

/** Ce que la loi du lieu oppose à cet achat ; `null` : rien, ou un monde où elle ne décide pas. */
export const loiDeLAchat = (supabase: TypedClient, scene: SceneState, p: { pc: string; cityId: string; ville: SettlementBlockData }, objet: BienEnVente): Promise<Exigence | null> => loiDuLieu(supabase, scene, p, { genre: "owner", objet });

/** Ce que la loi du lieu exige de lui, et qui lui manque, pour tenir cela (§12.4). */
export async function loiDuLieu(supabase: TypedClient, scene: SceneState, p: { pc: string; cityId: string; ville: SettlementBlockData }, quoi: Pick<Fonction, "genre" | "objet">): Promise<Exigence | null> {
  if (!financesDeLaPage(p.ville)) return null;
  const { appartenance } = await appartenanceDuPersonnage(supabase, scene, p);
  const droits = droitsDe(villeDevantLaLoiDeLaPage(p.ville), { appartenance });
  return ceQuiManque(exigencesDe(quoi, villeDesFonctions(p.ville)), { appartenance, droits, metiers: new Set((scene.metiers?.[p.pc]?.recu ?? []).flatMap((m) => (m.cityId === p.cityId ? [m.secteur] : []))), parLaVoie: false })[0] ?? null;
}

// ——— Les saisons ——————————————————————————————————————————————————————————————————

/** Les saisons passées d'un bien, et ce qu'il y a à en dire. */
export function saisonsDUnBien(t: FonctionTenue, p: { saison: number; bourseCp: number; ville: SettlementBlockData; v: VilleDesFonctions; desNotres: boolean; gere?: Talent }): { tenue: FonctionTenue | null; bourseCp: number; faits: string[]; comptes: CompteDeSaison[] } {
  const loue = MURS.has(t.fonction.objet) && cranDe(t.fonction, "use") === "let";
  // Un bien donné déjà loué, par le MJ : quelqu'un y est, sans nom.
  const avec: FonctionTenue = loue && !t.locataire ? { ...t, locataire: { nom: LOCATAIRE_SANS_NOM, seed: deriveSeed(p.ville.seed, "locataire", t.fonction.id), duCp: 0 } } : t;
  const r = vivreUnBien(avec, { saison: p.saison, bourseCp: p.bourseCp, ville: p.v, page: p.ville, graine: p.ville.seed, talent: p.gere ?? "fair", ...(p.gere ? { gere: true } : {}), desNotres: p.desNotres });
  if (r.comptes.length === 0) return { tenue: t, bourseCp: 0, faits: [], comptes: [] };
  const qui = avec.locataire;
  return {
    tenue: r.tenue,
    bourseCp: r.bourseCp,
    comptes: r.comptes,
    faits: [
      phraseDesSaisons(r.tenue ?? { ...avec, duCp: 0 }, r.comptes, r.bourseCp),
      ...(qui && r.impaye ? [phraseDeLImpaye(qui, r.impaye.cp, r.impaye.cause)] : []),
      ...(qui && r.renduCp > 0 ? [phraseDuRendu(qui, r.renduCp)] : []),
      ...(r.tenue?.occupee && !t.occupee ? [phraseDOccupation(t.fonction)] : []),
      ...(r.perte ? [phraseDeLaPerte(t.fonction, r.perte)] : []),
    ],
  };
}

// ——— Ce que dit le personnage —————————————————————————————————————————————————————

/** Qui vient louer : la personne présente qu'il nomme, si elle le peut, sinon quelqu'un de la ville. */
async function quiLoue(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }, ici: { ville: SettlementBlockData; v: VilleDesFonctions }, f: Fonction, saison: number): Promise<Pick<Locataire, "id" | "nom" | "seed"> | string> {
  const nomme = await presentNomme(supabase, p);
  if (nomme) {
    const [fiche] = await listBlocksByTypeForEntities(supabase, [nomme.id], "personality");
    const routine = (fiche?.data as { routine?: unknown } | undefined)?.routine;
    const seed = graineDeLaCondition(ici.ville, nomme.id);
    const c = conditionDe({ seed, archetype: typeof routine === "string" ? routine : null }, ici.ville);
    if (f.objet === "house" && c.toit === "own") return BIENS_FR.refuse(nomme.nom, "chez_soi");
    if (!peutLouer(c.aisance, loyerDe({ ville: ici.v.services, quartier: f.quartier }), ici.v)) return BIENS_FR.refuse(nomme.nom, "trop_pauvre");
    return { id: nomme.id, nom: nomme.nom, seed };
  }
  if (ici.v.famine || ici.v.epidemie || ici.v.guerre) return BIENS_FR.personne;
  const seed = deriveSeed(ici.ville.seed, "locataire", f.id, saison);
  return { nom: nomDIci(ici.ville, seed), seed };
}

/** Acheter, louer, reprendre, vendre un bien, ou répondre à qui ne paie plus. */
export async function repondreDeSesBiens(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const rien: Suite = { scene, faits: [] };
  const parole = scene.activeCombatId ? null : paroleDeBien(p.texte);
  const ici = parole && pageDIci(scene);
  if (!parole || !ici || !landlordDeLaPage(ici.ville)) return rien;
  const quand = saisonDeLaSimulation(scene.time.day, await getCalendar(supabase, p.worldId));
  if (!quand) return rien;
  const saison = rangDeSaison(quand);
  const tenues = tenuesAccordees(scene, pc, saison);
  const seulement = (t: string): Suite => ({ scene, faits: [note(t)] });

  if (parole.geste === "acheter") {
    const objet = parole.objet!;
    const tous = biensEnVente(ici.v, ici.cityId, scene.life!.quartiers?.ville ?? []).filter((b) => b.objet === objet);
    const manque = tous.length > 0 || MURS.has(objet) ? await loiDeLAchat(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, objet) : null;
    if (manque) return seulement(refusDeLaLoi(manque));
    const offres = tous.filter((b) => parole.quartier === null || !MURS.has(objet) || b.quartier === parole.quartier).sort((a, b) => a.prixCp - b.prixCp);
    if (offres.length === 0) return seulement(BIENS_FR.rienAVendre(objet));
    const offre = offres.find((b) => !tenues.some((t) => memeChose(t.fonction, b.fonction)));
    if (!offre) return seulement(BIENS_FR.deja(offres[0]!.fonction));
    const f = { ...offre.fonction, nom: nomDuBien(offre.fonction) };
    if ((await lireLaBourse(supabase, p)) < offre.prixCp) return seulement(BIENS_FR.tropCher(f, offre.prixCp));
    const prises = prendre(tenues, f, saison);
    if (typeof prises === "string") return seulement(BIENS_FR.trop);
    if (!(await bouger(supabase, p, -offre.prixCp))) return rien;
    const faits = [note(BIENS_FR.achete(f, offre.prixCp))];
    if (!pourLouer(p.texte) || !MURS.has(objet)) return { scene: poserLesTenues(scene, pc, prises), faits };
    const qui = await quiLoue(supabase, p, ici, f, saison);
    if (typeof qui === "string") return { scene: poserLesTenues(scene, pc, prises), faits: [...faits, note(qui)] };
    return { scene: poserLesTenues(scene, pc, prises.map((t) => (t.fonction.id === f.id ? louer(t, qui) : t))), faits: [...faits, note(BIENS_FR.loue(f, qui.nom))] };
  }

  const t = bienDontIlParle(tenues, ici.cityId, parole);
  if (t === null) return seulement(BIENS_FR.aucun);
  if (t === "lequel") return seulement(BIENS_FR.lequel);
  const f = t.fonction;
  const poser = (n: FonctionTenue) => poserLesTenues(scene, pc, tenues.map((x) => (x === t ? n : x)));
  switch (parole.geste) {
    case "vendre": {
      // V4-301 : quelqu'un d'ici en a offert un prix, et l'offre tient encore.
      const offre = t.offre && t.offre.jusqua >= saison ? t.offre : null;
      const cp = offre ? Math.max(0, offre.cp - t.duCp) : prixDeRevente(t, ici.v);
      if (!(await bouger(supabase, p, cp))) return rien;
      return { scene: poserLesTenues(scene, pc, rendre(tenues, f.id), [t]), faits: [note(BIENS_FR.vendu(f, cp, offre?.nom))] };
    }
    case "louer": {
      if (!MURS.has(f.objet)) return seulement(BIENS_FR.seLoue);
      if (t.occupee) return seulement(BIENS_FR.occupe);
      if (t.locataire) return seulement(BIENS_FR.dejaLoue);
      const qui = await quiLoue(supabase, p, ici, f, saison);
      return typeof qui === "string" ? seulement(qui) : { scene: poser(louer(t, qui)), faits: [note(BIENS_FR.loue(f, qui.nom))] };
    }
    case "reprendre":
      if (t.occupee) return seulement(BIENS_FR.occupe);
      return cranDe(f, "use") === "let" && MURS.has(f.objet) ? { scene: poser(reprendre(t, "empty")), faits: [note(BIENS_FR.repris(f))] } : seulement(BIENS_FR.dejaCela);
    case "forgive":
    case "seize":
    case "evict": {
      const r = marcher(t, parole.geste);
      if (!r) return seulement(BIENS_FR.rienDu);
      if (!(await bouger(supabase, p, r.recuCp))) return rien;
      const qui = t.locataire?.nom ?? LES_OCCUPANTS;
      await direAuMonde(supabase, p, parole.geste, t);
      return { scene: poser(r.tenue), faits: [note(BIENS_FR.marche(parole.geste, qui, r.recuCp))] };
    }
    default: {
      const n = reglerLeBien(t, parole.geste);
      if (!n) return seulement(BIENS_FR.dejaCela);
      const loyer = parole.geste === "monter" || parole.geste === "baisser" || parole.geste === "usuel";
      return { scene: poser(n), faits: [note(loyer ? BIENS_FR.loyer(f, cranDe(n.fonction, "rent")) : BIENS_FR.entretien(f, cranDe(n.fonction, "upkeep")))] };
    }
  }
}
const memeChose = (a: Fonction, b: Fonction) => a.genre === "owner" && a.objet === b.objet && a.cityId === b.cityId && a.quartier === b.quartier;

/** Remettre une dette ou jeter des gens à la rue se sait : un haut fait, dans les deux sens. */
async function direAuMonde(supabase: TypedClient, p: QuiJoue & { scene: SceneState }, m: GesteDeBien, t: FonctionTenue): Promise<void> {
  if (!p.sessionEventId || (m !== "forgive" && m !== "evict")) return;
  const { scene } = p;
  const presents = presentsIci(scene).map((x) => x.entityId).filter((id) => id !== p.pcEntityId);
  await ecrireHautsFaits(
    supabase,
    { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId, pcName: p.pcName, placeId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour, presentIds: presents, anonymousWitnesses: 0 },
    [{ kind: m === "forgive" ? "charite" : "menace", gravity: "mineur", victimId: t.locataire?.id ?? null, victimLabel: t.locataire?.nom ?? null, victimeTemoin: true, phrase: m === "forgive" ? "a remis des loyers en retard à qui ne pouvait pas payer" : "a mis à la rue les gens qui vivaient chez lui" }],
  );
}

// ——— L'écran ———————————————————————————————————————————————————————————————————————

/**
 * « Ce que tu possèdes », pour la personne qui joue : ses biens, ici et
 * ailleurs, et ce qui se vend ici dans ses moyens. Lu au geste, jamais en
 * sondage. Coût : la partie et la scène ; dans une ville où l'on achète, le
 * calendrier, la bourse et l'appartenance ; les noms des autres villes.
 */
export async function lireCeQueTuPossedes(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeBien[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const pc = qui.entityId;
  const lieu = pageDIci(scene);
  const ici = lieu && landlordDeLaPage(lieu.ville) ? lieu : null;
  // La saison ne sert qu'à dater une maison d'avant le registre : elle ne se montre pas.
  const siens = tenuesAccordees(scene, pc, 0).filter((t) => t.fonction.genre === "owner" && t.fonction.objet !== "herd");
  const ailleurs = [...new Set(siens.map((t) => t.fonction.cityId).filter((id) => id !== ici?.cityId))];
  const [noms, bourse] = await Promise.all([ailleurs.length > 0 ? listEntitiesByIds(supabase, ailleurs) : [], ici ? lireLaBourse(supabase, { campaignId: p.campaignId, pcEntityId: pc }) : 0]);
  const lignes = siens.map((t): LigneDeBien => {
    const dIci = t.fonction.cityId === ici?.cityId;
    return {
      id: t.fonction.id,
      ...(dIci ? {} : { ville: noms.find((n) => n.id === t.fonction.cityId)?.name ?? "Quelque part" }),
      texte: texteDuBien(t, cranDe(t.fonction, "use")),
      gestes: dIci && !t.usurpee ? gestesDuBien(t).map((cle) => ({ cle, phrase: phraseDuGeste(cle, t.fonction, t.occupee) })) : [],
    };
  });
  if (!ici) return lignes;
  const abordables = biensEnVente(ici.v, ici.cityId, scene.life!.quartiers?.ville ?? [])
    .filter((b) => b.prixCp <= bourse && !siens.some((t) => memeChose(t.fonction, b.fonction)))
    .sort((a, b) => a.prixCp - b.prixCp);
  const unParGenre = abordables.filter((b, i) => abordables.findIndex((x) => x.objet === b.objet) === i);
  const permis = await Promise.all(unParGenre.map((b) => loiDeLAchat(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, b.objet)));
  return [...lignes, ...unParGenre.flatMap((b, i) => (permis[i] ? [] : [{ texte: texteAVendre(b.fonction, b.prixCp), gestes: [{ cle: "acheter" as const, phrase: phraseDuGeste("acheter", b.fonction) }] }]))];
}
