"use client";

import dynamic from "next/dynamic";
import LibellesFr from "./LibellesFr";

// V6-18 — le français, langue par défaut, est toujours là ; l'anglais ne se charge que pour qui l'a choisi.
const LibellesEn = dynamic(() => import("./LibellesEn"));

export default function Libelles({ locale, timeZone, children }: { locale: string; timeZone: string; children: React.ReactNode }) {
  const Langue = locale === "en" ? LibellesEn : LibellesFr;
  return <Langue timeZone={timeZone}>{children}</Langue>;
}
