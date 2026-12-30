import { describe, expect, it } from "vitest";
import { CLES_DE_TRACES } from "../../reponses";
import { estUnSavoir, NOUVEAUX_SAVOIRS, peutTenir } from "../../savoirs";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import { depuisInstantane, versInstantane } from "./instantane";
import { avancerDesAnnees, runSimulation } from "./pas";
import { villeDuSavoirDe } from "./savoirs";
import { indexerMonde } from "./monde";

const base = grandMonde();
const vivant = { ...base, savoirs: "alive" as const };
const NOUVEAUX = new Set<number>(NOUVEAUX_SAVOIRS.map((k) => CLES_DE_TRACES.indexOf(k)));

describe("seize savoirs dans l'histoire (V4-343)", () => {
  it("au réglage simple, aucun des cinq nouveaux ne naît", () => {
    const s = runSimulation(base, { years: 600 });
    expect(s.state.reponses!.traces.flat().some((x) => NOUVEAUX.has(x[0]))).toBe(false);
    expect(s.journal.some((e) => e.kind === "response" && NOUVEAUX.has(CLES_DE_TRACES.indexOf(e.trace)))).toBe(false);
  });

  it("au réglage vivant, les nouveaux naissent, et jamais dans une ville qui ne réunit pas ce qu'ils exigent", () => {
    let nes = 0;
    const fautes: string[] = [];
    for (let k = 0; k < 2; k++) {
      const w = { ...vivant, seed: deriveSeed(base.seed, "savoirs", k) };
      const monde = indexerMonde(w);
      runSimulation(
        w,
        {
          years: 600,
          onYear: (state, year) => {
            state.reponses!.traces.forEach((liste, i) => {
              for (const x of liste) {
                const cle = CLES_DE_TRACES[x[0]]!;
                // Née ou arrivée cette année : elle a passé l'exigence l'année même.
                if (x[2] !== year || !estUnSavoir(cle)) continue;
                if (NOUVEAUX.has(x[0]) && x[4] === 0) nes++;
                if (!peutTenir(villeDuSavoirDe(state, monde, i, cle), cle)) fautes.push(`${year} ${i} ${cle}`);
              }
            });
          },
        },
      );
    }
    expect(fautes).toEqual([]);
    expect(nes).toBeGreaterThan(0);
  });

  it("un instantané écrit avant les cinq savoirs se relit, et l'histoire reprend", () => {
    const depart = runSimulation(base, { years: 100, instantane: true });
    const ancien = versInstantane(depart.instantane!);
    const r = (ancien.etat as { reponses?: { connues: number[] } }).reponses!;
    r.connues = r.connues.slice(0, CLES_DE_TRACES.length - NOUVEAUX_SAVOIRS.length);
    const relu = depuisInstantane(JSON.parse(JSON.stringify(ancien)));
    expect(relu.reponses!.connues).toHaveLength(CLES_DE_TRACES.length);
    expect(() => avancerDesAnnees(relu, vivant, 20)).not.toThrow();
  });
});
