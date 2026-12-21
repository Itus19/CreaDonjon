import CreerUneFiche from "@/components/rules/editeur/CreerUneFiche";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";
import { RULE_TOOL_LABELS } from "@/components/shell/windowRefs";

export default async function NouvelleEspecePage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  return (
    <>
      <RegisterPrimaryWindow
        windowRef={{ kind: "rule-tool", key: "nouvelle-espece" }}
        name={RULE_TOOL_LABELS["nouvelle-espece"]}
        badge=""
        homeHref={`/m/${worldSlug}/regles`}
      />
      <CreerUneFiche worldSlug={worldSlug} entryType="species" />
    </>
  );
}
