import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { aiguiller, cleDuRole, reglagesDePostgres, seRepareEncore, sqlDuSocle, sqlDesMotsDePasse } from "./baseLocale";

const SECRET = "ab".repeat(32);

describe("la base de la machine", () => {
  it("une base qui se répare fait patienter ; un refus ou une panne, non", () => {
    for (const phrase of ["the database system is not yet accepting connections\nDETAIL:  Consistent recovery state has not been yet reached.", "the database system is starting up"]) expect(seRepareEncore(`FATAL:  ${phrase}`)).toBe(true);
    for (const phrase of ['password authentication failed for user "postgres"', "the database system is shutting down", "Connection refused"]) expect(seRepareEncore(phrase)).toBe(false);
  });

  it("mène l'accès aux données à son service, et rien d'autre", () => {
    expect(aiguiller("/rest/v1/worlds?select=id", "127.0.0.1:4000", undefined)).toEqual({ vers: "donnees", chemin: "/worlds?select=id" });
    expect(aiguiller("/rest/v1", "localhost:4000", undefined)).toEqual({ vers: "donnees", chemin: "/" });
    expect(aiguiller("/rest/v1?limit=1", "127.0.0.1", undefined)).toEqual({ vers: "donnees", chemin: "/?limit=1" });
    expect(aiguiller("/auth/v1/token?grant_type=refresh_token", "127.0.0.1", undefined)).toEqual({ vers: "comptes", chemin: "/token?grant_type=refresh_token" });
    expect(aiguiller("/rest/v12/x", "127.0.0.1", undefined)).toEqual({ vers: "refus", code: 501 });
    expect(aiguiller("/realtime/v1/websocket", "127.0.0.1", undefined)).toEqual({ vers: "refus", code: 501 });
  });

  it("refuse une page web étrangère, par son nom ou par son origine", () => {
    const refus = { vers: "refus", code: 403 };
    expect(aiguiller("/rest/v1/worlds", "pirate.example:4000", undefined)).toEqual(refus);
    expect(aiguiller("/rest/v1/worlds", "127.0.0.1.pirate.example", undefined)).toEqual(refus);
    expect(aiguiller("/rest/v1/worlds", undefined, undefined)).toEqual(refus);
    expect(aiguiller("/rest/v1/worlds", "127.0.0.1:4000", "https://pirate.example")).toEqual(refus);
    expect(aiguiller("/rest/v1/worlds", "127.0.0.1:4000", "null")).toEqual(refus);
    expect(aiguiller("/rest/v1/worlds", "127.0.0.1:4000", "http://127.0.0.1:3000").vers).toBe("donnees");
    expect(aiguiller("/storage/v1/object/sign/x", "127.0.0.1:4000", "http://solo.localhost:3000").vers).toBe("fichiers");
    expect(aiguiller("/rest/v1/worlds", "127.0.0.1:4000", "http://solo.127.0.0.1:3000")).toEqual(refus);
    expect(aiguiller("/rest/v1/worlds", "solo.localhost:4000", undefined)).toEqual(refus);
  });

  it("signe des clés que le service de données sait vérifier", () => {
    const [tete, corps, signature] = cleDuRole("anon", SECRET).split(".");
    expect(createHmac("sha256", SECRET).update(`${tete}.${corps}`).digest("base64url")).toBe(signature);
    expect(JSON.parse(Buffer.from(corps!, "base64url").toString("utf8"))).toMatchObject({ role: "anon" });
  });

  it("n'écoute que la machine", () => {
    expect(reglagesDePostgres(5555)).toContain("listen_addresses = '127.0.0.1'\nport = 5555\n");
  });

  it("refuse un secret qui pourrait porter du SQL", () => {
    expect(() => sqlDuSocle("x'; drop table y; --")).toThrow();
    expect(() => sqlDesMotsDePasse("")).toThrow();
    expect(sqlDuSocle(SECRET)).toContain(SECRET);
  });
});
