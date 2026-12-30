import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { parPages } = await import("./sessions");

/** V4-374 — La base coupe une lecture à mille lignes sans le dire : `parPages` va jusqu'au bout. */
describe("parPages", () => {
  const lignes = Array.from({ length: 2500 }, (_, i) => ({ seq: i * 2 + 1 }));
  const lire = (appels: (number | null)[], taille: number) => async (apres: number | null) => {
    appels.push(apres);
    return lignes.filter((l) => apres === null || l.seq > apres).slice(0, taille);
  };

  it("rend les 2 500 lignes, dans l'ordre, en trois lectures", async () => {
    const appels: (number | null)[] = [];
    expect(await parPages(lire(appels, 1000))).toEqual(lignes);
    expect(appels).toEqual([null, 1999, 3999]);
  });

  it("une seule lecture quand tout tient dans une page", async () => {
    const appels: (number | null)[] = [];
    await parPages(async (apres) => (appels.push(apres), lignes.slice(0, 10)));
    expect(appels).toEqual([null]);
  });
});
