import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * V5-72 — le critère « un test échoue si une requête part vers la mauvaise
 * base ». Les clients sont les vrais ; seul `fetch` est remplacé, et note où
 * chaque requête allait.
 */
const TABLE = "https://table.exemple";
const MACHINE = "http://127.0.0.1:5555";
const PORT = "4321";
const HOTES = { table: `127.0.0.1:${PORT}`, machine: `solo.localhost:${PORT}` } as const;

let hote: string = HOTES.table;
let cookies: { name: string; value: string }[] = [];
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: hote }),
  cookies: async () => ({ getAll: () => cookies, set: () => undefined }),
}));
vi.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f }));

const vues: { adresse: string; autorisation: string | null }[] = [];
const origines = () => [...new Set(vues.map((v) => new URL(v.adresse).origin))];

beforeEach(() => {
  vues.length = 0;
  cookies = [];
  hote = HOTES.table;
  vi.stubEnv("MODE_POSTE", "1");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("PORT", PORT);
  vi.stubEnv("POSTE_PORTAIL_URL", "https://portail.exemple");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", TABLE);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "cle-table");
  vi.stubEnv("POSTE_BASE_URL", MACHINE);
  vi.stubEnv("POSTE_BASE_CLE_PUBLIQUE", "cle-machine");
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const requete = new Request(input, init);
    vues.push({ adresse: requete.url, autorisation: requete.headers.get("authorization") });
    return requete.url.includes("/auth/v1/") ? Response.json({ code: "bad_jwt", message: "non" }, { status: 401 }) : Response.json([]);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const { createClient } = await import("./server");
const { createAnonClient } = await import("./anon");
const { createClientDuPorteur } = await import("./porteur");
const { cleParCote, construireSansCookie, coteDeLaRequete, coteDuClient, HoteInconnu, oublierLesPartiesLues } = await import("./cote");
const { retenir } = await import("@/src/server/services/memoireDesRegles");
const { proxy } = await import("@/proxy");
const { getAppIdentity } = await import("@/src/server/services/appIdentity");

/** Une session encore valable une heure, comme Supabase la range dans son cookie. */
function cookieDeSession(nom: string, jeton: string) {
  const session = { access_token: jeton, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: "u" } };
  return { name: nom, value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}` };
}

describe.each([["table", TABLE], ["machine", MACHINE]] as const)("sous l'hôte de la %s", (cote, base) => {
  beforeEach(() => {
    hote = HOTES[cote];
  });

  it("chaque point d'entrée parle à sa base, et à elle seule", async () => {
    const client = await createClient();
    await client.from("worlds").select("id");
    await client.rpc("une_fonction");
    await client.storage.from("assets").download("x");
    await client.auth.signInWithPassword({ email: "a@exemple.fr", password: "x" });
    await createAnonClient(await coteDeLaRequete()).from("app_identity").select("*");
    await getAppIdentity();
    expect(vues.length).toBeGreaterThanOrEqual(6);
    expect(origines()).toEqual([base]);
    expect(coteDuClient(client)).toBe(cote);
  });

  it("le proxy aussi, et il renvoie vers la même origine", async () => {
    const requete = new NextRequest(`http://127.0.0.1:${PORT}/m/monde?x=1`, { headers: { host: HOTES[cote] } });
    requete.cookies.set(cookieDeSession(cote === "table" ? "sb-table-auth-token" : "sb-poste-auth-token", "jeton"));
    const reponse = await proxy(requete);
    expect(origines()).toEqual([base]);
    expect(reponse.headers.get("location")).toBe(`http://${HOTES[cote]}/login?x=1`);
  });
});

describe("rien ne passe d'un côté à l'autre", () => {
  it("la session de la table, présentée à la machine, n'est lue par personne", async () => {
    cookies = [cookieDeSession("sb-table-auth-token", "jeton-de-la-table")];
    hote = HOTES.machine;
    await (await createClient()).from("worlds").select("id");
    expect(vues.at(-1)!.autorisation).toBe("Bearer cle-machine");
    hote = HOTES.table;
    await (await createClient()).from("worlds").select("id");
    expect(vues.at(-1)!.autorisation).toBe("Bearer jeton-de-la-table");
  });

  it("un client gardé après la requête reste de son côté", async () => {
    hote = HOTES.machine;
    const client = await createClient();
    hote = HOTES.table;
    await client.from("worlds").select("id");
    expect(origines()).toEqual([MACHINE]);
  });

  it("un client à qui l'on donne une autre adresse refuse, sans rien envoyer", async () => {
    const client = construireSansCookie("machine");
    (client as unknown as { rest: { url: string } }).rest.url = `${TABLE}/rest/v1`;
    const { error } = await client.from("worlds").insert({ name: "x", slug: "x", owner_id: "x" });
    expect(error?.message).toContain("autre base");
    expect(vues).toEqual([]);
  });

  it("le jeton d'un poste, reçu par le portail, va à la table", async () => {
    await createClientDuPorteur("jeton").from("worlds").select("id");
    expect(origines()).toEqual([TABLE]);
  });

  it("une clé de mémoire porte son côté, et un client inconnu n'en a pas", () => {
    expect(cleParCote(construireSansCookie("machine"), "srd")).toBe("machine:srd");
    expect(cleParCote(construireSansCookie("table"), "srd")).toBe("table:srd");
    expect(() => coteDuClient({})).toThrow("inconnu");
  });

  it("le même ruleset officiel se lit une fois de chaque côté (les deux bases lui donnent le même identifiant)", async () => {
    const memoire = new Map();
    const lire = (cote: "table" | "machine") => retenir(memoire, construireSansCookie(cote), "srd", async () => cote);
    expect([await lire("table"), await lire("machine"), await lire("table")]).toEqual(["table", "machine", "table"]);
    expect(memoire.size).toBe(2);
  });

  it("sans base sur la machine, rien ne se construit de son côté", () => {
    vi.stubEnv("POSTE_BASE_URL", "");
    expect(() => construireSansCookie("machine")).toThrow("pas ouverte");
  });
});

describe("le proxy d'un poste", () => {
  const demander = (host: string, init: { method?: string; origin?: string } = {}) =>
    proxy(new NextRequest(`http://127.0.0.1:${PORT}/login`, { method: init.method ?? "GET", headers: { host, ...(init.origin ? { origin: init.origin } : {}) } }));

  it("refuse un hôte inconnu avant toute lecture", async () => {
    expect((await demander(`pirate.exemple:${PORT}`)).status).toBe(421);
    hote = `pirate.exemple:${PORT}`;
    await expect(createClient()).rejects.toBeInstanceOf(HoteInconnu);
    expect(vues).toEqual([]);
  });

  it("refuse une écriture venue de l'autre côté, pas une lecture", async () => {
    expect((await demander(HOTES.machine, { method: "POST", origin: `http://${HOTES.table}` })).status).toBe(403);
    expect((await demander(HOTES.machine, { method: "POST", origin: `http://${HOTES.machine}` })).status).toBe(200);
    expect((await demander(HOTES.machine, { origin: `http://${HOTES.table}` })).status).toBe(200);
  });

  it("sur le portail, rien ne change : ni l'hôte ni l'origine ne comptent", async () => {
    vi.stubEnv("MODE_POSTE", "");
    expect((await demander("portail.exemple", { method: "POST", origin: "https://ailleurs.exemple" })).status).toBe(200);
  });
});

describe("la structure", () => {
  /** Ce qui parle à une base sans passer par `cote.ts`, et pourquoi c'est sûr. */
  const EXCEPTIONS = [
    "lib/supabase/cote.ts",
    "lib/supabase/client.ts", // le navigateur : le temps réel de la table
    "lib/supabase/service.ts", // la clé service, refusée sur un poste
    "lib/supabase/serviceAccountAuth.ts",
    "lib/supabase/serviceAccountProvisioning.ts",
    "src/server/testUtils/reusableTestAccounts.ts",
  ];
  const fichiers = ["src", "lib", "app", "components"].flatMap((d) =>
    readdirSync(d, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => join(d, f).replaceAll("\\", "/")),
  );

  it("un seul module lit l'adresse des bases et construit les clients", () => {
    const fautifs = [...fichiers, "proxy.ts"].filter((f) => {
      const code = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      return /env\.(NEXT_PUBLIC_SUPABASE_URL|POSTE_BASE_CLE_PUBLIQUE)|create(Server|Browser)Client\b|import \{[^}]*(?<!type )\bcreateClient\b[^}]*\} from "@supabase\/supabase-js"/.test(code);
    });
    expect(fautifs.filter((f) => !EXCEPTIONS.includes(f))).toEqual([]);
  });

  /**
   * Ce qui vit plus longtemps qu'une requête dans `src/server` (specs/deux-bases-une-app.md §4).
   * Une entrée nouvelle : sa clé passe-t-elle par `cleParCote` ? Sinon, dire ici pourquoi elle ne mêle pas les deux bases.
   */
  const MEMOIRES: Readonly<Record<string, string>> = {
    "memoireDesRegles.ts": "retenir", "definitionsDEtats.ts": "retenir", "naissanceDesCreatures.ts": "retenir", "sortsDuRuleset.ts": "retenir",
    "languesDuRuleset.ts": "retenir", "profilDuRuleset.ts": "retenir", "jeuSansClasses.ts": "retenir", "competencesDuRuleset.ts": "retenir",
    "viesDesPnj.ts": "retenir", "vieillir.ts": "retenir",
    "contree.ts": "cleParCote", "marche.ts": "cleParCote", "sortsDIntervention.ts": "cleParCote", "reglesDesSubstances.ts": "cleParCote",
    "rules.ts": "rangée par client",
    "appIdentity.ts": "le côté est un argument",
    "versionPubliee.ts": "GitHub, aucune base",
    "fileLocale.ts": "la file de l'IA de la machine, une seule",
    "clesDuPoste.ts": "un fichier de la machine",
    "engineSigning.ts": "une clé tirée au lancement ; un jeton ne quitte pas sa page",
    "epoqueDesRegles.ts": "un compteur : au pire, une relecture de trop",
    "eclatsDesConvoques.ts": "une fonction enregistrée", "suitesAutomatiques.ts": "une fonction enregistrée",
  };
  it("une partie remplacée fait relire ce qui se souvenait d'elle (V5-5)", () => {
    const client = construireSansCookie("machine");
    const avant = cleParCote(client, "bloc:3");
    expect(cleParCote(client, "bloc:3")).toBe(avant);
    oublierLesPartiesLues();
    expect(cleParCote(client, "bloc:3")).not.toBe(avant);
  });

  it("aucune mémoire de module inconnue dans src/server", () => {
    const VIDE_OU_VIVANTE = /^(?:export )?(?:const|let) (?!\w+ = \().*(?:new (?:Map|Set|WeakMap)(?:<.*>)?\(\)|globalThis|unstable_cache)|^(?:export )?let /m;
    const gardent = fichiers.filter((f) => f.startsWith("src/server/") && !f.includes("testUtils") && VIDE_OU_VIVANTE.test(readFileSync(f, "utf8")));
    const noms = gardent.map((f) => f.split("/").at(-1)!);
    expect(noms.filter((n) => !(n in MEMOIRES))).toEqual([]);
    const sansCote = gardent.filter((f) => ["retenir", "cleParCote"].includes(MEMOIRES[f.split("/").at(-1)!]!)).filter((f) => !new RegExp(`\\b${MEMOIRES[f.split("/").at(-1)!]}\\(`).test(readFileSync(f, "utf8")));
    expect(sansCote).toEqual([]);
  });
});
