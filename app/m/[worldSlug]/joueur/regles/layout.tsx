import LivreDuJoueur from "../LivreDuJoueur";

/** Onglet Règles : le même livre que le Wiki, section « Règles » ouverte (V4-391). */
export default async function JoueurReglesLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ worldSlug: string }>;
}) {
  const { worldSlug } = await params;
  return (
    <LivreDuJoueur worldSlug={worldSlug} recents="joueur-regles">
      {children}
    </LivreDuJoueur>
  );
}
