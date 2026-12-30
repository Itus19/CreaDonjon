import type { Maniere, Ton } from "../rules/repliques";
import type { Lighting } from "../rules/scene";
import type { WeatherCue } from "../weather/perceived";
import type { Precipitation, Sky, Wind } from "../weather/weather";
import type { Issue } from "./fait";

/**
 * Les conditions d'une tournure (`specs/plume-du-moteur.md` §3) : une liste
 * FERMÉE de clés, « moment:nuit », « lumiere:dim », « flamme ». Une tournure
 * n'écrit jamais de code ni de formule (règle absolue 7), elle nomme une clé.
 *
 * Un axe ne prend qu'une valeur à la fois ; un drapeau est levé ou non. Pour
 * ouvrir une condition, l'ajouter ici ET la donner là où le contexte se lit.
 */
export type MomentDuJour = "aube" | "matin" | "midi" | "apres_midi" | "soir" | "nuit";
export type Foule = "vide" | "seul" | "peu" | "du_monde" | "plein";

export interface Axes {
  moment: MomentDuJour;
  /** Se déduit du moment : ce qui vaut toute la journée ne s'écrit pas cinq fois. */
  periode: "jour" | "nuit";
  lumiere: Lighting;
  foule: Foule;
  /** Ce qui traverse les murs, l'indice le plus fort seulement. */
  percu: WeatherCue;
  precipitation: Precipitation;
  vent: Wind;
  ciel: Sky;
  maniere: Maniere;
  ton: Ton;
  /** Les trois suivantes se lisent d'un fait typé (`situationDuFait`, V4-303). */
  issue: Issue;
  /** Total moins seuil : `de_peu`, `de_loin` pour un échec, `de_justesse`, `haut_la_main` pour une réussite, `net` pour les deux. */
  marge: "de_peu" | "net" | "de_loin" | "de_justesse" | "haut_la_main";
  part_pv: "egratignure" | "leger" | "serieux" | "terrible";
}
export type Axe = keyof Axes;
export const DRAPEAUX = ["flamme"] as const;
export type Drapeau = (typeof DRAPEAUX)[number];
export type Condition = { [A in Axe]: `${A}:${Axes[A]}` }[Axe] | Drapeau;

/** Chaque valeur est écrite une fois ; le type refuse un oubli comme un intrus. */
const VALEURS: { readonly [A in Axe]: Readonly<Record<Axes[A], true>> } = {
  moment: { aube: true, matin: true, midi: true, apres_midi: true, soir: true, nuit: true },
  periode: { jour: true, nuit: true },
  lumiere: { bright: true, dim: true, dark: true },
  foule: { vide: true, seul: true, peu: true, du_monde: true, plein: true },
  percu: {
    rain_on_roof: true, hail_on_roof: true, thunder: true, snow_light: true, sleet_on_windows: true, wind_howls: true, wind_whistles: true,
    fog_at_windows: true, cold_seeps: true, stifling_heat: true, precipitation_nearby: true, wind_felt: true,
  },
  precipitation: { none: true, drizzle: true, rain: true, downpour: true, thunderstorm: true, snow: true, sleet: true, hail: true },
  vent: { calm: true, breeze: true, wind: true, gale: true },
  ciel: { clear: true, hazy: true, cloudy: true, overcast: true },
  maniere: { bref: true, familier: true, bavard: true, pose: true, hesitant: true },
  ton: { froid: true, neutre: true, chaleureux: true },
  issue: { reussite: true, echec: true, critique: true, fumble: true, partielle: true },
  marge: { de_peu: true, net: true, de_loin: true, de_justesse: true, haut_la_main: true },
  part_pv: { egratignure: true, leger: true, serieux: true, terrible: true },
};

export const CONDITIONS: ReadonlySet<string> = new Set([...Object.entries(VALEURS).flatMap(([axe, v]) => Object.keys(v).map((x) => `${axe}:${x}`)), ...DRAPEAUX]);
export const estUneCondition = (cle: string): cle is Condition => CONDITIONS.has(cle);

/** Ce que l'on sait de la situation. Un axe absent ne rend vraie aucune de ses conditions. */
export type Situation = { readonly [A in Axe]?: Axes[A] | null } & { readonly [D in Drapeau]?: boolean };

export function conditionsVraies(s: Situation): ReadonlySet<string> {
  const periode = s.periode ?? (s.moment ? (s.moment === "nuit" ? "nuit" : "jour") : null);
  const vraies = new Set<string>(DRAPEAUX.filter((d) => s[d]));
  for (const axe of Object.keys(VALEURS) as Axe[]) {
    const valeur = axe === "periode" ? periode : s[axe];
    if (valeur) vraies.add(`${axe}:${valeur}`);
  }
  return vraies;
}
