import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import type { SorteDeReplique } from "../rules/conversation";
import { composerLaReplique, MANIERES } from "../rules/repliques";
import { direLaScene, type SceneADire } from "../rules/texteDeScene";
import type { WeatherCue } from "../weather/perceived";
import { PRECIPITATIONS, SKIES, WINDS, type Weather } from "../weather/weather";
import { VERBES_DES_REPLIQUES_FR } from "@/src/i18n/repliquesFr";

/**
 * V4-304 — Test doré : la scène et les répliques, passées sur la grammaire de
 * tournures, rendent au caractère près ce qu'elles rendaient avant (les
 * empreintes ont été relevées sur l'ancien code, listes plates).
 *
 * Il fige des textes : dès qu'une tournure de ces familles est ajoutée ou
 * changée (V4-314), ses empreintes se relèvent de nouveau, à dessein.
 */
const CAS = 4000;
const NOMS = ["Mabelle", "Odon Barrique", "Anna", "Élie", "la femme au manteau gris", "l'homme à la cicatrice"];
const INDICES: readonly WeatherCue[] = ["rain_on_roof", "hail_on_roof", "thunder", "snow_light", "sleet_on_windows", "wind_howls", "wind_whistles", "fog_at_windows", "cold_seeps", "stifling_heat", "precipitation_nearby", "wind_felt"];

function scene(i: number, dejaDites: readonly string[]): SceneADire {
  const rng = new SeededRng(i + 1);
  const un = <T>(l: readonly T[]): T => l[rng.nextInt(l.length)]!;
  const oui = () => rng.nextInt(2) === 0;
  const temps = { sky: un(SKIES), precipitation: oui() ? un(PRECIPITATIONS) : "none", wind: un(WINDS), fog: rng.nextInt(4) === 0, temperatureC: 12, feel: "mild" } as Weather;
  const exposure = un(["outdoor", "indoor", "sheltered"] as const);
  return {
    graine: 1000 + (i % 7),
    tour: `tour-${i}`,
    moment: { day: 1 + (i % 30), hour: rng.nextInt(24), minute: 0 },
    lumiere: un(["bright", "dim", "dark"] as const),
    lieu: "Le Fanal",
    piece: oui() ? "Cuisine" : null,
    entre: oui(),
    ecoulees: un([null, 5, 60, 200, 3000]),
    meteo: oui() ? { weather: temps, exposure, cues: exposure === "outdoor" ? [] : [un(INDICES), un(INDICES)] } : null,
    reperes: oui() ? ["le comptoir", "une sortie, vers la rue"] : [],
    presences: un([null, 0, 1, 2, 9, 12, 30]),
    mouvements: oui() ? NOMS.slice(0, rng.nextInt(5)).map((nom) => ({ nom, change: un(["arrive", "leave", "event"] as const) })) : [],
    gestes: NOMS.slice(0, rng.nextInt(4)).map((nom) => ({ nom, geste: "essuie une chope", air: oui() ? "las" : null, voix: oui() ? "registre bas ; tics : « hein »" : null })),
    phrases: oui() ? [`${un(NOMS)} refuse le rendez-vous.`, "Anna n'a rien entendu."] : [],
    dejaDites,
  };
}

const empreinte = (lignes: readonly string[]) => createHash("sha256").update(lignes.join("\n")).digest("hex");

function scenes(): string[] {
  let avant: string[] = [];
  return Array.from({ length: CAS }, (_, i) => {
    const dite = direLaScene(scene(i, avant));
    avant = dite?.tournures ?? [];
    return `${dite?.texte ?? "-"} | ${avant.join(" ")}`;
  });
}

function repliques(): string[] {
  let derniere: string | null = null;
  const lignes: string[] = [];
  for (const sorte of Object.keys(VERBES_DES_REPLIQUES_FR) as SorteDeReplique[])
    for (const maniere of MANIERES)
      for (const ton of ["froid", "neutre", "chaleureux"] as const)
        for (let echange = 0; echange < 12; echange++) {
          const r = composerLaReplique({ graine: 7, pnj: `p${echange % 3}`, cle: null, echange, sorte, maniere, ton, tics: echange % 2 ? ["hein", "c'est du solide"] : [], dit: "Mabelle ? Lavandière.", vers: "Le Lavoir", derniere });
          derniere = r.tournure;
          lignes.push(`${r.texte} | ${r.tournure}`);
        }
  return lignes;
}

describe("rien n'a changé à la lecture (test doré)", () => {
  it("la scène", () => {
    const lignes = scenes();
    expect(lignes.slice(0, 6)).toMatchInlineSnapshot(`
      [
        "On avance : une heure. Le tonnerre claque au-dessus des têtes. En cet après-midi, Mabelle essuie une chope, l'air las. Sa voix : registre bas, avec des mots qui reviennent : « hein ». | passage:18 precipitation-thunderstorm:11 geste-air-apres_midi:1 voix:3",
        "Trois heures, déjà. En pleine matinée, voici le Fanal. Mabelle, de son côté, essuie une chope. À l'oreille : registre bas, avec des mots qui reviennent : « hein ». | passage:5 arrivee-moment:9 heure-matin:3 geste:5 voix:1",
        "On perd Anna de vue. Mabelle se montre. Odon Barrique la femme au manteau gris refuse le rendez-vous. Anna n'a rien entendu. | depart-une:6 venue-une:23",
        "Mabelle Odon Barrique Un temps, Anna essuie une chope ; puis refuse le rendez-vous. Anna n'a rien entendu. | geste-parole:10",
        "Quelqu'un vient : Mabelle. Odon Barrique Mabelle essuie une chope d'abord, et refuse le rendez-vous. Anna n'a rien entendu. | venue-une:36 geste-parole:11",
        "Un saut dans le temps : deux jours. C'est ici, à la nuit tombée : le Fanal. On voit d'abord ceci : le comptoir ; une sortie, vers la rue. Mabelle, Odon Barrique et Anna quittent les lieux. | passage:14 arrivee-moment:6 heure-nuit:2 decor:3 depart-plusieurs:1",
      ]
    `);
    expect(empreinte(lignes)).toMatchInlineSnapshot(`"97b0c40324c509c3aee393cd3c677657e37cad1b79bd8aa520baf789b016c0e4"`);
  });

  it("les répliques", () => {
    const lignes = repliques();
    expect(lignes.filter((_, i) => i % 500 === 0)).toMatchInlineSnapshot(`
      [
        "Mabelle ? Lavandière. C'est tout. Et maintenant, du vent. | se_presenter:bref:4",
        "Mabelle ? Lavandière. Vous voilà au fait. Voilà, et de bon cœur. | nouvelle:pose:8",
        "Mabelle ? Lavandière. Une occasion pareille, ça ne se rate pas ! | offrir_travail:bavard:10",
        "Oh, c'est toute une histoire, ça. Une autre fois, avec plaisir. | eluder:familier:10",
        "J'ai tout dit. | rien_de_plus:bref:2",
        "Je ne voudrais pas… enfin, je dois partir. | prendre_conge:hesitant:6",
      ]
    `);
    expect(empreinte(lignes)).toMatchInlineSnapshot(`"de1451fcba9670b74c23b88b9cc42a7cea732cd6c4e0daf0a21fe4d26cab1a94"`);
  });
});
