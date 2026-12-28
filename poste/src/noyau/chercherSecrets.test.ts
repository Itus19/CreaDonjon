import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chercherSecrets, roleDeLaCle } from "../../scripts/chercherSecrets.mjs";

const jeton = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ iss: "supabase", role })).toString("base64url")}.${"a".repeat(43)}`;
const PUBLIQUE = jeton("anon");

let dossier: string;
beforeEach(() => (dossier = mkdtempSync(join(tmpdir(), "paquet-"))));
afterEach(() => rmSync(dossier, { recursive: true, force: true }));
const chercher = (nom: string, contenu: string, env = {}) => {
  writeFileSync(join(dossier, nom), contenu);
  return chercherSecrets(dossier, PUBLIQUE, env).constats;
};

describe("la recherche de secrets dans le paquet (V4-5)", () => {
  it("accepte la clé publique de la base et le nom d'une variable", () => {
    expect(chercher("app.js", `const c="${PUBLIQUE}";process.env.SUPABASE_SERVICE_ROLE_KEY`)).toEqual([]);
  });

  it("trouve une clé service-role, une valeur de l'environnement, un .env, une clé d'IA", () => {
    expect(chercher("app.js", jeton("service_role"))[0]).toContain("service_role");
    expect(chercher("app.js", "x=motdepassetreslong", { MANUAL_TEST_PASSWORD: "motdepassetreslong" })[0]).toContain("MANUAL_TEST_PASSWORD");
    expect(chercher("app.js", `sk-ant-api03-${"a".repeat(60)}`)[0]).toContain("Anthropic");
    expect(chercher(".env.local", "A=1").some((c) => c.includes(".env.local"))).toBe(true);
  });

  it("lit le rôle d'un jeton", () => {
    expect(roleDeLaCle(PUBLIQUE)).toBe("anon");
    expect(roleDeLaCle("n'importe quoi")).toBeNull();
  });
});
