# ☑ V3.2-220 — Le familier, compagnon complet (Appel de familier) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Appel de familier est « non évalué ». Décision de l'auteur (7 décembre) : le familier est un compagnon complet, pas un simple renfort de combat.

**À faire.**
- Le rituel d'une heure, 10 po d'encens consumés ; la forme nommée dans la phrase (chouette par défaut), parmi celles du SRD ; type Céleste, Fée ou Fiélon.
- Une page du wiki pour le familier, qui suit le personnage de lieu en lieu (présence dans la scène).
- En combat : un participant allié qui ne peut pas attaquer (Aider, Esquiver…), à 0 PV il disparaît ; un nouvel appel le rappelle.
- Voir par ses sens : l'envoyer éclairer une pièce voisine, le moteur dit ce qu'il y perçoit (lien télépathique à 30 m).
- Délivrer un sort de contact par lui. Rejoindre le Compagnon sauvage du druide, qui en hérite.

**Critères d'acceptation**
- [x] Le familier apparaît, suit, combat sans attaquer, éclaire une pièce voisine, et disparaît à 0 PV.

**Dépend de.** Rien.

**Ce qui a été fait (7 décembre, PR #194).**
- Noyau `familier.ts` : forme lue dans la phrase (11 formes du SRD, chouette par défaut), type Céleste/Fée/Fiélon (fée par défaut), phrase d'éclaireur, pièce visée, rangement du familier dans le camp de son maître.
- `soloFamilier.ts` : le premier lancer crée la page du wiki (fiche de la créature du SRD, visible de la personne qui joue) et le fait entrer dans la scène ; un lancer suivant le rappelle. L'éclaireur dit qui se trouve dans une pièce voisine (nommé comme le joueur le connaît), et revient dans le même tour.
- Il suit son maître de pièce en pièce et de lieu en lieu (`narrationScene.ts`). En combat il entre dans le camp de son maître, prend l'action Aider (avantage à la prochaine attaque, arme ou sort) au lieu d'attaquer, et disparaît à 0 PV.
- Appel de familier compte comme joué en code (`coverage.ts`, étendu aux sorts).
- Reste : l'encens de 10 po (ce sera l'option de V3.2-222), délivrer un sort de contact par le familier, le Compagnon sauvage du druide ; les pièces du wiki où le moteur ne sait personne ne sont pas encore proposées à l'éclaireur.
