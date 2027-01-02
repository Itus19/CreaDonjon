import { describe, expect, it } from "vitest";
import { lireLaDemande, nomPermis, signerLAdresse, typeOuvertPar } from "./fichiers";

const CLE = "ab".repeat(32);
const MONDE = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
const NOM = `${MONDE}/7c9e6679-7425-40de-944b-e07fc1f90ae7.webp`;

describe("les fichiers de la base du poste", () => {
  it("reconnaît les gestes du client de l'app", () => {
    expect(lireLaDemande("POST", `/object/assets/${NOM}`)).toEqual({ geste: "deposer", compartiment: "assets", nom: NOM });
    expect(lireLaDemande("GET", `/object/brand/logo/a.webp`)).toEqual({ geste: "lire", compartiment: "brand", nom: "logo/a.webp" });
    expect(lireLaDemande("POST", `/object/sign/assets/${NOM}`)).toEqual({ geste: "signer", compartiment: "assets", nom: NOM });
    expect(lireLaDemande("GET", `/object/sign/assets/${NOM}?token=x`)).toEqual({ geste: "lire-signe", compartiment: "assets", nom: NOM, jeton: "x" });
    expect(lireLaDemande("DELETE", "/object/assets")).toEqual({ geste: "retirer", compartiment: "assets" });
    expect(lireLaDemande("POST", "/object/copy")).toEqual({ geste: "copier" });
    expect(lireLaDemande("GET", `/object/sign/assets/${NOM}`)).toBeNull();
    expect(lireLaDemande("POST", "/bucket")).toBeNull();
  });

  it("refuse tout nom qui sortirait du dossier, ou que Windows comprendrait autrement", () => {
    for (const nom of ["../secret", "a/../../b", "a/..", "/etc/passwd", "C:/x", "a\\..\\b", "a//b", "", ".cache", "a/b.", "nul", "CON.webp", "a/com1.txt", "a b", "a\0b", "a:flux"]) expect(nomPermis(nom), nom).toBe(false);
    expect(nomPermis(NOM)).toBe(true);
    expect(lireLaDemande("GET", "/object/assets/%2e%2e/%2e%2e/secret")).toBeNull();
    expect(lireLaDemande("GET", "/object/assets/a%2F..%2F..%2Fsecret")).toBeNull();
    expect(lireLaDemande("GET", "/object/assets/%zz")).toBeNull();
    expect(lireLaDemande("GET", "/object/../a")).toBeNull();
  });

  it("une adresse signée ouvre ce fichier, et s'éteint", () => {
    const adresse = signerLAdresse("assets", NOM, "image/webp", 300, CLE, 1000);
    const demande = lireLaDemande("GET", adresse);
    if (demande?.geste !== "lire-signe") throw new Error("adresse illisible");
    expect(typeOuvertPar(demande.jeton, "assets", NOM, CLE, 1299)).toBe("image/webp");
    expect(typeOuvertPar(demande.jeton, "assets", NOM, CLE, 1300)).toBeNull();
    expect(typeOuvertPar(demande.jeton, "assets", `${MONDE}/autre.webp`, CLE, 1001)).toBeNull();
    expect(typeOuvertPar(demande.jeton, "assets", NOM, "cd".repeat(32), 1001)).toBeNull();
    expect(typeOuvertPar("n'importe.quoi.ici", "assets", NOM, CLE, 1001)).toBeNull();
  });
});
