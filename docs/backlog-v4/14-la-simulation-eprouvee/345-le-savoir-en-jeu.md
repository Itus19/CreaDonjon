# ☑ V4-345 — Le savoir en jeu : apprendre, lire, fabriquer ici, porter un savoir (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que le personnage voit et peut faire du savoir d'une ville, avec les mêmes règles pour les PNJ (`specs/societes.md` §8.6, §8.8).

**Lignes directrices** (Fable, 30 décembre).
1. Le bloc « Ville » : un savoir secret se dit sans se livrer ; qui lit, en quelle langue.
2. `enseignantsDe(ville, savoir)` : qui enseigne, d'après `keeper` ; temps et coût par table ; ce que le personnage y gagne se lit sur les règles (maîtrise d'outil, langue, recette, fait).
3. Ce qui se fabrique et s'achète ici dépend des savoirs d'ici (V4-89).
4. Le livre : un objet qui porte un savoir, une recette ou un fait, dans une langue ; le scribe payé.
5. Porter un savoir : le sortir d'une ruine, le vendre ailleurs ; s'il renaît, le personnage est la cause au journal, et qui le gardait s'en souvient.
6. Un livre interdit suit la règle de l'envers (V4-339).

L'écran est délégué à Sonnet après esquisses. Aucun prix ne vient d'un modèle.

**Critères d'acceptation**
- [x] Les trois histoires du §8.9 se jouent, celle de la ruine avec un personnage.
- [x] Un PNJ exilé porte un savoir par la même fonction que le personnage.

**Dépend de.** V4-344 ; V4-89, V4-43.

**Ce qui a été fait** (31 décembre, sans migration). Vérifié par des tests, pas encore dans une vraie partie.
- **Apprendre** (`core/rules/etudes.ts`, `services/etudes.ts`) : `enseignantsDe` lit qui tient le savoir. Une guilde n'enseigne qu'à qui elle a reçu, un temple qu'aux siens (clerc, paladin, ou qui connaît la religion), un peuple qu'à qui est de la commune ou y a un toit, l'État à personne ; un métier et les voisins à chacun ; une école, tout ce qui n'est pas gardé. Cinquante journées passées dans la ville, payées à minuit ; un emploi ou un service les suspend. On y gagne le savoir et, quand le SRD a l'outil, sa maîtrise. Une langue s'apprend de même.
- **Lire** : un lieu d'aventure peut garder un livre ancien, caché dans ses restes. L'objet dit d'où il vient et dans quelle langue, jamais ce qu'il porte : cela se relit de l'histoire au moment de lire (`history/livresAnciens.ts`, règle 5). Il porte le savoir de la ville morte (`ruinLore`, écrit au résumé en réglage vivant seulement), une recette ou un fait des environs. Sans la langue : un scribe payé, un sort, ou l'apprendre. Un livre se vend partout où l'on lit.
- **Porter** : enseigner ce qu'on sait, ou remettre le traité. La ville doit réunir ce que le savoir exige, et la réponse dit ce qui manque. S'il naît, la scène le garde (`etudes.portes`) et le rejoue à chaque retour ; la page de la ville ne change pas, « Annuler ce tour » le défait. Le haut fait est au journal. Un savoir gardé paie le double, et six fois sur dix ceux qui le gardaient l'apprennent : une trahison dans leur ville, et la garde s'il y a une loi.
- **Une seule fonction** pour l'exil d'un PNJ dans l'histoire et pour le personnage : `issueDuPassage` (`worldgen/savoirs.ts`).
- **L'envers** : un savoir gardé est un interdit du genre `knowledge` là où on le garde ; le livrer sur place est un délit de contrebande.
- **Fabriquer** : là où le beau métal est su, les matières des ouvrages de forge se trouvent ; où il ne l'est pas, une ville n'est pas mieux pourvue qu'un bourg.
- **L'écran** : une carte « Ton savoir » dans « Ta réputation », forme `CarteAGestes` déjà au catalogue (ADR 0179, donc sans esquisse) ; le bloc « Ville » dit qui tient chaque savoir et qui lit.

*Choix maison* (Gab peut les ajuster) : cinquante jours par savoir ou par langue ; une journée modeste par leçon, deux à l'école ; cinq journées de scribe pour une traduction, vingt pour le prix d'un livre ; cinquante journées de métier pour un savoir apporté.

*Reste* : un traité vendu sans l'avoir lu ne fait rien renaître ; l'histoire simulée, elle, ne lit pas les savoirs gardés comme un interdit (seule la page le fait) ; personne ne vend de navire, `shipwrights` ne change donc rien à l'étal ; décider un maître à quitter sa ville attend l'embauche au long cours. Un savoir porté vit dans la partie : la page de la ville au wiki ne le dit pas.
