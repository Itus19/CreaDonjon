import { describe, expect, it } from "vitest";
import { environnementDuServeur } from "./environnement";

const POSTE = { port: 41730, base: { url: "https://base.exemple", clePublique: "publique" }, portail: "https://portail.exemple", dossier: "/d", cleMachine: null, machine: null };

describe("l'environnement du serveur du poste (V4-5)", () => {
  it("ne laisse passer aucun secret de l'ordinateur", () => {
    const env = environnementDuServeur({ Path: "C:\\", SUPABASE_SERVICE_ROLE_KEY: "x", AI_SECRETS_KEY: "x", ENGINE_SIGNING_KEY: "x", AI_LOCAL_BASE_URL: "x", VERCEL: "1", NODE_OPTIONS: "--inspect" }, POSTE);
    expect(Object.keys(env)).not.toEqual(expect.arrayContaining(["SUPABASE_SERVICE_ROLE_KEY"]));
    for (const nom of ["AI_SECRETS_KEY", "ENGINE_SIGNING_KEY", "AI_LOCAL_BASE_URL", "VERCEL", "NODE_OPTIONS"]) expect(env[nom]).toBeUndefined();
    expect(env.Path).toBe("C:\\");
  });

  it("pose les variables du poste et n'écoute que la machine", () => {
    expect(environnementDuServeur({}, POSTE)).toMatchObject({
      MODE_POSTE: "1", POSTE_PORTAIL_URL: "https://portail.exemple", AI_ALLOW_PRIVATE_ADDRESSES: "1", HOSTNAME: "127.0.0.1", PORT: "41730", NODE_ENV: "production",
    });
    expect(environnementDuServeur({}, POSTE)).not.toHaveProperty("POSTE_CLE_MACHINE");
    expect(environnementDuServeur({}, { ...POSTE, cleMachine: "ab" }).POSTE_CLE_MACHINE).toBe("ab");
  });

  it("donne au serveur la base de la machine quand elle est là, jamais sa clé service (V5-72)", () => {
    expect(environnementDuServeur({ POSTE_BASE_URL: "http://ailleurs" }, POSTE)).not.toHaveProperty("POSTE_BASE_URL");
    const cles = { anon: "a", comptes: "c", moteur: "m", service: "secrete" };
    const env = environnementDuServeur({}, { ...POSTE, machine: { url: "http://127.0.0.1:5000", cles } });
    expect(env).toMatchObject({ POSTE_BASE_URL: "http://127.0.0.1:5000", POSTE_BASE_CLE_PUBLIQUE: "a", POSTE_CLE_COMPTES: "c", POSTE_CLE_MOTEUR: "m", NEXT_PUBLIC_SUPABASE_URL: "https://base.exemple" });
    expect(Object.values(env)).not.toContain("secrete");
  });
});
