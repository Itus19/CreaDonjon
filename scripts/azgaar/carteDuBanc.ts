/**
 * V4-264 — génère la carte du test lent du banc de cohérence, avec l'outil
 * embarqué (V4-244), et l'écrit réduite au monde abstrait :
 *
 *     npx tsx scripts/azgaar/carteDuBanc.ts
 *
 * La carte est suivie par Git : à ne relancer que pour en changer, et alors
 * revoir les fourchettes de cette carte (`coherence/banc.lent.test.ts`).
 * Anteau, la carte de l'auteur, reste hors du dépôt. Demande Playwright
 * (`navigateur.ts`).
 */
import { writeFileSync } from "node:fs";
import { azgaarToAbstractWorld, zAzgaarExport } from "../../src/core/worldgen/azgaar/import";
import { zAbstractWorld } from "../../src/core/worldgen/world";
import { ouvrirLeGenerateur } from "./navigateur";

const GRAINE = 6;
const SORTIE = "src/core/worldgen/history/sim/coherence/carteDuBanc.json";

async function main() {
  const { navigateur, origine, fermer } = await ouvrirLeGenerateur();
  try {
    const page = await navigateur.newPage();
    await page.goto(origine);
    const json = await page.evaluate(async (graine) => {
      const { Monde } = window as unknown as { Monde: typeof import("../../lib/monde/genererLaCarte") };
      return JSON.stringify(await Monde.genererLaCarte({ graine, reglages: { etendue: "moyenne", etats: "moyen" } }));
    }, GRAINE);
    const monde = zAbstractWorld.parse(azgaarToAbstractWorld(zAzgaarExport.parse(JSON.parse(json))));
    writeFileSync(SORTIE, `${JSON.stringify(monde)}\n`);
    console.log(`${SORTIE} : ${monde.sites.length} villes, ${monde.links.length} liens, ${monde.states.length} États.`);
  } finally {
    await fermer();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
