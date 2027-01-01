import { azgaarFileToWorldExportAvecInstantane } from "../../src/core/worldgen/azgaar/toWorldExport";
import { choixDOffice, especesChoisies } from "../../src/core/worldgen/azgaar/especesDesPeuples";
import { peuplesDeLaCarte } from "../../src/core/worldgen/azgaar/peuples";
import { calendrierDeLaPartie } from "../../lib/solo/nouvellePartie";
import { creerPersonnageTire } from "../../src/server/services/personnagesTires";
import { ouvrirLaPartie } from "../../src/server/services/ouverture";
import { listSceneChoices } from "../../src/server/services/soloScene";
import { POST as importer } from "../../app/api/worlds/import/route";
import { POST as importerLesRegles } from "../../app/api/rulesets/import/route";
import { changerDeRegles } from "../../src/server/services/profilDuRuleset";
import { PATCH as poserLeCalendrier } from "../../app/api/worlds/[worldSlug]/calendar/route";
import { zReglagesDuMonde } from "../../src/core/worldgen/reglagesDuMonde";
import { PUT as poserLesReglages } from "../../app/api/campaigns/[campaignId]/table-settings/route";
import { POST as passerLaMain } from "../../app/api/campaigns/[campaignId]/solo/releve/route";
import { clientDuBanc } from "./base";
import type { Partie } from "./ecran";

/**
 * V4-262 — Une partie neuve, créée comme l'écran « Nouvelle partie » le fait :
 * la carte devient un monde avec son histoire, la route d'import l'écrit, puis
 * le calendrier et les réglages par leurs routes, un personnage tiré, et
 * l'ouverture. Le cran est « sans récit » : aucun appel d'IA n'est possible.
 */
export interface DepartDeLaPartie {
  carte: unknown;
  graine: number;
  annees: number;
  classe: string;
  /** V5-50 — un jeu de règles à importer (le fichier d'un export) et à donner à la partie ; absent : le SRD. Sans classes, `classe` est l'origine. */
  regles?: unknown;
  /** Mois et jour de départ (calendrier grégorien) : assez tard dans l'année pour que le banc passe le jour de l'an. */
  mois: number;
  jour: number;
  /** La ville où commencer ; absente : la première par ordre alphabétique. */
  ville?: string;
  especes: Parameters<typeof especesChoisies>[1];
  /** V4-274 — les réglages du monde à changer avant de jouer ; vide : tout au défaut. */
  reglages: Record<string, string>;
}

const envoyer = async (route: unknown, methode: string, corps: unknown, params: Record<string, string>): Promise<Record<string, unknown>> => {
  const requete = new Request("http://banc.local/", { method: methode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const reponse = await (route as (r: Request, c: unknown) => Promise<Response>)(requete, { params: Promise.resolve(params) });
  const lu = (await reponse.json()) as Record<string, unknown>;
  if (!reponse.ok) throw new Error(`La partie du banc ne se crée pas : ${String(lu.error ?? reponse.status)}`);
  return lu;
};

export async function creerLaPartie(d: DepartDeLaPartie, userId: string): Promise<Partie & { nom: string }> {
  const especes = especesChoisies(choixDOffice(peuplesDeLaCarte(d.carte)), d.especes);
  // Comme l'écran « Nouvelle partie » : l'histoire se simule déjà avec ces réglages.
  const reglages = zReglagesDuMonde.parse(d.reglages);
  const { data, summary } = await azgaarFileToWorldExportAvecInstantane(d.carte, { years: d.annees, reglages, ...(especes ? { especes } : {}) });
  const cree = (await envoyer(importer, "POST", { mode: "solo", data, worldSeed: d.graine }, {})) as { world: { id: string; slug: string }; campaign: { id: string } };
  const world = { id: cree.world.id, slug: cree.world.slug };
  const campaignId = cree.campaign.id;
  await envoyer(poserLeCalendrier, "PATCH", calendrierDeLaPartie({ calendrier: "gregorian", depart: { mode: "exact", month: d.mois, day: d.jour }, annee: summary.presentYear }, d.graine), { worldSlug: world.slug });
  await envoyer(poserLesReglages, "PUT", { recit: { cran: "aucun" } }, { campaignId });

  if (d.regles !== undefined) {
    const regles = (await envoyer(importerLesRegles, "POST", d.regles, {})) as { rulesetId: string; errors: readonly unknown[] };
    if (regles.errors.length > 0) throw new Error(`Des fiches de règles sont refusées : ${JSON.stringify(regles.errors).slice(0, 2_000)}`);
    if (!(await changerDeRegles(clientDuBanc(), world, regles.rulesetId))) throw new Error("Les règles importées ne se donnent pas à la partie.");
  }

  const personnage = await creerPersonnageTire(clientDuBanc(), { worldId: world.id, worldSlug: world.slug, campaignId, locale: "fr", userId }, d.classe, 0);
  if (!personnage.ok) throw new Error(`Personnage non créé (${personnage.reason}) : les règles du SRD sont-elles dans la base locale (npm run ingest:srd) ?`);
  const { locations } = await listSceneChoices(clientDuBanc(), world.id);
  const depart = [...locations].sort((a, b) => (a.name < b.name ? -1 : 1)).find((l) => !d.ville || l.name === d.ville);
  if (!depart) throw new Error(d.ville ? `Cette carte n'a pas de ville notable du nom de ${d.ville}.` : "Cette carte n'a aucune ville notable : la partie n'a pas où commencer.");
  const ouverte = await ouvrirLaPartie(clientDuBanc(), { worldId: world.id, campaignId, userId, playerEntityId: personnage.entityId, lieuId: depart.id, moment: "matin", accrocheId: null });
  if ("error" in ouverte) throw new Error(`Partie non ouverte (${ouverte.error}).`);
  return { entityId: personnage.entityId, campaignId, world, userId, nom: summary.name };
}

/** Le personnage est mort : la relève du jeu (ADR 0130), un nouveau personnage dans le même monde, au même endroit. */
export async function prendreLaReleve(p: Partie, classe: string, compteur: number, lieuId: string): Promise<Partie> {
  await envoyer(passerLaMain, "POST", { mode: "nouveau" }, { campaignId: p.campaignId });
  const personnage = await creerPersonnageTire(clientDuBanc(), { worldId: p.world.id, worldSlug: p.world.slug, campaignId: p.campaignId, locale: "fr", userId: p.userId }, classe, compteur);
  if (!personnage.ok) throw new Error(`Relève impossible (${personnage.reason}).`);
  const ouverte = await ouvrirLaPartie(clientDuBanc(), { worldId: p.world.id, campaignId: p.campaignId, userId: p.userId, playerEntityId: personnage.entityId, lieuId, moment: "matin", accrocheId: null });
  if ("error" in ouverte) throw new Error(`Relève non ouverte (${ouverte.error}).`);
  return { ...p, entityId: personnage.entityId };
}
