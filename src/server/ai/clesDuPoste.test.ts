import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fournisseursAvecCleDuPoste, lireCleDuPoste, rangerCleDuPoste, retirerCleDuPoste } from "./clesDuPoste";
import { resolveProviderForUser } from "./resolveProvider";

const lireFournisseurs = vi.hoisted(() => vi.fn());
vi.mock("@/src/server/repos/aiProviders", () => ({ listAiProvidersWithChoice: lireFournisseurs }));

let dossier: string;
beforeEach(async () => {
  dossier = await mkdtemp(join(tmpdir(), "poste-"));
  vi.stubEnv("POSTE_DOSSIER", join(dossier, "CreaDonjon"));
  vi.stubEnv("MODE_POSTE", "1");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("AI_SECRETS_KEY", "");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(dossier, { recursive: true, force: true });
});
const fichier = (nom: string) => join(dossier, "CreaDonjon", nom);

/** V4-4 (ADR 0187) — les clés d'IA d'un poste vivent chiffrées sur la machine. */
describe("les clés d'IA du poste", () => {
  it("range, relit et retire une clé, sans jamais l'écrire en clair", async () => {
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "absente" });
    await rangerCleDuPoste("f1", "sk-exemple-0123456789");
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "lue", cle: "sk-exemple-0123456789" });
    expect(await readFile(fichier("cles-ia.json"), "utf8")).not.toContain("exemple");
    await retirerCleDuPoste("f1");
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "absente" });
  });

  it("V4-5 : la clé ouverte par Windows sert à la place du fichier, qui n'est jamais écrit", async () => {
    vi.stubEnv("POSTE_CLE_MACHINE", "ab".repeat(32));
    await rangerCleDuPoste("f1", "sk-exemple-0123456789");
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "lue", cle: "sk-exemple-0123456789" });
    await expect(stat(fichier("cle-machine"))).rejects.toThrow("ENOENT");
    vi.stubEnv("POSTE_CLE_MACHINE", "cd".repeat(32));
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "illisible" });
  });

  it.skipIf(process.platform === "win32")("les deux fichiers ne sont lisibles que du compte qui lance l'app", async () => {
    await rangerCleDuPoste("f1", "sk-exemple-0123456789");
    for (const nom of ["cle-machine", "cles-ia.json"]) expect((await stat(fichier(nom))).mode & 0o077).toBe(0);
  });

  it("deux clés rangées en même temps sont gardées toutes les deux", async () => {
    await Promise.all([rangerCleDuPoste("f1", "sk-un-0123456789"), rangerCleDuPoste("f2", "sk-deux-0123456789")]);
    expect(await fournisseursAvecCleDuPoste()).toEqual(new Set(["f1", "f2"]));
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "lue", cle: "sk-un-0123456789" });
  });

  it("avec la clé d'une autre machine, le fichier copié est illisible", async () => {
    await rangerCleDuPoste("f1", "sk-exemple-0123456789");
    await writeFile(fichier("cle-machine"), "b".repeat(64));
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "illisible" });
  });

  it("un fichier abîmé ne casse pas un tour, et n'est pas écrasé par une clé neuve", async () => {
    await rangerCleDuPoste("f1", "sk-exemple-0123456789");
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    await writeFile(fichier("cle-machine"), "abîmé");
    expect(await lireCleDuPoste("f1")).toEqual({ etat: "illisible" });
    await expect(rangerCleDuPoste("f2", "sk-deux-0123456789")).rejects.toThrow(/abîmé/);
    expect(await readFile(fichier("cle-machine"), "utf8")).toBe("abîmé");
  });
});

describe("le fournisseur résolu sur un poste", () => {
  const compte = (secret: string | null) => lireFournisseurs.mockResolvedValue({ providers: [{ id: "f1", base_url: "https://ia.exemple/v1", models: ["m"], secret, updated_at: "2026-12-01T00:00:00Z" }], choice: null });
  const resoudre = () => resolveProviderForUser({} as never, "u1");

  it("une clé posée sur le portail seulement : pas de fournisseur, jamais un appel sans clé", async () => {
    compte("v1:a:b:c");
    expect(await resoudre()).toBeNull();
  });

  it("un modèle local sans clé : le fournisseur sert", async () => {
    compte(null);
    expect(await resoudre()).not.toBeNull();
  });

  it("la clé de la machine part à l'appel", async () => {
    compte("v1:a:b:c");
    await rangerCleDuPoste("f1", "sk-exemple-0123456789");
    const appel = vi.fn(async () => new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", appel);
    const fournisseur = await resoudre();
    expect(JSON.stringify(fournisseur)).toContain("sk-exemple-0123456789");
  });
});
