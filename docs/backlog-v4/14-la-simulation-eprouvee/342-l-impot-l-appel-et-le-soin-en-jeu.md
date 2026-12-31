# ☑ V4-342 — L'impôt, l'appel aux armes et le soin en jeu (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que le personnage voit et peut faire de l'impôt, de la levée et du soin, avec les mêmes règles pour les PNJ (`specs/societes.md` §7.8).

**Lignes directrices** (Fable, 30 décembre).
1. Le bloc « Ville » : ce qu'on paie et à qui, qui porte les armes, ce que la ville rend. Jamais un chiffre de trésor.
2. L'impôt annuel du personnage qui habite, d'après l'assiette et son train de vie ; les journées dues, faites ou rachetées ; l'exemption par rang ; la fraude (délit existant).
3. L'appel : servir, payer un remplaçant, partir.
4. S'engager : à la solde, dans une compagnie (existant), par serment.
5. Les portes du soin, prix annoncé avant, d'après V4-97 pour la magie.
6. La ville occupée : loi du vainqueur, garde plus dure.

L'écran est délégué à Sonnet après esquisses. Aucun montant ne vient d'un modèle.

**Critères d'acceptation**
- [x] Dans les quatre États du §7.9, le personnage paie, est appelé ou s'engage comme la spec le décrit.
- [x] Un étranger n'a pas la porte du soin réservée aux fidèles.

**Dépend de.** V4-340 ; V4-97, V4-216.

**Ce qui a été fait** (31 décembre 2026).

Rien ne change au réglage `simple` de « L'impôt et l'armée ». Aucune migration.

- **La page de la ville** porte les finances de son État (`history_present.finances`, forme dans `worldgen/financesPresentes.ts`, lecture dans `financesEnVille.ts`) : assiette, forme, qui perçoit, qui se bat, postes payés et coupés, armée sans solde, garnison. Jamais un chiffre. Trois lignes du bloc « Ville » le disent, et le récit du tour le reçoit.
- **Les règles** (`rules/devoirs.ts`, essais des quatre États du §7.9 ; état dans le champ facultatif `devoirs` de la scène, donc défait par « Annuler ce tour ») : l'impôt après une saison de logis, puis chaque année ; l'argent, la part en nature ou les journées ; l'exemption ; la fraude et le pot-de-vin ; l'appel, le service, une personne payée à sa place, le refus et la désertion ; l'engagement à la solde, en compagnie ou par serment.
- **En jeu** (`services/devoirs.ts`) : le passage de minuit apporte ce qui est dû ; la phrase tapée y répond ; « Quels impôts paie-t-on ici ? » et « Qui porte les armes ici ? » ont une réponse du moteur.
- **Le soin** : le prix est dit avant, le soin vient à la demande suivante. Un étranger est refusé à la porte des fidèles (essai de service).
- **La loi** : le délit de désertion, la garde plus dure d'une ville occupée, la garde qui se relâche quand on ne la paie plus.
- **Quatre événements de la semaine**, qui n'arrivent que là où l'État l'a décidé : la levée, la mutinerie, la garde sans solde, le grenier vide.
- **L'écran** : la carte « Tes devoirs » du volet « Ta réputation ». C'était la troisième de cette forme : « Ta maison » et « Tes milieux » partagent maintenant `CarteAGestes.tsx`. Pas d'esquisse : la forme existait. Le bloc « Régime » a cinq champs pour écrire l'impôt et les armes à la main.

**Choix maison.** Quatre-vingt-dix jours de logis pour habiter ; dix jours de train de vie pour l'impôt ; dix journées de corvée ; trente jours pour payer ; sept pour répondre à l'appel, quarante de service ; une personne à sa place coûte quarante journées non qualifiées ; une saison de solde dure quatre-vingt-dix jours, une compagnie paie moitié plus ; un soin vaut un dé de vie. Tous sont à régler au jeu.

**Limites.** Ce que le MJ écrit dans le bloc « Régime » vaut en jeu, pas dans la simulation de l'histoire. L'impôt sur la récolte ou sur les métiers ne touche pas le personnage : son métier n'est pas une donnée. Pas encore joué dans une vraie partie.
