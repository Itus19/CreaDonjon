import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { servicesDeLaScene } from "@/src/core/economie/servicesDeLaScene";
import { choisirLOffre, demanderLEntree, demanderSecours, DEMUNI_CP, JOURS_ENTRE_DEUX_SECOURS, metiersDeLaFiche, niveauAuMetier, nouveauMetier, offresDeTravail, paroleDeMetier, passerLesJournees, prendre, quitterLEmploi, secteurNomme, type Offre, type QuiTravaille } from "@/src/core/rules/metier";
import type { Metier } from "@/src/core/rules/metierEtat";
import type { SceneState } from "@/src/core/rules/scene";
import { regimeDeLaVie, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { usesProficiency } from "@/src/core/rules/sheet";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { loiDeLaVille } from "@/src/core/worldgen/loi";
import { travailDeLaPage, type TravailDeLaPage } from "@/src/core/worldgen/travailEnVille";
import { lignesDuMetier, METIER_FR, phraseDeLaSuiteDuMetier, phraseDuMarcheDuTravail, type LigneDeMetier } from "@/src/i18n/metierFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { Locale } from "@/src/i18n/request";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { enServitude } from "@/src/server/services/credit";
import { appartenanceDuPersonnage } from "@/src/server/services/devoirs";
import { prisDansLOmbre } from "@/src/server/services/justice";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { serverRng } from "@/src/server/services/rng";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Fiche = Pick<CharacterActionContext, "sheet">;
type Qui = Pick<QuiJoue, "campaignId" | "worldId" | "pcEntityId" | "callerId" | "sessionEventId"> & { fiche: Fiche };

/**
 * V4-334 (`specs/societes.md` §5.11) — le travail et le secours en jeu, côté
 * serveur. Les règles vivent dans `rules/metier.ts` (les mêmes pour un PNJ),
 * l'état dans la scène : « Annuler ce tour » le remet. Rien n'arrive dans une
 * ville dont la page ne dit pas comment on y travaille.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const poser = (scene: SceneState, pc: string, m: Metier): SceneState => ({ ...scene, metiers: { ...(scene.metiers ?? {}), [pc]: m } });

interface Ici {
  cityId: string;
  ville: SettlementBlockData;
  travail: TravailDeLaPage;
  qui: QuiTravaille;
  offres: Offre[];
}

/** La ville où il est, si l'on sait comment on y travaille ; `null` sinon. */
function ouTravailler(scene: SceneState, pc: string, fiche: Fiche): Ici | null {
  const cityId = villeDeLaScene(scene);
  const ville = cityId ? scene.life?.settlement : undefined;
  const travail = ville ? travailDeLaPage(ville) : null;
  if (!cityId || !ville || !travail) return null;
  const m = scene.metiers?.[pc];
  const { skills, toolProficiencies } = fiche.sheet;
  const competences = new Set(Object.entries(skills).flatMap(([k, s]) => (usesProficiency(s) ? [k] : [])));
  const qui: QuiTravaille = {
    metiers: metiersDeLaFiche({ outils: toolProficiencies, competences }),
    commande: competences.has("intimidation") || competences.has("athletics"),
    recu: new Set((m?.recu ?? []).flatMap((r) => (r.cityId === cityId ? [r.secteur] : []))),
    desNotres: estDesLeurs(scene, pc, cityId),
  };
  return { cityId, ville, travail, qui, offres: offresDeTravail(travail, qui, servicesDeLaScene(scene)) };
}

/** On est d'une commune par une union ou une adoption qui y ouvre un toit (§4.9), ou parce que l'assemblée a accueilli. */
const alliance = (scene: SceneState, pc: string, cityId: string): boolean => scene.maisons?.[pc]?.toits.some((t) => t.cityId === cityId) ?? false;
const estDesLeurs = (scene: SceneState, pc: string, cityId: string): boolean => alliance(scene, pc, cityId) || (scene.metiers?.[pc]?.communes.includes(cityId) ?? false);

/** Il doit déjà ses journées ailleurs : sous les armes, à la corvée, en leçon (V4-345), ou au service d'un créancier (V4-335). */
const dejaPris = (scene: SceneState, pc: string): boolean => {
  const d = scene.devoirs?.[pc];
  return d?.service !== undefined || d?.impot?.enCours === true || scene.etudes?.[pc]?.lecon !== undefined || enServitude(scene, pc);
};

/**
 * Chaque minuit passé : la journée se paie. Coût (docs/QUOTAS.md) : rien les
 * tours sans minuit, ni dans un monde où le travail est resté simple ; sinon
 * une révision du sac quand un gage tombe.
 */
export async function vivreDeSonTravail(supabase: TypedClient, p: Omit<Qui, "fiche"> & { scene: SceneState }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene, pcEntityId: pc } = p;
  const jour = scene.time.day;
  const avant = scene.metiers?.[pc];
  const cityId = villeDeLaScene(scene);
  const ville = cityId && scene.life && travailDeLaPage(scene.life.settlement) ? scene.life.settlement : null;
  if ((avant && avant.jour >= jour) || scene.activeCombatId || (!avant && !ville)) return { scene, faits: [] };
  const enCachette = avant?.emploi?.genre === "unlicensed" && ville !== null;
  const r = passerLesJournees(avant ?? nouveauMetier(Math.max(0, jour - 1)), {
    jour,
    cityId: ville ? cityId : null,
    pris: dejaPris(scene, pc),
    zele: enCachette ? loiDeLaVille(ville, regimeDeLaVie(scene.life!)).zele : 0,
    tirage: enCachette ? serverRng.nextInt(1_000) / 1_000 : 1,
  });
  // La bourse n'a pas pu bouger : rien n'est compté, le prochain minuit rattrapera.
  if (r.recuCp > 0 && !(await bouger(supabase, p, r.recuCp))) return { scene, faits: [] };
  const suite = poser(scene, pc, r.metier);
  const faits = r.suites.map((s) => note(phraseDeLaSuiteDuMetier(s)));
  if (!r.suites.some((s) => s.quoi === "vu")) return { scene: suite, faits };
  const pris = await prisDansLOmbre(supabase, { campaignId: p.campaignId, pcEntityId: pc, sessionEventId: p.sessionEventId, scene: suite, delit: "smuggling", grave: false });
  return { scene: pris.scene, faits };
}

/** Le jet de l'ouvrage montré : l'outil et la main (ou l'esprit), ou la parole pour qui fait du négoce. */
function jetDeLOuvrage(fiche: Fiche, o: Offre): number {
  const { abilities, proficiencyBonus, skills, niveauxDOutil } = fiche.sheet;
  const mod = o.secteur === "trade" ? skills.persuasion.mod : niveauxDOutil ? niveauAuMetier(o.secteur, { niveauxDOutil, skills }) : Math.max(abilities.dex.mod, abilities.int.mod) + proficiencyBonus;
  return 1 + serverRng.nextInt(20) + mod;
}

/**
 * Ce que le personnage dit de son travail : il en cherche, en prend, le quitte,
 * demande à être reçu, ou du secours. Coût : rien si la phrase n'en dit rien ;
 * sinon la bourse quand un droit ou un secours est en jeu.
 */
export async function repondreAuTravail(supabase: TypedClient, p: Qui & { scene: SceneState; texte: string }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene, pcEntityId: pc } = p;
  const rien = { scene, faits: [] };
  const parole = scene.activeCombatId || scene.voyage ? null : paroleDeMetier(p.texte);
  const ici = parole && ouTravailler(scene, pc, p.fiche);
  if (!ici) return rien;
  const { cityId } = ici;
  const jour = scene.time.day;
  const m = scene.metiers?.[pc] ?? nouveauMetier(jour);
  const seulement = (texte: string) => ({ scene, faits: [note(texte)] });
  const dit = (metier: Metier, texte: string) => ({ scene: poser(scene, pc, metier), faits: [note(texte)] });

  switch (parole) {
    case "demande":
      return seulement(phraseDuMarcheDuTravail(ici.travail, ici.offres));
    case "prendre": {
      if (dejaPris(scene, pc)) return seulement(METIER_FR.pris);
      const vise = choisirLOffre(ici.offres, p.texte);
      const pris = vise && prendre(m, vise.offre, vise.genre, cityId);
      // Rien ne répond à la phrase : on dit ce qui s'offre, pour qu'elle puisse choisir.
      return pris ? dit(pris, METIER_FR.prend(pris.emploi!)) : seulement(`${METIER_FR.rienDeTel} ${phraseDuMarcheDuTravail(ici.travail, ici.offres)}`);
    }
    case "quitter": {
      const r = quitterLEmploi(m);
      return r ? dit(r.metier, METIER_FR.quitte(r.emploi)) : rien;
    }
    case "entrer": {
      const secteur = secteurNomme(p.texte);
      const commune = /commune|assembl[ée]e/i.test(p.texte);
      const possibles = ici.offres.filter((x) => x.entree !== null && (x.entree.par === "commons") === commune);
      const o = possibles.find((x) => x.secteur === secteur) ?? possibles[0];
      if (!o?.entree) return seulement(METIER_FR.pasDEntree);
      const r = demanderLEntree(m, o, { cityId, jour, bourseCp: o.entree.par === "commons" ? 0 : await lireLaBourse(supabase, p), total: jetDeLOuvrage(p.fiche, o) });
      if (!r || (r.payeCp > 0 && !(await bouger(supabase, p, -r.payeCp)))) return rien;
      return dit(r.metier, METIER_FR.entree[r.issue](o));
    }
    case "secours": {
      const { appartenance } = await appartenanceDuPersonnage(supabase, scene, { pc, cityId, ville: ici.ville });
      const desNotres = ici.qui.desNotres;
      const deGuilde = ici.travail.regimes.some((x) => x.regime.owner === "guild" && ici.qui.recu.has(x.secteur));
      const r = demanderSecours(m, { jour, bourseCp: await lireLaBourse(supabase, p), travail: ici.travail, personne: { desNotres, citoyen: desNotres || appartenance === "ours", membreDeGuilde: deGuilde, parente: alliance(scene, pc, cityId) } });
      if (r === "pas_dans_le_besoin") return seulement(METIER_FR.pasDansLeBesoin);
      if (r === "deja") return seulement(METIER_FR.dejaSecouru);
      if (r === null) return seulement(METIER_FR.aucunePorte);
      return (await bouger(supabase, p, r.cp)) ? dit({ ...m, secours: jour }, METIER_FR.secours(r.porte, r.cp)) : rien;
    }
  }
}

/**
 * La carte « Ton travail » : son emploi, ou ce qui s'offre ici ; jamais ce
 * qu'on pourrait faire sans en avoir le droit. Coût (docs/QUOTAS.md) : la scène
 * et le nom de la ville ; la fiche en plus, seulement dans une ville où il y a
 * du travail à montrer. Lu à l'ouverture du volet, jamais en sondage.
 */
export async function lireTonTravail(supabase: TypedClient, p: { campaignId: string; userId: string; locale: Locale }): Promise<LigneDeMetier[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const pc = qui.entityId;
  const m = scene.metiers?.[pc] ?? nouveauMetier(scene.time.day);
  const cityId = villeDeLaScene(scene);
  const fiche = cityId && scene.life && travailDeLaPage(scene.life.settlement) ? await resolveCharacterActionContext(supabase, pc, p.campaignId, p.locale) : null;
  const ici = fiche ? ouTravailler(scene, pc, fiche) : null;
  if (!m.emploi && !ici) return [];
  const secourable = ici !== null && !m.emploi && (m.secours === undefined || scene.time.day - m.secours >= JOURS_ENTRE_DEUX_SECOURS) && fiche !== null && (await lireLaBourse(supabase, { pcEntityId: pc, campaignId: p.campaignId })) < DEMUNI_CP;
  const lignes = (villeDe: (id: string) => string) => lignesDuMetier(m, { ici: ici ? { cityId: ici.cityId, offres: ici.offres, secourable } : null, villeDe });
  const ids: string[] = [];
  if (lignes((id) => (ids.push(id), id)).length === 0) return [];
  const noms = new Map((await listEntitiesByIds(supabase, [...new Set(ids)])).map((e) => [e.id, e.name]));
  return lignes((id) => noms.get(id) ?? "Une ville");
}
