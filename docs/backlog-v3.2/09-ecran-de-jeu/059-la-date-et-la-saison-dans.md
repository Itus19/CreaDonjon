# ☑ V3.2-59 — La date et la saison, dans le bandeau et pour l'IA · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le bandeau affiche jour de la semaine, jour, mois, année et saison avant l'heure, quand le calendrier du monde a une date du jour à la précision du jour (`calendar.currentDate`) ; sinon rien (comportement actuel de `sceneDateLabel`).
- `formatDate` gagne un vocabulaire de saison (d'après le mois et l'hémisphère du calendrier, ou la saison de la météo).
- La même date entre dans le contexte du tour de l'IA, à côté de la météo (`describeWeatherForAi`).

**Critères d'acceptation**
- [x] Tests du noyau : « jeudi 14 brumaire 1247, automne » (`season.test.ts`).
- [x] Le contexte du tour porte la date ; sans date du jour, il n'en invente pas (`turnContext.test.ts`).

**Fait.** La date du bandeau existait déjà (`sceneDateLabel`) ; `dateWithSeason` (`src/core/weather/season.ts`, testé) y ajoute la saison que la météo de la scène connaît déjà. Le contexte du tour remplace « jour N » par la date du calendrier quand il en a une (`dateLabel`, lue sur le calendrier déjà chargé pour la météo) ; la saison y est déjà, dans la ligne météo. Aucune lecture de plus. `formatDate` n'a pas eu besoin d'un vocabulaire de saison.
