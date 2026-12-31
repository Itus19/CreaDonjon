# ☑ V4-362 — Les sièges, leurs titulaires et le mobile après coup (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Premier temps de la conception [V4-267](267-concevoir-les-personnes-qui-pesent.md) : donner un nom, un caractère et un mobile aux faits de l'histoire, **sans changer aucune histoire** (`specs/histoire-du-monde.md` §33.3, §33.4, §33.7, ADR 0212).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. **Compter d'abord** les sièges d'Anteau, par genre, et l'écrire ici ; régler l'ordre de priorité si le budget de trois cents est dépassé.
2. `SIEGES` (huit) ; `titulaireDe(siège, année)` sur le modèle de `sim/chefs.ts` : graine du siège, rang, rien de gardé.
3. Ce que porte une personne : nom, genre, espèce, âge, maison, quatre pôles tirés autour des mœurs de sa ville (± 0,3), une ambition parmi cinq.
4. `mobileDe(fait, personne)` et ses quatre versions (la vraie, celle du pouvoir, celle de l'adversaire, celle des conteurs), calculées à la lecture.
4 bis. `vieDe(siège, rang)` : la vie **remontée à rebours** depuis les faits du journal (§33.2 bis) : naissance, parents, jeunesse marquée par les faits de sa ville, union, prise du siège, fin. Contrainte par le journal, recalculée, jamais gardée. Test : aucune étape ne contredit un fait du journal, sur toutes les figures d'Anteau.
5. `figuresOf` rend ces personnes pour les faits qui ont un siège ; il garde son tirage pour les autres.
6. Le réglage de monde `personnes`, crans `effacees` (défaut) et `mobiles`.

À ne pas faire : toucher à un taux ou à un tirage de la simulation ; une entrée dans `COUCHES` ; écrire quoi que ce soit dans l'instantané.

**Critères d'acceptation**
- [x] L'instantané et le journal d'Anteau sont identiques avant et après, à l'octet près.
- [x] Le nombre de sièges d'Anteau est compté et écrit.
- [x] La page d'une figure raconte une vie entière, et la même à chaque ouverture.
- [x] Un même fait rend quatre versions, et la vraie n'est jamais envoyée à qui joue.

**Dépend de.** V4-267. N'attend pas le banc.

**Ce qui a été fait** (31 décembre 2026, sans migration, pas essayé dans une vraie partie)
- **Sièges d'Anteau, comptés sur 600 ans** : 9 États vivants, donc 9 trônes, 9 héritiers et 9 commandements au plus ; 27 fois ; 64 bandes dont 17 de cent personnes ou plus (71 dont 31 avec les réglages vivants) ; 7 corps au plus ; 9 à 27 maisons. Les institutions de force 0,6 ou plus ne sont pas comptées : elles viennent en dernier, c'est elles que le budget de trois cents coupe.
- **Le noyau** : `worldgen/sieges.ts` (huit genres, quatre pôles autour des mœurs relevées tous les vingt ans, cinq ambitions), `history/titulaires.ts` (qui tenait quoi, l'année du fait), `worldgen/mobiles.ts` (quatre versions), `history/viesDesFigures.ts` (la vie remontée). Les mots : `src/i18n/mobilesFr.ts`.
- **Mesuré sur Anteau** : aux deux graines essayées, l'histoire entière au cran `effacees` est identique à l'octet près à celle d'avant ce ticket ; au cran `mobiles`, journal, instantané, lignées et résumé (hors figures et ce qui en découle) sont identiques. 78 figures sur 130 tiennent un siège (6 Ko gardés) ; aucune vie ne sort de ses dates.
- **La page d'une figure** (cran `mobiles`) : sa vie entière dans « Histoire », et un bloc « Son caractère, ses raisons » qui donne les quatre versions de chaque fait qu'elle a décidé. Tout est réservé au MJ.
- **Un monde plus ancien** : le siège se lit du fait lui-même, avec les mœurs d'aujourd'hui ; aucun nom ne change.
- **Choix maison** : une personne qui préfère la paix laisse l'armée à un commandement (dix ans par génération) ; deux faits au plus par figure ; deux souvenirs d'enfance au plus ; les parents et les frères et sœurs n'ont pas de page.
- **Reste** : seuls les sièges `throne`, `command`, `band` et `faith` ont des faits aujourd'hui ; les quatre autres attendent les décisions de V4-268. Les versions du pouvoir et des conteurs ne sont pas encore dites en jeu par les voix de V4-347. Une page déjà née garde son texte.
