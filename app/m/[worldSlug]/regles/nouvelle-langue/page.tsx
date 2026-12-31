import CreerUneFiche from "@/components/rules/editeur/CreerUneFiche";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";
import { RULE_TOOL_LABELS } from "@/components/shell/windowRefs";

export default async function NouvelleLanguePage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  return (
    <>
      <RegisterPrimaryWindow
        windowRef={{ kind: "rule-tool", key: "nouvelle-langue" }}
        name={RULE_TOOL_LABELS["nouvelle-langue"]}
        badge=""
        homeHref={`/m/${worldSlug}/regles`}
      />
      <CreerUneFiche worldSlug={worldSlug} entryType="language" />
    </>
  );
}
