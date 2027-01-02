import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameSave } from "@/src/core/saves/gameSave";
import { garderLaVersion, lireLaSynchro, lireUneVersion, listerLesVersions, noterLEchange, zNomDeVersion } from "./registreDeSynchro";

const ADA = "11111111-1111-4111-8111-111111111111";
const BO = "22222222-2222-4222-8222-222222222222";
const PARTIE = "33333333-3333-4333-8333-333333333333";
const save = (turn: number) => ({ header: { gameId: PARTIE, turn } }) as GameSave;
let dossier = "";
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "synchro-"));
  vi.stubEnv("POSTE_DOSSIER", dossier);
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(dossier, { recursive: true });
});

describe("ce que la machine retient des échanges (V5-5)", () => {
  it("chaque compte a son registre ; abîmé, il repart de zéro", async () => {
    const entree = { table: "a", machine: "a", etat: "a_jour", sens: "monter" } as const;
    await noterLEchange(ADA, PARTIE, entree);
    expect([await lireLaSynchro(ADA), await lireLaSynchro(BO)]).toEqual([{ [PARTIE]: entree }, {}]);
    writeFileSync(join(dossier, "synchro-des-parties.json"), "{");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await lireLaSynchro(ADA)).toEqual({});
  });

  it("garde les trois dernières versions remplacées, de la plus récente à la plus ancienne", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let tour = 1; tour <= 5; tour++) {
      vi.setSystemTime(new Date(Date.UTC(2027, 0, tour)));
      await garderLaVersion(ADA, tour % 2 ? "table" : "machine", save(tour));
    }
    const noms = await listerLesVersions(ADA, PARTIE);
    expect(noms.map((n) => n.split("_").slice(1).join(" "))).toEqual(["table 5", "machine 4", "table 3"]);
    expect(await lireUneVersion(ADA, PARTIE, noms[0]!)).toEqual(save(5));
    expect(await listerLesVersions(BO, PARTIE)).toEqual([]);
  });

  it("un nom fabriqué ne mène à aucun fichier", async () => {
    expect(zNomDeVersion.safeParse("../../synchro-des-parties").success).toBe(false);
    await expect(lireUneVersion(ADA, PARTIE, "../../../reglages")).rejects.toThrow();
  });
});
