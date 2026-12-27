import { describe, expect, it } from "vitest";
import { lireVersionPubliee } from "./versionPubliee";

const REPONSE = {
  tag_name: "v0.2.0",
  published_at: "2026-12-27T22:00:00Z",
  assets: [
    { name: "latest.yml", size: 300, browser_download_url: "https://github.com/Itus19/CreaDonjon/releases/download/v0.2.0/latest.yml" },
    { name: "CreaDonjon-Installation-0.2.0.exe", size: 140_000_000, browser_download_url: "https://github.com/Itus19/CreaDonjon/releases/download/v0.2.0/CreaDonjon-Installation-0.2.0.exe" },
  ],
};

describe("la dernière version publiée (V4-7)", () => {
  it("rend l'installateur, sa version, sa date et son poids", () => {
    expect(lireVersionPubliee(REPONSE)).toEqual({ version: "0.2.0", publieeLe: "2026-12-27T22:00:00Z", adresse: REPONSE.assets[1]!.browser_download_url, octets: 140_000_000 });
  });

  it("ne propose rien sans installateur, sans version lisible, ou si l'adresse mène ailleurs", () => {
    expect(lireVersionPubliee({ ...REPONSE, assets: [REPONSE.assets[0]] })).toBeNull();
    expect(lireVersionPubliee({ ...REPONSE, tag_name: "essai" })).toBeNull();
    expect(lireVersionPubliee({ ...REPONSE, assets: [{ ...REPONSE.assets[1], browser_download_url: "https://exemple.fr/CreaDonjon.exe" }] })).toBeNull();
    expect(lireVersionPubliee({ message: "Not Found" })).toBeNull();
  });
});
