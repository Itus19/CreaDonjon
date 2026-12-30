import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { cueilletteDite } from "./recolte";
import { faitsRecueillis, recueillir } from "./recueilDesFaits";
import { reposDit } from "./reposDit";

const base = { sommeil: null, pause: null, nuit: null, hante: false, applique: true, heure: 7, enChemin: false } as const;
const types = (fn: () => string) => recueillir(async () => ({ ligne: fn(), faits: faitsRecueillis() }));

describe("V4-315 : le repos du tour en fait typé", () => {
  it.each([
    [{ ...base, sommeil: "applique" as const }, "repos_long"],
    [{ ...base, sommeil: "applique" as const, hante: true }, "nuit_hantee"],
    [{ ...base, pause: "applique" as const }, "repos_court"],
    [{ ...base, sommeil: "applique" as const, applique: false }, "repos_non_applique"],
    [{ ...base, sommeil: "applique" as const, nuit: { minutesDormies: 180, evenement: { phrase: "Une porte claque.", reveil: 10 } } }, "nuit_coupee"],
  ])("%#. la ligne reste entière, le fait est « %s »", async (r, sorte) => {
    const { ligne, faits } = await types(() => reposDit("Repos : 12 PV regagnés.", r));
    expect(ligne).toBe("Repos : 12 PV regagnés.");
    expect(faits.map((f) => f.sorte)).toEqual([sorte]);
  });
});

describe("V4-315 : la cueillette en fait typé", () => {
  const girolle = { nom: "Girolle", known: true, portions: 4, kg: 1, family: "mushrooms" as const };
  it("une plante inconnue est comptée, jamais nommée ; la ligne garde tous les chiffres", async () => {
    const { ligne, faits } = await types(() => cueilletteDite({ visee: "mushrooms", total: 17, eauL: 2, trouvailles: [girolle, { ...girolle, nom: "Chapeau blanc, pied à bague", known: false }] }));
    expect(ligne).toContain("Survie 17");
    expect(faits[0]).toMatchObject({ sorte: "cueillette", issue: "reussite", moyen: { cle: "mushrooms", nom: "girolle" }, mesures: { quantite: 1 } });
  });
  it("un pays vide et un jet raté laissent le même fait", async () => {
    const rate = await types(() => cueilletteDite({ visee: "fruits", total: 4, eauL: 0, trouvailles: [] }));
    const vide = await types(() => cueilletteDite({ visee: "fruits", total: 22, eauL: 0, trouvailles: [] }));
    expect(rate).toEqual(vide);
  });
});
