# ☑ V3.2-58 — Les notes dans le volet · `S` · sans modèle IA · Modèle conseillé : Sonnet — **codé le 27 novembre ; reste à vérifier à l'écran**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- L'entrée Notes ouvre dans le volet une prise de notes simple de la partie, au lieu de la page Notes.

**Critères d'acceptation**
- [ ] Écrire une note pendant la partie sans quitter l'écran de jeu.

**Fait** (retour de l'auteur, 27 novembre : l'entrée Notes menait à la page Notes, avec l'ancien rail). L'entrée Notes ouvre le volet sur le cahier complet (`VoletNotes.tsx`, éditeur chargé à l'ouverture), lu par `/api/worlds/[worldSlug]/joueur/notes` (Zod, session exigée, `loadNotebookWorkspace` de CE compte).
