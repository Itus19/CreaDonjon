import { describe, expect, it, vi } from "vitest";

/**
 * V4-3 — l'app lancée en production sur le poste parle à l'IA locale seulement
 * si `AI_ALLOW_PRIVATE_ADDRESSES=1` ; sans la variable, la production refuse
 * toujours une adresse privée (`docs/SECURITE.md` §4).
 */
vi.mock("server-only", () => ({}));

import { verifierUrlFournisseur } from "@/src/core/ai/providerUrl";
import { adressesPriveesAutorisees } from "./resolveProvider";

const LM_STUDIO = "http://localhost:1235/v1";
const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;
const verdict = (vars: Record<string, string>) =>
  verifierUrlFournisseur(LM_STUDIO, { adressesPriveesAutorisees: adressesPriveesAutorisees(env(vars)) });

describe("adresses privées du fournisseur d'IA", () => {
  it("hors production : acceptées, comme avant", () => {
    expect(adressesPriveesAutorisees(env({ NODE_ENV: "development" }))).toBe(true);
    expect(verdict({ NODE_ENV: "development" }).ok).toBe(true);
  });

  it("en production sans la variable : refusées", () => {
    expect(adressesPriveesAutorisees(env({ NODE_ENV: "production" }))).toBe(false);
    expect(verdict({ NODE_ENV: "production" })).toEqual({ ok: false, raison: "privee" });
  });

  it("en production avec AI_ALLOW_PRIVATE_ADDRESSES=1 : acceptées", () => {
    expect(verdict({ NODE_ENV: "production", AI_ALLOW_PRIVATE_ADDRESSES: "1" }).ok).toBe(true);
  });

  it("toute autre valeur que 1 ne compte pas", () => {
    for (const valeur of ["", "0", "true", "oui", " 1"]) {
      expect(adressesPriveesAutorisees(env({ NODE_ENV: "production", AI_ALLOW_PRIVATE_ADDRESSES: valeur }))).toBe(false);
    }
  });

  it("sur Vercel, la variable est ignorée", () => {
    expect(adressesPriveesAutorisees(env({ NODE_ENV: "production", VERCEL: "1", AI_ALLOW_PRIVATE_ADDRESSES: "1" }))).toBe(false);
  });

  it("la variable ouvre tout le réseau privé, métadonnées d'instance comprises : d'où « jamais en ligne »", () => {
    const metadonnees = "http://169.254.169.254/v1";
    const ouverte = adressesPriveesAutorisees(env({ NODE_ENV: "production", AI_ALLOW_PRIVATE_ADDRESSES: "1" }));
    expect(verifierUrlFournisseur(metadonnees, { adressesPriveesAutorisees: false }).ok).toBe(false);
    expect(verifierUrlFournisseur(metadonnees, { adressesPriveesAutorisees: ouverte }).ok).toBe(true);
  });
});
