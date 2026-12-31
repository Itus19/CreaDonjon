import LivreDuJoueur from "../LivreDuJoueur";

/** Onglet Wiki : le livre des joueuses. */
export default async function JoueurWikiLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ worldSlug: string }>;
}) {
  const { worldSlug } = await params;
  return (
    <LivreDuJoueur worldSlug={worldSlug} recents="joueur-wiki">
      {children}
    </LivreDuJoueur>
  );
}
