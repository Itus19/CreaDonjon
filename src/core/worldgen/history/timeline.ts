import { ACTE_DE_FOI_FR } from "@/src/i18n/foiFr";
import { BANDE_FR, FIN_DE_BANDE_FR } from "../../../i18n/bandesFr";
import { estUnPeuple } from "../bandes";
import { demandeDeLaCle } from "../demandes";
import { direLaLoi, direLeGroupe, NOM_DU_DEGRE, direLIssue, direLaDemande, direLAxe, PHRASE_DE_LA_REPONSE, PHRASE_DU_FAIT, TITRE_DU_DEPLACEMENT } from "../direLaContestation";
import type { GenreDeGroupe } from "../groupes";
import { loiDeLaCle } from "../lois";
import { CATALOGUE_DES_CORPS, nomDuCorps, PHRASE_DE_LA_FIN_D_UN_CORPS } from "../corps";
import { CATALOGUE_DES_PACTES, direLePacte, PHRASE_DE_LA_FIN, PHRASE_DU_PAIEMENT } from "../pactes";
import { LOIS_DE_FAMILLE, type CauseDeBascule, type ConditionDeParente, type LoiDeFamille } from "../parente";
import { phraseDeLaBascule, phraseDeParente } from "../../../i18n/parenteFr";
import { phraseDeLaMort, phraseDeLaNaissance, phraseDeLaLoi, phraseDuChangementDeLangue, phraseDuRetour, TITRE_DE_LA_LOI_FR } from "../../../i18n/languesFr";
import { PERTE_FR, PORTEUR_FR } from "../../../i18n/savoirsFr";
import { CAUSE_DU_TRAVAIL_FR, phraseDeLaBasculeDuTravail, VISAGE_DU_GRIEF_FR } from "../../../i18n/travailFr";
import { DECLENCHEUR_FR, direLInterdit, DOU_CELA_REVIENT, POURQUOI_AU_JOUR, TENANT_FR, TITRE_DE_LA_RAFLE, violenceVisait } from "../../../i18n/enversFr";
import { effetDeLaPolitique, nomDeLEdit, type Politique } from "../../economie/politiques";
import { RUINES_DE_TERRE } from "../milieu";
import { INSTITUTIONS, PHRASE_DE_FIN } from "../societe";
import type { GameDate } from "../../calendar/types";
import type { TimelineEntry, TimelineScope } from "../../schemas/blocks/timeline";
import { routesLibres } from "../liens";
import type { AbstractWorld } from "../world";
import type { Chronicle, HistoryEvent } from "./simulate";
import { NOM_DE_LA_LOI, PHRASE_DE_LA_RAISON } from "../succession";
import { idOf } from "./sim/journal";
import { direLesEcarts, type MotifDeCourant } from "../courants";
import type { RoleDeFigure } from "./figures";
import { hostile, NOM_DE_LA_FIN, PHRASE_DE_LA_CONDUITE, PUISSANCES } from "../puissances";
import { APRES_LA_CRISE, TRACES } from "../reponses";

/**
 * La chronique en entrées de frise (ADR 0048) : ce qui sera écrit sur la
 * fiche `world_timeline` d'un monde quand on figera son histoire.
 *
 * Toutes les entrées sont réservées au MJ : la toile de fond se découvre
 * (ADR 0104 §3, brouillard), elle ne s'affiche pas d'office aux personnes
 * qui jouent. Les identifiants sont stables, pour qu'une même chronique
 * réécrite ne double rien.
 */

/**
 * « de » ou « d' ». Contrairement à la frise (`worldTimeline.ts`), on n'élide
 * jamais devant un h : un nom généré (Hornver, Haldar) n'a pas de h muet connu,
 * et « de Hornver » reste correct là où « d'Hornver » sonne faux.
 */
function de(name: string): string {
  const n = name.trim();
  // V3.2-191 — les États du passé portent un titre : « du Royaume de… », « de la Marche de… », « de l'Empire de… ».
  if (/^(Royaume) /.test(n)) return `du ${n}`;
  if (/^(Cité|Marche) /.test(n)) return `de la ${n}`;
  if (/^Empire /.test(n)) return `de l'${n}`;
  return /^[aeiouyàâäéèêëîïôöùûü]/i.test(n) ? `d'${n}` : `de ${n}`;
}

/** « à » devant un nom d'État (« au Royaume de… », « à la Marche de… », « à l'Empire de… »). */
function a(name: string): string {
  const n = name.trim();
  if (/^Royaume /.test(n)) return `au ${n}`;
  if (/^(Cité|Marche) /.test(n)) return `à la ${n}`;
  if (/^Empire /.test(n)) return `à l'${n}`;
  return `à ${n}`;
}

function ordinal(n: number): string {
  return n === 1 ? "1er" : `${n}e`;
}

/** V4-217 — ce que fait un État d'un commerce de l'ombre, dans l'ordre de `STATUTS_LEGAUX`, et ces commerces. */
const DECRET_FR = ["laisse libres", "taxe", "encadre", "prend en régie", "interdit"];
const COMMERCE_FR = ["les drogues", "les jeux d'argent", "les maisons closes", "les combats de fosse"];

function listNames(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
}

/** V4-87 — chaque politique répond à une sorte de crise (`choisirLaPolitique`). */
const POURQUOI_CET_EDIT: Readonly<Record<Politique, string>> = {
  price_cap: "Le pain manque", ban: "Le grain va au pain d'abord", requisition: "La guerre vide les caisses", tax: "Le trésor doit de l'argent", licensed: "Le trésor doit de l'argent", monopoly: "Le trésor doit de l'argent", state_run: "Le trésor doit de l'argent",
};

/** « 1 240 » : un nombre de gens, avec l'espace des milliers. */
const milliers = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, " ");

function yearDate(year: number, endYear: number | null = null): GameDate {
  return {
    year,
    month: null,
    day: null,
    precision: "year",
    end: endYear === null || endYear === year ? null : { year: endYear, month: null, day: null },
    label: null,
  };
}

export function chronicleToTimelineEntries(chronicle: Chronicle, world: AbstractWorld): TimelineEntry[] {
  const siteName = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
  const site = new Map(world.sites.map((s) => [s.id, s]));
  const stateName = new Map([...world.states, ...(chronicle.pastStates ?? [])].map((s) => [s.id, s.name]));
  const nameOf = (id: string) => stateName.get(id) ?? id;
  const visibility: TimelineEntry["visibility"] = { level: "gm", scopeId: null };
  const regionName = new Map((world.regions ?? []).map((r) => [r.id, r.name]));
  /** « en Skipsia » pour une province, « à Hornver » (et « et alentour ») pour une ville seule ou sans province. */
  const regionLabel = (regionId: string, siteIds: readonly string[]) => {
    const province = regionName.get(regionId);
    if (province) return `en ${province}`;
    const first = siteName.get(siteIds[0] ?? regionId) ?? regionId;
    return siteIds.length > 1 ? `à ${first} et alentour` : `à ${first}`;
  };

  const toEntry = (event: HistoryEvent): TimelineEntry => {
    if (event.kind === "founding") {
      const name = siteName.get(event.siteId) ?? event.siteId;
      const zone = site.get(event.siteId)?.settlement.zone;
      const scope: TimelineScope = event.isStateFounding ? "major" : zone === "bourg" ? "detail" : "notable";
      const title = event.isStateFounding && event.stateId
        ? `Fondation ${de(name)}, capitale ${de(nameOf(event.stateId))}`
        : `Fondation ${de(name)}`;
      // V5-81 : le berceau d'un peuple existait avant la chronique ; c'est son premier fait.
      const ne = world.cultures.find((c) => c.cradleSiteId === event.siteId);
      if (ne) return { id: `history:founding:${event.siteId}`, date: yearDate(event.year), kind: "founding", title: `${name}, berceau du peuple ${ne.name}`, summary: "Ses murs sont plus vieux que toute mémoire.", visibility, scope: "major" };
      return { id: `history:founding:${event.siteId}`, date: yearDate(event.year), kind: "founding", title, summary: "", visibility, scope };
    }
    if (event.kind === "war") {
      const sides = [...event.attackers, ...event.defenders];
      return {
        id: `history:war:${event.year}:${sides.join("+")}`,
        date: yearDate(event.year, event.endYear),
        kind: "war",
        title: event.name ?? `Guerre entre ${listNames(event.attackers.map(nameOf))} et ${listNames(event.defenders.map(nameOf))}`,
        summary: "",
        visibility,
        scope: "major",
      };
    }
    if (event.kind === "eruption") {
      const where = event.siteIds.map((id) => siteName.get(id) ?? id);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "disaster",
        title: `Éruption : ${event.name}`,
        summary: where.length > 0 ? `Les récoltes de ${listNames(where.slice(0, 5))}${where.length > 5 ? " et d'autres villes" : ""} sont perdues ; le monde a froid les années suivantes.` : "Le monde a froid les années suivantes.",
        visibility,
        scope: "major",
      };
    }
    if (event.kind === "drought") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year, event.endYear),
        kind: "disaster",
        title: `Sécheresse ${regionLabel(event.regionId, event.siteIds)}`,
        summary: "",
        visibility,
        scope: "detail",
      };
    }
    if (event.kind === "climate_era") {
      const age = event.tone === "froid" ? "Un âge froid" : "Un âge doux";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year, event.endYear),
        kind: "climate",
        title: event.endYear === null ? `${age}, qui dure encore` : age,
        summary: "",
        visibility,
        scope: "major",
      };
    }
    if (event.kind === "famine") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year, event.endYear),
        kind: "famine",
        title: `Famine ${regionLabel(event.regionId, event.siteIds)}`,
        summary: "",
        visibility,
        scope: event.severity >= 0.5 ? "notable" : "detail",
      };
    }
    if (event.kind === "game_collapse" || event.kind === "wolf_winter") {
      const loups = event.kind === "wolf_winter";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year, loups ? null : event.endYear),
        kind: "disaster",
        title: `${loups ? "Hiver des loups" : "Gibier décimé"} ${regionLabel(event.regionId, event.siteIds)}`,
        summary: loups ? "Affamés, ils viennent jusqu'aux portes des villages." : "",
        visibility,
        scope: loups ? "notable" : "detail",
      };
    }
    if (event.kind === "flood" || event.kind === "earthquake" || event.kind === "locusts" || event.kind === "storm") {
      const nom = { flood: "Crue", earthquake: "Séisme", locusts: "Sauterelles", storm: "Tempête" }[event.kind];
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "disaster",
        title: `${nom} ${regionLabel(event.regionId, event.siteIds)}`,
        summary: "",
        visibility,
        scope: event.deathShare >= 0.05 ? "notable" : "detail",
      };
    }
    if (event.kind === "fire") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "disaster",
        title: `Incendie à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: "",
        visibility,
        scope: event.wealthLoss >= 0.3 ? "notable" : "detail",
      };
    }
    // V4-40 — une terre trop exploitée qui cède.
    if (event.kind === "land_ruined") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "disaster",
        title: `${RUINES_DE_TERRE[event.nature].titre} à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: "",
        visibility,
        scope: event.severity >= 0.4 ? "notable" : "detail",
      };
    }
    if (event.kind === "epidemic") {
      const autres = event.siteCount - event.siteIds.length;
      const villes = event.siteIds.map((id) => siteName.get(id) ?? id);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year, event.endYear),
        kind: "epidemic",
        title: `Épidémie partie de ${siteName.get(event.originSiteId) ?? event.originSiteId}`,
        summary: `Elle touche ${listNames(villes.slice(0, 5))}${villes.length > 5 || autres > 0 ? ` et ${event.siteCount - Math.min(5, villes.length)} autres villes` : ""}.`,
        visibility,
        scope: event.siteCount >= 10 ? "major" : "notable",
      };
    }
    if (event.kind === "refounding") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "founding",
        title: `Refondation de ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: "",
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "ruin") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "ruin",
        title: `${siteName.get(event.siteId) ?? event.siteId} est désertée`,
        summary: "",
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "exodus") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "migration",
        title: `Exode ${regionLabel(event.regionId, event.toSiteIds)}`,
        summary: "",
        visibility,
        scope: event.people >= 5_000 ? "notable" : "detail",
      };
    }
    if (event.kind === "state_birth") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: event.fromStateId ? "secession" : "custom",
        title: `Naissance ${de(nameOf(event.stateId))} à ${siteName.get(event.capitalSiteId) ?? event.capitalSiteId}`,
        summary: event.fromStateId ? `La ville se détache ${de(nameOf(event.fromStateId))}.` : "",
        visibility,
        scope: "major",
      };
    }
    if (event.kind === "war_end") {
      const vainqueurs = event.winner === "attackers" ? event.attackers : event.winner === "defenders" ? event.defenders : [];
      const vaincus = event.winner === "attackers" ? event.defenders : event.winner === "defenders" ? event.attackers : [];
      const villes = event.siteIds.map((id) => siteName.get(id) ?? id);
      const clauses = [
        villes.length > 0 ? `${listNames(vaincus.slice(0, 1).map(nameOf))} cède ${listNames(villes.slice(0, 5))}${villes.length > 5 ? ` et ${villes.length - 5} autres villes` : ""}.` : "",
        event.deaths && event.deaths[0] + event.deaths[1] > 0 ? `Morts : ${(event.deaths[0] + event.deaths[1]).toLocaleString("fr-FR")}.` : "",
        event.tribute ? "Un tribut est versé." : "",
        event.vassal ? `${listNames(vaincus.slice(0, 1).map(nameOf))} devient vassal ${de(nameOf(vainqueurs[0] ?? ""))}.` : "",
      ].filter((c) => c !== "");
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "treaty",
        title:
          vainqueurs.length === 0
            ? `Paix blanche entre ${listNames(event.attackers.map(nameOf))} et ${listNames(event.defenders.map(nameOf))}`
            : `Paix : victoire ${de(listNames(vainqueurs.map(nameOf)))} sur ${listNames(vaincus.map(nameOf))}`,
        summary: clauses.join(" "),
        visibility,
        scope: event.siteIds.length > 0 || event.vassal ? "major" : "notable",
      };
    }
    if (event.kind === "town_taken") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "town_taken",
        title: `Siège de ${siteName.get(event.siteId) ?? event.siteId}, prise ${de(nameOf(event.toStateId))}`,
        summary: `La ville est enlevée ${de(nameOf(event.fromStateId))}.`,
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "capital_moved") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "custom",
        title: `La capitale ${de(nameOf(event.stateId))} passe à ${siteName.get(event.toSiteId) ?? event.toSiteId}`,
        summary: event.byLender ? `${siteName.get(event.toSiteId) ?? event.toSiteId} avait prêté ${a(nameOf(event.stateId))}, qui ne pouvait plus rendre : ses marchands gouvernent désormais.` : `${siteName.get(event.fromSiteId) ?? event.fromSiteId} est perdue.`,
        visibility,
        scope: "major",
      };
    }
    if (event.kind === "state_fall") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "fall",
        title: `Chute ${de(nameOf(event.stateId))}`,
        summary: event.reason === "conquete" ? "Ses dernières villes sont conquises." : event.reason === "effondrement" ? "Le royaume se défait : ses provinces vont chacune leur chemin." : event.reason === "annexion" ? "Vassal depuis des générations, il est rattaché à son suzerain." : event.reason === "reglement" ? "Ses dernières villes se partagent entre ses voisins." : "",
        visibility,
        scope: "major",
      };
    }
    // V4-279 — les corps qui ne sont d'aucun État.
    if (event.kind === "body_founded" || event.kind === "body_ended") {
      const nom = nomDuCorps(event.body, siteName.get(event.siteId) ?? "?");
      const ne = event.kind === "body_founded";
      const ailleurs = ne && !event.stateIds ? event.siteIds.filter((id) => id !== event.siteId).flatMap((id) => siteName.get(id) ?? []) : [];
      const dOu = ne && event.faithName !== null ? ` Sa foi : ${event.faithName}.` : ne && event.stateId !== null ? ` Sa charte lui vient ${de(nameOf(event.stateId))}.` : ne && event.stateIds ? ` Ses membres : ${event.stateIds.map(nameOf).join(", ")}.` : "";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: ne ? `Fondation : ${nom}` : `Fin : ${nom}`,
        summary: ne ? `Désormais, ${CATALOGUE_DES_CORPS[event.body].fait}.${dOu}${ailleurs.length > 0 ? ` Ses maisons, hors du siège : ${ailleurs.slice(0, 3).join(", ")}${ailleurs.length > 3 ? " et d'autres" : ""}.` : ""}` : `${PHRASE_DE_LA_FIN_D_UN_CORPS[event.reason]} C'était là depuis ${event.since}.`,
        visibility,
        scope: "notable",
      };
    }
    // V4-279 — les pactes, signés et défaits.
    if (event.kind === "pact_signed" || event.kind === "pact_broken") {
      const membres = event.stateIds.map(nameOf);
      const contre = event.againstId === null ? null : nameOf(event.againstId);
      const signe = event.kind === "pact_signed";
      const qui = signe ? event.joinedId : event.ended ? null : event.byStateId;
      const pacte = direLePacte(event.pact, membres, contre, event.family);
      const echange = signe && event.payment ? ` En échange : ${PHRASE_DU_PAIEMENT[event.payment]}.` : "";
      const route = !signe && event.siteIds?.length === 2 ? ` C'était entre ${siteName.get(event.siteIds[0]!) ?? "?"} et ${siteName.get(event.siteIds[1]!) ?? "?"}.` : "";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "treaty",
        title: signe ? (qui ? `${capitalize(nameOf(qui))} rejoint le pacte contre ${contre ?? ""}` : pacte) : qui ? `${capitalize(nameOf(qui))} quitte le pacte contre ${contre ?? ""}` : `Fin du ${pacte[0]!.toLowerCase()}${pacte.slice(1)}`,
        summary: signe ? `Désormais, ${CATALOGUE_DES_PACTES[event.pact].change}.${echange}` : `${PHRASE_DE_LA_FIN[event.reason]} ${route.trimStart()}${route ? " " : ""}Il tenait depuis ${event.since}.`,
        visibility,
        scope: !signe && (event.reason === "absent" || event.reason === "war" || event.reason === "perjury") ? "major" : "notable",
      };
    }
    if (event.kind === "treaty") {
      const villes = event.siteIds.map((id) => siteName.get(id) ?? id);
      const motifs: Record<string, string> = {
        paix: "à la paix",
        mariage: "en dot d'un mariage",
        arbitrage: "après un arbitrage",
        rachat: "contre rachat",
        heritage: "par héritage",
        vassalite: "",
        partage: "à sa chute",
      };
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "treaty",
        title:
          villes.length === 0
            ? `Traité entre ${nameOf(event.fromStateId)} et ${nameOf(event.toStateId)} : fin de la vassalité`
            : `Traité : ${nameOf(event.fromStateId)} cède ${listNames(villes.slice(0, 5))}${villes.length > 5 ? ` et ${villes.length - 5} autres villes` : ""} ${motifs[event.motive] ?? ""}`.trim(),
        summary: villes.length > 0 ? `${villes.length > 1 ? "Les villes passent" : "La ville passe"} ${a(nameOf(event.toStateId))}.` : "",
        visibility,
        scope: villes.length > 1 ? "major" : "notable",
      };
    }
    if (event.kind === "uprising") {
      const villes = event.siteIds.map((id) => siteName.get(id) ?? id);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "revolt",
        title: `Soulèvement contre ${nameOf(event.fromStateId)} : ${listNames(villes.slice(0, 5))}${villes.length > 5 ? ` et ${villes.length - 5} autres villes` : ""}`,
        summary: `${villes.length > 1 ? "Elles rejoignent" : "Elle rejoint"} ${nameOf(event.toStateId)}.`,
        visibility,
        scope: villes.length > 2 ? "major" : "notable",
      };
    }
    if (event.kind === "rallying") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "treaty",
        title: `${siteName.get(event.siteId) ?? event.siteId} se donne ${a(nameOf(event.toStateId))}`,
        summary: "",
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "independence") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "secession",
        title: `Indépendance de ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `La ville quitte ${nameOf(event.fromStateId)}.`,
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "economic_era") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year, event.endYear),
        kind: "economy",
        title: event.tone === "age_d_or" ? `Âge d'or ${de(nameOf(event.stateId))}` : `Crise ${de(nameOf(event.stateId))}`,
        summary: "",
        visibility,
        scope: (event.endYear ?? chronicle.presentYear) - event.year >= 30 ? "major" : "notable",
      };
    }
    // V4-48 — la monnaie et la dette.
    if (event.kind === "debt" || event.kind === "bankruptcy") {
      const preteuse = event.lenderSiteId === null ? null : (siteName.get(event.lenderSiteId) ?? event.lenderSiteId);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "economy",
        title: event.kind === "debt" ? `Dette ${de(nameOf(event.stateId))}` : `Banqueroute ${de(nameOf(event.stateId))}`,
        summary:
          event.kind === "debt"
            ? `Le trésor est vide : les marchands ${de(preteuse ?? "")} lui prêtent.`
            : preteuse === null
              ? "Le trésor ne paie plus personne."
              : `Les marchands ${de(preteuse)} ne reverront pas leur argent.`,
        visibility,
        scope: event.kind === "debt" ? "detail" : "major",
      };
    }
    // V4-217 — les drogues et les commerces du vice.
    if (event.kind === "drug_crisis") {
      const villes = event.siteIds.map((id) => siteName.get(id) ?? id);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "economy",
        title: `Crise de la drogue ${a(nameOf(event.stateId))}`,
        summary: `${villes.length > 1 ? "Les villes touchées" : "La ville touchée"} : ${listNames(villes.slice(0, 5))}${villes.length > 5 ? " et d'autres" : ""}. ${event.endYear === null ? "Elle dure encore." : `Elle finit en ${event.endYear}.`}`,
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "vice_policy") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "economy",
        title: `${capitalize(nameOf(event.stateId))} ${event.from === event.to ? "soigne les victimes de la drogue" : `${DECRET_FR[event.to]} ${COMMERCE_FR[event.trade]}`}`,
        summary: "",
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "debasement") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "economy",
        title: `Mauvaise monnaie ${de(nameOf(event.stateId))}`,
        summary: "Pour payer ses dettes, l'État met moins de métal dans ses pièces ; les prix montent.",
        visibility,
        scope: "notable",
      };
    }
    // V4-87 — un édit sur le commerce d'une famille de denrées.
    if (event.kind === "edict") {
      const nom = nomDeLEdit(event);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "economy",
        title: event.outcome === "issued" ? `${nom} : édit ${de(nameOf(event.stateId))}` : `${nom} : fin de l'édit ${de(nameOf(event.stateId))}`,
        summary: event.outcome === "issued" ? `${POURQUOI_CET_EDIT[event.policy]} : ${effetDeLaPolitique(event.policy)}.` : "Le commerce redevient libre.",
        visibility,
        scope: event.outcome === "issued" ? "notable" : "detail",
      };
    }
    // V4-277 — une loi contestée, et ce qu'il en est sorti.
    if (event.kind === "contest") {
      const loi = loiDeLaCle(event.law);
      const [genre, ...cle] = event.group.split(":");
      const groupe = direLeGroupe(genre as GenreDeGroupe, cle.join(":"), event.groupName);
      const grave = event.degree === "riot" || event.degree === "revolt";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: grave ? "revolt" : "society",
        title: `${NOM_DU_DEGRE[event.degree]} à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `${capitalize(groupe)} se dressent contre ${loi ? direLaLoi(loi) : "une loi"}.${event.face ? ` ${VISAGE_DU_GRIEF_FR[event.face]}` : ""} ${direLIssue(event.outcome, loi)}`,
        visibility,
        scope: grave || event.outcome === "charter" || event.outcome === "coup" ? "notable" : "detail",
      };
    }
    // V4-277 — ce qu'un groupe réclame, et ce qu'on lui répond.
    if (event.kind === "law_demand") {
      const [genre, ...cle] = event.group.split(":");
      const demande = demandeDeLaCle(event.demand);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `Demande au pouvoir à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `${capitalize(direLeGroupe(genre as GenreDeGroupe, cle.join(":"), event.groupName))} réclament ${demande ? direLaDemande(demande) : "une loi"}. ${PHRASE_DE_LA_REPONSE[event.answer]}`,
        visibility,
        scope: "detail",
      };
    }
    // V4-328 — un usage des maisons change : ce qu'on y fait désormais, et ce qui l'a changé.
    if (event.kind === "kinship_shift") {
      const cause: CauseDeBascule = event.reason in LOIS_DE_FAMILLE ? { loi: event.reason as LoiDeFamille, tombee: event.fallen } : { condition: event.reason as ConditionDeParente, tombee: event.fallen };
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `Les maisons changent d'usage à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `${phraseDeParente(event.axis, event.to)} ${phraseDeLaBascule(cause)}`,
        visibility,
        scope: "detail",
      };
    }
    // V4-380 — une ville a changé de langue : laquelle, et ce qui l'y a menée.
    if (event.kind === "language_shift") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `On change de langue à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: phraseDuChangementDeLangue(event),
        visibility,
        scope: "detail",
      };
    }
    // V4-425 — la politique des langues d'un État change ; une langue interdite revient.
    if (event.kind === "language_law") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: TITRE_DE_LA_LOI_FR[event.policy](nameOf(event.stateId)),
        summary: phraseDeLaLoi(event),
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "language_revived") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `Une langue interdite se reparle à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: phraseDuRetour(event),
        visibility,
        scope: "detail",
      };
    }
    // V4-381 — une langue naît ou meurt : c'est l'affaire du monde, pas d'une ville.
    if (event.kind === "language_born" || event.kind === "language_died") {
      const ville = siteName.get(event.siteId) ?? event.siteId;
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: event.kind === "language_born" ? `Une langue naît à ${ville}` : `Une langue s'éteint`,
        summary: event.kind === "language_born" ? phraseDeLaNaissance(event) : phraseDeLaMort(event, ville),
        visibility,
        scope: "notable",
      };
    }
    // V4-333 — on travaille autrement dans une ville : ce qui a changé, et pourquoi.
    if (event.kind === "labour_shift") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `On travaille autrement à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `${phraseDeLaBasculeDuTravail(event.sector, event.axis, event.to)} ${CAUSE_DU_TRAVAIL_FR[event.reason]}`,
        visibility,
        scope: "detail",
      };
    }
    // V4-344 (§8.7) — un souverain rappelé d'entre les morts.
    if (event.kind === "ruler_raised") {
      const ruler = chronicle.lineages?.rulers.find((r) => r.stateId === event.stateId && r.ordinal === event.rulerOrdinal);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `${ruler ? ruler.name : `Le souverain ${de(nameOf(event.stateId))}`} rappelé d'entre les morts`,
        summary: `Les mages ${de(siteName.get(event.siteId) ?? event.siteId)} l'ont ramené ; la succession attendra.`,
        visibility,
        scope: "notable",
      };
    }
    // V4-344 — un savoir qui passe, se perd ou revient.
    if (event.kind === "knowledge_passed" || event.kind === "knowledge_lost" || event.kind === "knowledge_recovered") {
      const ville = siteName.get(event.siteId) ?? event.siteId;
      const nom = TRACES[event.knowledge].nom;
      const commun = { id: `history:${idOf(event)}`, date: yearDate(event.year), kind: "society" as const, visibility, scope: "detail" as const };
      if (event.kind === "knowledge_passed") return { ...commun, title: `${nom} : un savoir arrive à ${ville}`, summary: `Il vient ${de(siteName.get(event.fromSiteId) ?? event.fromSiteId)} : ${PORTEUR_FR[event.carrier]}.` };
      if (event.kind === "knowledge_lost") return { ...commun, title: `${nom} : un savoir se perd à ${ville}`, summary: PERTE_FR[event.reason] };
      return { ...commun, title: `${nom} : un savoir retrouvé à ${ville}`, summary: `La ruine l'avait gardé depuis l'an ${event.since}.` };
    }
    // V4-338 — l'envers des lois : une rafle ou un procès, ce qui sort au jour, et les comptes que personne ne juge.
    if (event.kind === "crackdown" || event.kind === "coming_to_light" || event.kind === "shadow_feud") {
      const ville = siteName.get(event.siteId) ?? event.siteId;
      const commun = { id: `history:${idOf(event)}`, date: yearDate(event.year), kind: "society" as const, visibility, scope: "detail" as const };
      if (event.kind === "crackdown") return { ...commun, title: `${TITRE_DE_LA_RAFLE[event.form]} à ${ville}`, summary: `On y visait ${direLInterdit(event.ban, event.banName)}. ${DECLENCHEUR_FR[event.trigger]}` };
      if (event.kind === "shadow_feud") return { ...commun, title: `Règlements de comptes à ${ville}`, summary: `Le motif : ${direLInterdit(event.ban, null)}. ${event.deaths} morts en dix ans, ${TENANT_FR[event.tenant]} ; personne ne juge ces litiges-là.` };
      return { ...commun, title: `Ce qui était caché sort au jour à ${ville}`, summary: `${capitalize(direLInterdit(event.ban, event.banName))} : cela vivait ${DOU_CELA_REVIENT[event.degree]} depuis ${event.year - event.since} ans. ${POURQUOI_AU_JOUR[event.reason]}`, scope: event.year - event.since >= 40 ? "notable" : "detail" };
    }
    // V4-277 — le régime d'un État se déplace.
    if (event.kind === "regime_change") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `${TITRE_DU_DEPLACEMENT[event.axis]} ${de(nameOf(event.stateId))}`,
        summary: `${PHRASE_DU_FAIT[event.fact]} : ${direLAxe(event.axis, event.to)}.`,
        visibility,
        scope: event.axis === "lawmaker" || event.axis === "voice" ? "notable" : "detail",
      };
    }
    // V4-341 — ce que des coffres vides font : une armée qui se mutine, un usage que plus personne ne paie.
    if (event.kind === "mutiny") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "revolt",
        title: `Mutinerie à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `Deux ans sans solde : les soldats ${de(nameOf(event.stateId))} n'obéissent plus.`,
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "usage_lost") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `« ${TRACES[event.trace].nom} » s'éteint faute d'argent`,
        summary: `${capitalize(nameOf(event.stateId))} ne le paie plus depuis dix ans, et ${event.siteCount > 1 ? `${event.siteCount} de ses villes l'abandonnent` : "la ville qui le gardait l'abandonne"}.`,
        visibility,
        scope: "detail",
      };
    }
    if (event.kind === "tax_revolt") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "revolt",
        title: `Révolte de l'impôt à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `Les prix ont trop monté : la ville se soulève contre ${nameOf(event.stateId)}.`,
        visibility,
        scope: "notable",
      };
    }
    // V3.2-199, V4-52 — les religions, dans leur genre.
    if (event.kind === "state_religion") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "faith",
        title: `${capitalize(nameOf(event.stateId))} passe ${a(event.religionName)}`,
        summary: `Sa capitale quitte ${event.fromReligionName}.`,
        visibility,
        scope: "notable",
      };
    }
    if (event.kind === "schism") {
      const villes = event.siteIds.map((id) => siteName.get(id) ?? id);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "faith",
        title: `Le ${event.name} se sépare ${de(event.parentName)}`,
        summary: [
          `${NAISSANCE_DU_COURANT[event.motive]}${event.stateId === null ? "" : `, chez ${nameOf(event.stateId)}`}.`,
          villes.length > 0 ? `${villes.length === 1 ? "Une ville le suit" : "Des villes le suivent"} : ${listNames(villes.slice(0, 5))}${villes.length > 5 ? " et d'autres" : ""}.` : "",
          event.ways.length > 0 ? `${capitalize(direLesEcarts(event.ways))}.` : "",
        ].filter((x) => x !== "").join(" "),
        visibility,
        scope: "major",
      };
    }
    // V4-220 — un fait de la partie que l'histoire a retenu.
    if (event.kind === "played_fact") {
      const ville = event.siteId === null ? null : (siteName.get(event.siteId) ?? event.siteId);
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: event.fact === "reserves_detruites" || event.fact === "catastrophe" ? "disaster" : event.fact === "mort_de_notable" ? "death" : "custom",
        title: event.title ?? (ville ? `Des greniers ${de(ville)} partent en fumée` : "Un fait marquant"),
        summary: event.title !== null && ville ? `À ${ville}.` : "",
        visibility,
        scope: event.fact === "catastrophe" ? "major" : event.fact === "haut_fait" ? "notable" : "detail",
      };
    }
    // V4-214 — un chemin se fait ou se perd.
    if (event.kind === "road_built" || event.kind === "road_lost") {
      const [a, b] = event.siteIds.map((id) => siteName.get(id) ?? id);
      const route = event.kind === "road_built" ? event.to === "road" : event.to === "trail";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "economy",
        title: event.kind === "road_built" ? `${route ? "Une route" : "Un sentier"} entre ${a} et ${b}` : route ? `La route entre ${a} et ${b} se perd` : `Le chemin entre ${a} et ${b} s'efface`,
        summary: event.kind === "road_built" ? (route ? "Le sentier d'autrefois, foulé par des générations, porte maintenant les chariots." : routesLibres(world) ? "" : "On repasse là où le chemin s'était effacé.") : route ? "Trop peu de monde y passe encore : il n'en reste qu'un sentier." : "",
        visibility,
        scope: "detail",
      };
    }
    // V4-215 — une foire naît ou se tait.
    if (event.kind === "fair_founded" || event.kind === "fair_lost") {
      const ville = siteName.get(event.siteId) ?? event.siteId;
      const nait = event.kind === "fair_founded";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "economy",
        title: nait ? `La première foire ${de(ville)}` : `La foire ${de(ville)} ne se tient plus`,
        summary: nait ? "Une semaine par an, toujours la même, les marchands y viennent de loin." : `Elle se tenait depuis l'an ${event.since}.`,
        visibility,
        scope: "detail",
      };
    }
    // V4-216 — une bande, de sa naissance à sa fin.
    if (event.kind === "band") {
      const ville = siteName.get(event.siteId) ?? event.siteId;
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year, event.endYear),
        kind: estUnPeuple(event.band) ? "society" : "war",
        title: `${capitalize(BANDE_FR[event.band].une)} autour ${de(ville)}`,
        summary: `Jusqu'à ${event.size} personnes.${event.end === null ? "" : ` ${estUnPeuple(event.band) && event.end === "dispersee" ? "La faim le disperse." : FIN_DE_BANDE_FR[event.end]}`}`,
        visibility,
        scope: event.end === "seigneur" ? "notable" : "detail",
      };
    }
    // V5-80 — un État juge une foi à ses rites.
    if (event.kind === "faith" && event.form === "outlawed") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "faith",
        title: `${capitalize(nameOf(event.stateId))} met le ${event.name} hors la loi`,
        summary: event.act ? `Cette foi honore ${ACTE_DE_FOI_FR[event.act].dit}, et la loi du pays le punit.` : "Ce qu'elle prêche y est tenu pour un scandale.",
        visibility,
        scope: "detail",
      };
    }
    if (event.kind === "faith") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "faith",
        title: { extinct: `Fin du ${event.name}`, reunion: `Le ${event.name} rentre dans sa religion mère`, own_faith: `Le ${event.name} devient une religion à part` }[event.form],
        summary: {
          extinct: `Plus personne ne suit ce courant né ${de(event.parentName)}.`,
          reunion: `Ses fidèles reviennent ${a(event.parentName)}.`,
          own_faith: `Ses fidèles ne se réclament plus ${de(event.parentName)}.`,
        }[event.form],
        visibility,
        scope: event.form === "own_faith" ? "major" : "detail",
      };
    }
    // V4-36 — ce qu'une société a fait d'une crise : la loi, la coutume ou le savoir qu'elle en garde.
    if (event.kind === "response") {
      const villes = event.siteIds.map((id) => siteName.get(id) ?? id);
      const autres = event.siteCount - Math.min(3, villes.length);
      const trace = TRACES[event.trace];
      const ou = event.stateId !== null && trace.loi ? nameOf(event.stateId) : `${listNames(villes.slice(0, 3))}${autres > 0 ? ` et ${autres === 1 ? "une autre ville" : `${autres} autres villes`}` : ""}`;
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `${trace.nom} ${APRES_LA_CRISE[event.crisis]} : ${ou}`,
        summary: event.first ? "C'est la première fois au monde." : "",
        visibility,
        scope: event.first ? "major" : event.siteCount >= 5 ? "notable" : "detail",
      };
    }
    // V4-44 — ce qu'une fin de règne a fait du trône.
    if (event.kind === "succession") {
      const ici = nameOf(event.stateId);
      const autre = event.otherStateId === null ? "" : nameOf(event.otherStateId);
      const TITRES: Record<typeof event.outcome, string> = {
        regency: `Régence ${de(ici)}`,
        crisis: `Crise de succession ${de(ici)}`,
        partition: `Partage ${de(ici)} : ${autre} a sa propre couronne`,
        union: `${capitalize(ici)} et ${autre} sous une même maison`,
        marriage: `Mariage entre les maisons ${de(ici)} et ${de(autre)}`,
      };
      const texte = {
        regency: "Qui hérite est encore enfant ; d'autres gouvernent en son nom.",
        crisis: `${event.reason === null ? "" : `${capitalize(PHRASE_DE_LA_RAISON[event.reason])}.`}${event.newLaw === null ? "" : ` La loi change : ${NOM_DE_LA_LOI[event.newLaw]} remplace ${NOM_DE_LA_LOI[event.law]}.`}`.trim(),
        partition: "Les enfants du trône se divisent les villes.",
        union: "Personne n'héritait ; un mariage ancien donnait un droit à l'autre maison.",
        marriage: "",
      }[event.outcome];
      const duree = event.outcome === "regency" || event.outcome === "crisis";
      return {
        id: `history:${idOf(event)}`,
        date: duree ? yearDate(event.year, event.endYear) : yearDate(event.year),
        kind: event.outcome === "partition" ? "secession" : event.outcome === "crisis" ? "betrayal" : "custom",
        title: TITRES[event.outcome],
        summary: texte,
        visibility,
        scope: event.outcome === "partition" || event.outcome === "union" ? "major" : event.outcome === "crisis" ? "notable" : "detail",
      };
    }
    // V4-50 — une violence se dit ici sobrement, quels que soient les réglages du récit : la frise est une page, pas une scène.
    if (event.kind === "violence") {
      const ville = siteName.get(event.siteId) ?? event.siteId;
      const morts = event.deaths >= 10 ? `${milliers(event.deaths)} morts` : "";
      const partis = event.fled >= 10 ? `${milliers(event.fled)} personnes en fuite` : "";
      const bilan = [morts, partis].filter((t) => t !== "").join(", ");
      const qui = event.stateId === null ? "" : nameOf(event.stateId);
      const texte = { sack: `La ville est livrée au pillage par ${qui}.`, massacre: "La foule s'en prend à une minorité.", purge: "Le pouvoir fait arrêter et exécuter ceux qu'il soupçonne." }[event.form];
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "trauma",
        title: { sack: `Sac de ${ville}`, massacre: `Massacre à ${ville}`, purge: `Purge à ${ville}` }[event.form],
        summary: `${texte}${event.ban ? ` ${violenceVisait(event.ban)}` : ""}${bilan === "" ? "" : ` ${capitalize(bilan)}.`}`,
        visibility,
        scope: event.deaths >= 1_000 ? "major" : "notable",
      };
    }
    // V4-219 — la servitude : une révolte, un édit, un retour ; toujours sobrement.
    if (event.kind === "servile_revolt") {
      const morts = event.deaths >= 10 ? ` ${milliers(event.deaths)} morts.` : "";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "revolt",
        title: `Révolte d'esclaves à ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `${event.freed ? "Les gens que la ville tenait brisent leurs fers et partent libres." : "Les gens que la ville tenait se soulèvent ; leurs maîtres l'emportent."}${morts}`,
        visibility,
        scope: event.deaths >= 1_000 || event.freed ? "major" : "notable",
      };
    }
    if (event.kind === "abolition") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `Abolition de l'esclavage : ${nameOf(event.stateId)}`,
        summary: "Plus personne n'y appartient à personne ; des maîtres ruinés ne le pardonnent pas.",
        visibility,
        scope: "major",
      };
    }
    if (event.kind === "servitude_restored") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `Retour de l'esclavage : ${nameOf(event.stateId)}`,
        summary: "La guerre est gagnée, le trésor est vide : les captifs paieront.",
        visibility,
        scope: "major",
      };
    }
    // V4-42 — une puissance vient, ou finit ; un sortilège tourne mal.
    if (event.kind === "power_rise" || event.kind === "power_end") {
      const pres = siteName.get(event.siteId) ?? event.siteId;
      const { nom } = PUISSANCES[event.power];
      const fin = event.kind === "power_end" ? { slain: event.stateId === null ? "On en vient à bout." : `${capitalize(nameOf(event.stateId))} en vient à bout.`, asleep: "Nul ne sait pour combien de temps.", gone: "Personne ne sait pour où." }[event.how] : "";
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: hostile(event.conduct) ? "trauma" : "society",
        title: event.kind === "power_rise" ? `${event.name}, ${nom}, s'installe près ${de(pres)}` : `${NOM_DE_LA_FIN[event.how]} ${de(event.name)}, ${nom}, près ${de(pres)}`,
        summary: event.kind === "power_rise" ? `Cette puissance ${PHRASE_DE_LA_CONDUITE[event.conduct]}.` : `${fin} Sa présence aura duré ${event.year - event.sinceYear} ans.`,
        visibility,
        scope: "major",
      };
    }
    if (event.kind === "magic_disaster") {
      const ville = siteName.get(event.siteId) ?? event.siteId;
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "trauma",
        title: `Un sortilège tourne mal à ${ville}`,
        summary: `Il devait sauver la ville. ${event.deaths >= 10 ? `${milliers(event.deaths)} morts, et une` : "Il laisse une"} terre maudite.`,
        visibility,
        scope: event.deaths >= 1_000 ? "major" : "notable",
      };
    }
    // V4-39 — les institutions d'une ville : ce qui les fonde, ce qui les finit.
    if (event.kind === "institution_founded") {
      const def = INSTITUTIONS[event.institution];
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `${def.nom} : ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: event.origin === "crisis" ? "Fondée de ce que la ville a traversé." : event.origin === "wealth" ? "La richesse de la ville la fait naître." : event.origin === "bounty" ? "Trop de bandes sur ses routes : le panneau des primes est resté." : event.origin === "branch" ? "La guilde d'aventure y ouvre un comptoir." : "Les gens de la ville la voulaient.",
        visibility,
        scope: "detail",
      };
    }
    if (event.kind === "institution_ended") {
      const def = INSTITUTIONS[event.institution];
      const age = event.year - event.since;
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `Disparition : ${def.nom}, ${siteName.get(event.siteId) ?? event.siteId}`,
        summary: `${PHRASE_DE_FIN[event.reason]}${age >= 50 ? ` C'était là depuis ${age} ans.` : ""}`,
        visibility,
        scope: age >= 200 ? "notable" : "detail",
      };
    }
    if (event.kind === "town_renamed") {
      return {
        id: `history:${idOf(event)}`,
        date: yearDate(event.year),
        kind: "society",
        title: `${event.from} devient ${event.to}, sous ${nameOf(event.stateId)}`,
        summary: "",
        visibility,
        scope: "detail",
      };
    }
    const ruler = chronicle.lineages?.rulers.find((r) => r.stateId === event.stateId && r.ordinal === event.rulerOrdinal);
    return {
      id: `history:ruler_death:${event.stateId}:${event.rulerOrdinal}`,
      date: yearDate(event.year),
      kind: "death",
      title: `Fin du ${ordinal(event.rulerOrdinal)} règne ${de(nameOf(event.stateId))}${ruler ? ` : ${ruler.name}` : ""}`,
      summary: "",
      visibility,
      scope: "notable",
    };
  };

  // V3.2-193 — la cause écartée par le tamis, résumée en tête du texte de l'entrée.
  const notes = chronicle.notes ?? {};
  // V3.2-200 — chaque entrée nomme les figures nées de son événement (ou qui l'ont repris dans leur carrière).
  const figuresDe = new Map<string, string[]>();
  for (const f of chronicle.figures ?? []) {
    for (const id of f.events) {
      const evenement = id.split(":").slice(0, 3).join(":");
      const vaincu = id.split(":").length > 3;
      figuresDe.set(evenement, [...(figuresDe.get(evenement) ?? []), phraseDeFigure(f.role, f.name, vaincu)]);
    }
  }
  const toEntryAvecNote = (event: HistoryEvent): TimelineEntry => {
    const entry = toEntry(event);
    const note = notes[idOf(event)];
    const nommees = figuresDe.get(idOf(event)) ?? [];
    if (note === undefined && nommees.length === 0) return entry;
    return { ...entry, summary: [note === undefined ? "" : `${capitalize(note)}.`, entry.summary, ...nommees].filter((t) => t !== "").join(" ") };
  };

  // V3.2-146 — couches 2 et 3 : les maisons, les usurpations, les exils.
  const lineages = chronicle.lineages;
  if (!lineages) return chronicle.events.map(toEntryAvecNote);
  const houseName = new Map(lineages.houses.map((h) => [h.id, h.name]));
  const houseOf = (id: string) => `la maison ${houseName.get(id) ?? id}`;
  const houseEntries: TimelineEntry[] = lineages.houses.map((h) => ({
    id: `history:house:${h.id}:${h.stateId}`,
    date: yearDate(h.foundedYear),
    kind: "founding",
    title: houseTitle(h.name),
    summary: "",
    visibility,
    scope: "detail",
  }));
  const lineageEntries: TimelineEntry[] = lineages.events.map((e): TimelineEntry =>
    e.kind === "accession"
      ? {
          id: `history:accession:${e.year}:${e.stateId}:${e.houseId}:${e.fromHouseId}`,
          date: yearDate(e.year),
          kind: "custom",
          title: `${capitalize(houseOf(e.houseId))} succède à ${houseOf(e.fromHouseId)} sur le trône ${de(nameOf(e.stateId))}`,
          summary: e.law === "election" ? "Le trône s'y gagne par élection." : "Qui régnait a choisi hors de sa maison.",
          visibility,
          scope: "detail",
        }
      : e.kind === "usurpation"
      ? {
          id: `history:usurpation:${e.year}:${e.stateId}:${e.usurperHouseId}:${e.deposedHouseId}`,
          date: yearDate(e.year),
          kind: "betrayal",
          title: `${capitalize(houseOf(e.usurperHouseId))} renverse ${houseOf(e.deposedHouseId)} et prend le trône ${de(nameOf(e.stateId))}`,
          summary: e.afterWarYear !== null ? `Après une guerre perdue, achevée en ${e.afterWarYear}.` : "",
          visibility,
          scope: "major",
        }
      : {
          id: `history:exile:${e.year}:${e.houseId}:${e.siteId}`,
          date: yearDate(e.year),
          kind: "custom",
          title: `${capitalize(houseOf(e.houseId))} part en exil à ${siteName.get(e.siteId) ?? e.siteId}`,
          summary: "",
          visibility,
          scope: "notable",
        },
  );
  // Le même ordre que la chronique : par année, les maisons et leurs drames à leur place.
  return [...chronicle.events.map(toEntryAvecNote), ...houseEntries, ...lineageEntries].sort((a, b) => a.date.year - b.date.year);
}

/** V4-52 — d'où vient un courant, en une phrase. */
const NAISSANCE_DU_COURANT: Readonly<Record<MotifDeCourant, string>> = {
  guerre: "Une longue guerre entre fidèles",
  chute: "La chute d'un royaume",
  pouvoir: "Un pouvoir qui veut son propre clergé",
  peuple: "Un peuple conquis qui garde ses prières",
  crise: "Un malheur dont on cherche le sens",
  exode: "Des gens partis avec leurs dieux",
  moeurs: "Une cour qui ne vit plus comme les autres",
};

/** V3.2-200 — la phrase qui nomme une figure dans l'entrée de son événement, en tournure épicène. */
export function phraseDeFigure(role: RoleDeFigure, name: string, vaincu = false): string {
  switch (role) {
    case "general":
      return vaincu ? `En face, l'armée vaincue suivait ${name}.` : `L'armée victorieuse suivait ${name}.`;
    case "chef":
      return `À sa tête : ${name}.`;
    case "fondateur":
      return `Œuvre de ${name}.`;
    case "heros":
      return `${name} s'y illustre.`;
    case "guide":
      return `Les gens partis suivaient ${name}.`;
    case "prophete":
      return `On y écoutait prêcher ${name}.`;
  }
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Le titre de la fondation d'une maison. Le tamis des intrigues (V3.2-115) y relit le nom : `houseNameOfTitle`. */
export function houseTitle(name: string): string {
  return `Fondation de la maison ${name}`;
}

/** Le nom d'une maison relu dans le titre de sa fondation, ou `null`. */
export function houseNameOfTitle(title: string): string | null {
  return /^Fondation de la maison (.+)$/.exec(title)?.[1] ?? null;
}
