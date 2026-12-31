import { expect, it } from "vitest";
import { REGLAGES_DE_CARTE } from "@/lib/monde/reglagesDeCarte";
import { REGISTRE } from "@/src/core/campaigns/registreDesReglages";
import { zTempsDeLaPartie } from "./nouvellePartie";

/** V4-417 — les réglages de la carte et du temps vivent hors du noyau : c'est ici que le registre se vérifie contre eux. */
it("la carte et le temps ont leurs entrées au registre", () => {
  for (const cle of Object.keys(REGLAGES_DE_CARTE)) expect(REGISTRE.depart, cle).toHaveProperty(cle);
  expect(Object.keys(REGISTRE.temps).sort()).toEqual(Object.keys(zTempsDeLaPartie.shape).sort());
});
