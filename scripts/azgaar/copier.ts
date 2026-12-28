/**
 * V4-244 — copie le générateur d'Azgaar dans `public/azgaar/<version>/`.
 *
 *     npx tsx scripts/azgaar/copier.ts
 *
 * À lancer seulement pour monter de version : l'app sert la copie suivie par
 * Git, jamais le site. Derrière un proxy, ajouter `NODE_USE_ENV_PROXY=1`.
 * Ensuite : `VERSION_AZGAAR` (lib/monde/azgaar.ts), puis `npm run verifier:azgaar`.
 */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const SITE = "https://azgaar.github.io/Fantasy-Map-Generator/";
const BASE = "/Fantasy-Map-Generator/";
/** Un nom de fichier du générateur : « index-CG-HE4iD.js ». Rien d'autre ne s'écrit sur le disque. */
const FICHIER = /(?<=["'`/])[\w$.-]+-[\w-]{8}\.(?:js|css)\b/g;

/** Les fichiers dont un script a besoin pour démarrer (import statique), au contraire de ceux qu'un écran charge plus tard. */
const IMPORT_STATIQUE = /(?:from|import)\s*["'`]\.\/([\w$.-]+\.js)["'`]/g;
/** Une base de noms : la génération charge celles de ses peuples, tirés au hasard. Toutes sont donc copiées. */
const BASE_DE_NOMS = /\bdescription:`[^`]*`,(?:[^`]|`[^`]*`){0,2000}?\bplaces:\{/;
/** Ce que la génération et l'export chargent en cours de route, relevé sur quarante graines. */
const CHARGES_EN_ROUTE = /^(?:export-json|icons-burgs-atlas|icons-ports|release-notes|Changelog|markdown)-[\w-]{8}\.js$/;

/** Sans les écrans du générateur (éditeurs, aide, traductions, blasons) : 3 Mo au lieu de 21. */
function garderLUtile(page: string, tous: ReadonlyMap<string, string>): string[] {
  const garder = new Set<string>();
  const aVoir = [...(page.match(FICHIER) ?? []), ...[...tous].filter(([nom, texte]) => CHARGES_EN_ROUTE.test(nom) || BASE_DE_NOMS.test(texte)).map(([nom]) => nom)];
  while (aVoir.length > 0) {
    const nom = aVoir.pop()!;
    if (garder.has(nom)) continue;
    const texte = tous.get(nom);
    if (texte === undefined) throw new Error(`${nom} est cité mais n'a pas été lu.`);
    garder.add(nom);
    aVoir.push(...[...texte.matchAll(IMPORT_STATIQUE)].map((m) => m[1]!));
  }
  return [...garder];
}

async function lire(nom: string): Promise<string> {
  const reponse = await fetch(SITE + nom);
  if (!reponse.ok) throw new Error(`${nom} : ${reponse.status}`);
  return reponse.text();
}

/** La page sans ce qui parle au dehors, avec le pont posé avant tout autre script. */
function preparerLaPage(html: string): string {
  const sans = html
    .replace(/<script[^>]*googletagmanager[^>]*><\/script>/g, "")
    .replace(/<script>(?:(?!<\/script>)[\s\S])*?gtag\((?:(?!<\/script>)[\s\S])*?<\/script>/g, "")
    .replace(/<link[^>]*rel="(?:icon|apple-touch-icon|canonical|manifest)"[^>]*>/g, "");
  if (/googletagmanager|gtag\(/.test(sans)) throw new Error("La mesure d'audience est encore dans la page.");
  return sans.replace(/<head>/i, '<head>\n    <script src="pont.js"></script>');
}

async function copier() {
  const page = await lire("index.html");
  const fichiers = new Map<string, string>([["index.html", preparerLaPage(page)]]);
  let aLire = [...new Set(page.match(FICHIER) ?? [])];
  while (aLire.length > 0) {
    const lus = await Promise.all(aLire.map(async (nom) => [nom, await lire(nom)] as const));
    for (const [nom, texte] of lus) fichiers.set(nom, texte);
    const cites = lus.filter(([nom]) => nom.endsWith(".js")).flatMap(([, texte]) => texte.match(FICHIER) ?? []);
    aLire = [...new Set(cites)].filter((nom) => !fichiers.has(nom));
  }

  const { version } = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) }).parse({ version: trouverLaVersion([...fichiers.values()]) });
  const dossier = path.join(process.cwd(), "public", "azgaar", version);
  mkdirSync(dossier, { recursive: true });
  const utiles = ["index.html", ...garderLUtile(page, fichiers)];
  for (const nom of utiles) writeFileSync(path.join(dossier, nom), fichiers.get(nom)!.replaceAll(BASE, `/azgaar/${version}/`));
  for (const nom of ["pont.js", "LICENSE.txt"]) copyFileSync(path.join(process.cwd(), "scripts", "azgaar", nom), path.join(dossier, nom));
  console.log(`Azgaar ${version} : ${utiles.length} fichiers copiés dans ${dossier}`);
}

/** Le numéro le plus haut cité par le générateur : les autres sont ceux de ses anciennes versions. */
function trouverLaVersion(textes: string[]): string | undefined {
  const versions = textes.flatMap((texte) => [...texte.matchAll(/["'`](1\.\d{3}\.\d+)["'`]/g)].map((m) => m[1]!));
  return versions.sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
}

copier().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
