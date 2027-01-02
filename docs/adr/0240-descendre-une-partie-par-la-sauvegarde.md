# 0240 — Une partie solo descend sur la machine par la sauvegarde, une partie à la fois

**Date :** 2027-01-02
**Statut :** acceptée (V5-74). Suit les ADR 0140, 0238 et 0239.

## Contexte

Les parties commencées en ligne y sont encore. Il faut les porter dans la base de la machine, avec leurs règles et leurs images, sans qu'une requête lise les deux bases (ADR 0238, I6) et sans laisser de partie à moitié écrite.

## Options

- **Copier table par table**, comme les règles (ADR 0239) : un second moteur de copie à tenir à jour à chaque table nouvelle, et rien d'atomique.
- **Demander le fichier à la personne** : enregistrer en ligne, reprendre ici. Cela marche déjà, mais partie par partie, sans les images.
- **Faire voyager la sauvegarde toute seule** : le même export et la même reprise (`exportGameSave`, `importGameSave`), portés par un jeton à usage unique.

## Décision

La dernière. Les règles d'abord (ADR 0239), parce qu'une partie les cite ; puis chaque partie en une transaction ; puis ses images, par lots de 50 Mo. Un écran de la machine lance un pas à la fois et montre où ça en est : les navigateurs s'arrêtent après vingt redirections, et une descente de dix parties les dépasserait.

La sauvegarde décide, comme pour un fichier : une partie absente ou moins avancée ici est écrite, une partie plus avancée ici reste, deux versions divergentes ne se touchent pas. La partie en ligne reste jouable, et garde la date de sa descente (`table_settings.descendue`).

Depuis un poste, une partie solo neuve ne naît plus en ligne (question A4 de `specs/deux-bases-une-app.md`).

## Conséquences

- Sans migration. Coupée pendant les images, la partie est entière et jouable ; recommencer la reconnaît et n'apporte que les images manquantes.
- La marque en ligne ne voyage pas dans la sauvegarde, et ne dit rien de ce qui s'est joué depuis sur la machine. Ramener une partie vers la table relève de V5-5.
- « Rejouer à l'identique » vaut pour les faits : une fois le dernier tour annulé, le même geste mène à la même scène des deux côtés. Les dés sont tirés au hasard à chaque jet, et les tournures comme les menus gestes des gens présents se choisissent d'après l'identifiant du tour : ils changent déjà quand on rejoue sans rien descendre.
