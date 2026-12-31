import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { yearLength } from "@/src/core/calendar/sortKey";
import type { GenreDeToit } from "@/src/core/economie/logement";
import { gageDuJour, villeDesServices } from "@/src/core/economie/services";
import { SUPPLIQUE } from "@/src/core/worldgen/contestation";
import {
  engagementsOuverts, faireSesJournees, frauder, habiteIci, JOURS_DU_SERVICE, nouveauxDevoirs, paroleDeDevoir, passerLesJours, payerLImpot, payerUnRemplacant, prixDuSoinCp, quitterLeService, refuserLAppel, sEngager, servir, soldeDe, soudoyerLePercepteur,
  type JourneeEnVille,
} from "@/src/core/rules/devoirs";
import type { Devoirs } from "@/src/core/rules/devoirsEtat";
import type { SceneState } from "@/src/core/rules/scene";
import { regimeDeLaVie, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { haute, portesDuSoin, soinsOuverts, type PorteDuSoin } from "@/src/core/worldgen/finances";
import { appartenanceIci, financesDeLaPage, villeDevantLaLoiDeLaPage, villeQuiSoigneDeLaPage } from "@/src/core/worldgen/financesEnVille";
import { foiEcrite, lireLaFoi } from "@/src/core/worldgen/lieuxDeCulte";
import { gardeAchetable, loiDeLaVille } from "@/src/core/worldgen/loi";
import { droitsDe, type Appartenance } from "@/src/core/worldgen/regimeAxes";
import { DEVOIRS_FR, lignesDesDevoirs, phraseDeLaSolde, phraseDeLaSuite, phraseDesPortes, phraseDuDelit, phraseDuPercepteur, type LigneDeDevoir } from "@/src/i18n/devoirsFr";
import { phraseDeLaDepense, phraseDeLImpot, phraseDesArmesIci } from "@/src/i18n/financesFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { convalescenceEnBase } from "@/src/server/services/afflictions";
import { changeHp, type CharacterActionContext } from "@/src/server/services/characterActions";
import { prisDansLOmbre } from "@/src/server/services/justice";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { serverRng } from "@/src/server/services/rng";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-342 (`specs/societes.md` §7.8) — l'impôt, l'appel aux armes et le soin en
 * jeu, côté serveur. Les règles vivent dans `rules/devoirs.ts` (les mêmes pour
 * un PNJ), l'état dans la scène : « Annuler ce tour » le remet. Rien n'arrive
 * dans une ville dont la page ne porte pas les finances de son État.
 */

type Fiche = Pick<CharacterActionContext, "characterData" | "hitDiceTotals" | "sheet" | "activeEffects">;
type Qui = Pick<QuiJoue, "campaignId" | "worldId" | "pcEntityId" | "callerId" | "sessionEventId"> & { fiche: Fiche };

const note = (texte: string): string => dire({ sorte: "note", texte });
const poser = (scene: SceneState, pcEntityId: string, d: Devoirs): SceneState => ({ ...scene, devoirs: { ...(scene.devoirs ?? {}), [pcEntityId]: d } });

/** Là où il tient un logis : loué, à soi, ou celui d'une maison qui l'a ouvert. */
function residenceDe(scene: SceneState, pc: string): string | null {
  const l = scene.logis?.[pc];
  if (l && l.toit !== "street" && l.toit !== "inn") return l.cityId;
  return scene.maisons?.[pc]?.toits[0]?.cityId ?? null;
}

/** Sa foi est-elle de celles qu'on suit ici au grand jour ? Une lecture : l'infobox du personnage. */
async function estFidele(supabase: TypedClient, pc: string, ville: SettlementBlockData): Promise<boolean> {
  const fois = ville.history_present?.faiths ?? [];
  if (fois.length === 0) return false;
  const entries = (await listBlocksByTypeForEntities(supabase, [pc], "infobox")).flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? []);
  const sienne = lireLaFoi(foiEcrite(entries), fois);
  return sienne !== null && sienne.status !== null && sienne.status !== "hidden";
}

const jourDeVieCp = (scene: SceneState, pc: string): number => {
  const vie = scene.trainDeVie?.[pc];
  return SERVICES_SRD.trainDeVieCp[vie?.vecu ?? vie?.palier ?? "modeste"];
};

/** Ce que le personnage est ici, selon ce que le régime tient pour appartenir, et le toit qu'il y tient. */
export async function appartenanceDuPersonnage(supabase: TypedClient, scene: SceneState, p: { pc: string; cityId: string; ville: SettlementBlockData }): Promise<{ appartenance: Appartenance; toit: GenreDeToit | null }> {
  const { pc, cityId, ville } = p;
  const loi = villeDevantLaLoiDeLaPage(ville);
  const toit = scene.logis?.[pc]?.cityId === cityId ? scene.logis[pc]!.toit : null;
  const d = scene.devoirs?.[pc];
  const appartenance = appartenanceIci(loi.regime.belonging, {
    habite: habiteIci(d, cityId, scene.time.day),
    alliance: scene.maisons?.[pc]?.toits.some((t) => t.cityId === cityId) ?? false,
    jure: d?.service?.genre === "sworn" && d.service.cityId === cityId,
    fidele: loi.regime.belonging === "faith" && (await estFidele(supabase, pc, ville)),
    proprietaire: toit === "own" || (scene.fonctions?.[pc] ?? []).some((t) => t.fonction.genre === "owner" && t.fonction.cityId === cityId && (t.fonction.objet === "house" || t.fonction.objet === "shop" || t.fonction.objet === "land")),
  });
  return { appartenance, toit };
}

/** La ville où il est, si l'on y compte ainsi ; `null` en route, en combat, ou au réglage « simple ». */
async function laJourneeIci(supabase: TypedClient, scene: SceneState, p: Pick<Qui, "pcEntityId"> & { fiche?: Fiche }): Promise<(JourneeEnVille & { ville: SettlementBlockData }) | null> {
  const cityId = villeDeLaScene(scene);
  const ville = cityId ? scene.life?.settlement : undefined;
  const finances = ville ? financesDeLaPage(ville) : null;
  if (!cityId || !ville || !finances) return null;
  const pc = p.pcEntityId;
  const loi = villeDevantLaLoiDeLaPage(ville);
  const { appartenance, toit } = await appartenanceDuPersonnage(supabase, scene, { pc, cityId, ville });
  const vie = scene.trainDeVie?.[pc];
  return {
    ville,
    cityId,
    finances,
    guerre: ville.history_present?.war ?? null,
    maisonRefuse: (ville.history_present?.politics?.contests ?? []).some((c) => c.degree >= SUPPLIQUE && (c.group.startsWith("house:") || c.group === "class:owners")),
    personne: {
      droits: droitsDe(loi, { appartenance }),
      desNotres: appartenance === "ours",
      aUnRang: (vie?.vecu ?? vie?.palier) === "aristocratique",
      clerge: p.fiche?.characterData.classes.some((c) => c.class.kind === "rule" && c.class.key === "cleric") ?? false,
      possedeLaTerre: toit === "own",
      travailleLaTerre: toit === "rent",
    },
    jourCp: jourDeVieCp(scene, pc),
  };
}

/** Un manquement vu : la garde vient selon la loi d'ici, ou l'on s'en souvient seulement. */
async function manquer(supabase: TypedClient, p: Qui, scene: SceneState, delit: "fraud" | "desertion" | "perjury", texte?: string): Promise<{ scene: SceneState; faits: string[] }> {
  const suite = await prisDansLOmbre(supabase, { campaignId: p.campaignId, pcEntityId: p.pcEntityId, sessionEventId: p.sessionEventId, scene, delit, grave: delit !== "fraud" });
  return { scene: suite.scene, faits: [...(texte ? [note(texte)] : []), ...(texte && !suite.poursuivi ? [] : [note(phraseDuDelit(delit, suite.poursuivi))])] };
}

/**
 * Chaque minuit passé. Coût (docs/QUOTAS.md) : rien les tours sans minuit, ni
 * dans un monde simple pour qui n'a pas de devoirs ; sinon le calendrier, une
 * révision du sac quand une solde tombe, et l'infobox là où l'appartenance se
 * juge à la foi.
 */
export async function vivreSesDevoirs(supabase: TypedClient, p: Qui & { scene: SceneState }): Promise<{ scene: SceneState; faits: string[] }> {
  const { pcEntityId: pc } = p;
  const jour = p.scene.time.day;
  const avant = p.scene.devoirs?.[pc];
  if ((avant && avant.jour >= jour) || p.scene.activeCombatId) return { scene: p.scene, faits: [] };
  const ici = await laJourneeIci(supabase, p.scene, p);
  if (!ici && !avant) return { scene: p.scene, faits: [] };
  const r = passerLesJours(avant ?? nouveauxDevoirs(Math.max(0, jour - 1)), { jour, residence: residenceDe(p.scene, pc), ici, joursParAn: yearLength(await getCalendar(supabase, p.worldId)) || 365 });
  // La bourse n'a pas pu bouger : rien n'est compté, le prochain minuit rattrapera.
  if (r.recuCp > 0 && !(await bouger(supabase, p, r.recuCp))) return { scene: p.scene, faits: [] };
  let scene = poser(p.scene, pc, r.devoirs);
  const faits = r.recuCp > 0 ? [note(phraseDeLaSolde(r.recuCp))] : [];
  for (const s of r.suites) {
    if (s.quoi === "delit") {
      const suite = await manquer(supabase, p, scene, s.delit);
      scene = suite.scene;
      faits.push(...suite.faits);
    } else if (s.quoi === "impot_du") {
      if (ici) faits.push(note(phraseDuPercepteur(ici.finances, s.impot, jour)));
    } else faits.push(note(phraseDeLaSuite(s, jour)));
  }
  return { scene, faits };
}

/**
 * Ce que le personnage répond au pouvoir, ou demande à qui soigne. Coût : rien
 * si la phrase n'en dit rien ou si rien ne l'attend ; sinon la bourse quand on
 * paie, et l'infobox du personnage quand un temple est en jeu.
 */
export async function repondreAuPouvoir(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene, pcEntityId: pc } = p;
  const rien = { scene, faits: [] };
  const parole = scene.activeCombatId || scene.voyage ? null : paroleDeDevoir(p.texte);
  if (!parole) return rien;
  const ici = await laJourneeIci(supabase, scene, p);
  if (!ici) return rien;
  const jour = scene.time.day;
  const d = scene.devoirs?.[pc] ?? nouveauxDevoirs(jour);
  const dit = (devoirs: Devoirs, texte: string) => ({ scene: poser(scene, pc, devoirs), faits: [note(texte)] });
  const seulement = (texte: string) => ({ scene, faits: [note(texte)] });
  /** L'argent d'abord : sans lui, rien n'a eu lieu. */
  const paye = async (cp: number, devoirs: Devoirs, texte: string) => ((await bouger(supabase, p, -cp)) ? dit(devoirs, texte) : rien);
  const duIci = d.impot?.cityId === ici.cityId;
  const appelIci = d.appel?.cityId === ici.cityId;
  const loi = () => loiDeLaVille(ici.ville, regimeDeLaVie(scene.life!));

  switch (parole) {
    case "demande":
      return seulement([phraseDeLImpot(ici.finances), phraseDesArmesIci(ici.finances), phraseDeLaDepense(ici.finances)].join(" "));
    case "payer": {
      const r = duIci ? payerLImpot(d, await lireLaBourse(supabase, p)) : null;
      if (!r) return rien;
      return r.payeCp === 0 && r.devoirs === d ? seulement(DEVOIRS_FR.impotTropCher(d.impot!.montantCp)) : paye(r.payeCp, r.devoirs, DEVOIRS_FR.impotPaye(r.payeCp));
    }
    case "travailler": {
      const r = duIci ? faireSesJournees(d) : null;
      return r ? dit(r, DEVOIRS_FR.auTravail(r.impot!.jours - r.impot!.faits)) : rien;
    }
    case "frauder": {
      const r = duIci ? frauder(d, { zele: loi().zele, tirage: serverRng.nextInt(1_000) / 1_000 }) : null;
      if (!r) return rien;
      return r.pris ? manquer(supabase, p, poser(scene, pc, r.devoirs), "fraud", DEVOIRS_FR.fraudeVaine) : dit(r.devoirs, DEVOIRS_FR.fraudeReussie);
    }
    case "soudoyer": {
      const r = duIci ? soudoyerLePercepteur(d, { collector: ici.finances.collector, gardeAchetable: gardeAchetable(loi()), bourseCp: await lireLaBourse(supabase, p) }) : null;
      if (!r) return rien;
      if (r.issue === "bourse") return seulement(DEVOIRS_FR.impotTropCher(Math.round(d.impot!.montantCp / 2)));
      return r.issue === "pris" ? manquer(supabase, p, poser(scene, pc, r.devoirs), "fraud", DEVOIRS_FR.percepteurHonnete) : paye(r.payeCp, r.devoirs, DEVOIRS_FR.percepteurAchete(r.payeCp));
    }
    case "servir": {
      const r = appelIci ? servir(d, jour) : null;
      return r ? dit(r, DEVOIRS_FR.sert) : rien;
    }
    case "remplacant": {
      if (!appelIci) return rien;
      const gageCp = gageDuJour(villeDesServices(ici.ville), false);
      const r = payerUnRemplacant(d, { commerce: haute({ valeurs: villeDevantLaLoiDeLaPage(ici.ville).valeurs }, "commerce"), bourseCp: await lireLaBourse(supabase, p), gageCp });
      if (r === null) return rien;
      if (r === "usage") return seulement(DEVOIRS_FR.pasDeRemplacant);
      return r === "bourse" ? seulement(DEVOIRS_FR.pasDeQuoiPayer(gageCp * JOURS_DU_SERVICE)) : paye(r.payeCp, r.devoirs, DEVOIRS_FR.remplace(r.payeCp));
    }
    case "refuser": {
      const r = appelIci ? refuserLAppel(d) : null;
      return r ? manquer(supabase, p, poser(scene, pc, r.devoirs), r.delit) : rien;
    }
    case "s_engager": {
      if (d.service) return seulement(DEVOIRS_FR.dejaEngage);
      const genre = engagementsOuverts(ici)[0];
      // On ne prend un serment que de qui l'on voit vivre là ; un étranger peut vendre son bras.
      if (!genre || (genre === "sworn") !== /\b(?:serment|jure|jurer|fid[ée]lit[ée])/i.test(p.texte) || (genre === "sworn" && d.habite?.cityId !== ici.cityId)) return seulement(DEVOIRS_FR.personneNEngage);
      const soldeCp = soldeDe(genre, gageDuJour(villeDesServices(ici.ville), true));
      return dit(sEngager(d, genre, { cityId: ici.cityId, jour, soldeCp }), DEVOIRS_FR.engage[genre](soldeCp));
    }
    case "quitter": {
      const r = d.service?.cityId === ici.cityId ? quitterLeService(d) : null;
      if (!r) return rien;
      const sans = poser(scene, pc, r.devoirs);
      if (r.delit === null) return { scene: sans, faits: [note(r.service.duCp > 0 ? DEVOIRS_FR.quitteSansSolde : DEVOIRS_FR.quitte[r.service.genre])] };
      return manquer(supabase, p, sans, r.delit, DEVOIRS_FR.quitte[r.service.genre]);
    }
    case "soin":
      return seFaireSoigner(supabase, p, ici, d);
  }
}

const NOMS_DES_PORTES: readonly (readonly [PorteDuSoin, RegExp])[] = [
  ["temple", /\b(?:temple|pretre\w*|clerge|chapelle)\b/],
  ["school", /\b(?:ecole|medecins?)\b/],
  ["healer", /\b(?:guerisseu\w*|rebouteu\w*|metier de guerir)\b/],
  ["kin", /\b(?:les miens|ma famille|la maison|chez moi)\b/],
  ["magic", /\b(?:sort|magie|mage)\b/],
];
const porteNommee = (texte: string): PorteDuSoin | null => {
  const t = texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return NOMS_DES_PORTES.find(([, r]) => r.test(t))?.[0] ?? null;
};
/** Un prix annoncé vaut jusqu'au lendemain. */
const JOURS_D_UN_PRIX = 1;

/**
 * Les prix d'abord, le soin ensuite : la première demande dit les portes et ce
 * qu'elles coûtent, la suivante l'accepte. Ce que la porte soigne suit les
 * règles : la valeur d'un dé de vie (deux à l'école), une fois par jour, et la
 * sauvegarde de convalescence contre une contagion.
 */
async function seFaireSoigner(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }, ici: JourneeEnVille & { ville: SettlementBlockData }, d: Devoirs): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene, pcEntityId: pc } = p;
  const jour = scene.time.day;
  const seulement = (texte: string) => ({ scene, faits: [note(texte)] });
  if (d.soin?.jour === jour) return seulement(DEVOIRS_FR.dejaSoigne);
  const ville = villeQuiSoigneDeLaPage(ici.ville);
  const auxFideles = portesDuSoin(ville).some((s) => s.porte === "temple" && s.pour === "faithful");
  const fidele = auxFideles && (await estFidele(supabase, pc, ici.ville));
  const portes = soinsOuverts({ parente: scene.maisons?.[pc]?.toits.some((t) => t.cityId === ici.cityId) ?? false, fidele }, ville).map((soin) => ({ soin, prixCp: prixDuSoinCp(soin.prix, ici.jourCp) }));
  const nommee = porteNommee(p.texte);
  if (nommee === "temple" && auxFideles && !fidele) return seulement(DEVOIRS_FR.templeFerme);
  if (nommee && !portes.some((x) => x.soin.porte === nommee)) return seulement(DEVOIRS_FR.porteAbsente);
  if (portes.length === 0) return seulement(DEVOIRS_FR.personneNeSoigne);
  const annonce = d.soin?.annonce;
  if (annonce?.cityId !== ici.cityId || jour - annonce.jour > JOURS_D_UN_PRIX) {
    return { scene: poser(scene, pc, { ...d, soin: { ...d.soin, annonce: { cityId: ici.cityId, jour } } }), faits: [note(phraseDesPortes(portes, auxFideles && !fidele))] };
  }
  const choisie = nommee ? portes.find((x) => x.soin.porte === nommee)! : portes.filter((x) => x.prixCp !== null).sort((a, b) => a.prixCp! - b.prixCp!)[0];
  if (!choisie || choisie.prixCp === null) return seulement(DEVOIRS_FR.sort);
  const etat = await getEntityRuntimeState(supabase, pc, p.campaignId);
  const manque = Math.max(0, p.fiche.sheet.hitPoints.max - etat.hp.current);
  const malade = p.fiche.activeEffects.some((e) => e.bearer === pc && e.affliction?.famille === "contagion" && !e.affliction.cle.startsWith("immunite:"));
  if (manque === 0 && !malade) return seulement(DEVOIRS_FR.rienASoigner);
  if ((await lireLaBourse(supabase, p)) < choisie.prixCp) return seulement(DEVOIRS_FR.tropCher(choisie.prixCp));
  if (!(await bouger(supabase, p, -choisie.prixCp))) return { scene, faits: [] };
  const faces = Math.max(6, ...Object.keys(p.fiche.hitDiceTotals).map((k) => Number(k.replace("d", "")) || 0));
  let pv = 0;
  for (let k = 0; k < (choisie.soin.porte === "school" ? 2 : 1); k++) pv += Math.max(1, 1 + serverRng.nextInt(faces) + p.fiche.sheet.abilities.con.mod);
  pv = Math.min(pv, manque);
  if (pv > 0) await changeHp(supabase, { entityId: pc, campaignId: p.campaignId, delta: pv, actorUserId: p.callerId, locale: "fr" });
  const faits = [note(DEVOIRS_FR.soigne(choisie.soin.porte, choisie.prixCp, pv))];
  if (malade) faits.push(...(await convalescenceEnBase(supabase, { campaignId: p.campaignId, callerId: p.callerId, porteurs: [pc] })));
  return { scene: poser(scene, pc, { ...d, soin: { jour } }), faits };
}

/** « Tes devoirs », dans « Ta réputation ». Coût : la scène et les noms de deux villes au plus, seulement si quelque chose l'attend ici ou ailleurs. */
export async function lireTesDevoirs(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeDevoir[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const cityId = villeDeLaScene(scene);
  const finances = cityId && scene.life ? financesDeLaPage(scene.life.settlement) : null;
  const d = scene.devoirs?.[qui.entityId];
  if (!d && !finances) return [];
  const ici = cityId && finances ? { cityId, finances, guerre: scene.life!.settlement.history_present?.war ?? null } : null;
  const lignes = (villeDe: (id: string) => string) => lignesDesDevoirs(d ?? nouveauxDevoirs(scene.time.day), { jour: scene.time.day, ici, villeDe });
  const ids: string[] = [];
  if (lignes((id) => (ids.push(id), id)).length === 0) return [];
  const noms = new Map((await listEntitiesByIds(supabase, [...new Set(ids)])).map((e) => [e.id, e.name]));
  return lignes((id) => noms.get(id) ?? "Une ville");
}
