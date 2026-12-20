import { describe, expect, it } from "vitest";
import { repartitionDeLaPhrase } from "./repartitionDite";

const CIBLES = [
  { id: "p1", nom: "Chef bandit" },
  { id: "p2", nom: "Bandit" },
  { id: "p3", nom: "Golem de pierre" },
];

describe("V4-118 (H4) : la répartition d'une réserve de dégâts dite dans la phrase du solo", () => {
  it("« tout sur », « le plus sur », « surtout sur » servent une cible d'abord", () => {
    expect(repartitionDeLaPhrase("Je lance une gerbe d'éclats, tout sur le chef !", CIBLES)).toEqual({ priorite: "p1" });
    expect(repartitionDeLaPhrase("gerbe d'éclats, le plus possible sur le golem, le reste sur les autres", CIBLES)).toEqual({ priorite: "p3" });
    expect(repartitionDeLaPhrase("Surtout sur le chef bandit et un peu sur son homme", CIBLES)).toEqual({ priorite: "p1" });
  });

  it("« à parts égales » partage la réserve", () => {
    expect(repartitionDeLaPhrase("Je les arrose à parts égales", CIBLES)).toEqual({ egal: true });
    expect(repartitionDeLaPhrase("je répartis équitablement", CIBLES)).toEqual({ egal: true });
  });

  it("une cible ambiguë ou inconnue, ou aucune consigne : la répartition par défaut", () => {
    expect(repartitionDeLaPhrase("tout sur le gobelin", CIBLES)).toBeNull();
    expect(repartitionDeLaPhrase("tout sur le gobelin", [{ id: "a", nom: "Gobelin 1" }, { id: "b", nom: "Gobelin 2" }])).toBeNull();
    expect(repartitionDeLaPhrase("tout sur le gobelin 2", [{ id: "a", nom: "Gobelin 1" }, { id: "b", nom: "Gobelin 2" }])).toEqual({ priorite: "b" });
    expect(repartitionDeLaPhrase("Je lance une gerbe d'éclats sur eux", CIBLES)).toBeNull();
  });
});
