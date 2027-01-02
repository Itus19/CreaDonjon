import "server-only";
import { GUILDE_FR } from "@/src/i18n/tableauFr";
import { droitsDuPersonnage } from "@/src/server/services/droitsDeGuilde";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { avecSesEtapes } from "@/src/core/voyage/etapes";
import { campagneNommee, contreeDeLaCarte, pageDeLHabitat } from "@/src/server/services/contree";
import { carteAvecLaCampagne, lireLHabitat, pasDuVoyage } from "@/src/core/worldgen/contree/campagne";
import { altitudeDuTroncon, estAcclimate, minutesDeMarcheEnAltitude } from "@/src/core/rules/milieu";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { demiTourEcrit, departEcrit, marcheForcee, merEcrite, moyenEcrit, passageForce, repriseEcrite, rythmeEcrit } from "@/src/core/voyage/depart";
import { changerDeMoyen, changerDeRythme, demiTour, nouveauCap } from "@/src/core/voyage/detour";
import { itineraire } from "@/src/core/voyage/itineraire";
import { chargeDuMoyenLoue, type ChargeEnRoute } from "@/src/core/economie/negoce";
import { phraseDeChangement, phraseDepart, phraseDuPassage, phraseDeLOuvrage, phraseDuPeageDuPassage, phraseDuRelais, phraseDuTrafic, GUE_FORCE_FR, GUE_GELE_FR, PASSAGE_FERME_FR, QUE_FAIRE_FR, phraseProlongee, faitsDuPas, phraseTropCharge, RAISON_FR } from "@/src/core/voyage/phrases";
import { bilanDuVoyage, lignesDuCarnet, noterLaRoute, tempsDuJour } from "@/src/core/voyage/carnet";
import type { TempsDuVoyage } from "@/src/core/voyage/etat";
import { HEURES_DE_MARCHE } from "@/src/core/voyage/vitesse";
import { ref } from "@/src/core/plume/fait";
import { dire } from "@/src/server/services/recueilDesFaits";
import { allureDuTemps, cheminOuvert, fermetureDevant, PASSE_KM, riviereGelee, tempsEnRoute, type SaisonDeLaRoute } from "@/src/core/voyage/saisonDeLaRoute";
import { avancerLaRoute, ouvrirVoyage, villeAPortee, type EffetImprevu, type TronconDeVoyage, type Voyage } from "@/src/core/voyage/route";
import { arreteLaRoute, avantageDuRythme, heuresPerdues, imprevuALHeure, menaceDuTroncon, typeImprevu, type ImprevuTire, type RoadDanger } from "@/src/core/voyage/imprevus";
import { groupeCroise, passagesDuTroncon, phrasesDesPassages, traficDuJour, type GroupeCroise } from "@/src/core/voyage/passages";
import { repereDeLaVille } from "@/src/core/weather/sceneWeather";
import { getCalendar } from "@/src/server/services/worlds";
import { nomDeLOuvrage, ouvragesPasses } from "@/src/core/voyage/ouvrages";
import { languesDuMonde } from "@/src/core/worldgen/langue";
import { insertImportedRelations } from "@/src/server/repos/worldExport";
import { discoverEntity } from "@/src/server/services/discoveries";
import { KM_ENTRE_RELAIS, relaisDEtape, relaisDuLien, relaisDuSoir, type Relais } from "@/src/core/voyage/relais";
import { bandeEnRoute, compagnieCroisee, phraseDeLEmbuscade, tenueDeLaRoute, type BandeEnRoute } from "@/src/core/voyage/bandes";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { empreinteDuJour } from "@/src/core/nature/empreinte";
import type { TerreDeNaissance } from "@/src/core/nature/naissance";
import { terreDuSite } from "@/src/core/nature/terreDuSite";
import { connaitLaSecrete, dangerAnnonce, sourceMarquee } from "@/src/core/rules/languesSecretes";
import { lesLanguesComptent } from "@/src/core/worldgen/parlers";
import { MARQUES_DRUIDIQUES_FR } from "@/src/i18n/languesFr";
import { avecSesBetesPerdues } from "@/src/core/nature/terresPerdues";
import { betesDuPays, phraseDesTraces, type BetesDuPays } from "@/src/core/nature/betes";
import { contreeDuTroncon, siteDuTroncon } from "@/src/core/nature/pays";
import { CALENDRIER_SANS_SAISONS, dateDeNature, type Contree } from "@/src/core/nature/reserve";
import type { GenreDeRencontre } from "@/src/core/voyage/rencontre";
import type { Skill } from "@/src/core/rules/sheet";
import type { TravelTerrain } from "@/src/core/voyage/terrain";
import type { RegimeValues } from "@/src/core/worldgen/regime";
import { readTableSettings } from "@/src/server/services/tableSettings";
import { carteAvecLesLieux, lieuxDuResume } from "@/src/core/worldgen/history/pagesDesLieux";
import { lieuxNommes } from "@/src/core/worldgen/reveal";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { createImportedEntities } from "@/src/server/services/entities";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { ecrireLeMonde, lireLeMondeEtSesBlocs, retenirSurLaCarte, type CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { menacesSurLesRoutes } from "@/src/server/services/menaces";
import { decrireLaRoute, pageDeLOuvrage, pageDuRelais, traficDesTroncons } from "@/src/server/services/traficDuVoyage";
import { creerLesPagesDesVilles } from "@/src/server/services/worldReveal";
import { serverRng } from "@/src/server/services/rng";
import { prixDuPassage, prixEnCuivre, sommeEnMots } from "@/src/core/voyage/mer";
import { issueDeLaPorte, passeEnDouce } from "@/src/core/economie/marcheNoir";
import { loiDeLaVille, type LoiDeLaVille } from "@/src/core/worldgen/loi";
import { NOIR_FR } from "@/src/i18n/marcheNoirFr";
import { lotsInterdits } from "@/src/server/services/contrebande";
import { avecLaLoiDesDrogues, peageDeLaPorte } from "@/src/core/economie/politiques";
import { exempteDePeage } from "@/src/core/worldgen/diplomatieEnVille";
import { capitaleDuMaitre, presentDe } from "@/src/core/worldgen/history/present";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { totalValueCp } from "@/src/core/rules/currency";
import { changeCurrency, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-225 (ADR 0139) — Ce qu'un tour fait de la route, quand le texte du
 * joueur part (« je pars pour Ostral ») ou reprend (« je reprends la
 * route ») : le moteur calcule le chemin, fait avancer le voyage jusqu'au
 * soir, à la nuit ou à l'arrivée, lance les JS de la marche forcée, et dit
 * où poser la scène ensuite (la page de la route, ou la ville d'arrivée).
 *
 * Rien ici ne vient de l'IA (règle 8). `null` : ce tour n'est pas un tour
 * de route, l'horloge suit son cours habituel.
 *
 * Coût (docs/QUOTAS.md) : seulement quand le texte part ou reprend, la
 * carte de la frise (deux lectures) et le droit de MJ ; la première
 * traversée d'un lien crée sa page et met la carte à jour (deux écritures) ;
 * une arrivée dans une ville (V5-11 : un village, un hameau) sans page la fait naître ; un départ par la mer
 * lit la bourse et le système de monnaie, puis écrit l'inventaire. V4-240 :
 * une lecture des menaces du monde à chaque tour où la route avance. V4-214 :
 * le trafic des routes se relit de la carte déjà lue ; une page de route naît
 * avec un bloc de plus, et la première halte à un relais coûte sa page, une
 * relecture et une mise à jour de la carte. V5-9 : un départ ou un nouveau cap
 * lit une fois la géométrie de la carte ; les tours de route, jamais.
 */
export interface TourDeRoute {
  /** Minutes passées en route ; `null` : le tour n'avance pas la route (un refus dit pourquoi). */
  minutes: number | null;
  /** Le voyage après ce tour ; `undefined` à l'arrivée, ou quand rien n'a commencé. */
  voyage: Voyage | undefined;
  faits: string[];
  /** Où poser la scène après le tour, si elle change de lieu. */
  lieu: string | null;
  /** Niveaux d'épuisement gagnés par la marche forcée. */
  epuisement: number;
  /** V3.2-228 — le soir ou la nuit : la scène passe au campement (une pièce de la page de la route). */
  halte?: true;
  /** V3.2-227 — une rencontre hostile a arrêté la route : qui surgit, à faire prendre corps après le changement de lieu. */
  rencontre?: { genre: GenreDeRencontre; terrain: TravelTerrain; seed: number; danger: RoadDanger; /** V4-78 : les bêtes de la contrée. */ pays?: BetesDuPays["rencontre"]; /** V4-240 : le bloc de la menace dont les créatures surgissent. */ menaceId?: string; /** V4-216 : la bande qui tient cette route. */ bande?: BandeEnRoute; /** V5-46 : la terre où naissent ces créatures. */ naissance?: { terre: TerreDeNaissance } };
  /** V4-88 — la garde de la ville d'arrivée (`lieu`) a trouvé de la contrebande : sa loi, et combien de lots. */
  contrebande?: { loi: LoiDeLaVille; lots: number };
  /** V5-11 — les pas faits ce voyage sur des chemins de campagne : la scène les retient. */
  pas?: { pays: string; cases: { i: number; j: number }[] };
  /** V4-215 — les gens croisés (marchands de la foire, pèlerins, réfugiés…), à faire entrer dans la scène de la route. */
  groupe?: GroupeCroise;
}

/** V5-15 — passer un gué en crue : Force (Athlétisme), entre « facile » et « moyen » du SRD. */
const DD_DE_LA_CRUE = 13;

/** V4-315 — une ligne que la plume ne raconte pas : un prix, un refus, une règle. */
const note = (texte: string): string => dire({ sorte: "route_note", texte });
/** Ce qu'on voit en chemin : `vu`, sans chiffres, se lit tel quel dans le récit. */
const imprevuDit = (vu: string, ligne: string = vu): string => dire({ sorte: "route_imprevu", moyen: { cle: "", nom: vu }, texte: ligne });
const refus = (fait: string, voyage?: Voyage): TourDeRoute => ({ minutes: null, voyage, faits: [note(fait)], lieu: null, epuisement: 0 });

/** Le ciel de midi sur la route ce jour-là, sans lecture : le même que celui de la scène. */
function tempsDuCarnet(voyage: Voyage, jour: number, saison: SaisonDeLaRoute): { temps?: TempsDuVoyage } {
  const t = voyage.troncons[voyage.index];
  const temps = t ? tempsEnRoute(t, voyage.kmFaits, { day: jour, hour: 12 }, saison) : null;
  return temps ? { temps: tempsDuJour(temps) } : {};
}

export const cleDeRoute = (t: Pick<TronconDeVoyage, "from" | "to" | "kind">) => `${t.from < t.to ? t.from : t.to}|${t.from < t.to ? t.to : t.from}|${t.kind}`;

export async function preparerLaRoute(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    text: string;
    worldId: string;
    userId: string;
    campaignId: string;
    /** V3.2-232 — le personnage qui paie son passage en mer. */
    pcEntityId: string;
    jetDeConstitution: () => number;
    /** V3.2-226 — un jet de compétence du personnage, lancé par le serveur (règle 8). */
    jetDeCompetence: (competence: Skill, avantage: "normal" | "advantage" | "disadvantage") => number;
    /** V4-92 — le personnage est natif de la haute altitude (capacité `altitude.native`) : sa marche n'y ralentit pas. */
    natifDeLAltitude?: boolean;
    /** V4-86 — ce que porte le personnage et ce qu'il peut porter, bêtes comprises ; `null` : pas de règle de charge. */
    charge?: ChargeEnRoute | null;
    /** V4-78 — le calendrier du monde (déjà lu avec la météo) : la saison règle la réserve, donc les bêtes. `null` : une année sans saisons. */
    calendrier?: CalendarConfig | null;
    /** V4-88 — la meilleure des deux compétences pour passer une porte en douce : Escamotage ou Tromperie. */
    ruse?: Skill;
  }
): Promise<TourDeRoute | null> {
  const { scene, text } = p;
  if (scene.activeCombatId) return null;
  const enCours = scene.voyage;
  const part = departEcrit(text);
  const forcer = marcheForcee(text);
  if (!enCours && !part) return null;
  // V3.2-235 — en route, le joueur peut aussi faire demi-tour, changer de moyen ou d'allure.
  const demi = enCours !== undefined && demiTourEcrit(text);
  const moyenNouveau = enCours ? moyenEcrit(text) : null;
  const rythmeNouveau = enCours ? rythmeEcrit(text) : null;
  const changeMoyen = enCours !== undefined && moyenNouveau !== null && moyenNouveau !== enCours.moyen;
  // V5-15 — devant un col sous la neige ou un gué en crue.
  const enForce = enCours !== undefined && passageForce(text);
  const avance = part || forcer || repriseEcrite(text) || demi || enForce;
  if (enCours && !(avance || changeMoyen || rythmeNouveau)) {
    // V4-88 — « je cache le sel sous la paille », à la halte : la route s'en souvient, l'horloge suit son cours.
    return !enCours.enDouce && passeEnDouce(text) ? refus(NOIR_FR.cache, { ...enCours, enDouce: true }) : null;
  }

  const carte = await lireLaCarte(supabase, p.worldId);
  if (!carte) return enCours ? null : refus(RAISON_FR.sans_carte);
  // V4-43 : les lieux d'aventure dont le personnage a entendu parler sont des étapes au bout d'un sentier (la carte gardée ne change pas).
  const pagesDesLieux = new Map((carte.map.placePages ?? []).map((x) => [x.placeId, x.entity.id]));
  const lieuxConnus = lieuxDuResume(carte.map.history).filter((l) => pagesDesLieux.has(l.id));
  let monde = carteAvecLaCampagne(carteAvecLesLieux(carte.map.world, lieuxConnus), enCours?.campagne);
  let sites = monde.sites;
  let noms = new Map(sites.map((s) => [s.id, s.name]));
  // V5-11 : un village ou un hameau de la contrée entre dans la carte le temps du trajet, au bout de son chemin.
  const parLaCampagne = async (origine: string | undefined, destinationConnue: boolean) => {
    if (!origine || (destinationConnue && !lireLHabitat(origine))) return null;
    const r = await campagneNommee(supabase, { carte, origine, texte: text, destinationConnue });
    if (r) {
      monde = carteAvecLaCampagne(monde, r.campagne);
      sites = monde.sites;
      noms = new Map(sites.map((s) => [s.id, s.name]));
    }
    return r;
  };

  const faits: string[] = [];
  const reglages = await readTableSettings(supabase, p.campaignId);
  const saison: SaisonDeLaRoute = { calendrier: p.calendrier ?? CALENDRIER_SANS_SAISONS, graineDePartie: reglages === "not_found" ? 0 : reglages.world_seed };
  // V5-9 — un trajet neuf fige les pays qu'il traverse ; la géométrie ne se lit donc jamais en chemin (la contrée la garde en mémoire).
  // V5-15 — et il évite ce que la saison ferme, quand un autre chemin y mène.
  const parOuCEstOuvert = async <T extends { voyage: Voyage }>(calculer: (w: typeof monde) => T | null) => {
    const contree = await contreeDeLaCarte(supabase, carte);
    return cheminOuvert(monde, scene.time.day, saison, (w) => {
      const r = calculer(w);
      return r && contree ? { ...r, voyage: avecSesEtapes(r.voyage, contree.geometrie) } : r;
    });
  };
  const nomDe = (id: string) => noms.get(id) ?? id;
  const direLesPassages = (c: { evites: { de: string; vers: string; genre: "neige" | "crue" }[]; reste: { de: string; vers: string; genre: "neige" | "crue" } | null }) => {
    faits.push(...c.evites.map((x) => note(phraseDuPassage(x.genre, nomDe(x.de), nomDe(x.vers), true))));
    if (c.reste) faits.push(note(phraseDuPassage(c.reste.genre, nomDe(c.reste.de), nomDe(c.reste.vers), false)));
  };
  let voyage: Voyage;
  if (enCours) {
    voyage = enCours;
    const ciels = new Map(sites.map((st) => [st.id, { biome: st.settlement.biome, ...(st.settlement.climate ? { climate: st.settlement.climate as Record<string, unknown> } : {}), seed: st.settlement.seed }]));
    if (demi) {
      const r = demiTour(voyage, noms);
      if ("refus" in r) return refus(RAISON_FR[r.refus], enCours);
      if ("surPlace" in r) {
        // Pas encore parti de ce lieu : le voyage s'arrête là, le personnage y reste.
        const admin = await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId });
        const lieu = admin ? await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.userId, carte, siteId: r.surPlace }) : null;
        return { minutes: 0, voyage: undefined, faits: [note(`Le personnage renonce au voyage et reste à ${noms.get(r.surPlace) ?? r.surPlace}.`)], lieu, epuisement: 0 };
      }
      voyage = r.voyage;
      faits.push(dire({ sorte: "route_demi_tour", cible: ref(voyage.destinationSiteId, voyage.destinationName), texte: phraseDeChangement({ genre: "demi_tour", voyage }) }));
    } else if (part) {
      const nommes = lieuxNommes(text, sites.map((s) => ({ siteId: s.id, name: s.name }))).sort((a, b) => b.name.length - a.name.length);
      // V5-15 : arrêté devant un passage fermé, on peut viser le même lieu par un autre chemin.
      const ici = enCours.troncons[enCours.index];
      const devantFerme = enCours.arret === "ferme" && ici !== undefined && fermetureDevant(ici, enCours.kmFaits, scene.time.day, saison) !== null;
      const surLaCarte = nommes.find((n) => devantFerme || n.siteId !== enCours.destinationSiteId) ?? null;
      const detour = surLaCarte || nommes.length > 0 || repriseEcrite(text) ? null : await parLaCampagne(enCours.troncons[enCours.index]?.from, false);
      const cible = surLaCarte ?? (detour?.vers ? { siteId: detour.vers, name: noms.get(detour.vers) ?? detour.vers } : null);
      if (cible) {
        const vers = (world: typeof monde) => nouveauCap(enCours, { world, destinationSiteId: cible.siteId, destinationName: cible.name, options: { rythme: rythmeNouveau ?? "normal", moyen: moyenNouveau ?? enCours.moyen, mer: merEcrite(text) ?? false }, names: noms, ciels, devantFerme });
        const r = vers(monde);
        if ("refus" in r) return refus(RAISON_FR[r.refus], enCours);
        const ouvert = await parOuCEstOuvert((w) => {
          const x = vers(w);
          return "refus" in x ? null : x;
        });
        // Viser le même lieu n'a de sens que si un autre chemin y mène.
        if (cible.siteId === enCours.destinationSiteId && ouvert?.reste) return refus(phraseDuPassage(ouvert.reste.genre, nomDe(ouvert.reste.de), nomDe(ouvert.reste.vers), false), enCours);
        if (ouvert) direLesPassages(ouvert);
        voyage = { ...(ouvert?.choix.voyage ?? r.voyage), ...(detour ? { campagne: detour.campagne } : {}) };
        faits.push(dire({ sorte: "route_cap", cible: ref(voyage.destinationSiteId, voyage.destinationName), texte: phraseDeChangement({ genre: "cap", voyage }) }));
      }
    }
    if (changeMoyen && moyenNouveau) {
      const r = changerDeMoyen(voyage, moyenNouveau, rythmeNouveau);
      if ("refus" in r) return refus(RAISON_FR[r.refus], voyage);
      voyage = r.voyage;
      faits.push(note(phraseDeChangement({ genre: "moyen", voyage })));
    } else if (rythmeNouveau) {
      voyage = changerDeRythme(voyage, rythmeNouveau);
      faits.push(note(phraseDeChangement({ genre: "rythme", voyage })));
    }
    // Un changement sans « je reprends la route » se retient ; la route n'avance pas ce tour.
    if (!avance) return { minutes: null, voyage, faits, lieu: null, epuisement: 0 };
  } else {
    // Le nom le plus long d'abord : « Gué-Salé » plutôt que « Gué ».
    const nommes = lieuxNommes(text, sites.map((s) => ({ siteId: s.id, name: s.name }))).sort((a, b) => b.name.length - a.name.length);
    const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : undefined;
    // V4-262 : dans la rue, la ville elle-même n'a pas de vie calculée (aucun type de lieu) ; sa page dit pourtant où l'on est.
    const origine = life?.settlement.siteId ?? carte.map.places.find((l) => l.entity.id === scene.locationId)?.siteId ?? [...pagesDesLieux].find(([, page]) => page === scene.locationId || page === life?.cityId)?.[0];
    const surLaCarte = nommes.find((n) => n.siteId !== origine);
    const campagne = await parLaCampagne(origine, surLaCarte !== undefined);
    const destination = surLaCarte ?? (campagne?.vers ? { siteId: campagne.vers, name: noms.get(campagne.vers) ?? campagne.vers } : undefined);
    if (!destination) return null; // Un départ sans lieu de la carte : la narration le raconte, l'horloge suit son cours.
    if (!origine || !noms.has(origine)) return refus(RAISON_FR.hors_carte);
    // V4-86 : trop chargé, on ne prend pas la route (SRD 5.2.1, « Porter des objets »). Une charrette ou une monture
    // demandée sans être dans le sac est celle qu'on loue pour le trajet : elle porte aussi.
    if (p.charge) {
      const louee = p.charge.capaciteLb + chargeDuMoyenLoue(moyenEcrit(text) ?? "pied", p.charge.aDesBetes === true);
      if (p.charge.porteeLb > louee) return refus(phraseTropCharge({ porteeLb: p.charge.porteeLb, capaciteLb: louee }));
    }
    const options = { rythme: rythmeEcrit(text) ?? "normal", moyen: moyenEcrit(text) ?? "pied" } as const;
    const merDemandee = merEcrite(text);
    const ciels = new Map(sites.map((st) => [st.id, { biome: st.settlement.biome, ...(st.settlement.climate ? { climate: st.settlement.climate as Record<string, unknown> } : {}), seed: st.settlement.seed }]));
    const direct = itineraire(monde, origine, destination.siteId, { ...options, mer: merDemandee ?? true });
    if (!direct.ok) return refus(RAISON_FR[direct.raison]);
    const parTerreOuMer = (mer: boolean) =>
      parOuCEstOuvert((w) => {
        const it = itineraire(w, origine, destination.siteId, { ...options, mer });
        return it.ok ? { it, voyage: ouvrirVoyage({ itineraire: it, originSiteId: origine, destinationName: destination.name, names: noms, moyen: options.moyen, ciels }) } : null;
      });
    let chemin = (await parTerreOuMer(merDemandee ?? true))!;
    let { it } = chemin.choix;
    // V3.2-232 — la mer quand elle est plus courte, si la bourse paie le passage ; sinon la terre, ou le moteur dit pourquoi on reste.
    const prix = prixDuPassage(it);
    if (prix > 0) {
      const paye = await payerLePassage(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId, userId: p.userId, prix });
      if (paye === true) {
        faits.push(note(`Le personnage paie ${sommeEnMots(prix)} son passage en mer.`));
      } else {
        const terre = merDemandee === true ? null : await parTerreOuMer(false);
        const manque = `Le passage en mer coûte ${sommeEnMots(prix)}${paye === false ? "" : ` ; ${paye}`}`;
        if (!terre) return refus(`${manque} : le personnage ne peut pas embarquer.`);
        faits.push(note(`${manque} : le personnage prend la route de terre.`));
        chemin = terre;
        it = terre.choix.it;
      }
    }
    direLesPassages(chemin);
    voyage = { ...chemin.choix.voyage, regime: life?.regime ?? null, ...(campagne ? { campagne: campagne.campagne } : {}) };
    faits.push(
      dire({
        sorte: "route_depart",
        cible: ref(destination.siteId, destination.name),
        moyen: { cle: voyage.troncons[0]?.kind === "sea" ? "mer" : "terre", nom: "" },
        mesures: { jours: Math.max(1, Math.ceil(it.heuresDeMarche / HEURES_DE_MARCHE) + Math.ceil(it.heuresDeMer / 24)) },
        texte: phraseDepart({ origine: noms.get(origine) ?? origine, voyage, itineraire: it }),
      })
    );
  }

  // V3.2-226 — les imprévus de l'heure, tirés à graine fixe ; ceux qui retardent sont réglés ici, par le moteur.
  const danger: RoadDanger = reglages === "not_found" ? "normal" : reglages.solo_road_danger;
  const graine = reglages === "not_found" || reglages.world_seed === 0 ? carte.map.world.seed : reglages.world_seed;
  const regime = (voyage.regime ?? null) as RegimeValues | null;
  // V4-240 : les menaces qui rôdent sur ces routes (une lecture) ; le campement de la nuit les relira du voyage.
  const menaces = await menacesSurLesRoutes(supabase, { worldId: p.worldId, places: carte.map.places });
  voyage = { ...voyage, menaces: menaces.length > 0 ? menaces : undefined };
  // V4-214 : le passage et la garde des routes, relus de l'histoire et figés pour le trajet.
  voyage = { ...voyage, relais: undefined, troncons: await traficDesTroncons(carte.tire, voyage.troncons) };
  // V4-215 : le calendrier dit quelle semaine est celle de la foire ; lu une fois, au départ, si quelqu'un passe à date fixe.
  if (!voyage.annee && voyage.troncons.some((t) => t.passages?.some((x) => x.semaines !== null))) {
    voyage = { ...voyage, annee: repereDeLaVille(await getCalendar(supabase, p.worldId), sites.find((s) => s.id === voyage.originSiteId)?.settlement) };
  }
  const { annee } = voyage;
  /** Ce que la route montre à qui s'y engage ce jour-là. */
  const surLaRoute = (t: TronconDeVoyage, jour: number) => {
    const trafic = traficDuJour(t, jour, annee);
    const phrase = phraseDuTrafic({ ...t, trafic });
    // Une foire, un pèlerinage : la phrase se lit telle quelle dans le récit.
    return [...(phrase && trafic ? [dire({ sorte: "route_trafic", moyen: { cle: trafic.cran, nom: "" }, texte: phrase })] : []), ...phrasesDesPassages(t, jour, annee).map((x) => imprevuDit(x))];
  };
  if (!enCours || voyage.index !== enCours.index || voyage.troncons.length !== enCours.troncons.length) faits.push(...surLaRoute(voyage.troncons[voyage.index], scene.time.day));
  const admin = await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId });
  // Les relais ne servent d'étape que si leur page peut naître.
  const relaisDe = (t: TronconDeVoyage) => (admin ? relaisDuTroncon(carte.map, graine, t) : []);
  let arrete: ImprevuTire | null = null;
  let groupe: GroupeCroise | null = null;
  // V4-78 : les bêtes suivent la contrée du tronçon et sa réserve ; un calcul par bout de tronçon, sans lecture.
  const parBout = new Map<string, { contree: Contree; betes: BetesDuPays } | null>();
  const terreDe = (contree: Contree) => empreinteDuJour(carte.map, contree.id, scene.time.day, p.calendrier ?? CALENDRIER_SANS_SAISONS);
  const betesIci = (t: TronconDeVoyage, kmFaits: number) => {
    const cle = `${cleDeRoute(t)}|${siteDuTroncon(t, kmFaits)}`;
    if (!parBout.has(cle)) {
      const contree = avecSesBetesPerdues(contreeDuTroncon(sites, t, kmFaits, reglages === "not_found" ? 0 : reglages.world_seed, carte.map.history), carte.map.world);
      parBout.set(cle, contree ? { contree, betes: betesDuPays(contree, dateDeNature(scene.time.day, p.calendrier ?? CALENDRIER_SANS_SAISONS, contree.climat.latitude), scene.prelevements ?? [], terreDe(contree)) } : null);
    }
    return parBout.get(cle) ?? null;
  };
  const faitsImprevus: string[] = [];
  const druidique = lesLanguesComptent(carte.map.world) && connaitLaSecrete(scene.langues?.[p.pcEntityId], "druidic");
  /** V4-315 — ce que le carnet retiendra du jour. */
  let marque: string | undefined;
  const imprevu = (fin: { day: number; hour: number }, t: TronconDeVoyage, kmFaits: number): EffetImprevu | null => {
    // V3.2-232 — en mer, le catalogue de la mer ; les DD d'un jet y sont ceux de la côte.
    const terrain = t.kind === "sea" ? "coastal" : t.terrain;
    if (!terrain) return null;
    const menace = t.kind === "sea" ? null : menaceDuTroncon(menaces, t);
    // V4-216 : la bande du tronçon, moins ce que le personnage lui a déjà fait.
    const bande = bandeEnRoute(t, scene.faitsQuiPesent ?? []);
    const tenue = tenueDeLaRoute(bande);
    const pays = betesIci(t, kmFaits);
    const tire = imprevuALHeure({ worldSeed: graine, danger, day: fin.day, hour: fin.hour, lieu: { cle: cleDeRoute(t), kind: t.kind, terrain, kmDeLaVille: Math.min(kmFaits, t.km - kmFaits), regime, ...(menace ? { menace: menace.stage } : {}), ...(tenue ? { tenue } : {}), ...(t.trafic ? { trafic: traficDuJour(t, fin.day, annee) } : {}), passages: passagesDuTroncon(t, fin.day, annee).map((x) => x.genre), ...(pays ? { betes: pays.betes.facteur } : {}) } });
    if (!tire) {
      if (druidique && t.kind !== "sea" && sourceMarquee(graine, { cle: cleDeRoute(t), jour: fin.day, heure: fin.hour })) faitsImprevus.push(imprevuDit(MARQUES_DRUIDIQUES_FR.source));
      return null;
    }
    const type = typeImprevu(tire.key);
    if (!type) return null;
    // V4-383 : des marques, gravées par d'autres, préviennent qui lit le druidique.
    const annonce = druidique ? dangerAnnonce(tire) : null;
    if (annonce) {
      faitsImprevus.push(imprevuDit(MARQUES_DRUIDIQUES_FR[annonce]));
      return null;
    }
    if (tire.genre === "signe") {
      faitsImprevus.push(imprevuDit((pays ? phraseDesTraces(pays.contree, tire.seed, terreDe(pays.contree)) : null) ?? type.phrase));
      return null;
    }
    if (arreteLaRoute(tire.genre)) {
      arrete = tire;
      // V4-215 : quand un passage l'explique, on sait qui l'on croise, d'où et pourquoi.
      groupe = tire.key === "mercenaires" && bande ? compagnieCroisee(bande) : groupeCroise({ graine, imprevu: tire.key, seed: tire.seed, troncon: t, jour: fin.day, ...(annee ? { annee } : {}) });
      faitsImprevus.push(imprevuDit(groupe?.phrase ?? (type.trafic === "proie" ? phraseDeLEmbuscade(bande) : null) ?? type.phrase));
      marque = tire.key;
      return { arret: true };
    }
    if (tire.genre === "egarement" && tire.jet) {
      const total = p.jetDeCompetence(tire.jet.competence, avantageDuRythme(t.rythme));
      if (total >= tire.jet.dd) return null; // Retrouvé sans peine : rien à dire.
      const perdues = heuresPerdues(tire.seed);
      marque ??= tire.key;
      faitsImprevus.push(imprevuDit(type.phrase, `${type.phrase} Survie ${total} contre DD ${tire.jet.dd}, raté : ${perdues} h perdue${perdues > 1 ? "s" : ""}.`));
      return { retardMinutes: perdues * 60 };
    }
    const retard = tire.retardHeures ?? 1;
    marque ??= tire.key;
    faitsImprevus.push(imprevuDit(type.phrase, `${type.phrase} ${retard} h de retard.`));
    return { retardMinutes: retard * 60 };
  };

  // V4-92 — en haute altitude, sans acclimatation, chaque heure de marche compte double pour la journée.
  const altitudeDepuis = scene.milieu?.[p.pcEntityId]?.altitudeDepuis;
  const facteurDeMarche = (t: TronconDeVoyage, kmFaits: number) => {
    const elevationM = altitudeDuTroncon(t, kmFaits);
    const acclimate = elevationM !== null && estAcclimate({ depuisJour: altitudeDepuis, jour: scene.time.day, elevationM, natif: p.natifDeLAltitude === true });
    return minutesDeMarcheEnAltitude({ minutes: 60, elevationM, acclimate }) / 60;
  };
  // V4-88 — « en cachant le sel » se dit au départ ou en chemin ; la route s'en souvient jusqu'à la porte.
  if (passeEnDouce(text)) voyage = { ...voyage, enDouce: true };
  // V5-15 — forcer un passage fermé : la neige se marche, lentement ; la crue se nage, et le courant peut l'emporter.
  const devant = enForce ? fermetureDevant(voyage.troncons[voyage.index]!, voyage.kmFaits, scene.time.day, saison) : null;
  if (devant && devant.km - voyage.kmFaits < 0.05) {
    const total = devant.genre === "crue" ? p.jetDeCompetence("athletics", "normal") : null;
    if (total !== null && total < DD_DE_LA_CRUE) return { minutes: 60, voyage, faits: [...faits, imprevuDit(GUE_FORCE_FR.manque, `${GUE_FORCE_FR.manque} Athlétisme ${total} contre DD ${DD_DE_LA_CRUE}, raté : 1 h perdue.`)], lieu: null, epuisement: 0 };
    if (total !== null) faits.push(imprevuDit(GUE_FORCE_FR.reussi, `${GUE_FORCE_FR.reussi} Athlétisme ${total} contre DD ${DD_DE_LA_CRUE}, réussi.`));
    voyage = { ...voyage, kmFaits: devant.km + PASSE_KM };
  }
  const parti = voyage;
  const pas = avancerLaRoute({ ...voyage, imprevu: undefined, graine }, scene.time, {
    ferme: (t, km, a) => fermetureDevant(t, km, a.day, saison)?.km ?? null,
    allure: (t, km, a) => allureDuTemps(t, km, a, saison),
    forcer, imprevu, facteurDeMarche, etape: (t, de, a, minutesCeJour) => relaisDEtape(relaisDe(t), t, de, a, minutesCeJour)?.km ?? null });
  faits.push(...faitsImprevus);
  // Les gués passés sur la glace, tronçon après tronçon.
  for (let k = parti.index; k <= pas.voyage.index; k++) {
    const t = pas.voyage.troncons[k]!;
    const [de, a] = [k === parti.index ? parti.kmFaits : 0, k === pas.voyage.index ? pas.voyage.kmFaits : t.km];
    if (t.gues?.some((km) => km > de && km <= a && riviereGelee(t, km, pas.fin.day, saison))) faits.push(imprevuDit(GUE_GELE_FR));
  }
  const passes = await passerLesOuvrages(supabase, { carte, campaignId: p.campaignId, worldId: p.worldId, userId: p.userId, entityId: p.pcEntityId, avecDesBetes: p.charge?.aDesBetes === true, parti, arrive: pas.voyage, noms });
  faits.push(...passes);
  if (pas.arret === "ferme") {
    const genre = fermetureDevant(pas.voyage.troncons[pas.voyage.index]!, pas.voyage.kmFaits, pas.fin.day, saison)?.genre ?? "neige";
    faits.push(imprevuDit(PASSAGE_FERME_FR[genre]), note(QUE_FAIRE_FR[genre]));
    // Rien n'a bougé : l'horloge suit son cours, le personnage reste devant.
    if (pas.minutes === 0) return { minutes: null, voyage: { ...pas.voyage }, faits, lieu: null, epuisement: 0 };
  }
  faits.push(...faitsDuPas(pas, noms).map(dire));
  pas.voyage = {
    ...pas.voyage,
    carnet: noterLaRoute(voyage.carnet ?? [], {
      jour: scene.time.day,
      minutes: pas.minutes,
      terrain: ((t) => (t && t.kind !== "sea" ? (t.terrain ?? "grassland") : null))(pas.voyage.troncons[pas.voyage.index]),
      ...tempsDuCarnet(pas.voyage, scene.time.day, saison),
      ...(marque ? { marque } : {}),
    }),
  };
  if (pas.arret === "arrivee") {
    const carnet = pas.voyage.carnet ?? [];
    const bilan = bilanDuVoyage(carnet, pas.fin.day);
    const enMer = pas.voyage.troncons.at(-1)?.kind === "sea";
    faits.push(
      dire({
        sorte: "route_arrivee",
        cible: ref(pas.voyage.destinationSiteId, pas.voyage.destinationName),
        ...(bilan ? { moyen: { cle: bilan.temps ?? "", nom: bilan.marquant?.quoi ?? "" }, mesures: { jours: bilan.jours, ...(bilan.marquant ? { jour: bilan.marquant.rang } : {}) } } : {}),
        ...(enMer ? { circonstances: ["en_mer"] as const } : {}),
        texte: `Arrivée à ${pas.voyage.destinationName}.`,
      }),
      // Le détail, jour par jour : il se déplie sous le récit du voyage.
      ...(carnet.length > 1 ? lignesDuCarnet(carnet).map((texte) => dire({ sorte: "route_journee", texte })) : [])
    );
  }
  if (pas.traversees.length > 0 && pas.arret !== "arrivee") faits.push(...surLaRoute(pas.voyage.troncons[pas.voyage.index], pas.voyage.derniereMarche?.day ?? scene.time.day));
  const tireArret = arrete as ImprevuTire | null;
  if (pas.arret === "imprevu" && tireArret) {
    const jet = tireArret.jet ? ` Pour en savoir plus, le moteur demandera ${tireArret.jet.competence} DD ${tireArret.jet.dd}.` : "";
    if (jet) faits.push(note(jet.trim()));
    pas.voyage = { ...pas.voyage, imprevu: { key: tireArret.key, genre: tireArret.genre, seed: tireArret.seed } };
  }
  // V3.2-228 — le soir ou la nuit : une ville à moins d'une heure se rejoint en forçant la marche ; sinon, on campe.
  // V4-214 — un relais au bord du chemin vaut mieux qu'un campement : on y fait étape.
  const auSoir = pas.arret === "soir" || pas.arret === "nuit";
  const ici = pas.voyage.troncons[pas.voyage.index];
  const proche = auSoir ? villeAPortee(pas.voyage) : null;
  const etape = pas.arret === "relais" || (auSoir && !proche && !forcer) ? relaisDuSoir(relaisDe(ici), ici, pas.voyage.kmFaits) : null;
  const halte = auSoir && !etape;
  if (etape) faits.push(dire({ sorte: "route_relais", cible: ref("relais", `le ${etape.relais.nom.charAt(0).toLowerCase()}${etape.relais.nom.slice(1)}`), texte: phraseDuRelais(etape.relais.nom) }));
  if (halte) {
    faits.push(proche ? note(`${proche.name} est à ${proche.km} km : une heure de marche forcée pour y dormir à l'abri, ou un campement au bord du chemin.`) : dire({ sorte: "route_campement", texte: "Le personnage établit un campement au bord du chemin." }));
  }
  const tronconDeLArret = pas.voyage.troncons[pas.voyage.index];
  const tenante = tronconDeLArret ? bandeEnRoute(tronconDeLArret, scene.faitsQuiPesent ?? []) : null;
  // V4-216 : des brigands ou des pirates sur la route d'une bande sont cette bande.
  const laBande = tenante && tenueDeLaRoute(tenante) === "bande" ? { bande: tenante } : {};
  // V5-46 : la terre de ce bout de route, pour ce qui y naît.
  const contreeDeLArret = tronconDeLArret ? betesIci(tronconDeLArret, pas.voyage.kmFaits)?.contree : undefined;
  const naissance = contreeDeLArret ? { naissance: { terre: terreDuSite(carte.map, contreeDeLArret.id, terreDe(contreeDeLArret)) } } : {};
  const rencontre: TourDeRoute["rencontre"] =
    pas.arret === "imprevu" && tireArret && tireArret.genre === "hostile" && tronconDeLArret
      ? tronconDeLArret.kind === "sea"
        ? { genre: "brigands", terrain: "coastal", seed: tireArret.seed, danger, ...laBande } // Des pirates : les brigands du SRD, à l'abordage.
        : tronconDeLArret.terrain
          ? tireArret.key === "menace"
            ? { genre: "menace", terrain: tronconDeLArret.terrain, seed: tireArret.seed, danger, menaceId: menaceDuTroncon(menaces, tronconDeLArret)?.blockId, ...naissance }
            : tireArret.key === "brigands"
              ? { genre: "brigands", terrain: tronconDeLArret.terrain, seed: tireArret.seed, danger, ...laBande }
              : { genre: "bete", terrain: tronconDeLArret.terrain, seed: tireArret.seed, danger, pays: betesIci(tronconDeLArret, pas.voyage.kmFaits)?.betes.rencontre, ...naissance }
          : undefined
      : undefined;
  const croises = pas.arret === "imprevu" ? (groupe as GroupeCroise | null) : null;
  let epuisement = 0;
  for (const { heure, dd } of pas.heuresProlongees) {
    const total = p.jetDeConstitution();
    const reussi = total >= dd;
    if (!reussi) epuisement++;
    faits.push(dire({ sorte: "route_effort", issue: reussi ? "reussite" : "echec", mesures: { total, dd }, sauvegarde: "Constitution", texte: phraseProlongee(heure, dd, total, reussi) }));
  }

  // V5-11 : les pas hors des routes se retiennent ; la carte de la contrée montrera ce qui les borde.
  const surLaCampagne = pasDuVoyage(pas.voyage, pas.arret === "arrivee");
  const marche = surLaCampagne ? { pas: surLaCampagne } : {};

  if (!admin) {
    // Sans droit d'écrire le monde, aucune page ne naît : le voyage avance, la scène reste où elle est.
    return { ...marche, minutes: pas.minutes, voyage: pas.arret === "arrivee" ? undefined : pas.voyage, faits, lieu: null, epuisement };
  }

  if (pas.arret === "arrivee") {
    const habitat = pas.voyage.campagne?.lieux.find((l) => l.id === pas.voyage.destinationSiteId);
    const lieu = habitat ? await pageDeLHabitat(supabase, { worldId: p.worldId, userId: p.userId, carte, lieu: habitat }) : await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.userId, carte, siteId: pas.voyage.destinationSiteId });
    const dernier = pas.voyage.troncons[pas.voyage.troncons.length - 1];
    // Un hameau n'a ni porte ni garde.
    const porte = lieu && !habitat
      ? await passerLaPorte(supabase, {
          lieu, siteId: pas.voyage.destinationSiteId, venuDe: dernier?.from ?? null, history: carte.map.history, avecDesBetes: p.charge?.aDesBetes === true, entityId: p.pcEntityId, worldId: p.worldId, campaignId: p.campaignId, userId: p.userId,
          parLaMer: dernier?.kind === "sea", enDouce: pas.voyage.enDouce === true, jetDeRuse: (avantage) => p.jetDeCompetence(p.ruse ?? "deception", avantage),
        })
      : null;
    if (porte) faits.push(...porte.faits);
    return { ...marche, minutes: pas.minutes, voyage: undefined, faits, lieu, epuisement, ...(porte?.contrebande ? { contrebande: porte.contrebande } : {}) };
  }

  const route = await pageDeLaRoute(supabase, { worldId: p.worldId, userId: p.userId, carte, troncon: pas.voyage.troncons[pas.voyage.index], noms });
  if (etape) {
    const lieu = await lieuDuRelais(supabase, { worldId: p.worldId, userId: p.userId, timelineId: carte.timelineId, troncon: ici, relais: etape.relais });
    if (lieu) return { ...marche, minutes: pas.minutes, voyage: { ...pas.voyage, kmFaits: etape.km, relais: { entityId: lieu, nom: etape.relais.nom, km: etape.km }, troncons: pas.voyage.troncons.map((t, k) => (k === pas.voyage.index && route ? { ...t, roadEntityId: route } : t)) }, faits, lieu, epuisement };
  }
  const troncons = pas.voyage.troncons.map((t, k) => (k === pas.voyage.index && route ? { ...t, roadEntityId: route } : t));
  return { ...marche, minutes: pas.minutes, voyage: { ...pas.voyage, troncons }, faits, lieu: route, epuisement, ...(rencontre ? { rencontre } : {}), ...(croises ? { groupe: croises } : {}), ...(halte || etape ? { halte: true as const } : {}) };
}

/**
 * V4-87, V4-88 — la porte d'une ville, ou son port. Le péage, quand l'État
 * taxe une denrée : qui ne peut pas payer entre quand même, la garde le laisse
 * passer pour cette fois ; par la mer, il est dans le prix du passage. La
 * fouille, quand le personnage porte ce que la loi d'ici interdit. Qui a dit
 * cacher ce qu'il porte évite l'un et trompe l'autre, si son jet le permet.
 *
 * Coût (docs/QUOTAS.md) : à l'arrivée d'un voyage, une lecture (le bloc
 * « Ville », où le MJ a pu régler le commerce) ; l'inventaire si la ville
 * interdit une denrée, la monnaie seulement quand il y a un péage.
 */
async function passerLaPorte(
  supabase: TypedClient,
  p: {
    lieu: string; siteId: string; /** La dernière ville traversée. */ venuDe: string | null; history: GeneratedWorldBlockData["history"]; avecDesBetes: boolean; entityId: string; worldId: string; campaignId: string; userId: string;
    parLaMer: boolean; enDouce: boolean; jetDeRuse: (avantage: "normal" | "disadvantage") => number;
  }
): Promise<{ faits: string[]; contrebande?: { loi: LoiDeLaVille; lots: number } }> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.lieu], "settlement");
  const ville = bloc ? zSettlementBlockData.safeParse(bloc.data) : null;
  if (ville && !ville.success) console.error("Bloc settlement illisible, le péage suit l'État", p.lieu, ville.error.issues.slice(0, 3));
  const present = presentDe(p.siteId, p.history);
  const politiques = avecLaLoiDesDrogues((ville?.success ? ville.data.policies : undefined) ?? present?.politiques ?? [], present?.vice?.statuts);
  const peage = p.parLaMer ? 0 : peageDeLaPorte(politiques, p.avecDesBetes);
  // V4-279 : qui vient d'un pays aux péages communs les a déjà payés.
  const etat = peage > 0 && present?.diplomatie && p.venuDe ? capitaleDuMaitre(p.history, p.venuDe)?.stateId : undefined;
  const commune = etat === undefined ? null : exempteDePeage(present!.diplomatie!, etat);
  // V4-355 : là où la guilde est reconnue, une plaque de rang D passe sans payer. Lu seulement quand il y a un péage.
  const plaque = peage > 0 && commune === null && (await droitsDuPersonnage(supabase, { campaignId: p.campaignId, worldId: p.worldId, pcEntityId: p.entityId, cityId: p.lieu, ville: ville?.success ? ville.data : null })).includes("gate_toll_free");
  const franchise = commune !== null || plaque;
  const prix = franchise ? 0 : peage;
  const libre = plaque ? [GUILDE_FR.porteOuverte] : commune === null ? [] : [`À la porte de la ville, la garde ne demande rien au personnage : on ne paie qu'une fois pour traverser ces terres (${commune}).`];
  const caches = ville?.success && politiques.some((x) => x.policy === "ban") ? lotsInterdits((await readInventorySnapshot(supabase, p.entityId))?.items ?? [], politiques) : [];
  if (prix === 0 && caches.length === 0) return { faits: libre };

  const loi = ville?.success ? loiDeLaVille(ville.data) : null;
  const lots = caches.reduce((n, l) => n + l.qty, 0);
  const issue = issueDeLaPorte({
    repression: loi?.zele ?? 0.5, lotsInterdits: lots, peage: prix > 0, enDouce: p.enDouce, avecDesBetes: p.avecDesBetes,
    tirage: serverRng.nextInt(1_000) / 1_000, total: p.jetDeRuse(p.enDouce ? "normal" : "disadvantage"),
  });
  const faits: string[] = [...libre];
  if (issue.interdit === "libre") faits.push(note(NOIR_FR.porteLibre));
  if (issue.interdit === "cachee") faits.push(note(NOIR_FR.porteCachee));
  if (issue.interdit === "pris") faits.push(note(NOIR_FR.portePrise(caches.map((l) => l.label))));
  if (issue.peage === "evite") faits.push(note(NOIR_FR.peageEvite));
  if (issue.peage === "trahi") faits.push(note(NOIR_FR.peageTrahi));
  if (issue.peage === "du" || issue.peage === "trahi") {
    const paye = await payerLePassage(supabase, { entityId: p.entityId, campaignId: p.campaignId, userId: p.userId, prix });
    faits.push(
      paye === true
        ? `À la porte de la ville, le personnage paie ${sommeEnMots(prix)} de péage.`
        : `À la porte de la ville, le péage est de ${sommeEnMots(prix)}${paye === false ? ", et la bourse n'y suffit pas" : ` ; ${paye}`} : la garde laisse entrer le personnage pour cette fois.`
    );
  }
  return { faits, ...(loi && (issue.interdit === "pris" || issue.peage === "trahi") ? { contrebande: { loi, lots } } : {}) };
}

/** La page d'une ville de la carte (ou d'un lieu d'aventure connu, V4-43) : celle qui existe, sinon elle naît. `null` si elle ne peut pas naître. */
export async function pageDeLaVille(
  supabase: TypedClient,
  p: { worldId: string; userId: string; carte: NonNullable<Awaited<ReturnType<typeof lireLaCarte>>>; siteId: string }
): Promise<string | null> {
  const placee = p.carte.map.places.find((pl) => pl.siteId === p.siteId)?.entity.id ?? p.carte.map.placePages?.find((x) => x.placeId === p.siteId)?.entity.id;
  if (placee) return placee;
  const nes = await creerLesPagesDesVilles(supabase, { worldId: p.worldId, userId: p.userId, carte: p.carte, siteIds: [p.siteId] });
  if (nes.ok) return nes.created[0]?.id ?? null;
  console.error("Voyage : la ville n'a pas pu naître", p.worldId, p.siteId, nes.reason);
  return null;
}

/**
 * La page d'une route de la carte, née masquée au premier passage (comme
 * les lieux alentour) ; la carte retient qu'elle existe, pour qu'une route
 * n'en reçoive jamais deux. `null` si elle ne peut pas naître.
 */
async function pageDeLaRoute(
  supabase: TypedClient,
  p: { worldId: string; userId: string; carte: CarteDuMonde; troncon: TronconDeVoyage; noms: ReadonlyMap<string, string> }
): Promise<string | null> {
  if (p.troncon.roadEntityId) return p.troncon.roadEntityId;
  const key = cleDeRoute(p.troncon);
  const connue = p.carte.map.roads?.find((r) => r.key === key);
  if (connue) return connue.entity.id;

  const [a, b] = key.split("|").map((id) => p.noms.get(id) ?? id);
  const name = p.troncon.kind === "sea" ? `Traversée de ${a} à ${b}` : p.troncon.kind === "trail" ? `Sentier de ${a} à ${b}` : `Route de ${a} à ${b}`;
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name, aliases: [] }], freshWorld: false });
  if (!cree) return null;

  // V4-214 — la page dit la route telle qu'elle est ce jour-là ; elle ne se corrige pas toute seule.
  await decrireLaRoute(supabase, { entityId: cree.id, userId: p.userId, troncon: p.troncon });

  let ne = cree.id;
  const retenue = await retenirSurLaCarte(supabase, {
    carte: p.carte,
    userId: p.userId,
    deja: (base) => {
      const deja = base.roads?.find((r) => r.key === key);
      if (deja) ne = deja.entity.id;
      return deja !== undefined;
    },
    changer: (base) => ({ ...base, roads: [...(base.roads ?? []), { key, entity: { kind: "entity", id: cree.id } }] }),
  });
  if (retenue) return ne;
  console.error("Voyage : la carte n'a pas retenu la page de la route", p.worldId, key);
  return cree.id;
}

/**
 * V5-18 — les cols, les gués et les ponts que ce tour a fait passer : ce qu'on
 * en voit, le péage là où l'État qui les tient taxe une denrée (une fois par
 * pays et par tour), et leur page, qui naît au premier passage.
 *
 * Coût (docs/QUOTAS.md) : rien sur un chemin sans passage, ni à un passage déjà
 * connu et sans péage ; sinon ses pages, et une écriture de la carte pour toutes.
 */
async function passerLesOuvrages(
  supabase: TypedClient,
  p: { carte: CarteDuMonde; campaignId: string; worldId: string; userId: string; entityId: string; avecDesBetes: boolean; parti: Voyage; arrive: Voyage; noms: ReadonlyMap<string, string> }
): Promise<string[]> {
  const { world, history, placePages, factions } = p.carte.map;
  const faits: string[] = [];
  const payes = new Set<string | null>();
  const neuves = new Map<string, string>();
  let langues: ReturnType<typeof languesDuMonde> | null = null;
  let admin: boolean | null = null;
  for (let k = p.parti.index; k <= p.arrive.index; k++) {
    const t = p.arrive.troncons[k]!;
    for (const o of ouvragesPasses(t, k === p.parti.index ? p.parti.kmFaits : 0, k === p.arrive.index ? p.arrive.kmFaits : t.km)) {
      const ville = world.sites.find((s) => s.id === o.siteId);
      langues ??= languesDuMonde(world);
      const nom = nomDeLOuvrage(world.seed, o, ville?.cultureId ? langues.get(ville.cultureId) : undefined);
      faits.push(imprevuDit(phraseDeLOuvrage(o, nom, world.states.find((s) => s.id === ville?.stateId)?.name ?? null)));
      const present = presentDe(o.siteId, history);
      const peage = ville?.stateId && !t.bande && !payes.has(ville.stateId) ? peageDeLaPorte(present?.politiques ?? [], p.avecDesBetes) : 0;
      // V4-279 : qui vient d'un pays aux péages communs les a déjà payés.
      const venuDe = peage > 0 && present?.diplomatie ? capitaleDuMaitre(history, t.from)?.stateId : undefined;
      const prix = venuDe !== undefined && exempteDePeage(present!.diplomatie!, venuDe) !== null ? 0 : peage;
      if (prix > 0) {
        payes.add(ville!.stateId);
        const paye = await payerLePassage(supabase, { entityId: p.entityId, campaignId: p.campaignId, userId: p.userId, prix });
        faits.push(note(phraseDuPeageDuPassage(sommeEnMots(prix), paye === true)));
      }
      let page = placePages?.find((x) => x.placeId === o.id)?.entity.id ?? neuves.get(o.id) ?? null;
      admin ??= await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId });
      if (!page && admin) {
        page = await pageDeLOuvrage(supabase, { worldId: p.worldId, userId: p.userId, nom, genre: o.genre, route: `${p.noms.get(t.from) ?? t.from} – ${t.toName}` });
        if (page) neuves.set(o.id, page);
        const etat = factions.find((f) => f.stateId === ville?.stateId)?.entity.id;
        if (page && etat) await insertImportedRelations(supabase, [{ worldId: p.worldId, sourceEntityId: page, targetEntityId: etat, relationType: "part_of", visibilityLevel: "gm", createdBy: p.userId }]);
      }
      if (page) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: page, level: "known" });
    }
  }
  if (neuves.size === 0) return faits;
  // Une seule écriture de la carte pour tous les passages du tour.
  const manquent = (base: GeneratedWorldBlockData) => [...neuves].filter(([id]) => !base.placePages?.some((x) => x.placeId === id));
  const retenue = await retenirSurLaCarte(supabase, {
    carte: p.carte,
    userId: p.userId,
    deja: (base) => manquent(base).length === 0,
    changer: (base) => ({ ...base, placePages: [...(base.placePages ?? []), ...manquent(base).map(([placeId, id]) => ({ placeId, entity: { kind: "entity" as const, id } }))] }),
  });
  if (!retenue) console.error("Voyage : la carte n'a pas retenu la page d'un passage", p.worldId, [...neuves.keys()]);
  return faits;
}

/**
 * V3.2-232 — Le passage en mer se paie au départ, le péage d'une porte à l'arrivée (V4-87), en pièces d'argent (le système de
 * monnaie rend la monnaie). `true` : payé ; `false` : la bourse ne suffit
 * pas ; une phrase : l'écriture a échoué pour une autre raison (journalisée).
 */
async function payerLePassage(supabase: TypedClient, p: { entityId: string; campaignId: string; userId: string; prix: number }): Promise<true | false | string> {
  const inventaire = await readInventorySnapshot(supabase, p.entityId);
  if (!inventaire) return false;
  const system = await readCurrencySystemForEntity(supabase, { entityId: p.entityId, campaignId: p.campaignId });
  if (totalValueCp(inventaire.currency, system) < prixEnCuivre(p.prix)) return false;
  const ecrit = await changeCurrency(supabase, { entityId: p.entityId, delta: { sp: -p.prix }, actorUserId: p.userId, system });
  if (!("error" in ecrit)) return true;
  if (ecrit.error === "insufficient_funds") return false;
  console.error("Voyage : le passage ou le péage n'a pas pu être payé", p.entityId, ecrit.error);
  return "la bourse n'a pas pu être débitée";
}

/**
 * V3.2-226 — un jet de compétence du personnage pendant la route (égarement),
 * lancé par le serveur (règle 8) : d20, avantage ou désavantage du rythme,
 * plus le modificateur de la fiche.
 */
export function jetDeCompetenceDuServeur(skills: Record<Skill, { mod: number }>): (competence: Skill, avantage: "normal" | "advantage" | "disadvantage") => number {
  return (competence, avantage) => {
    const a = serverRng.nextInt(20) + 1;
    const b = serverRng.nextInt(20) + 1;
    const de = avantage === "advantage" ? Math.max(a, b) : avantage === "disadvantage" ? Math.min(a, b) : a;
    return de + (skills[competence]?.mod ?? 0);
  };
}

/** V4-214 — les relais d'un tronçon : ceux que le trafic y fait vivre, et ceux où le personnage est déjà passé. */
export function relaisDuTroncon(map: GeneratedWorldBlockData, graine: number, t: TronconDeVoyage): Relais[] {
  if (t.kind === "sea" || !t.trafic) return [];
  const connus = map.roads?.find((r) => r.key === cleDeRoute(t))?.relais ?? [];
  const vivants = relaisDuLien({ graine, from: t.from, to: t.to, km: t.km, cran: t.trafic.cran });
  return [...vivants.filter((v) => !connus.some((c) => c.rang === v.rang)), ...connus.map((c) => ({ rang: c.rang, km: c.rang * KM_ENTRE_RELAIS, nom: c.nom }))];
}

/**
 * V4-214 — la page du relais où l'on s'arrête : celle qui existe, sinon elle
 * naît, et la carte retient qu'elle existe. La carte est relue : la page de la
 * route a pu y être inscrite à l'instant.
 */
async function lieuDuRelais(supabase: TypedClient, p: { worldId: string; userId: string; timelineId: string; troncon: TronconDeVoyage; relais: Relais }): Promise<string | null> {
  const key = cleDeRoute(p.troncon);
  let ne: string | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const carte = (await lireLeMondeEtSesBlocs(supabase, p.timelineId)).carte;
    if (!carte) return ne;
    const route = carte.map.roads?.find((r) => r.key === key);
    const connu = route?.relais?.find((r) => r.rang === p.relais.rang);
    if (connu) return connu.entity.id;
    const noms = new Map(carte.map.world.sites.map((s) => [s.id, s.name]));
    ne ??= await pageDuRelais(supabase, { worldId: p.worldId, userId: p.userId, relais: p.relais, route: `${noms.get(p.troncon.from) ?? p.troncon.from} – ${p.troncon.toName}` });
    if (!ne || !route) return ne;
    const inscrit = { rang: p.relais.rang, nom: p.relais.nom, entity: { kind: "entity" as const, id: ne } };
    const saved = await ecrireLeMonde(supabase, { carte, suivant: { ...carte.tire, roads: carte.tire.roads?.map((r) => (r.key === key ? { ...r, relais: [...(r.relais ?? []), inscrit] } : r)) }, parties: ["pages"], userId: p.userId });
    if (saved.ok) return ne;
    if (saved.reason !== "conflict") break;
  }
  console.error("Voyage : la carte n'a pas retenu la page du relais", p.worldId, key, p.relais.rang);
  return ne;
}
