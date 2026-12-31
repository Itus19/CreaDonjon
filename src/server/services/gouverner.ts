import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { valeurDeSaison } from "@/src/core/fonctions/comptes";
import { cranDe, type Fonction, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { APPUIS_MAX, CHARGES, gouvernementVide, villeGouvernee, type Charge, type Gouvernement } from "@/src/core/fonctions/gouvernement";
import {
  avecLeDecret, CHANCES_AU_SORT, cleDuGroupe, ddDeLaCharge, ddDeParler, decideSeul, demandesDIci, effetDeLaLoi, elire, faveursDecouvertes, finDuMandat, FONT_LA_LOI, laGardeTient, loisAPrendre, loisEnVigueur, prixDesMeneurs, prixDUnDon, promessesTrahies, renomIci, repondreALaColere,
  RENOM_D_UN_FIEF, SAISONS_D_UN_ACHAT, seVote, uneAnneeDeColere, USURE, USURE_D_UNE_USURPATION, villeAGouverner, voieDe, voterLaLoi, type VilleGouvernee, type Voie,
} from "@/src/core/fonctions/gouverner";
import { groupeNomme, nomPropreDuGroupe, paroleDePouvoir, type ParoleDePouvoir } from "@/src/core/fonctions/paroleDePouvoir";
import { decider, faitDeDecision, faitDeFonction, idDeFonction, prendre, rangDeSaison, rendre } from "@/src/core/fonctions/registre";
import { villeDesFonctions } from "@/src/core/fonctions/ville";
import { gageDuJour } from "@/src/core/economie/services";
import { SeededRng } from "@/src/core/dice/rng";
import type { Skill } from "@/src/core/rules/abilities";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { EMEUTE } from "@/src/core/worldgen/contestation";
import { cumuler, faitsEnAttente, type FaitQuiPese } from "@/src/core/worldgen/history/sim/faits";
import { cleDeLoi, loiDeLaCle } from "@/src/core/worldgen/lois";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { direLaLoi } from "@/src/core/worldgen/direLaContestation";
import { CHARGE_FR, coleresVues, GOUVERNEMENT_FR as FR, ligneDesCharges, lignesDeCampagne, lignesDeLaCharge, parLoi, titreDeDecision, type Chute, type LigneDeGouvernement } from "@/src/i18n/gouvernementFr";
import { titreDeFonction } from "@/src/i18n/fonctionsFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { loiDuLieu } from "@/src/server/services/biens";
import { prisDansLOmbre } from "@/src/server/services/justice";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { poserLesTenues, tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { lireLaReserveDeRumeurs } from "@/src/server/services/reputation";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Suite = { scene: SceneState; faits: string[] };

/**
 * V4-298 (`specs/societes.md` §12.5, §12.7, §12.10) — gouverner, côté serveur.
 * Les règles sont dans `core/fonctions/gouverner.ts`, l'état dans la scène :
 * « Annuler ce tour » le remet. Rien n'arrive dans un monde dont la politique
 * est restée simple.
 *
 * Coût (docs/QUOTAS.md) : une phrase qui ne parle ni de charge ni de loi ne lit
 * rien. Sinon le calendrier ; les hauts faits du personnage quand on vote ou
 * qu'on le juge ; la bourse quand on paie. À minuit, le calendrier, et pour qui
 * tient ou brigue une charge seulement.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
interface Ici {
  cityId: string;
  ville: SettlementBlockData;
}
const pageDIci = (scene: SceneState): Ici | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement } : null;
};
export const estLaCapitale = (scene: SceneState, cityId: string): boolean => scene.delaisDeNouvelles?.cityId === cityId && scene.delaisDeNouvelles.trone === 0;
const GENRE: Readonly<Record<Charge, Fonction["genre"]>> = { council: "office", judge: "office", guard: "office", collector: "office", fief: "lord", state: "ruler" };
/** La charge publique que c'est ; `null` : une maison, un commerce, une régence. */
export const chargeDe = (t: FonctionTenue): Charge | null => (CHARGES as readonly string[]).includes(t.fonction.objet) && GENRE[t.fonction.objet as Charge] === t.fonction.genre ? (t.fonction.objet as Charge) : null;
/** Celle qui fait la loi le plus haut, d'abord. */
const lesCharges = (tenues: readonly FonctionTenue[], cityId: string): { t: FonctionTenue; charge: Charge }[] =>
  tenues.flatMap((t) => {
    const charge = t.fonction.cityId === cityId && !t.usurpee ? chargeDe(t) : null;
    return charge ? [{ t, charge }] : [];
  }).sort((a, b) => ORDRE.indexOf(a.charge) - ORDRE.indexOf(b.charge));
const ORDRE: readonly Charge[] = ["state", "council", "fief", "judge", "guard", "collector"];

/** Pose l'état du pouvoir ici, et la ville qui en suit : la même page que celle que la prochaine entrée en ville lira. */
function poserLePouvoir(scene: SceneState, cityId: string, g: Gouvernement): SceneState {
  const suite = { ...scene, gouvernements: { ...(scene.gouvernements ?? {}), [cityId]: g } };
  return suite.life && villeDeLaScene(suite) === cityId ? { ...suite, life: { ...suite.life, settlement: villeGouvernee(suite.life.settlement, g) } } : suite;
}
const retenir = (scene: SceneState, annee: number, fait: FaitQuiPese | null): SceneState => (fait ? { ...scene, faitsQuiPesent: cumuler(faitsEnAttente(scene.faitsQuiPesent ?? [], annee - 2), fait) } : scene);

type Qui = Pick<QuiJoue, "campaignId" | "worldId" | "pcEntityId" | "callerId" | "pcName">;
type Quand = { annee: number; saison: number };

export async function sonRenom(supabase: TypedClient, p: Pick<Qui, "campaignId" | "worldId" | "pcEntityId">, scene: SceneState): Promise<number> {
  const r = await lireLaReserveDeRumeurs(supabase, { ...p, locationId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour, delais: scene.delaisDeNouvelles, scene });
  return r ? renomIci(r.ville) : 0;
}

/** Un fief : une terre et ses gens, autour de la ville. */
const gensDuFief = (population: number): number => Math.min(3000, Math.max(100, Math.round(population / 10)));
function laFonction(charge: Charge, ici: Ici): Fonction {
  const gens = charge === "fief" ? gensDuFief(ici.ville.population) : charge === "state" ? ici.ville.population : 0;
  return { id: idDeFonction(GENRE[charge], `${ici.cityId}:${charge}`), genre: GENRE[charge], objet: charge, nom: CHARGE_FR[charge], cityId: ici.cityId, quartier: "market", gens, decisions: {} };
}
/** La charge est à lui : registre, état du pouvoir, et ce que l'histoire en retient. */
function prendreLaCharge(scene: SceneState, p: Qui, ici: Ici, charge: Charge, quand: Quand, g: Gouvernement, usure = 0): SceneState | null {
  const saison = rangDeSaison(quand);
  const f = laFonction(charge, ici);
  const suite = prendre(tenuesAccordees(scene, p.pcEntityId, saison), f, saison);
  if (typeof suite === "string") return null;
  const { campagne: _faite, parti: _avant, ...reste } = g;
  void _faite;
  void _avant;
  const apres = poserLePouvoir(poserLesTenues(scene, p.pcEntityId, suite), ici.cityId, { ...reste, usure: Math.max(usure, 0), compte: quand.annee });
  return retenir(apres, quand.annee, ici.ville.siteId ? faitDeFonction("fonction_prise", f, titreDeFonction("fonction_prise", p.pcName, f), { quand, ville: ici.ville.siteId, source: "personnage" }) : null);
}
/** Elle ne l'est plus. Ses lois restent ; l'histoire reprend celles de l'État, et la scène les oublie l'an d'après. */
function perdreLaCharge(scene: SceneState, p: Pick<Qui, "pcEntityId" | "pcName">, ici: Ici, t: FonctionTenue, quand: Quand, g: Gouvernement): SceneState {
  const tenues = rendre(tenuesAccordees(scene, p.pcEntityId, rangDeSaison(quand)), t.fonction.id);
  const reste = lesCharges(tenues, ici.cityId).some((x) => FONT_LA_LOI.has(x.charge));
  const suivant: Gouvernement = reste ? g : { ...g, colere: [], promesses: [], appuis: [], ...(t.fonction.genre === "ruler" ? { parti: quand.annee } : {}) };
  const apres = poserLePouvoir(poserLesTenues(scene, p.pcEntityId, tenues), ici.cityId, suivant);
  return retenir(apres, quand.annee, ici.ville.siteId ? faitDeFonction("fonction_perdue", t.fonction, titreDeFonction("fonction_perdue", p.pcName, t.fonction), { quand, ville: ici.ville.siteId, source: "personnage" }) : null);
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————————————

type PourRepondre = QuiJoue & { scene: SceneState; texte: string; jet: (competence: Skill, avantage: "normal" | "advantage" | "disadvantage") => number };
interface Ou {
  ici: Ici;
  v: VilleGouvernee;
  g: Gouvernement;
  quand: Quand;
  tenues: FonctionTenue[];
  journeeCp: number;
}

/** Briguer, faire campagne, décider, répondre à la colère, partir. */
export async function repondreDeSonPouvoir(supabase: TypedClient, p: PourRepondre): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const rien: Suite = { scene, faits: [] };
  const parole = scene.activeCombatId ? null : paroleDePouvoir(p.texte);
  const ici = parole && pageDIci(scene);
  if (!parole || !ici) return rien;
  // V4-299 : une compagnie, un temple, une école se règlent aussi là où le pouvoir est resté simple.
  if (parole.geste === "regler" && (parole.genre === "company" || parole.genre === "master")) {
    const tenues = scene.fonctions?.[pc] ?? [];
    const la = tenues.find((t) => t.fonction.genre === parole.genre && t.fonction.cityId === ici.cityId && !t.usurpee);
    const suite = la && decider(tenues, la.fonction.id, parole.levier, parole.cran);
    return suite ? { scene: poserLesTenues(scene, pc, suite), faits: [note(FR.regle(parole.genre, parole.levier, parole.cran))] } : rien;
  }
  const g = scene.gouvernements?.[ici.cityId] ?? gouvernementVide();
  const v = villeAGouverner(ici.ville, g);
  const tient = lesCharges(scene.fonctions?.[pc] ?? [], ici.cityId).length > 0;
  // Un monde simple : seule une demande nette a une réponse ; le reste est une parole comme une autre.
  if (!v) return parole.geste === "briguer" || parole.geste === "usurper" ? { scene, faits: [note(FR.simple)] } : rien;
  if (!tient && !g.campagne && parole.geste !== "briguer" && parole.geste !== "usurper") return parole.geste === "decider" ? { scene, faits: [note(FR.sansPouvoir)] } : rien;
  const quand = saisonDeLaSimulation(scene.time.day, await getCalendar(supabase, p.worldId));
  if (!quand) return rien;
  const ou: Ou = { ici, v, g, quand, tenues: tenuesAccordees(scene, pc, rangDeSaison(quand)), journeeCp: gageDuJour(villeDesFonctions(ici.ville).services, true) };
  switch (parole.geste) {
    case "briguer":
      return briguer(supabase, p, ou, parole.charge);
    case "usurper":
      return usurper(supabase, p, ou);
    case "parler":
    case "offrir":
    case "promettre":
    case "appui":
      return faireCampagne(supabase, p, ou, parole);
    case "decider":
      return prendreUneLoi(supabase, p, ou, parole);
    default:
      return tenirSaCharge(supabase, p, ou, parole);
  }
}

async function briguer(supabase: TypedClient, p: PourRepondre, { ici, v, g, quand, tenues }: Ou, charge: Charge): Promise<Suite> {
  const { scene } = p;
  const non = (t: string): Suite => ({ scene, faits: [note(t)] });
  if (lesCharges(tenues, ici.cityId).some((x) => x.charge === charge)) return non(FR.dejaLa(charge));
  if (g.campagne) return non(FR.enCampagne);
  if (charge === "state" && !estLaCapitale(scene, ici.cityId)) return non(FR.pasLaCapitale);
  const voie = voieDe(charge, v.regime);
  if (voie === "blood") return non(FR.sang);
  // La voie, c'est ici qu'on la suit : seuls son rang et ses droits peuvent l'arrêter.
  const manque = await loiDuLieu(supabase, scene, { pc: p.pcEntityId, cityId: ici.cityId, ville: ici.ville }, laFonction(charge, ici));
  if (manque && manque.quoi !== "voie") return non(FR.sansDroit);
  if (g.essai === quand.annee) return non(FR.uneFois);
  const essaye: Gouvernement = { ...g, essai: quand.annee };
  if (seVote(voie)) return { scene: poserLePouvoir(scene, ici.cityId, { ...essaye, appuis: [], promesses: [], campagne: { charge, vote: rangDeSaison(quand) + 1 } }), faits: [note(FR.candidat(charge, voie))] };
  const renom = await sonRenom(supabase, p, scene);
  if (voie === "grant" && renom < RENOM_D_UN_FIEF) return non(FR.fiefTropTot);
  const cp = voie === "purchase" ? SAISONS_D_UN_ACHAT * valeurDeSaison(laFonction(charge, ici), villeDesFonctions(ici.ville)) : 0;
  if (cp > 0 && (await lireLaBourse(supabase, p)) < cp) return non(FR.tropCher(charge, cp));
  if (!aLaCharge(voie, p, { charge, renom, graine: deriveSeed(ici.ville.seed, "sort", p.pcEntityId, charge, quand.annee) })) return { scene: poserLePouvoir(scene, ici.cityId, essaye), faits: [note(FR.refuse(charge, voie))] };
  const suite = prendreLaCharge(scene, p, ici, charge, quand, essaye);
  if (!suite) return non(FR.trop);
  if (cp > 0 && !(await bouger(supabase, p, -cp))) return { scene, faits: [] };
  return { scene: suite, faits: [note(FR.obtenue(charge, voie, cp))] };
}
/** Le sort, l'épreuve, le signe, la faveur : la voie d'ici, appliquée à lui. */
function aLaCharge(voie: Voie, p: Pick<PourRepondre, "jet">, q: { charge: Charge; renom: number; graine: number }): boolean {
  if (voie === "lot") return new SeededRng(q.graine).nextInt(CHANCES_AU_SORT) === 0;
  const epreuve: Partial<Record<Voie, Skill>> = { trial: q.charge === "guard" ? "athletics" : "history", gods: "religion", appointment: "persuasion" };
  const competence = epreuve[voie];
  return competence === undefined || p.jet(competence, "normal") >= ddDeLaCharge(q.charge, q.renom);
}

async function usurper(supabase: TypedClient, p: PourRepondre, { ici, v, g, quand, tenues }: Ou): Promise<Suite> {
  const { scene } = p;
  const non = (t: string): Suite => ({ scene, faits: [note(t)] });
  if (!estLaCapitale(scene, ici.cityId)) return non(FR.pasLaCapitale);
  if (lesCharges(tenues, ici.cityId).some((x) => x.charge === "state")) return non(FR.dejaLa("state"));
  if (!soulevee(v)) return non(FR.pasDeTrouble);
  if (g.essai === quand.annee) return non(FR.uneFois);
  const essaye: Gouvernement = { ...g, essai: quand.annee };
  if (p.jet("persuasion", "normal") >= ddDeLaCharge("state", await sonRenom(supabase, p, scene))) {
    const suite = prendreLaCharge(scene, p, ici, "state", quand, essaye, USURE_D_UNE_USURPATION);
    return suite ? { scene: suite, faits: [note(FR.usurpe(true))] } : non(FR.trop);
  }
  const pris = await prisDansLOmbre(supabase, { campaignId: p.campaignId, pcEntityId: p.pcEntityId, sessionEventId: p.sessionEventId, scene: poserLePouvoir(scene, ici.cityId, essaye), delit: "sedition", grave: true });
  return { scene: pris.scene, faits: [note(FR.usurpe(false))] };
}
const soulevee = (v: VilleGouvernee): boolean => (v.page.history_present?.politics?.contests ?? []).some((c) => c.degree >= EMEUTE);

async function faireCampagne(supabase: TypedClient, p: PourRepondre, { ici, v, g, journeeCp }: Ou, parole: Extract<ParoleDePouvoir, { geste: "parler" | "offrir" | "promettre" | "appui" }>): Promise<Suite> {
  const { scene } = p;
  const non = (t: string): Suite => ({ scene, faits: [note(t)] });
  const c = g.campagne;
  if (!c) return non(FR.sansCampagne);
  const poser = (n: Gouvernement, t: string): Suite => ({ scene: poserLePouvoir(scene, ici.cityId, n), faits: [note(t)] });
  switch (parole.geste) {
    case "parler": {
      if (c.parole !== undefined) return non(FR.dejaParle);
      const marge = p.jet("persuasion", "normal") - ddDeParler(await sonRenom(supabase, p, scene));
      return poser({ ...g, campagne: { ...c, parole: Math.min(20, Math.max(-20, marge)) } }, FR.discours(marge >= 0));
    }
    case "offrir": {
      if (c.don) return non(FR.dejaDonne);
      const cp = prixDUnDon(v, journeeCp);
      if ((await lireLaBourse(supabase, p)) < cp) return non(FR.donTropCher(cp));
      return (await bouger(supabase, p, -cp)) ? poser({ ...g, campagne: { ...c, don: true } }, FR.don(cp)) : { scene, faits: [] };
    }
    case "promettre": {
      if (g.promesses.length >= APPUIS_MAX) return non(FR.assezPromis);
      const loi = cleDeLoi(parole.loi);
      const d = demandesDIci(v, c.charge).find((x) => (x.demande.sorte === "pose") === parole.posee && cleDeLoi(x.demande.loi) === loi && !x.groupe.secret);
      if (!d || g.promesses.some((x) => x.demande === d.cle)) return non(FR.promesseVaine);
      const groupe = cleDuGroupe(d.groupe);
      return poser({ ...g, promesses: [...g.promesses, { groupe, demande: d.cle }] }, FR.promis(v.page, groupe, parole.loi, parole.posee));
    }
    case "appui": {
      const cle = groupeNomme(v.page, v.groupes.filter((x) => !x.secret).map(cleDuGroupe), parole.dit);
      if (!cle) return non(FR.quiAppuie);
      if (g.appuis.includes(cle) || c.refuse?.includes(cle)) return non(FR.dejaRefuse(v.page, cle));
      if (g.appuis.length >= APPUIS_MAX) return non(FR.assezDAppuis);
      // À qui l'on a promis ce qu'il demande, on parle plus facilement.
      const promis = g.promesses.some((x) => x.groupe === cle);
      const oui = p.jet("persuasion", promis ? "advantage" : "normal") >= ddDeParler(await sonRenom(supabase, p, scene)) + 1;
      return poser(oui ? { ...g, appuis: [...g.appuis, cle] } : { ...g, campagne: { ...c, refuse: [...(c.refuse ?? []), cle] } }, FR.appui(v.page, cle, oui));
    }
  }
}

async function prendreUneLoi(supabase: TypedClient, p: PourRepondre, { ici, v, g, quand, tenues }: Ou, { loi, posee }: Extract<ParoleDePouvoir, { geste: "decider" }>): Promise<Suite> {
  const { scene } = p;
  const non = (t: string): Suite => ({ scene, faits: [note(t)] });
  const la = lesCharges(tenues, ici.cityId).find((x) => FONT_LA_LOI.has(x.charge));
  if (!la) return non(FR.sansPouvoir);
  const saison = rangDeSaison(quand);
  const cle = cleDeLoi(loi);
  if (!posee && !loisEnVigueur(v.page).some((l) => cleDeLoi(l) === cle)) return non(FR.pasEnVigueur(loi));
  if (posee ? !loisAPrendre(v, la.charge).some((l) => cleDeLoi(l) === cle) : loi.sorte === "trace" && la.charge !== "state") return non(FR.pasALui(loi));
  if (g.derniereLoi === saison) return non(FR.dejaCetteSaison);
  const vote = decideSeul(la.charge, v.regime) ? null : voterLaLoi(v, loi, posee, { renom: await sonRenom(supabase, p, scene), appuis: g.appuis });
  const compte: Gouvernement = { ...g, derniereLoi: saison };
  if (vote && !vote.passe) return { scene: poserLePouvoir(scene, ici.cityId, compte), faits: [note(FR.rejetee(v, loi, vote))] };
  const etat = la.charge === "state";
  const apres = poserLePouvoir(scene, ici.cityId, avecLeDecret(compte, { loi: cle, posee, annee: quand.annee, etat }));
  const fait = etat && ici.ville.siteId ? faitDeDecision(la.t.fonction, `${posee ? "pose" : "leve"}:${cle}`, titreDeDecision(p.pcName, loi, posee), { quand, ville: ici.ville.siteId, source: "personnage" }) : null;
  return { scene: retenir(apres, quand.annee, fait), faits: [note(FR.votee(v, loi, posee, vote, effetDeLaLoi(v, loi, posee)))] };
}

async function tenirSaCharge(supabase: TypedClient, p: PourRepondre, { ici, v, g, quand, tenues, journeeCp }: Ou, parole: Extract<ParoleDePouvoir, { geste: "quitter" | "ceder" | "acheter" | "reprimer" | "regler" }>): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const non = (t: string): Suite => ({ scene, faits: [note(t)] });
  const charges = lesCharges(tenues, ici.cityId);
  if (charges.length === 0) return non(FR.sansPouvoir);
  if (parole.geste === "quitter") return { scene: perdreLaCharge(scene, p, ici, charges[0]!.t, quand, g), faits: [note(FR.perdue(charges[0]!.t.fonction.nom, "quit"))] };
  if (parole.geste === "regler") {
    const la = charges.find((x) => x.t.fonction.genre === parole.genre);
    const suite = la && decider(tenues, la.t.fonction.id, parole.levier, parole.cran);
    return suite ? { scene: poserLesTenues(scene, pc, suite), faits: [note(FR.regle(parole.genre, parole.levier, parole.cran))] } : non(FR.sansPouvoir);
  }
  const visee = parole.loi && cleDeLoi(parole.loi);
  // Un impôt n'a pas de nom de loi : « l'impôt » vise la colère qu'il lève.
  const c = coleresVues(v, g).find((x) => (visee ? x.law === visee : /impot/i.test(p.texte.normalize("NFD").replace(/\p{Diacritic}/gu, "")) ? x.law.startsWith("fiscal:") : true));
  if (!c) return non(FR.rienConteste);
  if (parole.geste === "ceder") {
    const loi = loiDeLaCle(c.law);
    if (c.law.startsWith("fiscal:")) {
      const allege = charges.reduce<FonctionTenue[]>((l, x) => decider(l, x.t.fonction.id, x.charge === "fief" ? "local_tax" : "tax", "usual") ?? l, tenues);
      return { scene: poserLePouvoir(poserLesTenues(scene, pc, allege), ici.cityId, { ...g, colere: g.colere.filter((x) => x.law !== c.law) }), faits: [note(FR.cede("l'impôt alourdi"))] };
    }
    const etat = g.decrets.find((d) => d.loi === c.law)?.etat ?? false;
    return { scene: poserLePouvoir(scene, ici.cityId, avecLeDecret(g, { loi: c.law, posee: false, annee: quand.annee, etat })), faits: [note(FR.cede(loi ? direLaLoi(loi) : "la loi"))] };
  }
  const suite = (n: Gouvernement, t: string): Suite => ({ scene: poserLePouvoir(scene, ici.cityId, n), faits: [note(t)] });
  const qui = coleresVues(v, g).filter((x) => x.law === c.law).map((x) => x.group);
  if (parole.geste === "reprimer") return suite(repondreALaColere(g, c.law, "reprimer", v), FR.ecrase(v.page, qui, laGardeTient(v)));
  const cp = prixDesMeneurs(v, qui, journeeCp);
  if ((await lireLaBourse(supabase, p)) < cp) return non(FR.meneursTropChers(cp));
  return (await bouger(supabase, p, -cp)) ? suite(repondreALaColere(g, c.law, "acheter", v), FR.achete(v.page, qui, cp)) : { scene, faits: [] };
}

// ——— La saison et l'année ——————————————————————————————————————————————————————————

/** Au-delà, on ne recompte pas : dix ans d'absence, comme pour les comptes. */
const ANNEES_RATTRAPEES = 10;

/** Le vote d'une campagne, puis, l'année passée : la colère, les promesses, la fin du mandat. */
export async function vivreDeSonPouvoir(supabase: TypedClient, p: Qui & { scene: SceneState }): Promise<Suite> {
  let { scene } = p;
  const ici = pageDIci(scene);
  const pc = p.pcEntityId;
  const tient = ici ? lesCharges(scene.fonctions?.[pc] ?? [], ici.cityId).length > 0 : false;
  const partis = Object.values(scene.gouvernements ?? {}).some((x) => x.parti !== undefined);
  if (scene.activeCombatId || (!partis && !(ici && (tient || scene.gouvernements?.[ici.cityId]?.campagne)))) return { scene, faits: [] };
  const quand = saisonDeLaSimulation(scene.time.day, await getCalendar(supabase, p.worldId));
  if (!quand) return { scene, faits: [] };
  const faits: string[] = [];
  // Les lois d'un trône qu'il n'a plus : l'histoire les a reprises à la fin de l'année, elle seule en décide désormais.
  if (partis) scene = { ...scene, gouvernements: Object.fromEntries(Object.entries(scene.gouvernements ?? {}).map(([id, x]) => [id, x.parti !== undefined && x.parti < quand.annee ? oublier(x) : x])) };
  if (!ici) return { scene, faits };
  const brute = ici.ville;
  let g = scene.gouvernements?.[ici.cityId] ?? gouvernementVide();
  const v0 = villeAGouverner(brute, g);
  if (!v0) return { scene, faits };

  const c = g.campagne;
  if (c && rangDeSaison(quand) >= c.vote) {
    const vote = elire(v0, voieDe(c.charge, v0.regime), { renom: await sonRenom(supabase, p, scene), parole: c.parole ?? 0, don: c.don === true, appuis: g.appuis, promesses: g.promesses, usure: g.usure, graine: deriveSeed(brute.seed, "vote", c.charge, c.vote) });
    const { campagne: _finie, ...reste } = g;
    void _finie;
    const gagne = vote.passe ? prendreLaCharge(scene, p, ici, c.charge, quand, reste) : null;
    faits.push(vote.passe && !gagne ? FR.trop : FR.election(v0, c.charge, vote));
    scene = gagne ?? poserLePouvoir(scene, ici.cityId, { ...reste, appuis: [], promesses: [] });
    g = scene.gouvernements![ici.cityId]!;
  }

  if (tient && g.compte === undefined) {
    // Une charge donnée par le MJ : ses années commencent à compter.
    scene = poserLePouvoir(scene, ici.cityId, { ...g, compte: quand.annee });
    return { scene, faits: faits.map(note) };
  }
  for (let annee = Math.max(g.compte ?? quand.annee, quand.annee - ANNEES_RATTRAPEES) + 1; annee <= quand.annee; annee++) {
    const r = await uneAnnee(supabase, p, scene, ici, g, annee);
    scene = r.scene;
    g = r.g;
    faits.push(...r.faits);
  }
  return { scene, faits: faits.map(note) };
}
const oublier = (g: Gouvernement): Gouvernement => {
  const { parti: _parti, ...reste } = g;
  void _parti;
  return { ...reste, decrets: reste.decrets.filter((d) => !d.etat) };
};

async function uneAnnee(supabase: TypedClient, p: Qui, avant: SceneState, ici: Ici, g0: Gouvernement, annee: number): Promise<{ scene: SceneState; g: Gouvernement; faits: string[] }> {
  const pc = p.pcEntityId;
  const faits: string[] = [];
  const quand = { annee, saison: 0 };
  const charges = lesCharges(avant.fonctions?.[pc] ?? [], ici.cityId);
  if (charges.length === 0) return { scene: avant, g: g0, faits };
  const v = villeAGouverner(ici.ville, g0)!;
  const impotLourd = charges.some((x) => cranDe(x.t.fonction, "tax") === "high" || cranDe(x.t.fonction, "local_tax") === "high");
  const r = uneAnneeDeColere(v, g0, { annee, impotLourd, nomDe: (cle) => nomPropreDuGroupe(v.page, cle) });
  // Un groupe qui se cache ne se plaint pas à voix haute.
  const secrets = new Set(v.groupes.filter((x) => x.secret).map(cleDuGroupe));
  faits.push(...parLoi(r.montent.filter((c) => !secrets.has(c.group))).slice(0, 3).map((cs) => FR.monte(v.page, cs)));
  const trahies = promessesTrahies(v, g0);
  if (trahies.length > 0) faits.push(FR.trahies(trahies.length));
  const usure = Math.min(100, Math.max(0, g0.usure + trahies.length * USURE.promesse - (trahies.length === 0 && r.montent.length === 0 ? USURE.rate : 0)));
  let g: Gouvernement = { ...g0, colere: r.colere, usure, promesses: [], compte: annee };
  let scene = poserLePouvoir(avant, ici.cityId, g);
  const perdre = (t: FonctionTenue, c: Chute) => {
    scene = perdreLaCharge(scene, p, ici, t, quand, g);
    g = scene.gouvernements![ici.cityId]!;
    faits.push(FR.perdue(t.fonction.nom, c));
  };
  for (const { t, charge } of charges) {
    if (r.chute && FONT_LA_LOI.has(charge)) {
      perdre(t, r.chute);
      continue;
    }
    if (cranDe(t.fonction, "favours") === "taken" && t.fonction.genre === "office" && [0, 1, 2, 3].some((s) => faveursDecouvertes(deriveSeed(ici.ville.seed, t.fonction.id, annee, s)))) {
      g = { ...g, usure: Math.min(100, g.usure + USURE.faveurs) };
      perdre(t, "favours");
      continue;
    }
    const fin = finDuMandat(v, { charge, depuis: Math.floor(t.depuis / 4), annee });
    if (!fin) continue;
    const voie = voieDe(charge, v.regime);
    if (fin === "recalled" || !seVote(voie)) {
      perdre(t, fin);
      continue;
    }
    const vote = elire(v, voie, { renom: await sonRenom(supabase, p, scene), parole: 0, don: false, appuis: g.appuis, promesses: [], usure: g.usure, graine: deriveSeed(ici.ville.seed, "vote", charge, annee) });
    if (!vote.passe) {
      perdre(t, "term");
      continue;
    }
    faits.push(FR.reelu(charge, vote));
    scene = poserLesTenues(scene, pc, (scene.fonctions?.[pc] ?? []).map((x) => (x.fonction.id === t.fonction.id ? { ...x, depuis: rangDeSaison(quand) } : x)));
  }
  return { scene, g, faits };
}

// ——— L'écran ———————————————————————————————————————————————————————————————————————

/**
 * « Ce que tu gouvernes », pour la personne qui joue. Lu au geste, jamais en
 * sondage. Coût : la partie et la scène ; les hauts faits pour qui tient une
 * charge où l'on vote ; sinon, son appartenance (une lecture au plus). Vide
 * dans un monde simple.
 */
export async function lireCeQueTuGouvernes(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeGouvernement[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const ici = pageDIci(scene);
  const tenues = scene.fonctions?.[qui.entityId] ?? [];
  const loin = tenues.filter((t) => t.fonction.cityId !== ici?.cityId && chargeDe(t) !== null && !t.usurpee);
  const noms = loin.length > 0 ? await listEntitiesByIds(supabase, [...new Set(loin.map((t) => t.fonction.cityId))]) : [];
  const dAilleurs = loin.map((t): LigneDeGouvernement => ({ id: t.fonction.id, ville: noms.find((n) => n.id === t.fonction.cityId)?.name ?? "Quelque part", texte: `${t.fonction.nom}.`, gestes: [] }));
  const g = (ici && scene.gouvernements?.[ici.cityId]) ?? gouvernementVide();
  const v = ici && villeAGouverner(ici.ville, g);
  if (!ici || !v) return dAilleurs;
  const charges = lesCharges(tenues, ici.cityId);
  const campagne = g.campagne ? lignesDeCampagne(v, g) : [];
  if (charges.length > 0) {
    const renom = charges.some((x) => FONT_LA_LOI.has(x.charge) && !decideSeul(x.charge, v.regime)) ? await sonRenom(supabase, { campaignId: p.campaignId, worldId: qui.worldId, pcEntityId: qui.entityId }, scene) : 0;
    const lignes = charges.flatMap(({ t, charge }) => lignesDeLaCharge(v, g, t, charge, (loi, posee) => (decideSeul(charge, v.regime) ? null : voterLaLoi(v, loi, posee, { renom, appuis: g.appuis }))).map((l) => ({ ...l, id: t.fonction.id })));
    return [...lignes, ...campagne, ...dAilleurs];
  }
  if (campagne.length > 0) return [...campagne, ...dAilleurs];
  const manque = await loiDuLieu(supabase, scene, { pc: qui.entityId, cityId: ici.cityId, ville: ici.ville }, laFonction("council", ici));
  if (manque && manque.quoi !== "voie") return dAilleurs;
  const offertes = CHARGES.filter((c) => c !== "state" || estLaCapitale(scene, ici.cityId)).map((charge) => ({ charge, voie: voieDe(charge, v.regime) }));
  return [ligneDesCharges(offertes, soulevee(v)), ...dAilleurs];
}
