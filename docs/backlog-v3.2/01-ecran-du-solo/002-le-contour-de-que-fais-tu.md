# ☑ V3.2-2 — Le contour de « Que fais-tu ? » · `S` · sans modèle IA — **fait le 18 novembre**

Thème : [01-ecran-du-solo](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Constaté** : « il y a une petite erreur de design, le contour de la partie "que fais-tu ?" est mal fait. » Sur la capture du 18 novembre, le cadre de la zone d'intention et celui du bloc d'interprétation (« Action libre — aucune mécanique reconnue ») se superposent : deux bordures se touchent, et l'ensemble ne forme plus un bloc franc.

**À faire** : un seul cadre pour la zone d'intention, l'interprétation et les boutons — ou deux cadres franchement séparés, jamais deux filets accolés. Vérifier le repli du téléphone, où la zone est collée au bas de l'écran.

**Critères d'acceptation**
- [x] Un seul filet visible autour de la zone, ordinateur et 390 px.
- [x] Les états (saisie vide, interprétation mécanique, erreur) gardent le même cadre.

*Fait le 18 novembre.* C'était bien trois bordures emboîtées : le panneau, le champ, et un troisième cadre autour de l'interprétation. Ce dernier devient un simple **filet de séparation** (`border-t border-edge pt-3`), sans fond ni rayon — le motif que le bloc « ce n'est pas ça » employait déjà dix lignes plus bas. Vérifié dans le DOM : le bloc n'a plus qu'une bordure haute, fond transparent.
