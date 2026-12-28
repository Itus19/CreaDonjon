import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/**
 * V4-5 — les confinements d'`eslint.config.mjs` tiennent VRAIMENT. Ils se sont
 * annulés l'un l'autre pendant des mois sans qu'aucune vérification ne
 * bronche : une règle remplacée ne dit rien. On soumet donc un import interdit
 * par fichier et on exige le refus.
 */
const eslint = new ESLint();

async function refuse(fichier: string, module: string): Promise<boolean> {
  const [resultat] = await eslint.lintText(`import "${module}";\n`, { filePath: fichier });
  return resultat!.messages.some((m) => m.ruleId === "no-restricted-imports");
}

describe("les imports interdits", () => {
  it.each([
    ["src/server/services/quelconque.ts", "@/lib/supabase/service"],
    ["src/server/services/quelconque.ts", "@/lib/supabase/serviceAccountProvisioning"],
    ["src/server/services/quelconque.ts", "@/lib/supabase/serviceAccountAuth"],
    ["components/shell/Quelconque.tsx", "@/lib/supabase/service"],
    ["src/server/services/publicShare.ts", "@/lib/supabase/serviceAccountAuth"],
    ["src/server/services/accountAuth.ts", "@/lib/supabase/service"],
    ["src/core/rules/quelconque.ts", "@supabase/supabase-js"],
    ["src/core/rules/quelconque.ts", "react"],
    ["src/core/rules/quelconque.ts", "next/link"],
    ["src/core/rules/quelconque.ts", "@/lib/supabase/service"],
    ["app/page.tsx", "electron"],
    ["poste/src/noyau/quelconque.ts", "electron"],
    ["poste/src/electron/main.ts", "@/lib/supabase/service"],
  ])("%s ne peut pas importer %s", async (fichier, module) => expect(await refuse(fichier, module)).toBe(true));

  it.each([
    ["src/server/services/publicShare.ts", "@/lib/supabase/service"],
    ["src/server/services/accountProvisioning.ts", "@/lib/supabase/serviceAccountProvisioning"],
    ["src/server/services/accountAuth.ts", "@/lib/supabase/serviceAccountAuth"],
    ["poste/src/electron/main.ts", "electron"],
    ["components/shell/Quelconque.tsx", "react"],
  ])("%s peut importer %s", async (fichier, module) => expect(await refuse(fichier, module)).toBe(false));
}, 30_000);
