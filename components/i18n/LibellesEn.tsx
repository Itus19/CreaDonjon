"use client";

import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/en.json";

/** V6-18 — les libellés « en » voyagent en fichier JavaScript, gardé par le navigateur, jamais dans la page (ADR 0222). */
export default function LibellesEn({ timeZone, children }: { timeZone: string; children: React.ReactNode }) {
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone={timeZone}>
      {children}
    </NextIntlClientProvider>
  );
}
