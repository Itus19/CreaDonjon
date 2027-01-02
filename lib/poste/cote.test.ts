import { describe, expect, it } from "vitest";
import { coteDeLHote, origineDuCote } from "./cote";

const POSTE = { PORT: "4321", POSTE_BASE_URL: "http://127.0.0.1:5555" };

describe("le côté d'une requête (V5-72, ADR 0238)", () => {
  it("deux hôtes, deux bases", () => {
    expect(coteDeLHote("127.0.0.1:4321", true, POSTE)).toBe("table");
    expect(coteDeLHote("solo.localhost:4321", true, POSTE)).toBe("machine");
    expect(coteDeLHote("Solo.LOCALHOST:4321", true, POSTE)).toBe("machine");
    expect(origineDuCote("machine", POSTE)).toBe("http://solo.localhost:4321");
  });

  it.each(["127.0.0.1", "127.0.0.1:4322", "localhost:4321", "[::1]:4321", "solo.localhost.:4321", "solo.localhost:80", "a.solo.localhost:4321", "pirate.exemple:4321", "", null, undefined])(
    "%s est refusé : il n'y a pas de côté par défaut",
    (hote) => expect(coteDeLHote(hote, true, POSTE)).toBeNull(),
  );

  it("sans base sur la machine, son adresse n'existe pas", () => {
    expect(coteDeLHote("solo.localhost:4321", true, { PORT: "4321" })).toBeNull();
  });

  it("le portail n'a qu'un côté, quel que soit l'hôte", () => {
    expect(coteDeLHote("solo.localhost:4321", false, POSTE)).toBe("table");
    expect(coteDeLHote(null, false, {})).toBe("table");
  });
});
