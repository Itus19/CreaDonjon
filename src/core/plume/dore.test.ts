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
        "Le temps n'a pas attendu : une heure. Un orage éclate au-dessus des têtes. En cet après-midi, Mabelle essuie une chope, l'air las. Sa voix : registre bas, avec des mots qui reviennent : « hein ». | passage:7 precipitation-thunderstorm:2 geste-air-apres_midi:1 voix:3",
        "Il s'est écoulé trois heures. En pleine matinée, voici le Fanal. Mabelle, de son côté, essuie une chope. À l'oreille : registre bas, avec des mots qui reviennent : « hein ». | passage:1 arrivee-moment:9 heure-matin:3 geste:5 voix:1",
        "Anna quitte les lieux. Voilà Mabelle. Odon Barrique la femme au manteau gris refuse le rendez-vous. Anna n'a rien entendu. | depart-une:1 venue-une-accord:2",
        "Mabelle Odon Barrique Un temps, Anna essuie une chope ; puis refuse le rendez-vous. Anna n'a rien entendu. | geste-parole:10",
        "Mabelle vient d'arriver. Odon Barrique Mabelle essuie une chope d'abord, et refuse le rendez-vous. Anna n'a rien entendu. | venue-une-accord:0 geste-parole:11",
        "Deux jours, déjà. C'est ici, à la nuit tombée : le Fanal. Ce qui se remarque d'abord : le comptoir ; une sortie, vers la rue. Mabelle, Odon Barrique et Anna quittent les lieux. | passage:5 arrivee-moment:6 heure-nuit:2 decor:0 depart-plusieurs:1",
      ]
    `);
    expect(empreinte(lignes)).toMatchInlineSnapshot(`"bcaf4b1244472da43fb29c2ae68d01c8b4feb3d9f8a177a1c927423aba66ced4"`);
  });

  it("les répliques", () => {
    const lignes = repliques();
    expect(lignes.filter((_, i) => i % 500 === 0)).toMatchInlineSnapshot(`
      [
        "Si vous y tenez. Mabelle ? Lavandière. Et maintenant, du vent. | se_presenter:bref:1",
        "Il y a en effet du nouveau. Mabelle ? Lavandière. Voilà, et de bon cœur. | nouvelle:pose:2",
        "Mabelle ? Lavandière. Avouez que ça ne se refuse pas ! | offrir_travail:bavard:1",
        "Bah. Parle-moi plutôt d'autre chose. Une autre fois, avec plaisir. | eluder:familier:2",
        "C'est tout ce que je sais. | rien_de_plus:bref:0",
        "Je… excusez-moi. Une autre fois. | prendre_conge:hesitant:1",
      ]
    `);
    expect(empreinte(lignes)).toMatchInlineSnapshot(`"520c301ecfc370f94e487351b92d8afbcf6fcad42ecae34f49cc01da551028d2"`);
  });
});
