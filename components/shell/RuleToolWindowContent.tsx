"use client";

import CreerUneFiche from "@/components/rules/editeur/CreerUneFiche";
import CreerUnObjet from "@/components/rules/editeur/CreerUnObjet";
import FormulaSandbox from "@/components/rules/FormulaSandbox";
import TriggerSandbox from "@/components/rules/TriggerSandbox";
import { useDesktopWindowsState } from "@/components/shell/DesktopWindowsProvider";
import type { RuleToolKey } from "./windowRefs";

/**
 * Contenu d'une fenetre `rule-tool` (retour utilisateur, V2 : formulaires
 * de creation de regle maison "comme les autres fiches"). `onDone` ferme la
 * fenetre a la place de naviguer (voir `onDone` sur chaque formulaire) —
 * c'est ce qui permet de revenir a une fenetre parente (ex. "creer un
 * historique") deja ouverte, brouillon intact, une fois le don qui
 * manquait cree dans cette fenetre-ci.
 */
export default function RuleToolWindowContent({ worldSlug, toolKey }: { worldSlug: string; toolKey: RuleToolKey }) {
  const state = useDesktopWindowsState();
  const onDone = state ? () => state.closeWindow({ kind: "rule-tool", key: toolKey }) : undefined;

  if (toolKey === "nouvel-historique") return <CreerUneFiche worldSlug={worldSlug} entryType="background" onDone={onDone} />;
  if (toolKey === "nouveau-don") return <CreerUneFiche worldSlug={worldSlug} entryType="feature" onDone={onDone} />;
  if (toolKey === "nouvelle-arme") return <CreerUneFiche worldSlug={worldSlug} entryType="weapon" onDone={onDone} />
  if (toolKey === "nouvelle-creature") return <CreerUneFiche worldSlug={worldSlug} entryType="monster" onDone={onDone} />;
  if (toolKey === "nouvelle-classe") return <CreerUneFiche worldSlug={worldSlug} entryType="class" onDone={onDone} />;
  if (toolKey === "nouvel-objet") return <CreerUnObjet worldSlug={worldSlug} onDone={onDone} />;;
  if (toolKey === "nouvelle-sous-classe") return <CreerUneFiche worldSlug={worldSlug} entryType="subclass" onDone={onDone} />;
  if (toolKey === "nouvelle-espece") return <CreerUneFiche worldSlug={worldSlug} entryType="species" onDone={onDone} />;
  if (toolKey === "nouvelle-langue") return <CreerUneFiche worldSlug={worldSlug} entryType="language" onDone={onDone} />;
  if (toolKey === "nouvel-etat") return <CreerUneFiche worldSlug={worldSlug} entryType="condition" onDone={onDone} />;
  if (toolKey === "nouveau-sort") return <CreerUneFiche worldSlug={worldSlug} entryType="spell" onDone={onDone} />;
  if (toolKey === "bac-a-sable-declencheurs") return <TriggerSandbox />;
  return <FormulaSandbox />;
}
