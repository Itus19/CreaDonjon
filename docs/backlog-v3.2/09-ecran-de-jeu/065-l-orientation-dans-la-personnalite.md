# ☑ V3.2-65 — L'orientation dans la personnalité · `S` · sans modèle IA · Modèle conseillé : Opus — **fait le 5 décembre**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le bloc `personality` gagne trois champs facultatifs : orientation sexuelle, romantique, relationnelle (liste fermée plus texte libre). Le moteur plafonne l'attirance d'un PNJ envers un personnage qui n'y entre pas ; le narrateur la reçoit.
- Le défaut d'un PNJ généré : **vide, tiré à graine fixe quand le moteur en a besoin, puis toujours le même** (choix de l'auteur, 29 novembre).

**Critères d'acceptation**
- [x] Tests du noyau : l'attirance plafonne pour un personnage hors orientation (`src/core/psyche/orientation.test.ts`).

**Réalisé.** L'orientation vit dans la facette `intimacy` de V3.2-40 (`intimacy.orientation`), qui remplace le champ « attirance (genres) » prévu là-bas. Sexuelle et romantique : des genres en pastilles (femmes, hommes, personnes non binaires), « Personne », ou « Non précisée » ; relationnelle : exclusif, couple ouvert, polyamour, sans couple ; chacune avec une nuance libre (`src/core/psyche/orientation.ts`). Non précisée, l'attirance est tirée à graine fixe d'après l'identifiant de la fiche et le genre lu sur ses pronoms, sans rien écrire en base. `addAttitudeEvent` arrête à la bande neutre (11) une attirance qui monte quand la cible n'entre ni dans l'attirance sexuelle ni dans la romantique (une lecture groupée, seulement quand l'attirance monte). Le narrateur reçoit l'orientation de chaque présent adulte dans les secrets du MJ (ADR 0117).

**Écarts.** Un genre inconnu (aucun pronom choisi, ou seulement « iel » pour la personne elle-même) ne se tire pas : rien n'est plafonné. Les effets d'intrigue qui écrivent une attitude d'un bloc ne passent pas par ce plafond.
