import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { gageDuJour } from "@/src/core/economie/services";
import { servicesDeLaScene } from "@/src/core/economie/servicesDeLaScene";
import { affaireDuDelit, retenirLAffaire } from "@/src/core/reputation/justice";
import { REGISTRE_VIDE, retenirLaRecette } from "@/src/core/reputation/savoirVendu";
import { formeDeSociete, villeDuPresent } from "@/src/core/worldgen/groupes";
import { estUneLangueDesRegles, LE_COMMUN } from "@/src/core/rules/languesDesRegles";
import { LIRE_UN_LIVRE } from "@/src/core/rules/entrainement";
import { compteSesLangues, niveauDansLaLangue, joursDeLaLangue, languesConnues, languesDIciAApprendre, nommeLaLangue } from "@/src/core/rules/langues";
import { canCastSpell } from "@/src/core/rules/castableSpells";
import {
  abandonner, apprendreLeSavoir, commencer, enseignantsDe, JOURS_DU_SCRIBE, JOURS_D_UN_LIVRE, JOURS_D_UN_SAVOIR, lApprennent, nouvellesEtudes, parLEcole, parleDUneLangue, paroleDuSavoir, passerLesLecons, primeDuSavoir, prixDeLaLecon,
  saitLire, savoirsNommes, type QuiApprend,
} from "@/src/core/rules/etudes";
import type { Etudes, LangueEcrite, Livre } from "@/src/core/rules/etudesEtat";
import { lireLInscription, paroleDesInscriptions, type ParoleDesInscriptions } from "@/src/core/rules/inscriptions";
import { lesLanguesComptent } from "@/src/core/worldgen/parlers";
import { cleDeLangue } from "@/src/core/rules/pratique";
import { nomDOutil } from "@/src/core/rules/fabrication";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { usesProficiency } from "@/src/core/rules/sheet";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { sortsEnseignes, type SortDuMonde } from "@/src/core/worldgen/sortsDeLaVille";
import { ceQuePorte, langueDuLieu } from "@/src/core/worldgen/history/livresAnciens";
import { lieuxDuResume } from "@/src/core/worldgen/history/pagesDesLieux";
import { loiDeLaVille } from "@/src/core/worldgen/loi";
import { ceQuiManque, issueDuPassage, type Savoir } from "@/src/core/worldgen/savoirs";
import { avecLesSavoirsPortes, peupleDIci, savoirsDeLaPage, seLitIci, seTraduitIci, villeDuSavoirDeLaPage, type SavoirsDeLaPage } from "@/src/core/worldgen/savoirsEnVille";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { ETUDES_FR, lignesDesSorts, lignesDuSavoir, nomDuLivreLu, phraseDeCeQuiSApprend, phraseDeLaLecon, phraseDesLettres, type LigneDuSavoir, type LivreDuSac, type SavoirIci } from "@/src/i18n/etudesFr";
import type { Locale } from "@/src/i18n/request";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCalendar } from "@/src/server/services/worlds";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { enServitude } from "@/src/server/services/credit";
import { recetteADonner } from "@/src/server/services/fabrication";
import { ecrireHautsFaits } from "@/src/server/services/hautsFaits";
import { lireSurUnObjet } from "@/src/server/services/inscriptionsDObjet";
import { prisDansLOmbre } from "@/src/server/services/justice";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { lieuDUneChronique, pageConnue } from "@/src/server/services/lieuxAventure";
import { preuveDuLieu } from "@/src/server/services/pagesDesRecits";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { apprendreDesJours } from "@/src/server/services/pratique";
import { villeOuLOnEst } from "@/src/server/services/sceneLife";
import { dire } from "@/src/server/services/recueilDesFaits";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Fiche = Pick<CharacterActionContext, "sheet" | "characterData" | "spellcastingData" | "rulesetId">;
type Reponse = { scene: SceneState; faits: string[] };

/**
 * V4-345 (`specs/societes.md` §8.6, §8.8) — apprendre ce qu'une ville sait, lire
 * un livre ancien, porter un savoir ailleurs, côté serveur. Les règles vivent
 * dans `rules/etudes.ts`, l'état dans la scène : « Annuler ce tour » le remet.
 * Rien n'arrive dans un monde où le savoir est resté simple.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const poser = (scene: SceneState, pc: string, e: Etudes): SceneState => ({ ...scene, etudes: { ...(scene.etudes ?? {}), [pc]: e } });
const modeste = SERVICES_SRD.trainDeVieCp.modeste;

/** Ses journées sont prises : un emploi, le service, la corvée, une dette. */
export const dejaPris = (scene: SceneState, pc: string): boolean => {
  const d = scene.devoirs?.[pc];
  return scene.metiers?.[pc]?.emploi !== undefined || d?.service !== undefined || d?.impot?.enCours === true || enServitude(scene, pc);
};

interface Ici {
  cityId: string;
  ville: SettlementBlockData;
  lu: SavoirsDeLaPage;
}
function savoirsIci(scene: SceneState): Ici | null {
  const cityId = villeDeLaScene(scene);
  const ville = cityId ? scene.life?.settlement : undefined;
  const lu = ville ? savoirsDeLaPage(ville) : null;
  return cityId && ville && lu ? { cityId, ville, lu } : null;
}

/** La ville sans ses savoirs, quand on y parle une autre langue que lui ; `null` là où tout le monde se comprend. */
function gensDIci(scene: SceneState): Ici | null {
  const cityId = villeDeLaScene(scene);
  const ville = scene.life?.settlement;
  if (!cityId || !ville?.history_present?.languages) return null;
  return { cityId, ville, lu: { forme: formeDeSociete(villeDuPresent(ville)), savoirs: [], ecole: false, lettres: "none", langue: null } };
}

const CLERCS = new Set(["cleric", "paladin"]);
/** Ce que le personnage est ici : sa guilde, les siens, son temple (une classe de foi, ou qui connaît les rites). */
function quiApprend(scene: SceneState, pc: string, cityId: string, fiche: Fiche): QuiApprend {
  const m = scene.metiers?.[pc];
  return {
    recu: new Set((m?.recu ?? []).flatMap((r) => (r.cityId === cityId ? [r.secteur] : []))),
    desNotres: (m?.communes.includes(cityId) ?? false) || (scene.maisons?.[pc]?.toits.some((t) => t.cityId === cityId) ?? false),
    duTemple: usesProficiency(fiche.sheet.skills.religion) || fiche.characterData.classes.some((c) => c.class.kind === "rule" && CLERCS.has(c.class.key)),
  };
}
const ceQuiSEnseigne = (ici: Ici, qui: QuiApprend): SavoirIci[] =>
  ici.lu.savoirs.map(({ savoir, keeper }) => ({ savoir, keeper, enseignants: enseignantsDe({ keeper, ecole: ici.lu.ecole }, savoir, qui).map((e) => ({ ...e, prixCp: prixDeLaLecon(e.par, modeste) })) }));

const prixDuScribe = (scene: SceneState): number => gageDuJour(servicesDeLaScene(scene), true) * JOURS_DU_SCRIBE;
/** Une copie de quelques lignes : la journée d'un scribe. */
const prixDeLaCopie = (scene: SceneState): number => gageDuJour(servicesDeLaScene(scene), true);
const prixDUnLivre = (scene: SceneState): number => gageDuJour(servicesDeLaScene(scene), true) * JOURS_D_UN_LIVRE;
const comprendTout = (fiche: Fiche): boolean => canCastSpell(fiche.spellcastingData?.known, fiche.sheet.grantedSpells, "comprehend-languages");
const livresDe = (sac: InventoryBlockData | undefined) => (sac?.items ?? []).flatMap((i) => (i.book && i.qty > 0 ? [{ item: i, livre: i.book }] : []));

/**
 * V4-345 — la ville où l'on arrive a gardé ce que le personnage y a porté : la
 * page ne change pas, la scène le rejoue. Sans savoir porté ici : rien.
 */
export function rejouerLesSavoirsPortes(scene: SceneState): SceneState {
  const cityId = villeDeLaScene(scene);
  const portes = Object.values(scene.etudes ?? {}).flatMap((e) => e.portes.filter((p) => p.cityId === cityId));
  if (!cityId || !scene.life || portes.length === 0) return scene;
  return { ...scene, life: { ...scene.life, settlement: avecLesSavoirsPortes(scene.life.settlement, portes) } };
}

/** Chaque minuit passé : la leçon du jour. Coût (docs/QUOTAS.md) : rien sans leçon ; sinon la bourse, et une révision du sac quand la leçon se paie. */
export async function vivreDeSesEtudes(supabase: TypedClient, p: { scene: SceneState; campaignId: string; pcEntityId: string; callerId: string; /** Sa fiche, là où les leçons de langue donnent des heures (V5-48). */ fiche?: CharacterActionContext }): Promise<Reponse> {
  const { scene, pcEntityId: pc } = p;
  const e = scene.etudes?.[pc];
  if (!e?.lecon || e.jour >= scene.time.day || scene.activeCombatId) return { scene, faits: [] };
  const r = passerLesLecons(e, { jour: scene.time.day, cityId: villeDeLaScene(scene), pris: dejaPris(scene, pc), bourseCp: e.lecon.prixCp > 0 ? await lireLaBourse(supabase, p) : 0 });
  // La bourse n'a pas pu bouger : rien n'est compté, le prochain minuit rattrapera.
  if (r.payeCp > 0 && !(await bouger(supabase, p, -r.payeCp))) return { scene, faits: [] };
  // V5-48 : sans classes, chaque journée de leçon de langue vaut huit heures auprès de quelqu'un du pays.
  const { quoi, faits: avant, jours } = e.lecon;
  const passees = r.suite?.quoi === "appris" ? jours - avant : r.suite?.quoi === "avance" ? r.suite.jours : 0;
  if (p.fiche?.competences && quoi.genre === "langue" && passees > 0) await apprendreDesJours(supabase, p.fiche, { key: cleDeLangue(quoi.langue.key), source: { kind: "teacher", level: NIVEAU_DU_PAYS }, jours: passees, depuis: scene.time.day - passees });
  return { scene: poser(scene, pc, r.etudes), faits: r.suite ? [note(phraseDeLaLecon(r.suite, nomDOutil))] : [] };
}

type Qui = QuiJoue & { fiche: Fiche };
/** « Comme quelqu'un du pays » (§2.5). */
const NIVEAU_DU_PAYS = 9;

/**
 * Ce que le personnage dit de ce qu'il apprend, lit ou transmet. Coût : rien si
 * la phrase n'en dit rien ; sinon le sac pour un livre, et la carte du monde
 * quand on l'ouvre ou qu'un savoir change de ville.
 */
export async function repondreSurLeSavoir(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }): Promise<Reponse> {
  const { scene, pcEntityId: pc } = p;
  const rien = { scene, faits: [] };
  const inscriptions = scene.activeCombatId || scene.voyage ? null : paroleDesInscriptions(p.texte);
  if (inscriptions) return lireDesInscriptions(supabase, p, inscriptions);
  const parole = scene.activeCombatId || scene.voyage ? null : paroleDuSavoir(p.texte);
  if (!parole) return rien;
  const e = scene.etudes?.[pc] ?? nouvellesEtudes(scene.time.day);
  if (parole === "arreter") return e.lecon ? { scene: poser(scene, pc, abandonner(e)), faits: [note(ETUDES_FR.abandonne(e.lecon))] } : rien;
  if (parole === "lire" || parole === "scribe") return lireUnLivre(supabase, p, e, parole === "scribe");
  if (parole === "vendre") return vendreUnLivre(supabase, p);
  // V4-375 : une langue s'apprend auprès des gens d'ici, même là où le savoir est resté simple.
  const ici = savoirsIci(scene) ?? (parole === "apprendre" && parleDUneLangue(p.texte) && savoirsNommes(p.texte).length === 0 ? gensDIci(scene) : null);
  if (!ici) return rien;
  if (parole === "porter" || parole === "remettre") return porterUnSavoir(supabase, p, e, ici, parole === "remettre");
  return parole === "demande" ? { scene, faits: [note(direCeQuiSApprend(ici, quiApprend(scene, pc, ici.cityId, p.fiche)))] } : apprendre(supabase, p, e, ici);
}

function direCeQuiSApprend(ici: Ici, qui: QuiApprend): string {
  const savoirs = ceQuiSEnseigne(ici, qui);
  return [...(savoirs.length > 0 ? savoirs.map((s) => phraseDeCeQuiSApprend(s, JOURS_D_UN_SAVOIR)) : [ETUDES_FR.rienIci]), phraseDesLettres(ici.lu)].join(" ");
}

/** Sait-il lire cette langue ? Là où chaque peuple a la sienne (V4-375), celles qu'il parle ; ailleurs, celle d'ici et celles qu'il a apprises. */
function litLaLangue(p: { scene: SceneState; pc: string; ici: Ici | null; comprend: boolean }, langue: LangueEcrite): boolean {
  // V5-48 : sans classes, on lit une langue à partir du niveau 4.
  if (compteSesLangues(p.scene, p.pc)) return p.comprend || niveauDansLaLangue(p.scene, p.pc, langue) >= LIRE_UN_LIVRE;
  const parlees = languesConnues(p.scene, p.pc);
  // V4-376 : au cran des règles, la langue d'un peuple (un livre trouvé avant de changer le réglage) n'existe plus : c'est du commun.
  if (parlees?.[0]?.key === LE_COMMUN.key && !estUneLangueDesRegles(langue.key)) return true;
  return saitLire(p.scene.etudes?.[p.pc], langue, { peupleDIci: p.ici && !parlees ? peupleDIci(p.ici.ville) : null, comprendTout: p.comprend }) || (parlees?.some((x) => x.key === langue.key) ?? false);
}

const lisibleIci = (ici: Ici, langue: LangueEcrite): boolean => seLitIci(ici.lu, ici.ville.history_present?.languages, langue);
/** V4-383 — lit-il cette langue, là où il est ? Pour les inscriptions d'un lieu où il entre. */
export const litIci = (scene: SceneState, pc: string, fiche: Fiche) => (langue: LangueEcrite): boolean => litLaLangue({ scene, pc, ici: savoirsIci(scene), comprend: comprendTout(fiche) }, langue);

/** Les langues que ses livres demandent, et qu'on lit ici. */
function languesAApprendre(p: { scene: SceneState; pc: string; comprend: boolean }, ici: Ici, livres: readonly { livre: Livre }[]): LangueEcrite[] {
  const vues = new Map(livres.filter((x) => !x.livre.read && lisibleIci(ici, x.livre.language) && !litLaLangue({ ...p, ici }, x.livre.language)).map((x) => [x.livre.language.key, x.livre.language]));
  return [...vues.values()];
}

async function apprendre(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }, e: Etudes, ici: Ici): Promise<Reponse> {
  const { scene, pcEntityId: pc } = p;
  const dit = (texte: string): Reponse => ({ scene, faits: [note(texte)] });
  const commence = (lecon: Parameters<typeof commencer>[1]): Reponse => ({ scene: poser(scene, pc, commencer({ ...e, jour: scene.time.day }, lecon)), faits: [note(ETUDES_FR.commence(lecon))] });
  const nomme = savoirsNommes(p.texte);
  const langue = parleDUneLangue(p.texte);
  const savoirs = ceQuiSEnseigne(ici, quiApprend(scene, pc, ici.cityId, p.fiche));
  const vise = savoirs.find((s) => nomme.includes(s.savoir));
  // « J'apprends la nouvelle » : une phrase ordinaire ne reçoit pas de réponse du moteur.
  if (!langue && nomme.length === 0) return /apprentissage|le[cç]ons|enseign/i.test(p.texte) ? dit(direCeQuiSApprend(ici, quiApprend(scene, pc, ici.cityId, p.fiche))) : { scene, faits: [] };
  if (e.lecon) return dit(ETUDES_FR.dejaEnLecon);
  if (dejaPris(scene, pc)) return dit(ETUDES_FR.pris);
  if (langue && nomme.length === 0) {
    // V4-375 : celles qu'on entend ici s'apprennent aussi, même sans livre.
    const possibles: LangueEcrite[] = [...languesDIciAApprendre(scene, pc), ...languesAApprendre({ scene, pc, comprend: comprendTout(p.fiche) }, ici, livresDe((await loadInventory(supabase, pc))?.data))];
    const voulue = possibles.find((x) => nommeLaLangue(p.texte, x)) ?? possibles[0];
    return voulue ? commence({ quoi: { genre: "langue", langue: voulue }, par: ici.lu.ecole ? "school" : "master", cityId: ici.cityId, jours: joursDeLaLangue(scene, pc, voulue), prixCp: prixDeLaLecon(ici.lu.ecole ? "school" : "master", modeste) }) : dit(ETUDES_FR.pasDeCeSavoir);
  }
  if (!vise) return dit(ETUDES_FR.pasDeCeSavoir);
  if (e.savoirs.some((s) => s.savoir === vise.savoir && s.cityId !== undefined)) return dit(ETUDES_FR.dejaSu);
  if (vise.keeper === "state") return dit(ETUDES_FR.savoirDEtat(vise.savoir));
  const ouverts = vise.enseignants.filter((x) => x.refus === null);
  const chez = (parLEcole(p.texte) ? ouverts.find((x) => x.par === "school") : undefined) ?? ouverts[0];
  if (!chez) return dit(ETUDES_FR.refus(vise.savoir, vise.enseignants[0]?.refus ?? "guild"));
  return commence({ quoi: { genre: "savoir", savoir: vise.savoir, garde: vise.keeper === "guild_secret" }, par: chez.par, cityId: ici.cityId, jours: JOURS_D_UN_SAVOIR, prixCp: chez.prixCp });
}

async function lireUnLivre(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }, e: Etudes, scribe: boolean): Promise<Reponse> {
  const { scene, pcEntityId: pc } = p;
  const dit = (texte: string): Reponse => ({ scene, faits: [note(texte)] });
  const sac = await loadInventory(supabase, pc);
  const livres = livresDe(sac?.data);
  // Un livre ordinaire se lit au récit : le moteur n'a rien à en dire.
  if (!sac || livres.length === 0) return scribe ? dit(ETUDES_FR.pasDeLivre) : { scene, faits: [] };
  const aLire = livres.find((x) => !x.livre.read);
  if (!aLire) return dit(ETUDES_FR.dejaLu);
  const ici = savoirsIci(scene);
  const traduit = ici !== null && lisibleIci(ici, aLire.livre.language);
  const seul = litLaLangue({ scene, pc, ici, comprend: comprendTout(p.fiche) }, aLire.livre.language);
  if (!seul && !scribe) return dit(ETUDES_FR.illisible(aLire.livre.language, traduit));
  if (!seul && !traduit) return dit(ici && seTraduitIci(ici.lu) ? ETUDES_FR.langueMorte(aLire.livre.language) : ETUDES_FR.scribeInconnu);
  const prix = seul ? 0 : prixDuScribe(scene);
  if (prix > 0 && (await lireLaBourse(supabase, p)) < prix) return dit(ETUDES_FR.bourseDuScribe(prix));

  const carte = await lireLaCarte(supabase, p.worldId);
  const resume = carte?.map.history;
  const lieu = lieuxDuResume(resume).find((l) => l.id === aLire.livre.from);
  const porte = carte && resume && lieu ? ceQuePorte(lieu, carte.map.world, resume) : null;
  if (!porte || !lieu) return dit(ETUDES_FR.livreMuet);
  if (prix > 0 && !(await bouger(supabase, p, -prix))) return { scene, faits: [] };

  let suite = poser(scene, pc, porte.kind === "knowledge" ? apprendreLeSavoir(e, { savoir: porte.knowledge, garde: false, jour: scene.time.day }) : e);
  let apprend: string;
  let nom = nomDuLivreLu(porte);
  if (porte.kind === "knowledge") apprend = ETUDES_FR.luUnSavoir(porte.knowledge);
  else if (porte.kind === "spell") {
    // V5-38 : plus personne ne le sait lancer ; l'étudier dans ces pages, c'est le rendre au monde.
    const sort = resume!.present!.spells!.found.find(([cle]) => cle === porte.spell)!;
    nom = nomDuLivreLu(porte, sort[1]);
    apprend = ETUDES_FR.luUnSort(sort[1], sort[5], sort[3]);
  } else if (porte.kind === "recipe") {
    const registre = scene.savoir ?? REGISTRE_VIDE;
    const recette = await recetteADonner(supabase, { rulesetId: p.fiche.rulesetId, graine: deriveSeed(carte!.map.world.seed, "livre-de-recettes", lieu.id), connues: registre.recettes });
    if (recette) {
      suite = { ...suite, savoir: retenirLaRecette(registre, recette.cle) };
      nom = nomDuLivreLu(porte, recette.nom);
    }
    apprend = ETUDES_FR.luUneRecette(recette?.nom ?? null);
  } else apprend = ETUDES_FR.luUnFait(await lieuDUneChronique(supabase, { ...p, siteId: lieu.anchorSiteId, jour: scene.time.day }));

  // Relu : payer le scribe a changé la bourse, dans le même bloc.
  const frais = prix > 0 ? await loadInventory(supabase, pc) : sac;
  if (!frais) return { scene, faits: [] };
  const items = frais.data.items.map((i) => (i.id === aLire.item.id && "label" in i ? { ...i, label: nom, book: { ...aLire.livre, read: porte } } : i));
  const ecrit = await writeInventory(supabase, frais, { ...frais.data, items }, p.callerId);
  if ("error" in ecrit) console.error("Livre lu, mais non retenu dans le sac", pc, ecrit.error);
  return { scene: suite, faits: [...(prix > 0 ? [note(ETUDES_FR.scribePaye(prix))] : []), note(apprend)] };
}

/**
 * V4-383 — les inscriptions d'un lieu d'aventure : les lire sur place, les
 * recopier sans les comprendre, et faire lire sa copie là où l'on trouve un
 * scribe. Ce qu'elles disent n'est lu de l'histoire qu'une fois compris
 * (règle 5). Coût : la carte du monde, à la demande.
 */
async function lireDesInscriptions(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }, geste: ParoleDesInscriptions): Promise<Reponse> {
  const { scene, pcEntityId: pc } = p;
  const dit = (texte: string): Reponse => ({ scene, faits: [note(texte)] });
  const e = scene.etudes?.[pc] ?? nouvellesEtudes(scene.time.day);
  const copies = e.copies ?? [];
  // V4-407 : celle d'un objet du sac, si la phrase le nomme ou s'il n'y a rien d'autre à lire en ville.
  if (geste !== "copier") {
    const surObjet = await lireSurUnObjet(supabase, {
      worldId: p.worldId, campaignId: p.campaignId, entityId: pc, userId: p.callerId, rulesetId: p.fiche.rulesetId, texte: p.texte, seul: copies.length === 0 && villeDeLaScene(scene) !== null, lit: litIci(scene, pc, p.fiche), scribe: geste === "scribe",
      payer: async (langue) => {
        const ici = savoirsIci(scene);
        if (!ici || !lisibleIci(ici, langue)) return null;
        const prix = prixDeLaCopie(scene);
        return (await lireLaBourse(supabase, p)) >= prix && (await bouger(supabase, p, -prix)) ? prix : false;
      },
    });
    if (surObjet) return dit(surObjet);
  }
  const carte = await lireLaCarte(supabase, p.worldId);
  const lieux = carte && lesLanguesComptent(carte.map.world) ? lieuxDuResume(carte.map.history) : [];
  // Là où tout le monde se comprend, le récit les lit comme avant.
  if (!carte || lieux.length === 0) return { scene, faits: [] };
  const lit = litIci(scene, pc, p.fiche);
  const devant = lieux.find((l) => pageConnue(carte.map, l) === scene.locationId);
  const langue = devant ? langueDuLieu(devant, carte.map.world, carte.map.history!) : null;
  const reveler = async (id: string): Promise<string[]> => {
    const lieu = lieux.find((l) => l.id === id);
    const preuve = lieu ? await preuveDuLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, carte, lieu }) : [];
    return preuve.length > 0 ? preuve : [note(ETUDES_FR.inscriptionBanale)];
  };
  if (devant && langue && geste !== "scribe") {
    const vue = lireLInscription({ langue, dit: devant.id }, lit);
    if (vue.lue) return { scene, faits: await reveler(vue.dit) };
    if (geste === "lire") return dit(ETUDES_FR.inscriptionIllisible(langue));
    const suite = [...copies.filter((c) => c.from !== devant.id), { from: devant.id, nom: devant.name.slice(0, 200), language: langue }].slice(-12);
    return { scene: poser(scene, pc, { ...e, copies: suite }), faits: [note(ETUDES_FR.inscriptionCopiee(devant.name, langue))] };
  }
  if (copies.length === 0) return geste === "scribe" ? dit(ETUDES_FR.pasDeCopie) : { scene, faits: [] };
  const ici = savoirsIci(scene);
  const lisible = copies.find((c) => lit(c.language));
  // V4-381 : une langue morte ne se rend que là où l'on prie, ou enseigne, dans cette langue.
  const rendue = ici ? copies.find((c) => lisibleIci(ici, c.language)) : undefined;
  const copie = lisible ?? rendue ?? copies[0]!;
  if (!lisible && (geste !== "scribe" || !rendue)) return dit(geste === "scribe" ? (ici && seTraduitIci(ici.lu) ? ETUDES_FR.copieMorte(copie.language) : ETUDES_FR.scribeInconnu) : ETUDES_FR.inscriptionIllisible(copie.language));
  const prix = lisible ? 0 : prixDeLaCopie(scene);
  if (prix > 0 && (await lireLaBourse(supabase, p)) < prix) return dit(ETUDES_FR.bourseDuScribe(prix));
  if (prix > 0 && !(await bouger(supabase, p, -prix))) return { scene, faits: [] };
  return { scene: poser(scene, pc, { ...e, copies: copies.filter((c) => c !== copie) }), faits: [...(prix > 0 ? [note(ETUDES_FR.copieRendue(prix))] : []), ...(await reveler(copie.from))] };
}

/** Ce qu'on peut donner à cette ville : le savoir que la phrase nomme, sinon le premier qu'elle n'a pas. */
function savoirAPorter(e: Etudes, ici: Ici, texte: string, livres: readonly { livre: Livre }[], livre: boolean): Etudes["savoirs"][number] | undefined {
  const dansUnLivre = new Set(livres.flatMap((x) => (x.livre.read?.kind === "knowledge" ? [x.livre.read.knowledge] : [])));
  const tenus = e.savoirs.filter((s) => !livre || dansUnLivre.has(s.savoir));
  const nomme = savoirsNommes(texte);
  const possibles = nomme.length > 0 ? tenus.filter((s) => nomme.includes(s.savoir)) : tenus;
  return possibles.find((s) => !ici.lu.savoirs.some((x) => x.savoir === s.savoir)) ?? possibles[0];
}

async function porterUnSavoir(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }, e: Etudes, ici: Ici, parLivre: boolean): Promise<Reponse> {
  const { scene, pcEntityId: pc } = p;
  const dit = (texte: string): Reponse => ({ scene, faits: [note(texte)] });
  const sac = parLivre ? await loadInventory(supabase, pc) : null;
  const s = savoirAPorter(e, ici, p.texte, livresDe(sac?.data), parLivre);
  if (!s) return parLivre || savoirsNommes(p.texte).length > 0 ? dit(ETUDES_FR.rienAPorter) : { scene, faits: [] };
  const tenuIci = ici.lu.savoirs.find((x) => x.savoir === s.savoir);
  if (tenuIci && (tenuIci.keeper === "state" || tenuIci.keeper === "guild_secret")) {
    // Le livrer là même où on le garde : la loi d'ici en juge (§8.3).
    const pris = await prisDansLOmbre(supabase, { campaignId: p.campaignId, pcEntityId: pc, sessionEventId: p.sessionEventId, scene, delit: "smuggling", grave: false });
    return { scene: pris.scene, faits: [note(ETUDES_FR.interdit(s.savoir))] };
  }
  const [carte, calendrier] = await Promise.all([lireLaCarte(supabase, p.worldId), getCalendar(supabase, p.worldId)]);
  const site = carte?.map.world.sites.find((x) => x.id === ici.ville.siteId);
  const reunit = villeDuSavoirDeLaPage(ici.ville, { riviere: site?.river === true, villesDeLEtat: site?.stateId ? carte!.map.world.sites.filter((x) => x.stateId === site.stateId).length : 1 });
  const issue = issueDuPassage({ porteur: parLivre ? "book" : "person", keeper: null, deja: tenuIci !== undefined, admise: () => ceQuiManque(reunit, s.savoir) === null });
  if (issue === "deja") return dit(ETUDES_FR.dejaIci(s.savoir));
  if (issue !== "prend") return dit(ETUDES_FR.manque(s.savoir, ceQuiManque(reunit, s.savoir) ?? "population"));

  const prime = primeDuSavoir(gageDuJour(servicesDeLaScene(scene), true), s.garde);
  if (!(await bouger(supabase, p, prime))) return { scene, faits: [] };
  if (parLivre) await sortirLeLivre(supabase, p, (x) => x.read?.kind === "knowledge" && x.read.knowledge === s.savoir);
  const an = saisonDeLaSimulation(scene.time.day, calendrier)?.annee ?? carte?.map.history?.presentYear ?? 0;
  let suite = rejouerLesSavoirsPortes(poser(scene, pc, { ...e, portes: [...e.portes, { cityId: ici.cityId, savoir: s.savoir, jour: scene.time.day, an }].slice(-60) }));
  await retenirLeGeste(supabase, p, ici.cityId, "service_rendu", ETUDES_FR.hautFait(s.savoir));
  const faits = [note(ETUDES_FR.prend(s.savoir, prime, parLivre))];
  if (s.cityId && s.cityId !== ici.cityId && lApprennent(s.garde, deriveSeed(scene.time.day, "savoir-livre", pc, s.cityId, s.savoir) % 100)) {
    const r = await ceuxQuiLeGardaient(supabase, { ...p, scene: suite }, s.cityId, s.savoir);
    suite = r.scene;
    faits.push(...r.faits);
  }
  return { scene: suite, faits };
}

/** Un livre ancien se vend partout où l'on lit ; un traité lu, lui, se remet à la ville (`porterUnSavoir`). */
async function vendreUnLivre(supabase: TypedClient, p: Qui & { scene: SceneState }): Promise<Reponse> {
  const { scene } = p;
  const livres = livresDe((await loadInventory(supabase, p.pcEntityId))?.data).filter((x) => x.livre.read?.kind !== "knowledge");
  const vendu = livres.find((x) => !x.livre.read) ?? livres[0];
  // Un livre ordinaire : le négoce en répond.
  if (!vendu) return { scene, faits: [] };
  const ici = savoirsIci(scene);
  if (!ici || !seTraduitIci(ici.lu)) return { scene, faits: [note(ETUDES_FR.acheteurInconnu)] };
  const prix = prixDUnLivre(scene);
  if (!(await bouger(supabase, p, prix))) return { scene, faits: [] };
  await sortirLeLivre(supabase, p, (_, id) => id === vendu.item.id);
  return { scene, faits: [note(ETUDES_FR.livreVendu("label" in vendu.item ? vendu.item.label : "livre ancien", prix))] };
}

/** Le livre quitte le sac. La bourse vient de bouger : le sac se relit. */
async function sortirLeLivre(supabase: TypedClient, p: Qui, lequel: (livre: Livre, id: string) => boolean): Promise<void> {
  const sac = await loadInventory(supabase, p.pcEntityId);
  const lui = livresDe(sac?.data).find((x) => lequel(x.livre, x.item.id));
  if (!sac || !lui) return;
  const ecrit = await writeInventory(supabase, sac, { ...sac.data, items: sac.data.items.filter((i) => i.id !== lui.item.id) }, p.callerId);
  if ("error" in ecrit) console.error("Livre donné, mais resté au sac", p.pcEntityId, ecrit.error);
}

async function retenirLeGeste(supabase: TypedClient, p: Qui & { scene: SceneState }, placeId: string, kind: "service_rendu" | "trahison", phrase: string): Promise<void> {
  if (!p.sessionEventId) return;
  const surPlace = kind === "service_rendu";
  await ecrireHautsFaits(
    supabase,
    { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId, pcName: p.pcName, placeId, hour: p.scene.time.day * 24 + p.scene.time.hour, presentIds: surPlace ? presentsIci(p.scene).map((x) => x.entityId) : [], anonymousWitnesses: 1 },
    [{ kind, gravity: "notable", victimId: null, victimeTemoin: false, phrase }]
  );
}

/** La guilde lésée l'apprend : une trahison dans sa ville, et la garde y attend le personnage si sa loi le punit. Une lecture : la page de cette ville. */
async function ceuxQuiLeGardaient(supabase: TypedClient, p: Qui & { scene: SceneState }, cityId: string, savoir: Savoir): Promise<Reponse> {
  const [[bloc], [page]] = await Promise.all([listBlocksByTypeForEntities(supabase, [cityId], "settlement"), listEntitiesByIds(supabase, [cityId])]);
  const lue = zSettlementBlockData.safeParse(bloc?.data);
  if (!lue.success) return { scene: p.scene, faits: [] };
  await retenirLeGeste(supabase, p, cityId, "trahison", ETUDES_FR.trahison(savoir));
  const affaire = affaireDuDelit(loiDeLaVille(lue.data), "smuggling", { gravite: "notable", heure: p.scene.time.day * 24 + p.scene.time.hour, lieuId: null });
  return { scene: affaire ? { ...p.scene, justice: retenirLAffaire(p.scene.justice, cityId, affaire) } : p.scene, faits: [note(ETUDES_FR.denonce(page?.name ?? "la ville d'où il vient", affaire !== null))] };
}

/**
 * La carte « Ton savoir ». Coût (docs/QUOTAS.md) : la scène ; la fiche et le sac
 * en plus, seulement là où il y a de quoi apprendre, ou un savoir déjà tenu. Lue
 * à l'ouverture du volet, jamais en sondage.
 */
export async function lireTonSavoir(supabase: TypedClient, p: { campaignId: string; userId: string; locale: Locale }): Promise<LigneDuSavoir[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const pc = qui.entityId;
  const ici = savoirsIci(scene);
  const etudes = scene.etudes?.[pc];
  // V5-38 : ce que la ville tient de son histoire. C'est sur sa page, que la scène porte déjà sauf dans la rue (un bloc de plus).
  const sorts = sortsEnseignes(await villeOuLOnEst(supabase, scene));
  if (!ici && !etudes && sorts.sorts.length === 0) return [];
  const fiche = await resolveCharacterActionContext(supabase, pc, p.campaignId, p.locale);
  if (!fiche) return [];
  const comprend = comprendTout(fiche);
  const anciens = livresDe(fiche.inventoryData);
  const venteCp = ici && seTraduitIci(ici.lu) ? prixDUnLivre(scene) : null;
  const livres = anciens.map(({ item, livre }): LivreDuSac => ({ livre, nom: "label" in item ? item.label : "Livre ancien", lisible: litLaLangue({ scene, pc, ici, comprend }, livre.language), scribeCp: ici && lisibleIci(ici, livre.language) ? prixDuScribe(scene) : null, venteCp }));
  const cityId = villeDeLaScene(scene) ?? (sorts.sorts.length > 0 ? scene.locationId : null);
  const ids = [...new Set([...(cityId ? [cityId] : []), ...(etudes?.lecon ? [etudes.lecon.cityId] : [])])];
  const noms = new Map((ids.length > 0 ? await listEntitiesByIds(supabase, ids) : []).map((x) => [x.id, x.name]));
  const villeDe = (id: string) => noms.get(id) ?? "Une ville";
  const magie = fiche.competences?.magie !== undefined;
  const grimoires = magie ? await sortsDesGrimoires(supabase, qui.worldId, anciens.flatMap(({ livre }) => (livre.read?.kind === "spell" ? [livre.read.spell] : []))) : [];
  const connus = new Set((fiche.spellcastingData?.known ?? []).flatMap((k) => (k.ref.kind === "rule" ? [k.ref.key] : [])));
  return [...(magie ? lignesDesSorts({ ville: cityId ? villeDe(cityId) : "", ici: sorts, grimoires, connus, jourCp: prixDeLaLecon("master", modeste) }) : []), ...lignesDuSavoir({
    etudes,
    livres,
    copies: (etudes?.copies ?? []).map((c) => ({ nom: c.nom, langue: c.language, lisible: litLaLangue({ scene, pc, ici, comprend }, c.language), scribeCp: ici && lisibleIci(ici, c.language) ? prixDeLaCopie(scene) : null })),
    villeDe,
    ici: ici && {
      nom: villeDe(ici.cityId),
      savoirs: ceQuiSEnseigne(ici, quiApprend(scene, pc, ici.cityId, fiche)),
      lettres: ici.lu,
      jours: JOURS_D_UN_SAVOIR,
      langues: languesAApprendre({ scene, pc, comprend }, ici, anciens),
      prixLangueCp: prixDeLaLecon(ici.lu.ecole ? "school" : "master", modeste),
    },
  })];
}

/** Le nom et le coût des sorts qu'un grimoire garde, d'après l'histoire du monde ; la carte ne se lit que si le sac en a un. */
async function sortsDesGrimoires(supabase: TypedClient, worldId: string, cles: readonly string[]): Promise<SortDuMonde[]> {
  if (cles.length === 0) return [];
  const trouves = (await lireLaCarte(supabase, worldId))?.map.history?.present?.spells?.found ?? [];
  return trouves.flatMap(([cle, nom, cout]): SortDuMonde[] => (cles.includes(cle) ? [[cle, nom, cout]] : []));
}
