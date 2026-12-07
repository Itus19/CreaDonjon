# ☑ V3.2-215 — La saison une seule fois dans le bandeau · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Le bandeau du solo dit « Samedi 19 Novembre 355, automne · 08:00 · Nuageux · 8 °C · automne » : la saison deux fois (signalé par l'auteur, 7 décembre). Elle ne reste qu'en fin de ligne, avec la météo.

**À faire.** La page solo n'ajoute plus la saison à la date (`dateWithSeason`, V3.2-59, retiré) ; la météo la dit déjà, et seule la météo la connaît.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] « automne » n'apparaît qu'une fois, à la fin du bandeau.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre : `app/m/[worldSlug]/joueur/solo/page.tsx`, `src/core/weather/season.ts` (fonction et tests retirés).
