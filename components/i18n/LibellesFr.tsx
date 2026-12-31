"use client";

import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/fr.json";

/** V6-18 — les libellés « fr » voyagent en fichier JavaScript, gardé par le navigateur, jamais dans la page (ADR 0222). */
export default function LibellesFr({ timeZone, children }: { timeZone: string; children: React.ReactNode }) {
  return (
    <NextIntlClientProvider locale="fr" messages={messages} timeZone={timeZone}>
      {children}
    </NextIntlClientProvider>
  );
}
