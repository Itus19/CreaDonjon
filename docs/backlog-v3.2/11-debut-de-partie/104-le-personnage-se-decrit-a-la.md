# ☑ V3.2-104 — Le personnage se décrit à la création, et l'IA le lit · `S` · sans modèle IA · Modèle conseillé : Sonnet (le contexte de l'IA relu par Opus) — **codé le 28 novembre**

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Retour de l'auteur (28 novembre) : la personne qui joue écrit elle-même la description de son personnage pendant la création, dans le bloc Texte de sa fiche. C'est là que l'IA trouve son apparence pour raconter.
- Aujourd'hui, l'assistant n'a pas d'étape de description, et la narration ne reçoit du personnage joué que son nom et ses pronoms (`turnContext.ts`, « Le personnage joué, que la narration tutoie »).
- **L'assistant** gagne une étape « Description », après Identité : un champ de texte qui devient le bloc Texte de la fiche, avec des pistes en gris (allure, visage, vêtements, signes distinctifs, ce qu'on remarque en premier). Un paragraphe peut s'y marquer « Dissimulé · DD » comme ailleurs (V3.2-81). L'étape est obligatoire en solo : une phrase suffit.
- **La narration** reçoit la description du personnage joué, coupée comme celle d'un PNJ (`firstParagraphByEntity`, même longueur maximale). Les paragraphes dissimulés y vont aussi, puisque l'IA sait ce que sait le MJ (ADR 0117), avec la consigne qu'aucun PNJ ne les remarque tant qu'il ne les a pas découverts (`npc_knowledge`, V3.2-80).
- Une fiche déjà créée sans description garde son bloc vide ; la fiche le signale (« Décris ton personnage ») sans bloquer la partie.

**Critères d'acceptation**
- [ ] Créer un personnage en solo demande une description ; elle apparaît dans le bloc Texte de la fiche.
- [ ] Test du contexte de tour : la description du personnage joué y figure, et un paragraphe dissimulé y porte la consigne de discrétion.
- [ ] Planche du catalogue de l'assistant mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.
