/**
 * V4-244 — vérifie la copie du générateur d'Azgaar dans un vrai navigateur :
 *
 *     npm run verifier:azgaar
 *
 * À lancer après chaque montée de version. Demande Playwright, installé à part
 * sur la machine (`npm i -g playwright`) : l'app n'en dépend pas.
 */
import { VERSION_AZGAAR } from "../../lib/monde/azgaar";
import type { ReglagesDeCarte } from "../../lib/monde/reglagesDeCarte";
import { azgaarToAbstractWorld, zAzgaarExport } from "../../src/core/worldgen/azgaar/import";
import { zAbstractWorld } from "../../src/core/worldgen/world";
import { ouvrirLeGenerateur } from "./navigateur";

const echecs: string[] = [];
function verifier(quoi: string, tenu: boolean, detail = "") {
  console.log(`${tenu ? "ok   " : "ÉCHEC"} ${quoi}${detail ? ` (${detail})` : ""}`);
  if (!tenu) echecs.push(quoi);
}

async function main() {
  const { navigateur, origine, fermer } = await ouvrirLeGenerateur();
  try {
    const page = await navigateur.newPage();
    const dehors = new Set<string>();
    const noter = (r: { url(): string; failure(): { errorText: string } | null }) => {
      // « csp » : le navigateur a refusé la demande avant de l'envoyer, d'après l'en-tête du dossier.
      if (/^https?:/.test(r.url()) && !r.url().startsWith(origine) && r.failure()?.errorText !== "csp") dehors.add(new URL(r.url()).host);
    };
    page.on("requestfinished", noter);
    page.on("requestfailed", noter);
    await page.goto(origine);

    const generer = (graine: number) =>
      page.evaluate(async (g) => {
        const debut = performance.now();
        const { Monde } = window as unknown as { Monde: typeof import("../../lib/monde/genererLaCarte") };
        const json = JSON.stringify(await Monde.genererLaCarte({ graine: g }));
        return { json, ms: Math.round(performance.now() - debut), cadres: document.querySelectorAll("iframe").length };
      }, graine);
    const mondeDe = (json: string) => zAbstractWorld.parse(azgaarToAbstractWorld(zAzgaarExport.parse(JSON.parse(json))));

    const premiere = await generer(11);
    const encore = await generer(11);
    const autre = await generer(222);
    const [a, b, c] = [premiere, encore, autre].map((r) => mondeDe(r.json));
    verifier("une carte complète est rendue et lue", a!.sites.length > 100, `${a!.sites.length} villes, ${premiere.ms} ms`);
    verifier("la même graine rend le même monde", JSON.stringify(a) === JSON.stringify(b));
    verifier("une autre graine rend un autre monde", JSON.stringify(a) !== JSON.stringify(c));
    verifier("le cadre est retiré", autre.cadres === 0);
    const version = (JSON.parse(premiere.json) as { info: { version: string } }).info.version;
    verifier("la version est celle annoncée", version === VERSION_AZGAAR, version);
    verifier("rien ne sort de l'app", dehors.size === 0, [...dehors].join(", "));

    // V4-246 : les réglages, sur dix graines, quatre pages à la fois.
    const reglees = async (reglages: ReglagesDeCarte, graines: number[]) => {
      const file = [...graines];
      const lues: { graine: number; monde: string; iles: number; etats: number; echelle: number }[] = [];
      const travailler = async () => {
        const p = await navigateur.newPage();
        await p.goto(origine);
        for (let graine = file.shift(); graine !== undefined; graine = file.shift()) {
          const json = await p.evaluate(
            async (demande) => {
              const { Monde } = window as unknown as { Monde: typeof import("../../lib/monde/genererLaCarte") };
              return JSON.stringify(await Monde.genererLaCarte(demande));
            },
            { graine, reglages }
          );
          const brut = JSON.parse(json) as { settings: { distanceScale: number }; pack: { features: ({ type?: string } | 0)[] } };
          const monde = mondeDe(json);
          lues.push({ graine, monde: JSON.stringify(monde), iles: brut.pack.features.filter((f) => f && f.type === "island").length, etats: monde.states.length, echelle: brut.settings.distanceScale });
        }
      };
      await Promise.all([1, 2, 3, 4].map(travailler));
      return lues.sort((x, y) => x.graine - y.graine);
    };
    const dix = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const archipels = await reglees({ terres: "archipel", etats: "peu", etendue: "petite" }, dix);
    const continents = await reglees({ terres: "continent", etats: "beaucoup", etendue: "grande" }, dix);
    const [deNouveau] = await reglees({ terres: "archipel", etats: "peu", etendue: "petite" }, [1]);
    const liste = (l: typeof archipels, quoi: "iles" | "etats") => l.map((x) => x[quoi]).join(" ");
    verifier("les mêmes réglages et la même graine rendent le même monde", archipels[0]!.monde === deNouveau!.monde);
    verifier("un archipel a plus d'îles qu'un continent", archipels.every((x, i) => x.iles > continents[i]!.iles), `${liste(archipels, "iles")} / ${liste(continents, "iles")}`);
    verifier("le nombre d'États suit le réglage", archipels.every((x, i) => x.etats < continents[i]!.etats), `${liste(archipels, "etats")} / ${liste(continents, "etats")}`);
    verifier("l'étendue suit le réglage", archipels.every((x) => x.echelle === 1) && continents.every((x) => x.echelle === 5));

    // Une page posée avec les mêmes en-têtes essaie de lire l'app : c'est ce que pourrait tenter le code tiers.
    const lectures = await page.evaluate(async (url) => {
      localStorage.setItem("jeton", "secret");
      const cadre = document.createElement("iframe");
      cadre.src = url; // sans attribut `sandbox` : l'en-tête doit suffire
      const reponse = new Promise<unknown>((ok) => addEventListener("message", (e) => e.source === cadre.contentWindow && ok(e.data), { once: true }));
      document.body.append(cadre);
      await reponse;
      try {
        return String(cadre.contentWindow?.document.title);
      } catch {
        return "fermé";
      }
    }, `/azgaar/${VERSION_AZGAAR}/index.html?seed=5&width=900&height=500`);
    verifier("l'en-tête isole le cadre à lui seul", lectures === "fermé", lectures);

    // En ligne et côté machine (V5-72), l'adresse n'est pas `127.0.0.1` : le générateur s'y comporte autrement.
    const ailleurs = await navigateur.newPage();
    await ailleurs.goto(origine.replace("127.0.0.1", "solo.localhost"));
    const sousUnAutreNom = await ailleurs.evaluate(async () => {
      const { Monde } = window as unknown as { Monde: typeof import("../../lib/monde/genererLaCarte") };
      return Monde.genererLaCarte({ graine: 3, delaiMs: 20_000 }).then(
        () => "rendue",
        (e: Error) => e.message
      );
    }, undefined);
    verifier("la carte naît aussi sous un autre nom que 127.0.0.1", sousUnAutreNom === "rendue", sousUnAutreNom);

    const annulee = await page.evaluate(async () => {
      const { Monde } = window as unknown as { Monde: typeof import("../../lib/monde/genererLaCarte") };
      const arret = new AbortController();
      setTimeout(() => arret.abort(), 200);
      document.querySelectorAll("iframe").forEach((f) => f.remove());
      const issue = await Monde.genererLaCarte({ graine: 3, signal: arret.signal }).then(
        () => "rendue",
        () => "annulée"
      );
      const tard = await Monde.genererLaCarte({ graine: 3, delaiMs: 100 }).then(
        () => "rendue",
        (e: Error) => e.message
      );
      return `${issue} / ${tard} / ${document.querySelectorAll("iframe").length}`;
    }, undefined);
    verifier("on annule, et le délai arrête", annulee.startsWith("annulée / Aucune carte après") && annulee.endsWith("/ 0"), annulee);
  } finally {
    await fermer();
  }
  if (echecs.length > 0) process.exitCode = 1;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
