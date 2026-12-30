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
        "Il s'est écoulé une heure. Un orage éclate au-dessus des têtes. De son côté, Mabelle, l'air las, essuie une chope. Sa façon de parler : registre bas, avec des mots qui reviennent : « hein ». | passage:1 precipitation-thunderstorm:2 geste-air:5 voix:0",
        "Le temps a passé : trois heures. Voici le Fanal, au matin. Mabelle essuie une chope. À l'oreille : registre bas, avec des mots qui reviennent : « hein ». | passage:0 arrivee-moment:1 heure-matin:1 geste:0 voix:1",
        "Anna s'en va. Voilà Mabelle. Odon Barrique la femme au manteau gris refuse le rendez-vous. Anna n'a rien entendu. | depart-une:0 venue-une-accord:2",
        "Mabelle Odon Barrique D'abord, Anna essuie une chope ; puis refuse le rendez-vous. Anna n'a rien entendu. | geste-parole:1",
        "Mabelle vient d'arriver. Odon Barrique Mabelle essuie une chope et, l'instant d'après, refuse le rendez-vous. Anna n'a rien entendu. | venue-une-accord:0 geste-parole:2",
        "Il s'est écoulé deux jours. L'arrivée se fait de nuit : le Fanal. Ce qui se remarque d'abord : le comptoir ; une sortie, vers la rue. Mabelle, Odon Barrique et Anna s'en vont. | passage:1 arrivee-moment:2 heure-nuit:0 decor:0 depart-plusieurs:0",
      ]
    `);
    expect(empreinte(lignes)).toMatchInlineSnapshot(`"858e26e90d0efcd10332930286a2f4da25c58853c70b79dc5a702030e7b504e7"`);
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
