# ☐ V4-173 — Le rôdeur complet, niveaux 1 à 20, Chasseur compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Classe suivante rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129), le barbare (V4-130), l'ensorceleur (V4-134), l'occultiste (V4-136), le paladin (V4-146), le barde (V4-145) et le druide (V4-167). Le relevé du 12 décembre donne 7 aptitudes jouables sur 22 (`docs/couverture-srd.md`, « Rôdeur ») ; aucune aptitude du Chasseur n'est jouée par le moteur (Proie du chasseur et Tactiques défensives ne sont que des choix sans effet). Une fois le ticket fait, un rôdeur Chasseur se joue du niveau 1 au niveau 20, en solo comme à la table.

**Absorbe V4-141** (le test actif qui vise une créature) : l'Avantage de la Marque du chasseur pour chercher ou pister sa proie est le cœur du rôdeur ; ses critères deviennent ceux de ce ticket.

**Le cœur : la Marque du chasseur devient l'outil de la classe.** Elle est jouable depuis V4-107 ; le rôdeur la porte plus loin :
- **Ennemi juré** (1) : Marque du chasseur toujours préparée, et des lancers sans emplacement (2 au niveau 1, 3 au 5, 4 au 9, 5 au 13, 6 au 17), rendus au repos long.
- **Chasseur implacable** (13) : subir des dégâts ne rompt pas la Concentration sur la Marque.
- **Chasseur précis** (17) : l'Avantage aux jets d'attaque contre la proie marquée.
- **Tueur implacable** (20) : le dé de dégâts de la Marque passe de d6 à d10.
- **Chercher, pister** (ex-V4-141) : un test actif de Perception ou de Survie peut viser une créature ; les modificateurs en situation de la fiche (`target_bears_effect`) y jouent comme sur une attaque ; un test de Perception réussi contre une créature Cachée la révèle.

**Les autres règles qui manquent**, d'après le relevé :
- **Incantation** (1) : demi-lanceur à la Sagesse, comme le paladin au Charisme ; la compter jouée.
- **Explorateur hors pair** (2) : Expertise dans une compétence maîtrisée, deux langues ; **Expertise** (9) : deux compétences de plus.
- **Style de combat** (2) : un don de Style de combat, ou Guerrier druidique (deux sorts mineurs de druide, Sagesse).
- **Vagabond** (6) : +3 m de Vitesse hors armure lourde ; vitesses d'escalade et de nage égales à la Vitesse.
- **Infatigable** (10) : action Magie, 1d8 + mod. de Sagesse PV temporaires, mod. de Sagesse fois par repos long ; un niveau d'Épuisement en moins à chaque repos court.
- **Voile de la nature** (14) : action Bonus, Invisible jusqu'à la fin de son tour suivant, mod. de Sagesse fois par repos long.
- **Sens sauvages** (18) : Vision aveugle 9 m.
- **Chasseur** : Savoir du chasseur (3 : sur la proie marquée, ses immunités, résistances et vulnérabilités sont connues), Proie du chasseur (3 : Pourfendeur de colosses, +1d8 une fois par tour contre une créature blessée ; Briseur de hordes, une attaque de plus, une fois par tour, contre une autre créature à 1,5 m de la cible), Tactiques défensives (7 : Échapper à la horde, Désavantage aux attaques d'opportunité contre soi ; Défense contre les attaques multiples, une créature qui touche a le Désavantage à ses autres attaques contre soi ce tour), Proie du chasseur supérieure (11 : une fois par tour, les dégâts de la Marque aussi à une autre créature vue à 9 m de la proie), Défense du chasseur supérieure (15 : Réaction quand on subit des dégâts, Résistance à ce type jusqu'à la fin du tour).

**À faire.** En solo, la phrase choisit (« je piste le loup que j'ai marqué », « je disparais dans les fourrés », « je frappe aussi le gobelin d'à côté ») ; à la table, **esquisses d'abord** pour chaque geste nouveau (créature cherchée, Briseur de hordes, Proie supérieure, Savoir du chasseur), et le choix de l'auteur.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le rôdeur à 22 / 22, ou nomme chaque morceau sorti en ticket ; la lacune de la Marque du chasseur disparaît.
- [ ] Un rôdeur Chasseur de niveau 20 joue un combat solo complet : Marque gratuite (Ennemi juré), Avantage et d10 contre la proie, Pourfendeur de colosses ou Briseur de hordes, Proie supérieure, Voile de la nature, Défense supérieure, Concentration tenue sous les coups.
- [ ] En solo, « je piste le loup que j'ai marqué » donne un test de Survie avec l'Avantage ; à la table, une rôdeuse qui cherche sa proie fait son test de Perception avec l'Avantage, selon l'esquisse choisie, et contre une autre créature, sans.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-107 (Marque, cibles filtrées), V4-109 (réactions aux événements), V4-133 (Faveur épique). À la table, la Concentration d'un PJ touché attend V4-168.
