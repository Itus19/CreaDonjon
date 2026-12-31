import { SeededRng } from "../dice/rng";
import type { RecitPersonne, RegistreDuRecit, RichesseDeLaPlume } from "../campaigns/recit";
import { dureeDite, majuscule } from "./duree";
import { momentDuJour } from "../rules/texteDeScene";
import { TEMPS_DU_VOYAGE } from "../voyage/etat";
import { deriveSeed } from "../worldgen/seed";
import { TOURNURES_DU_TEMPS_LONG } from "@/src/i18n/plume";
import { RANGS } from "@/src/i18n/plume/routeFr";
import { accordable, accordableDe, compter, pronom, type Accordable } from "./accord";
import { conditionsVraies, estUneCondition, type Situation } from "./conditions";
import type { FaitNarrable } from "./fait";
import { grammairesParPersonne, type GesteDit } from "./gesteDuPersonnage";
import { developper } from "./grammaire";
import { attaqueDe, INDISPENSABLE, longueurVisee, planifier, sEnchaine, type ElementDuRecit, type SituationDuRecit } from "./plan";
import type { SymboleDuTempsLong } from "./symboles";

/**
 * V4-315 (`specs/plume-du-moteur.md` §2, §8) — Le temps long raconté : la route
 * et ce qui prend des heures ou des jours. Les faits du tour entrent, quelques
 * phrases sortent ; elles ouvrent la scène du tour. Rien ne se chiffre ici : les
 * distances, les prix et les jets restent dans la ligne de chaque fait.
 *
 * Module PUR.
 */
export interface TempsLongADire {
  graine: number;
  tour: string;
  personne: RecitPersonne;
  /** Le nom du personnage, pour un récit à la troisième personne. */
  nom: string;
  faits: readonly FaitNarrable[];
  /** V4-308 — Le ton réglé pour la partie ; absent, les tournures ordinaires. */
  registre?: RegistreDuRecit;
  /** V4-316 : `breve`, une phrase de moins. */
  richesse?: RichesseDeLaPlume;
  dejaDites: readonly string[];
}

interface Element extends ElementDuRecit {
  symbole?: SymboleDuTempsLong;
  situation?: Situation;
  cases?: Readonly<Record<string, string>>;
  noms?: Readonly<Record<string, Accordable>>;
  /** Ce que le moteur a déjà mis en mots, dit tel quel. */
  texte?: string;
}
type Lu = Omit<Element, "id" | "sorte">;
type Lecture = (f: FaitNarrable, tous: readonly FaitNarrable[]) => Lu[];

const nomDe = (f: FaitNarrable): { lieu: Accordable } | Record<string, never> => (f.cible ? { lieu: accordableDe(f.cible) } : {});
const jours = (n: number) => compter(n, "jour")!;
/** Une clé du moteur, si la plume la connaît sur cet axe. */
const surLAxe = (axe: "terrain" | "trafic" | "temps_du_voyage" | "visee" | "negoce" | "atelier" | "palier", cle: string | undefined): Situation => (cle && estUneCondition(`${axe}:${cle}`) ? ({ [axe]: cle } as Situation) : {});
/** Un voyage de deux jours ou plus se raconte à l'arrivée : ce qu'il a fait ce jour-là s'y fond. */
const longVoyageFini = (tous: readonly FaitNarrable[]) => tous.some((f) => f.sorte === "route_arrivee" && (f.mesures?.jours ?? 1) > 1);
/** Une journée de marche : au-delà, ce qui reste se compte en jours. */
const HEURES_PAR_JOUR = 8;

const estDehors = (f: FaitNarrable) => f.circonstances?.includes("dehors") === true;
const laBete = (f: FaitNarrable): Readonly<Record<string, Accordable>> => (f.cible ? { bete: accordableDe(f.cible) } : {});
const NUITS: Readonly<Record<string, SymboleDuTempsLong>> = { applique: "pc_nuit", trop_court: "pc_nuit_courte", trop_tot: "pc_nuit_de_trop" };

const LECTURES: Partial<Record<FaitNarrable["sorte"], Lecture>> = {
  route_depart: (f) => {
    const longue = (f.mesures?.jours ?? 1) > 1;
    return [{ symbole: "pc_route_depart", ordre: 0, poids: INDISPENSABLE, situation: { mer: f.moyen?.cle === "mer", longue }, ...(longue ? { cases: { jours: jours(f.mesures!.jours!) } } : {}), noms: nomDe(f) }];
  },
  route_demi_tour: (f) => [{ symbole: "pc_route_demi_tour", ordre: 0, poids: INDISPENSABLE, noms: nomDe(f) }],
  route_cap: (f) => [{ symbole: "pc_route_cap", ordre: 0, poids: INDISPENSABLE, noms: nomDe(f) }],
  route_marche: (f, tous) =>
    longVoyageFini(tous) || !f.mesures?.minutes
      ? []
      : [{ symbole: "pc_route_marche", ordre: 1, poids: 6, situation: f.moyen?.cle === "mer" ? { mer: true } : surLAxe("terrain", f.moyen?.cle), cases: { duree: dureeDite(f.mesures.minutes) } }],
  route_trafic: (f, tous) => (longVoyageFini(tous) ? [] : [{ symbole: "pc_route_trafic", ordre: 2, poids: 2, situation: surLAxe("trafic", f.moyen?.cle) }]),
  route_traverse: (f, tous) => (longVoyageFini(tous) ? [] : [{ symbole: "pc_route_traverse", ordre: 3, poids: 5, noms: nomDe(f) }]),
  route_imprevu: (f) => (f.moyen?.nom ? [{ texte: f.moyen.nom, ordre: 4, poids: INDISPENSABLE }] : []),
  // Trois heures forcées ne font qu'une phrase : la première ratée, sinon la dernière.
  route_effort: (f, tous) => {
    const efforts = tous.filter((x) => x.sorte === "route_effort");
    return (efforts.find((x) => x.issue === "echec") ?? efforts.at(-1)) === f ? [{ symbole: "pc_route_force", ordre: 5, poids: 7, situation: { issue: f.issue ?? null } }] : [];
  },
  route_campement: () => [{ symbole: "pc_route_halte", ordre: 7, poids: 5 }],
  route_relais: (f) => [{ symbole: "pc_route_relais", ordre: 7, poids: 8, noms: nomDe(f) }],
  route_reste: (f) => {
    const heures = f.mesures?.heures ?? 0;
    if (heures < 1) return [];
    return [{ symbole: "pc_route_reste", ordre: 6, poids: 3, cases: { reste: heures <= HEURES_PAR_JOUR ? dureeDite(heures * 60) : jours(Math.ceil(heures / HEURES_PAR_JOUR)) }, noms: nomDe(f) }];
  },
  route_arrivee: (f): Lu[] => {
    const { jours: n = 1, jour } = f.mesures ?? {};
    if (n < 2) return [];
    const rang = jour === undefined ? undefined : RANGS[jour];
    return [
      { symbole: "pc_route_bilan", ordre: 0, poids: INDISPENSABLE, situation: { mer: f.circonstances?.includes("en_mer") === true }, cases: { jours: jours(n) }, noms: nomDe(f) },
      { symbole: "pc_route_temps", ordre: 1, poids: 6, situation: f.moyen?.cle && (TEMPS_DU_VOYAGE as readonly string[]).includes(f.moyen.cle) ? surLAxe("temps_du_voyage", f.moyen.cle) : {} },
      ...(rang && f.moyen?.nom ? [{ symbole: "pc_route_marquant" as const, ordre: 2, poids: 8, cases: { quand: `le ${rang} jour`, marquant: f.moyen.nom } }] : []),
    ];
  },

  // --- le repos : la fin du jour vient après la route ---
  repos_long: (f, tous) => {
    // Plusieurs journées d'atelier passent aussi leurs nuits : l'ouvrage les raconte.
    if (tous.some((x) => x.sorte === "ouvrage")) return [];
    const symbole = NUITS[f.moyen?.cle ?? ""];
    return symbole ? [{ symbole, ordre: 8, poids: INDISPENSABLE, situation: { dehors: estDehors(f), ...(f.mesures?.heure === undefined ? {} : { moment: momentDuJour(f.mesures.heure) }) } }] : [];
  },
  nuit_coupee: (f) => [
    ...(f.moyen?.nom ? [{ texte: f.moyen.nom, ordre: 8, poids: INDISPENSABLE }] : []),
    { symbole: "pc_reveil", ordre: 9, poids: INDISPENSABLE, situation: { dehors: estDehors(f) } },
  ],
  nuit_hantee: () => [{ symbole: "pc_nuit_hantee", ordre: 8, poids: INDISPENSABLE }],
  repos_court: (f) => (f.issue === "reussite" ? [{ symbole: "pc_pause", ordre: 8, poids: INDISPENSABLE, situation: { dehors: estDehors(f) } }] : []),

  // --- la cueillette et la chasse ---
  cueillette: (f): Lu[] => {
    const connu = f.moyen?.nom ?? "";
    const etranges = (f.mesures?.quantite ?? 0) > 0;
    return [
      // Rien que l'on reconnaisse : seule la trouvaille étrange se dit.
      ...(etranges && !connu ? [] : [{ symbole: "pc_cueillette" as const, ordre: 1, poids: INDISPENSABLE, situation: { ...surLAxe("visee", f.moyen?.cle), issue: f.issue ?? null }, cases: connu ? { trouvaille: connu } : {} }]),
      ...(etranges ? [{ symbole: "pc_cueillette_etrange" as const, ordre: 2, poids: INDISPENSABLE }] : []),
    ];
  },
  traque: (f) => [{ symbole: "pc_traque", ordre: 1, poids: INDISPENSABLE, situation: { issue: f.issue ?? null }, noms: laBete(f) }],
  approche_reussie: () => [{ symbole: "pc_approche", ordre: 2, poids: INDISPENSABLE, situation: { issue: "reussite" } }],
  approche_face: () => [{ symbole: "pc_approche_face", ordre: 2, poids: INDISPENSABLE }],
  approche_fuite: () => [{ symbole: "pc_approche_fuite", ordre: 2, poids: INDISPENSABLE }],
  depecage: (f) => [{ symbole: "pc_depecage", ordre: 1, poids: INDISPENSABLE, situation: { issue: f.issue ?? null }, noms: laBete(f) }],

  // --- le commerce, l'ouvrage, les nouvelles ---
  marchandage: (f) => [{ symbole: "pc_marchandage", ordre: 0, poids: INDISPENSABLE, situation: surLAxe("negoce", f.moyen?.nom) }],
  prix_explique: (f) => (f.texte ? [{ texte: f.texte, ordre: 1, poids: 8 }] : []),
  ouvrage: (f) => {
    const n = f.mesures?.jours ?? 1;
    const cases = { ...(f.moyen?.nom ? { ouvrage: f.moyen.nom } : {}), ...(n > 1 ? { jours: jours(n) } : {}) };
    return [{ symbole: f.issue === "reussite" ? "pc_ouvrage_fini" : "pc_ouvrage", ordre: 1, poids: INDISPENSABLE, situation: { ...surLAxe("atelier", f.moyen?.cle), longue: n > 1 }, cases }];
  },
  // Un mois de rattrapage ne fait qu'une phrase : la dernière semaine, celle qui compte encore.
  train_de_vie: (f, tous) => (tous.findLast((x) => x.sorte === "train_de_vie") === f ? [{ symbole: "pc_semaine", ordre: 10, poids: 5, situation: { ...surLAxe("palier", f.moyen?.cle), descendu: f.issue === "echec" } }] : []),
  gages_finis: (f): Lu[] => (f.acteur ? [{ symbole: "pc_gages_finis", ordre: 11, poids: 8, situation: { issue: f.issue ?? null }, noms: { qui: accordableDe(f.acteur) } }] : []),
  // Un loyer payé ne se raconte pas ; un mois dû, ou la porte, se dit avec ses chiffres.
  logis: (f): Lu[] => (f.texte && f.issue !== "reussite" ? [{ texte: f.texte, ordre: 11, poids: 8 }] : []),
  logis_choisi: (f): Lu[] => (f.texte ? [{ texte: f.texte, ordre: 1, poids: INDISPENSABLE }] : []),
  nouvelle_apprise: (f): Lu[] => (f.texte ? [{ symbole: "pc_nouvelle", ordre: 12, poids: 8 }, { texte: f.texte, ordre: 13, poids: 8 }] : []),
  nouvelle_annoncee: () => [{ symbole: "pc_annonce", ordre: 12, poids: INDISPENSABLE }],
};

/** Ce fait peut-il donner une phrase ? Le service s'épargne une lecture quand aucun ne le peut. */
export const seRaconte = (f: Pick<FaitNarrable, "sorte">): boolean => LECTURES[f.sorte] !== undefined;

const GRAMMAIRES = grammairesParPersonne<SymboleDuTempsLong>(TOURNURES_DU_TEMPS_LONG);
const LOTS: ReadonlySet<string> = new Set(TOURNURES_DU_TEMPS_LONG.map((l) => l.lot));
/** Une tournure du temps long ? Sa mémoire remonte plus loin que la scène d'avant : dix jours de route sont dix tours. */
export const estDuTempsLong = (tournure: string): boolean => LOTS.has(tournure.slice(0, tournure.lastIndexOf(":")));

/** La route l'emporte sur la nuit qui la suit. */
const situationDe = (faits: readonly FaitNarrable[]): SituationDuRecit =>
  faits.some((f) => f.sorte.startsWith("route_")) ? "voyage" : faits.some((f) => /^(?:repos|nuit)_/.test(f.sorte)) ? "repos" : "temps_passe";

/** Une entrée par phrase. Vide : rien de ce tour ne se raconte. */
export function direLeTempsLong(t: TempsLongADire): GesteDit[] {
  const elements = t.faits.flatMap((f, i) => (LECTURES[f.sorte]?.(f, t.faits) ?? []).map((lu, j): Element => ({ id: `${i}.${j}`, sorte: f.sorte, ...lu })));
  const { phrases } = planifier(elements, { longueur: longueurVisee(situationDe(t.faits), t.registre, t.richesse), seFondent: () => false });
  const dejaDites = new Set(t.dejaDites);
  const pj = accordable(t.nom);
  const dites: GesteDit[] = [];
  let avant: { texte: string; attaque: string } | null = null;
  let nomme = false;
  for (const { elements: [e] } of phrases) {
    const noms = Object.values(e.noms ?? {}).map((x) => x.texte);
    const sujet = t.personne !== "il" ? t.personne : ((nomme ? pronom(pj) : null) ?? t.nom);
    const dit: GesteDit | null =
      e.texte !== undefined
        ? { texte: e.texte, tournures: [] }
        : developper(GRAMMAIRES[t.personne], {
            symbole: e.symbole!,
            vraies: conditionsVraies({ ...e.situation, registre: t.registre ?? null }),
            cases: { sujet, ...e.cases },
            noms: e.noms ?? {},
            dejaDites,
            rng: new SeededRng(deriveSeed(t.graine, "temps", t.tour, e.id, e.symbole!)),
            convient: (texte) => sEnchaine(avant, texte, [...noms, ...(t.personne === "il" ? [t.nom] : [])]),
          });
    if (!dit) continue;
    for (const x of dit.tournures) dejaDites.add(x);
    if (dit.texte.includes(sujet)) nomme = true;
    // Une case ouvre parfois la phrase, ou celle qui suit un point : « huit heures », « le relais ».
    const texte = dit.texte.replace(/(^|[.!?] )(\p{Ll})/gu, (_, debut: string, lettre: string) => debut + majuscule(lettre));
    avant = { texte, attaque: attaqueDe(texte, noms) };
    dites.push({ texte, tournures: dit.tournures });
  }
  return dites;
}
