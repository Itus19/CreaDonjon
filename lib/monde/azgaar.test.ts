import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { petiteCarteClimat } from "@/src/core/worldgen/azgaar/petiteCarte";
import { DOSSIER_AZGAAR, ENTETES_AZGAAR } from "./azgaar";
import { adresseDuGenerateur, lireLExport } from "./genererLaCarte";

const dossier = path.join(process.cwd(), "public", DOSSIER_AZGAAR);
const page = readFileSync(path.join(dossier, "index.html"), "utf8");

describe("la copie du générateur d'Azgaar (V4-244)", () => {
  it("porte sa licence et le pont tel qu'il est écrit dans scripts/azgaar", () => {
    expect(readFileSync(path.join(dossier, "LICENSE.txt"), "utf8")).toContain("MIT License");
    expect(readFileSync(path.join(dossier, "pont.js"), "utf8")).toBe(readFileSync("scripts/azgaar/pont.js", "utf8"));
    // Avant tout autre script.
    expect(/<script[^>]*src="([^"]+)"/.exec(page)?.[1]).toBe("pont.js");
  });

  it("ne charge rien du dehors", () => {
    expect(page).not.toMatch(/googletagmanager|gtag\(/);
    expect(page).not.toMatch(/<(?:script|link)[^>]*(?:src|href)="(?:https?:)?\/\//);
  });

  it("a tous les fichiers que la page cite et que les scripts importent d'emblée", () => {
    const cites = readdirSync(dossier)
      .filter((nom) => nom.endsWith(".js"))
      .flatMap((nom) => [...readFileSync(path.join(dossier, nom), "utf8").matchAll(/(?:from|import)\s*["'`]\.\/([\w$.-]+\.js)["'`]/g)].map((m) => m[1]!))
      .concat(page.match(/(?<=\/)[\w$.-]+-[\w-]{8}\.(?:js|css)\b/g) ?? []);
    expect(cites.length).toBeGreaterThan(50);
    expect([...new Set(cites)].filter((nom) => !existsSync(path.join(dossier, nom)))).toEqual([]);
  });

  it("tourne sans l'identité de l'app et ne parle qu'à son dossier", () => {
    const consigne = ENTETES_AZGAAR.find((e) => e.key === "Content-Security-Policy")!.value;
    expect(consigne).toContain("sandbox allow-scripts;");
    expect(consigne).not.toContain("allow-same-origin");
    expect(consigne).toContain("connect-src 'self'");
  });
});

describe("demander une carte (V4-244)", () => {
  it("met la graine et la taille dans l'adresse", () => {
    expect(adresseDuGenerateur({ graine: 42 })).toBe(`${DOSSIER_AZGAAR}/index.html?seed=42&width=1536&height=722`);
  });

  it("rend l'export lu, et refuse ce qui n'en est pas un", () => {
    const carte = petiteCarteClimat();
    expect(lireLExport(JSON.stringify(carte))).toEqual(JSON.parse(JSON.stringify(carte)));
    expect(() => lireLExport('{"pack":{}}')).toThrow();
    expect(() => lireLExport("<html>")).toThrow();
  });
});
