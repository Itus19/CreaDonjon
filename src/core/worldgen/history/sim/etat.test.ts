import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import { FLEAUX_GARDES, guerresDUneAnnee, oublierLesGuerresLues, reserve, retenirFleau, type Fleau, type WorldSimState } from "./etat";
import { runSimulation } from "./pas";

/** V4-233 — les raccourcis du pas annuel rendent ce que rendait la lecture entière : même monde, même graine, même histoire. */
describe("les guerres d'une année, lues une fois (V4-233)", () => {
  const relire = (state: WorldSimState, year: number) => {
    const cles = (garde: (p: [number, number]) => boolean) => [...state.busy].filter(([, periodes]) => periodes.some(garde)).map(([cle]) => cle);
    return { annee: year, enCours: cles(([d, f]) => d <= year && f >= year), commencees: cles(([d]) => d === year), finies: cles(([, f]) => f === year - 1) };
  };

  it("donnent chaque année ce que donne la table entière, guerres ouvertes et refermées comprises", () => {
    let guerres = 0;
    for (const seed of [1, 2, 3]) {
      runSimulation({ ...MONDE_ESSAI, seed }, {
        years: 1_000,
        onYear: (state, year) => {
          // L'année qui finit (relue après la couche des guerres), puis la suivante.
          for (const y of [year, year + 1]) expect(guerresDUneAnnee(state, y)).toEqual(relire(state, y));
          guerres += guerresDUneAnnee(state, year).enCours.length;
        },
      });
    }
    expect(guerres).toBeGreaterThan(50);
  });

  it("voient une période réservée après la première lecture", () => {
    const { state } = runSimulation(MONDE_ESSAI, { years: 30 });
    const y = state.year + 50;
    expect(guerresDUneAnnee(state, y).enCours).toEqual([]);
    reserve(state, "x", "w", y, y + 3);
    expect(guerresDUneAnnee(state, y)).toMatchObject({ enCours: ["w|x"], commencees: ["w|x"], finies: [] });
    // Une période changée en place : à qui la change de le dire.
    state.busy.get("w|x")![0][1] = y - 1;
    oublierLesGuerresLues(state);
    expect(guerresDUneAnnee(state, y)).toMatchObject({ enCours: [], finies: ["w|x"] });
  });
});

describe("la mémoire des fléaux (V4-233)", () => {
  it("glisse chaque fléau à la place que lui donnerait un tri entier", () => {
    let graine = 7;
    const alea = (n: number) => (graine = (graine * 48_271) % 2_147_483_647) % n;
    for (let essai = 0; essai < 50; essai++) {
      const memoire: Fleau[] = [];
      let triee: Fleau[] = [];
      for (let k = 0; k < 30; k++) {
        // Peu de forces et d'années différentes : beaucoup d'égalités.
        const fleau: Fleau = [alea(10), `f${k}`, alea(5) / 10];
        retenirFleau(memoire, fleau);
        if (triee.length < FLEAUX_GARDES || triee[triee.length - 1][2] < fleau[2]) triee = [...triee, fleau].sort((a, b) => b[2] - a[2] || a[0] - b[0]).slice(0, FLEAUX_GARDES);
        expect(memoire).toEqual(triee);
      }
    }
  });
});
