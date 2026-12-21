import CreerUnObjet from "@/components/rules/editeur/CreerUnObjet";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";
import { RULE_TOOL_LABELS } from "@/components/shell/windowRefs";

export default async function NouvelObjetPage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  return (
    <>
      <RegisterPrimaryWindow
        windowRef={{ kind: "rule-tool", key: "nouvel-objet" }}
        name={RULE_TOOL_LABELS["nouvel-objet"]}
        badge=""
        homeHref={`/m/${worldSlug}/regles`}
      />
      <CreerUnObjet worldSlug={worldSlug} />
    </>
  );
}
