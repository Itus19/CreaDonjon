import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { deriveSeed } from "../../../seed";
import { zAbstractWorld } from "../../../world";
import { evaluer, fourchetteDe, passer, VERIFICATIONS, type Fourchette, type Passage } from ".";

/**
 * V4-264 — les fourchettes de réglage, jouées par un test : trois histoires de
 * deux mille ans sur une carte de 644 villes que Git suit (générée par
 * `scripts/azgaar/carteDuBanc.ts`). Une trentaine de secondes, hors de
 * `test:core` et de `test:unit` : `npm run test:lent`, avant de fusionner un
 * changement de couche.
 *
 * Il ne dit pas que les cibles sont bonnes (c'est `npm run apercu:budget`, sur
 * dix graines d'Anteau) : il dit qu'un réglage vient de se dérégler. Les temps
 * n'y sont pas, ils dépendent de la machine.
 */

const ANS = 2_000;
const HISTOIRES = 3;
/** Trois histoires bougent plus que dix : au bord, un dixième de la borne ne se juge pas. */
const JEU = 0.1;

/**
 * Ce que cette carte donne et qu'Anteau ne donne pas : les fourchettes des
 * specs sont réglées sur Anteau, et celles-ci suivent ce qu'on lit ici, pour
 * qu'une dérive se voie quand même. À relever avec sa raison, jamais pour faire
 * passer un changement.
 */
const PROPRES_A_LA_CARTE: Readonly<Record<string, Fourchette>> = {
  // Lu : 1,97, et de 1,6 à 2,5 sur onze autres cartes générées (V5-64).
  grandes_epidemies_par_siecle: { min: 1.4, max: 2.6 },
  // Lu : 9,6 %, de 6 à 12 % selon l'histoire (V5-64).
  villes_droguees: { min: 0.03, max: 0.16 },
  // Lu : 66 %.
  institutions_seculaires: { min: 0.45, max: 0.8 },
  // Lu : 0,9 %, une poignée de cas par histoire.
  bandes_seigneur: { min: 0.003, max: 0.05 },
};

const reglages = VERIFICATIONS.filter((t) => !t.alliances && !t.libre && !t.decident)
  .flatMap((t) => t.verifications)
  .filter((v) => v.chrono !== true)
  .flatMap((v) => {
    const f = PROPRES_A_LA_CARTE[v.cle] ?? fourchetteDe(v, ANS);
    return f.min === undefined && f.max === undefined ? [] : [{ cle: v.cle, v, f }];
  });

describe("les fourchettes de réglage sur la carte du banc (V4-264)", () => {
  const passages: Passage[] = [];

  beforeAll(() => {
    const world = zAbstractWorld.parse(JSON.parse(readFileSync(new URL("./carteDuBanc.json", import.meta.url), "utf8")));
    for (let k = 0; k < HISTOIRES; k++) passages.push(passer({ ...world, seed: k === 0 ? world.seed : deriveSeed(world.seed, "coherence", k) }, ANS));
  });

  it("chaque fourchette propre à la carte porte sur un réglage qui existe, et jamais sur une règle", () => {
    for (const cle of Object.keys(PROPRES_A_LA_CARTE)) expect(reglages.find((r) => r.cle === cle)?.v.invariant, cle).toBeUndefined();
    expect(Object.keys(PROPRES_A_LA_CARTE).every((cle) => reglages.some((r) => r.cle === cle))).toBe(true);
  });

  it.each(reglages)("$cle", ({ v, f }) => {
    const { valeur } = evaluer(v, passages);
    // Sans objet sur cette carte (rien à compter) : rien à juger.
    if (valeur === null || valeur === -Infinity) return;
    const jeu = v.invariant || v.cle in PROPRES_A_LA_CARTE ? 0 : JEU;
    if (f.min !== undefined) expect(valeur, v.libelle).toBeGreaterThanOrEqual(f.min * (1 - jeu));
    if (f.max !== undefined) expect(valeur, v.libelle).toBeLessThanOrEqual(f.max * (1 + jeu));
  });
});
