import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTagAccount } from "@/src/server/services/accountAuth";
import { mintSessionForInvitedAccount } from "@/src/server/services/accountProvisioning";
import { resolveShareLink } from "@/src/server/services/publicShare";
import { FonctionDuPortail } from "@/lib/poste/mode";
import { cleServiceDisponible, cleServiceRole } from "./cleService";

const RACINE = join(import.meta.dirname, "../..");

function sources(dossier: string): string[] {
  return readdirSync(join(RACINE, dossier), { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile() && /\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name))
    .map((f) => join(f.parentPath, f.name).slice(RACINE.length + 1).replaceAll("\\", "/"))
    .filter((f) => !f.startsWith("src/server/testUtils/"));
}

/** V4-4 : le critère « un test échoue si un fichier chargé en mode poste lit la clé service-role ». */
describe("la clé service-role et le mode poste", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "cle-de-test-sans-valeur");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("un seul fichier de l'app lit la variable", () => {
    const fichiers = [...["app", "src", "lib", "components"].flatMap(sources), "proxy.ts", "instrumentation.ts", "next.config.ts"];
    const lecteurs = fichiers.filter((f) => /env[\s\S]{0,40}SUPABASE_SERVICE_ROLE_KEY/.test(readFileSync(join(RACINE, f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")));
    expect(lecteurs).toEqual(["lib/supabase/cleService.ts"]);
  });

  it("la porte s'ouvre sur le portail et reste fermée sur un poste, même avec la clé posée", () => {
    expect(cleServiceRole()).toBe("cle-de-test-sans-valeur");
    vi.stubEnv("MODE_POSTE", "1");
    expect(cleServiceDisponible()).toBe(false);
    expect(() => cleServiceRole()).toThrow(FonctionDuPortail);
  });

  it.each([
    ["le partage", () => resolveShareLink("un-jeton")],
    ["les mots de passe", () => createTagAccount({ handleName: "Test", password: "sans-valeur" })],
    ["les invitations", () => mintSessionForInvitedAccount("u1")],
  ])("sur un poste, %s refuse avant tout appel réseau", async (_nom, geste) => {
    const reseau = vi.spyOn(globalThis, "fetch");
    vi.stubEnv("MODE_POSTE", "1");
    await expect(geste()).rejects.toThrow(FonctionDuPortail);
    expect(reseau).not.toHaveBeenCalled();
    reseau.mockRestore();
  });
});
