import { SeededRng } from "../dice/rng";
import type { SorteDeReplique } from "../rules/conversation";
import { perceivedCues, type Exposure } from "../weather/perceived";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "../weather/climate";
import { weatherAt } from "../weather/weather";
import { lightingAt } from "../rules/scene";
import type { OccupantPlaceType } from "../worldgen/occupants";
import type { RegistreDuRecit } from "../campaigns/recit";
import type { Axes, Situation } from "./conditions";
import { fouleDe, lumiereAvecFlamme, soleilBas } from "./sensible";
import { adresseEnvers, niveauDe, rangDe } from "./niveauDeLangue";
import { classeDeLaPersonne } from "../worldgen/societeEnVille";
import { deriveSeed } from "../worldgen/seed";
import { reperesEnEntrant, tirerLesPresents, type PresentATirer } from "../rules/presentsDuTour";
import { composerLaReplique, maniereDe } from "../rules/repliques";
import { memoireDe, TOURS_RELUS, type TraceDUnTexte } from "./memoire";
import { cleDuTemps, direLaScene } from "../rules/texteDeScene";

/**
 * Une partie d'essai (V4-304, V4-312) : des tours tirés à graine fixe, sans base
 * ni modèle, qui passent par le VRAI tirage des présents et la VRAIE plume. Elle
 * sert à lire et à mesurer, jamais à jouer.
 *
 * Ce n'est pas une vraie partie : ni combat (`combatDEssai.ts`), ni jet, ni voyage tant que la plume
 * ne les raconte pas, et huit lieux seulement. Les mesures valent donc par
 * comparaison d'un jour à l'autre, pas comme une promesse. Module PUR.
 */
interface Endroit {
  nom: string;
  piece: string | null;
  exposure: Exposure;
  aTable?: true;
  lieu?: OccupantPlaceType;
  rang?: Axes["rang"];
  reperes: readonly string[];
  sorties: readonly string[];
  gens: readonly (readonly [nom: string, archetype: string])[];
}

const ENDROITS: readonly Endroit[] = [
  { nom: "Le Fanal", piece: "Grande salle", exposure: "indoor", aTable: true, lieu: "inn", rang: "correct", reperes: ["le comptoir", "l'âtre", "une longue table"], sorties: ["vers la rue", "vers la cave"], gens: [["Mabelle", "personnel_de_lieu"], ["Odon Barrique", "pilier_de_bar"], ["Anna", "voyageur"], ["un homme à la cicatrice", "malfrat"]] },
  { nom: "La forge de Corvin", piece: null, exposure: "indoor", reperes: ["l'enclume", "le foyer", "un râtelier d'outils"], sorties: ["vers la cour"], gens: [["Corvin", "artisan"], ["Lise", "enfant"]] },
  { nom: "Place du Marché", piece: null, exposure: "outdoor", lieu: "market", reperes: ["la fontaine", "des étals", "un pilori"], sorties: ["vers le port", "vers la porte nord"], gens: [["Hugo", "marchand_etabli"], ["Élie", "garde"], ["Bertille", "marchand_ambulant"], ["Vieux Tam", "vieillard"], ["une joueuse de vielle", "saltimbanque"]] },
  { nom: "Le temple d'Ilmater", piece: "Nef", exposure: "indoor", lieu: "temple", rang: "repute", reperes: ["l'autel", "des bancs", "un tronc à offrandes"], sorties: ["vers le parvis"], gens: [["Sœur Maude", "pretre"], ["un pèlerin", "pelerin"]] },
  { nom: "Les quais", piece: null, exposure: "outdoor", reperes: ["une grue", "des tonneaux", "une barque retournée"], sorties: ["vers l'entrepôt"], gens: [["Garance", "journalier"], ["Bran", "mercenaire"], ["la femme au manteau gris", "malfrat"]] },
  { nom: "La halle aux draps", piece: null, exposure: "sheltered", reperes: ["des rouleaux d'étoffe", "une balance"], sorties: ["vers la place"], gens: [["Dame Isaure", "noble"], ["Pip", "messager"], ["Alix", "marchand_etabli"]] },
  { nom: "Le Rat musqué", piece: null, exposure: "indoor", aTable: true, lieu: "tavern", rang: "modeste", reperes: ["une table de jeu", "un escalier raide"], sorties: ["vers la ruelle"], gens: [["Zéphyr", "joueur"], ["Ombeline", "personnel_de_lieu"], ["une réfugiée", "refugie"]] },
  { nom: "Le vieux pont", piece: null, exposure: "outdoor", reperes: ["un parapet moussu"], sorties: ["vers les champs"], gens: [] },
];

/** De quoi répondre, quand on interroge quelqu'un. */
const DITS = ["Le prix du grain a encore monté.", "Il loge au-dessus de la forge.", "Une caravane n'est jamais arrivée.", "La porte nord ferme au coucher du soleil.", "On cherche des bras aux quais."];
const SORTES: readonly SorteDeReplique[] = ["renseigner", "renseigner", "nouvelle", "oui_dire", "refuser", "eluder", "ignorer", "renvoyer", "rien_de_plus", "saluer"];

export interface TourDEssai {
  lieu: string;
  jour: number;
  heure: number;
  /** Ce que la personne qui joue vient de faire, pour s'y retrouver à la lecture. */
  action: string;
  /** `null` : rien n'a bougé, le tour n'a pas de texte. */
  texte: string | null;
  phrases: readonly { texte: string; moule: string | null }[];
  /** Pourquoi le texte a le droit de dire ce qu'il fait sentir (V4-307). */
  causes: readonly { champ: string; cause: string }[];
  replique: { qui: string; texte: string; tournure: string } | null;
}

export function* partieDEssai(graine: number, registre?: RegistreDuRecit): Generator<TourDEssai, never> {
  const climate = climateOf(null, DEFAULT_WORLD_CLIMATE);
  const vus = new Map<string, string[]>();
  const humeurs = new Map<string, string>();
  const entendus = new Set<string>();
  const dernieres = new Map<string, string>();
  let minutes = 24 * 60 + 9 * 60;
  let endroit = ENDROITS[0]!;
  const traces: TraceDUnTexte[] = [];
  let avant: { minutes: number; meteo: string } | null = null;

  for (let n = 0; ; n++) {
    const rng = new SeededRng(deriveSeed(graine, "essai", n));
    const tour = `essai-${n}`;
    let action = "Attendre et regarder.";
    const entre = n === 0 || rng.nextInt(8) === 0;
    if (entre && n > 0) {
      endroit = ENDROITS[(ENDROITS.indexOf(endroit) + 1 + rng.nextInt(ENDROITS.length - 1)) % ENDROITS.length]!;
      minutes += 10;
    }
    if (entre) action = `Entrer : ${endroit.nom}.`;
    const dort = !entre && rng.nextInt(45) === 0;
    minutes += dort ? 480 : 2 + rng.nextInt(12);
    if (dort) action = "Dormir ici.";
    const day = Math.floor(minutes / 1440);
    const hour = Math.floor((minutes % 1440) / 60);

    const parleA = !entre && !dort && endroit.gens.length > 0 && rng.nextInt(4) === 0 ? endroit.gens[rng.nextInt(endroit.gens.length)]! : null;
    if (parleA) action = `Parler à ${parleA[0]}.`;
    const presents = endroit.gens.map(([name, archetype]): PresentATirer => ({
      id: name, name, archetype, poles: [], motive: null, ressenti: {}, facade: null, objets: [], peutRecevoir: true, parle: null,
      parlerDejaEntendu: entendus.has(name), humeur: humeurs.get(name), aUneFiche: true,
    }));
    const tires = tirerLesPresents({ graine, tour, day, hour, aTable: endroit.aTable === true, adresseId: parleA?.[0] ?? null, presents, dejaVus: Object.fromEntries(vus) });
    for (const h of tires.humeurs) humeurs.set(h.id, h.humeur);
    for (const f of tires.faits) vus.set(f.id, [...(vus.get(f.id) ?? []), f.geste].slice(-4));
    if (tires.parole) entendus.add(tires.parole.id);

    const weather = weatherAt({ climate, phase: ((day % 360) + 0.5) / 360, absoluteDay: day, hour, seed: deriveSeed(graine, "meteo") });
    const meteo = { weather, exposure: endroit.exposure, cues: perceivedCues(weather, endroit.exposure) };
    const cle = cleDuTemps(meteo);
    const passant = !entre && rng.nextInt(9) === 0 ? { nom: ["Joss", "Perrine", "une personne masquée"][rng.nextInt(3)]!, change: rng.nextInt(2) ? ("arrive" as const) : ("leave" as const) } : null;
    const ambiante = lightingAt({ day, hour, minute: 0 });
    const sensible: Situation = {
      exposition: endroit.exposure, temperature: weather.feel, saison: weather.season, ciel: weather.sky, precipitation: weather.precipitation,
      vent: weather.wind, brouillard: weather.fog, percu: meteo.cues[0] ?? null, biome: "temperate_deciduous_forest", lieu: endroit.lieu ?? null, rang: endroit.rang ?? null,
      foule: fouleDe(endroit.gens.length, null), flamme: endroit.exposure === "indoor", soleil_bas: soleilBas(hour),
      on_y_mange: endroit.aTable === true, etal_poisson: endroit.lieu === "market",
    };
    const dite = direLaScene({
      graine, tour, ...(registre ? { registre } : {}),
      moment: { day, hour, minute: minutes % 60 },
      lumiere: lumiereAvecFlamme(ambiante, sensible.flamme === true),
      lieu: endroit.nom, piece: endroit.piece, entre,
      ecoulees: avant ? minutes - avant.minutes : null,
      meteo: entre || cle !== avant?.meteo ? meteo : null,
      reperes: entre ? reperesEnEntrant(endroit, deriveSeed(graine, "decor", tour)) : [],
      presences: entre ? endroit.gens.length : null,
      mouvements: passant ? [passant] : [],
      gestes: tires.faits,
      phrases: [],
      sensible,
      dejaDites: memoireDe(traces).dejaDites,
    });
    avant = { minutes, meteo: cle };

    let replique: TourDEssai["replique"] = null;
    const { dejaDites } = memoireDe(traces);
    if (parleA) {
      const [qui, archetype] = parleA;
      const parle = tires.parole?.id === qui ? tires.parole.parle : null;
      const maniere = maniereDe({ graine, pnj: `${qui}:${archetype}`, register: parle?.register ?? null });
      const ton = (["froid", "neutre", "chaleureux"] as const)[deriveSeed(graine, "ton", qui) % 3]!;
      const rang = { archetype, aisance: "enough" as const, classe: classeDeLaPersonne({ seed: 0, archetype, adulte: true }, "enough") };
      const niveau = niveauDe({ ...rang, metier: null });
      const r = composerLaReplique({
        graine, pnj: qui, cle: null, echange: n, sorte: SORTES[rng.nextInt(SORTES.length)]!,
        maniere, ton, langue: { niveau, adresse: adresseEnvers({ parle: rangDe(rang), prete: 1, ton, niveau, maniere, genre: "n" }) },
        tics: [], dit: DITS[rng.nextInt(DITS.length)]!, vers: ENDROITS[rng.nextInt(ENDROITS.length)]!.nom, derniere: dernieres.get(qui) ?? null, dejaDites,
      });
      dernieres.set(qui, r.tournure);
      replique = { qui, ...r };
    }
    if (dite || replique) {
      traces.unshift({ tournures: [...(replique ? [replique.tournure] : []), ...(dite?.tournures ?? [])], passage: null, gestes: [] });
      traces.length = Math.min(traces.length, TOURS_RELUS);
    }
    yield { causes: dite?.causes ?? [], lieu: endroit.nom, jour: day, heure: hour, action, texte: dite?.texte ?? null, phrases: dite?.phrases ?? [], replique };
  }
}

export function jouerLEssai(graine: number, tours: number, registre?: RegistreDuRecit): TourDEssai[] {
  const partie = partieDEssai(graine, registre);
  return Array.from({ length: tours }, () => partie.next().value);
}
