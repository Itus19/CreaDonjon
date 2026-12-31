import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { GameTime, SceneState } from "@/src/core/rules/scene";
import { regimeDeLaVie, villeDe } from "@/src/core/rules/sceneLife";
import { premierReveil, type EvenementDeNuit, type NuitCoupee } from "@/src/core/rules/sleepInterrupt";
import { eventPhrase, eventsAt, perceivedBy } from "@/src/core/worldgen/events";
import { traficDuJour } from "@/src/core/voyage/passages";
import { imprevuALHeure, menaceDuTroncon, typeImprevu, type RoadDanger } from "@/src/core/voyage/imprevus";
import { bandeEnRoute, phraseDeLEmbuscade, tenueDeLaRoute, type BandeEnRoute } from "@/src/core/voyage/bandes";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { empreinteDuJour } from "@/src/core/nature/empreinte";
import type { TerreDeNaissance } from "@/src/core/nature/naissance";
import { terreDuSite } from "@/src/core/nature/terreDuSite";
import { avecSesBetesPerdues } from "@/src/core/nature/terresPerdues";
import { betesDuPays, phraseDeLaNuit, type BetesDuPays } from "@/src/core/nature/betes";
import { contreeDuTroncon } from "@/src/core/nature/pays";
import { CALENDRIER_SANS_SAISONS, dateDeNature } from "@/src/core/nature/reserve";
import { marchesDe } from "@/src/server/services/marche";
import type { GenreDeRencontre } from "@/src/core/voyage/rencontre";
import type { RegimeValues } from "@/src/core/worldgen/regime";
import type { TravelTerrain } from "@/src/core/voyage/terrain";
import { celleQuiRode, uniquesDuMonde } from "@/src/core/nature/uniques";
import { estVivante, presenterLUnique, type UniqueSurLeChemin } from "@/src/server/services/uniquesEnJeu";
import { readTableSettings } from "@/src/server/services/tableSettings";

type TypedClient = SupabaseClient<Database>;

/** Un bruit de la ville la nuit réveille à DD 10 ; une affaire étouffée, à DD 15. */
const REVEIL_VILLE = 10;
const REVEIL_ETOUFFE = 15;

export interface NuitDuSommeil extends NuitCoupee {
  /** V3.2-227 — une rencontre hostile de la route, à faire prendre corps. */
  rencontre?: { genre: GenreDeRencontre; terrain: TravelTerrain; seed: number; danger: RoadDanger; /** V4-78 : les bêtes de la contrée. */ pays?: BetesDuPays["rencontre"]; /** V4-240 : le bloc de la menace dont les créatures surgissent. */ menaceId?: string; /** V4-216 : la bande qui tient cette route. */ bande?: BandeEnRoute; /** V5-46 : la terre où naissent ces créatures. */ naissance?: { terre: TerreDeNaissance }; /** V5-45 : la créature unique qui rôde dans cette contrée. */ unique?: UniqueSurLeChemin };
}

/**
 * V3.2-229 (ADR 0139) — La nuit du personnage qui dort : en ville, les
 * événements de son lieu (une rixe dans la salle commune) ; sur la route, les
 * bêtes, les brigands et les bruits de la nuit, au réglage des routes. Le
 * premier qui le réveille arrête le sommeil. `null` : il dort tout son soûl.
 *
 * Coût (docs/QUOTAS.md) : sur la route, une lecture des réglages de la
 * partie et la version de la carte du monde (gardée en mémoire, V4-78) ; en ville, rien (la vie du lieu est déjà dans la scène).
 */
export async function nuitDuSommeil(
  supabase: TypedClient,
  p: { scene: SceneState; minutes: number; campaignId: string; /** V4-78 : le monde et son calendrier, pour les bêtes de la contrée. */ worldId: string; calendrier?: CalendarConfig | null; perceptionPassive: number; /** V4-110 : Assourdi, aucun bruit ne le réveille. */ sourd?: boolean; /** V4-97 : une garde à gages veille. */ veille?: boolean }
): Promise<NuitDuSommeil | null> {
  const { scene } = p;
  const voyage = scene.voyage;
  const troncon = voyage?.troncons[voyage.index];
  // V4-214 : au relais, on dort dans une auberge ; la nuit y est celle d'un lieu, pas celle du chemin.
  if (voyage && !voyage.relais && troncon && troncon.kind !== "sea" && troncon.terrain) {
    const reglages = await readTableSettings(supabase, p.campaignId);
    const danger: RoadDanger = reglages === "not_found" ? "normal" : reglages.solo_road_danger;
    const graine = voyage.graine ?? (reglages === "not_found" ? 0 : reglages.world_seed);
    const terrain = troncon.terrain;
    const cle = `${troncon.from < troncon.to ? troncon.from : troncon.to}|${troncon.from < troncon.to ? troncon.to : troncon.from}|${troncon.kind}`;
    // V4-240 : la menace qui rôdait sur ce tronçon au dernier tour de route.
    const menace = menaceDuTroncon(voyage.menaces, troncon);
    const bande = bandeEnRoute(troncon, scene.faitsQuiPesent ?? []);
    const tenue = tenueDeLaRoute(bande);
    // V4-78 : les bêtes de la nuit sont celles de la contrée, au rythme de sa réserve.
    const marches = await marchesDe(supabase, p.worldId);
    const contree = avecSesBetesPerdues(contreeDuTroncon(marches?.world.sites ?? [], troncon, voyage.kmFaits, reglages === "not_found" ? 0 : reglages.world_seed, marches?.history), marches?.world);
    const terre = contree && marches ? empreinteDuJour(marches, contree.id, scene.time.day, p.calendrier ?? CALENDRIER_SANS_SAISONS) : undefined;
    // V5-46 : la terre où naissent les créatures de la nuit.
    const naissance = contree && marches && terre ? { naissance: { terre: terreDuSite(marches, contree.id, terre) } } : {};
    const betes = contree ? betesDuPays(contree, dateDeNature(scene.time.day, p.calendrier ?? CALENDRIER_SANS_SAISONS, contree.climat.latitude), scene.prelevements ?? [], terre) : null;
    const lieu = { cle, kind: troncon.kind, terrain, kmDeLaVille: Math.min(voyage.kmFaits, troncon.km - voyage.kmFaits), regime: (voyage.regime ?? null) as RegimeValues | null, ...(menace ? { menace: menace.stage } : {}), ...(tenue ? { tenue } : {}), ...(troncon.trafic ? { trafic: traficDuJour(troncon, scene.time.day, voyage.annee) } : {}), ...(betes ? { betes: betes.facteur } : {}) };
    // V5-45 : une fois sur cinq, c'est la créature unique de la contrée, tant qu'elle vit.
    const celleDeCetteNuit = (graineDeLaNuit: number): { unique?: UniqueSurLeChemin } => {
      const u = contree && marches ? celleQuiRode(uniquesDuMonde(marches.world, marches.history).filter((x) => estVivante(scene, x)), contree.id, graineDeLaNuit) : null;
      return u && marches ? { unique: presenterLUnique(marches, u) } : {};
    };
    let rencontre: NuitDuSommeil["rencontre"];
    const tirer = (fin: GameTime): EvenementDeNuit | null => {
      const tire = imprevuALHeure({ worldSeed: graine, lieu, danger, day: fin.day, hour: fin.hour, dort: true });
      const type = tire ? typeImprevu(tire.key) : null;
      if (!tire || !type) return null;
      if (tire.genre === "hostile") {
        rencontre = tire.key === "menace" && menace ? { genre: "menace", terrain, seed: tire.seed, danger, menaceId: menace.blockId, ...naissance } : tire.key === "brigands" ? { genre: "brigands", terrain, seed: tire.seed, danger, ...(bande && tenue === "bande" ? { bande } : {}) } : { genre: "bete", terrain, seed: tire.seed, danger, pays: betes?.rencontre, ...naissance, ...celleDeCetteNuit(tire.seed) };
        const phrase = (tire.key === "brigands" ? phraseDeLEmbuscade(bande) : null) ?? type.phrase;
        return { phrase: `Dans la nuit, ${phrase.charAt(0).toLowerCase()}${phrase.slice(1)}`, reveil: null };
      }
      if (type.betes && contree) return { phrase: phraseDeLaNuit(contree, tire.seed), reveil: type.reveil ?? REVEIL_VILLE };
      return { phrase: type.phrase, reveil: type.reveil ?? REVEIL_VILLE };
    };
    const nuit = premierReveil({ debut: scene.time, minutes: p.minutes, perceptionPassive: p.perceptionPassive, sourd: p.sourd, veille: p.veille, tirer });
    // `rencontre` n'est gardée que si c'est elle qui a réveillé (un tirage d'une heure plus tôt a pu dormir).
    return nuit ? { ...nuit, ...(nuit.evenement.reveil === null && rencontre ? { rencontre } : {}) } : null;
  }

  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  if (!life) return null;
  const ville = villeDe(life);
  const regime = regimeDeLaVie(life);
  const ici = { placeType: life.placeType, placeKey: life.locationId };
  return premierReveil({
    debut: scene.time,
    minutes: p.minutes,
    perceptionPassive: p.perceptionPassive,
    sourd: p.sourd,
    veille: p.veille,
    tirer: (fin) => {
      const ev = eventsAt(ville, regime, fin.day, fin.hour).find((e) => perceivedBy(e, ici, ville));
      return ev ? { phrase: eventPhrase(ev), reveil: ev.visibility === "stifled" ? REVEIL_ETOUFFE : REVEIL_VILLE } : null;
    },
  });
}
