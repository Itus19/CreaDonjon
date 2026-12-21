import CreerUneFiche from "@/components/rules/editeur/CreerUneFiche";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";
import { RULE_TOOL_LABELS } from "@/components/shell/windowRefs";

export default async function NouvelleClassePage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  return (
    <>
      <RegisterPrimaryWindow
        windowRef={{ kind: "rule-tool", key: "nouvelle-classe" }}
        name={RULE_TOOL_LABELS["nouvelle-classe"]}
        badge=""
        homeHref={`/m/${worldSlug}/regles`}
      />
      <CreerUneFiche worldSlug={worldSlug} entryType="class" />
    </>
  );
}
