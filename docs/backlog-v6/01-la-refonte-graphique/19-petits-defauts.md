# ☑ V6-19 — Les petits défauts relevés par l'audit · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-la-refonte-graphique](00-contexte.md) · Index : [BACKLOG_V6.md](../../BACKLOG_V6.md)

**Objectif.** Des défauts visibles qui n'attendent aucune esquisse. **Peut partir tout de suite.**

**À faire.**
- Le rail du MJ coupé sous le dé : un fondu et une marge basse.
- « Calendrier ingame » : un mot français.
- La puce « celestial, fey, or fiend » des Rencontres, non traduite.
- « Caracteristiques » sans accent sur les fiches de règle.
- La description du Dragon rouge adulte affiche du JSON brut : trouver d'où vient le texte et les autres fiches touchées.
- Le titre de « Calendrier ingame » dans une autre écriture que les autres outils.

**Critères d'acceptation**
- [x] Chaque point vérifié sur le Banc d'essai.
- [x] Le nombre de fiches à la description abîmée est donné.

**Dépend de.** Rien.

## Ce qui a été fait (31 décembre)

- **Rail du MJ** : marge basse et fondu sous la liste (`app/globals.css`), le dernier outil défile au-dessus du dé.
- **« Calendrier ingame »** devient « Calendrier du monde », avec le titre des autres outils.
- **Rencontres** : une créature « Celestial, Fey, or Fiend » se range sous Céleste, Fée et Fiélon, sans puce à part (`typesDeBase`).
- **Description à la CA en JSON** : 623 fiches de monstre des règles officielles (334 en 2024, 289 en 2014). L'import est corrigé.
- **« Caracteristiques »** : l'import est corrigé, sur 668 blocs.
- **En base** : réparé par `npx tsx scripts/ingest-srd.ts --only=Monsters` (seul chemin autorisé à écrire les fiches officielles) ; la comparaison avant et après ne montre que ces deux changements.
- En passant : les traits d'une fiche de créature emboîtaient un paragraphe dans un autre, ce qui cassait l'hydratation de la page.
