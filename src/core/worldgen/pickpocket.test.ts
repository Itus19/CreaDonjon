import { describe, expect, it } from "vitest";
import type { RegimeValues } from "./regime";
import type { Currency } from "../rules/currency";
import { decouvertesDues, phraseDeDecouverte, resoudreVol, tentativesDeVol, type DecouverteDifferee, type TentativeDeVol } from "./pickpocket";

const neutre: RegimeValues = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 };
const agite: RegimeValues = { ...neutre, crime: 80, prosperity: -40 };
const ville = { seed: 11, population: 20_000, zone: "ville" as const };
const bourse: Currency = { pp: 0, gp: 12, ep: 0, sp: 30, cp: 8 };
const voleurs = [{ seed: 101, label: "porteur, jeune" }, { seed: 202, label: "marchande, d'âge mûr" }];

function unMois(placeType: "market" | "temple", regime: RegimeValues): TentativeDeVol[] {
  const out: TentativeDeVol[] = [];
  for (let h = 0; h < 30 * 24; h++) out.push(...tentativesDeVol({ city: ville, regime, placeType, placeKey: "le-marche", depuis: h, jusqua: h + 1, voleurs }));
  return out;
}

describe("la tentative (V3.2-39)", () => {
  it("même heure, même lieu : même tentative, toujours", () => {
    const a = tentativesDeVol({ city: ville, regime: agite, placeType: "market", placeKey: "le-marche", depuis: 0, jusqua: 240, voleurs });
    const b = tentativesDeVol({ city: ville, regime: agite, placeType: "market", placeKey: "le-marche", depuis: 0, jusqua: 240, voleurs });
    expect(a).toEqual(b);
  });

  it("arrive au marché d'une ville agitée, jamais au temple, jamais sans voleur présent", () => {
    expect(unMois("market", agite).length).toBeGreaterThan(0);
    expect(unMois("temple", agite)).toEqual([]);
    expect(tentativesDeVol({ city: ville, regime: agite, placeType: "market", placeKey: "le-marche", depuis: 0, jusqua: 24 * 30, voleurs: [] })).toEqual([]);
  });

  it("est plus rare dans une ville sûre", () => {
    expect(unMois("market", { ...neutre, crime: -80 }).length).toBeLessThan(unMois("market", agite).length);
  });

  it("le voleur est l'une des personnes présentes, et le jet est celui du moteur (d20 + bonus)", () => {
    for (const t of unMois("market", agite)) {
      expect(voleurs.map((v) => v.seed)).toContain(t.thief.seed);
      expect(t.d20).toBeGreaterThanOrEqual(1);
      expect(t.d20).toBeLessThanOrEqual(20);
      expect(t.total).toBe(t.d20 + t.bonus);
    }
  });
});

describe("la résolution contre la Perception passive", () => {
  const t: TentativeDeVol = { id: "vol-1", at: 50, placeType: "market", thief: voleurs[0]!, d20: 14, bonus: 4, total: 18, part: 0.4 };

  it("remarquée : rien n'est pris, le personnage le voit", () => {
    const r = resoudreVol(t, 18, bourse);
    expect(r.kind).toBe("remarque");
    if (r.kind === "remarque") expect(r.phrase).toContain("porteur, jeune");
  });

  it("pas remarquée : les pièces partent, aucune phrase, une découverte différée", () => {
    const r = resoudreVol(t, 12, bourse);
    expect(r.kind).toBe("vole");
    if (r.kind !== "vole") return;
    expect(r.delta).toEqual({ gp: -4, sp: -12, cp: -3 });
    expect("phrase" in r).toBe(false);
    expect(r.decouverte.dueAt).toBeGreaterThan(t.at);
    expect(r.decouverte.dueAt - t.at).toBeLessThanOrEqual(6);
    expect(r.decouverte.thief).toEqual(voleurs[0]);
  });

  it("une bourse vide : il n'y a rien à voler, rien ne se passe", () => {
    expect(resoudreVol(t, 5, { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }).kind).toBe("rien");
  });
});

describe("la découverte différée", () => {
  const d: DecouverteDifferee = { id: "vol-1", at: 50, dueAt: 54, placeType: "market", locationId: "loc-1", stolen: { gp: 4, sp: 12 }, thief: voleurs[0]! };

  it("pas avant l'heure si la bourse ne sert pas", () => {
    expect(decouvertesDues([d], 53, false)).toEqual({ dues: [], restantes: [d] });
  });

  it("à l'heure, ou dès que la bourse sert, et une seule fois", () => {
    expect(decouvertesDues([d], 54, false).dues).toEqual([d]);
    const tot = decouvertesDues([d], 51, true);
    expect(tot.dues).toEqual([d]);
    expect(tot.restantes).toEqual([]);
    expect(decouvertesDues(tot.restantes, 60, true).dues).toEqual([]);
  });

  it("se dit comme un fait établi, sans nommer le voleur", () => {
    const p = phraseDeDecouverte(d);
    expect(p).toContain("4 po");
    expect(p).toContain("12 pa");
    expect(p).not.toContain("porteur");
  });
});
