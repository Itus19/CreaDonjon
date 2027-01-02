import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { tirerUnBillet } from "@/lib/poste/billet";

/** V5-72 — la porte entre les deux côtés : ce qui passe, et ce qui ne passe pas. */
const PORT = "41730";
const MACHINE = `solo.localhost:${PORT}`;
const TABLE = `127.0.0.1:${PORT}`;
const PERSONNE = { id: "11111111-1111-4111-8111-111111111111", email: "a@exemple.fr", nom: "Ada" };

let hote = TABLE;
const poses: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: hote }),
  cookies: async () => ({ getAll: () => [], set: (nom: string) => void poses.push(nom) }),
}));

const { GET: entrer } = await import("@/app/auth/poste/route");
const { GET: porte } = await import("@/app/auth/machine/route");

const enBase64 = (objet: object) => Buffer.from(JSON.stringify(objet)).toString("base64url");
const jeton = `${enBase64({ alg: "HS256", typ: "JWT" })}.${enBase64({ exp: 4_891_363_200, sub: PERSONNE.id })}.c2NlYXU`;
const appels: { url: string; cle: string | null }[] = [];
beforeEach(() => {
  poses.length = 0;
  appels.length = 0;
  for (const [nom, valeur] of Object.entries({ MODE_POSTE: "1", VERCEL: "", PORT, NEXT_PUBLIC_SUPABASE_URL: "https://table.exemple", NEXT_PUBLIC_SUPABASE_ANON_KEY: "a", POSTE_BASE_URL: "http://127.0.0.1:5555", POSTE_BASE_CLE_PUBLIQUE: "b", POSTE_CLE_COMPTES: "cle-des-comptes" })) vi.stubEnv(nom, valeur);
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    appels.push({ url: String(url), cle: new Headers(init?.headers).get("x-cle-des-comptes") });
    return Response.json(String(url).endsWith("/poste/session") ? { access_token: jeton, refresh_token: "r" } : { id: PERSONNE.id, aud: "authenticated" });
  });
});
const demander = (billet: string, vers = "/") => entrer(new NextRequest(`http://127.0.0.1:${PORT}/auth/poste?billet=${billet}&vers=${encodeURIComponent(vers)}`));

describe("la porte (V5-72)", () => {
  it("le billet ouvre la session de la machine, pose son cookie, et ne sert qu'une fois", async () => {
    hote = MACHINE;
    const billet = tirerUnBillet(PERSONNE);
    const reponse = await demander(billet, "/nouvelle-partie");
    expect(reponse.headers.get("location")).toBe(`http://${MACHINE}/nouvelle-partie`);
    expect(appels[0]).toEqual({ url: "http://127.0.0.1:5555/auth/v1/poste/session", cle: "cle-des-comptes" });
    expect(appels.every((a) => a.url.startsWith("http://127.0.0.1:5555/"))).toBe(true);
    expect(poses.some((nom) => nom.startsWith("sb-poste-auth-token"))).toBe(true);
    appels.length = 0;
    expect((await demander(billet)).headers.get("location")).toBe(`http://${MACHINE}/login`);
    expect(appels).toEqual([]);
  });

  it("présenté à l'adresse de la table, il n'ouvre rien et reste bon pour la machine", async () => {
    const billet = tirerUnBillet(PERSONNE);
    hote = TABLE;
    expect((await demander(billet)).status).toBe(404);
    hote = MACHINE;
    expect((await demander(billet)).headers.get("location")).toBe(`http://${MACHINE}/`);
  });

  it("sans session en ligne, la porte mène à la connexion ; sans base sur la machine, elle n'existe pas", async () => {
    hote = TABLE;
    expect((await porte(new NextRequest(`http://${TABLE}/auth/machine`))).headers.get("location")).toBe(`http://${TABLE}/login`);
    vi.stubEnv("POSTE_BASE_URL", "");
    expect((await porte(new NextRequest(`http://${TABLE}/auth/machine`))).status).toBe(404);
  });
});
