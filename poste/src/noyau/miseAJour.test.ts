import { describe, expect, it, vi } from "vitest";
import type { Ecran } from "./ecran";
import { mettreAJour, telechargement, type Outils } from "./miseAJour";

function outils(voulus: Partial<Outils> = {}) {
  const ecrans: Ecran[] = [];
  const o = {
    chercher: vi.fn(async () => "0.3.0" as string | null),
    telecharger: vi.fn<Outils["telecharger"]>(async () => undefined),
    installer: vi.fn(async () => undefined),
    montrer: async (e: Ecran) => void ecrans.push(e),
    passer: new Promise<void>(() => undefined),
    tentee: null as string | null,
    retenir: vi.fn(),
    ...voulus,
  };
  return { o, ecrans };
}

describe("mettre à jour avant d'ouvrir (V4-6, ADR 0217)", () => {
  it("cherche, télécharge en montrant l'avancement, puis installe sans rien demander", async () => {
    const { o, ecrans } = outils({ telecharger: async (avancer) => avancer({ pourcent: 50, recus: 70e6, total: 140e6 }) });
    expect(await mettreAJour(o)).toEqual({ suite: "installe" });
    expect(ecrans.map((e) => e.part)).toEqual([null, null, 0.5, null]);
    expect(ecrans[2]).toMatchObject({ detail: "70 Mo sur 140", passer: true });
    expect(o.retenir).toHaveBeenCalledWith("0.3.0");
    expect(o.installer).toHaveBeenCalledOnce();
  });

  it("ouvre l'app telle quelle quand il n'y a rien, ou pas de réponse", async () => {
    const { o } = outils({ chercher: async () => null });
    expect(await mettreAJour(o)).toEqual({ suite: "ouvrir" });
    expect(o.telecharger).not.toHaveBeenCalled();
  });

  it("ouvre l'app et le dit quand le téléchargement échoue", async () => {
    const { o } = outils({ telecharger: async () => Promise.reject(new Error("coupé")) });
    expect(await mettreAJour(o)).toMatchObject({ suite: "ouvrir", avis: expect.stringContaining("réessaiera") });
    expect(o.installer).not.toHaveBeenCalled();
  });

  it("laisse jouer sans attendre, et ne touche plus à l'écran ensuite", async () => {
    let avancer: Parameters<Outils["telecharger"]>[0] = () => undefined;
    let passer: () => void = () => undefined;
    const { o, ecrans } = outils({
      passer: new Promise((r) => (passer = r)),
      telecharger: (a) => {
        avancer = a;
        passer();
        return new Promise(() => undefined);
      },
    });
    expect(await mettreAJour(o)).toEqual({ suite: "ouvrir" });
    const avant = ecrans.length;
    avancer({ pourcent: 90, recus: 9, total: 10 });
    expect(ecrans).toHaveLength(avant);
    expect(o.installer).not.toHaveBeenCalled();
  });

  it("laisse aussi jouer pendant la recherche, quand le réseau se tait", async () => {
    const { o } = outils({ chercher: () => new Promise(() => undefined), passer: Promise.resolve() });
    expect(await mettreAJour(o)).toEqual({ suite: "ouvrir" });
    expect(o.telecharger).not.toHaveBeenCalled();
  });

  it("ne réinstalle pas en boucle une version qui n'a pas pris", async () => {
    const { o } = outils({ tentee: "0.3.0" });
    expect(await mettreAJour(o)).toMatchObject({ suite: "ouvrir", avis: expect.stringContaining("0.3.0") });
    expect(o.telecharger).not.toHaveBeenCalled();
  });

  it("tient l'avancement entre 0 et 1, et se tait sur un poids inconnu", () => {
    expect(telechargement("1.0.0", { pourcent: 104, recus: 1, total: 0 })).toMatchObject({ part: 1, detail: undefined });
  });
});
