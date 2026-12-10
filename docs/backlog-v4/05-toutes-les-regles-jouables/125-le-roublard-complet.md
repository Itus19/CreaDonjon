# ☑ V4-125 — Le roublard complet, niveaux 1 à 20, Voleur compris · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Deuxième classe rendue jouable de bout en bout, sur le modèle du guerrier (V4-70), demandée par l'auteur le 10 décembre. Le relevé donne 8 aptitudes jouables sur 23 (`docs/couverture-srd.md`, « Roublard »). Une fois le ticket fait, un roublard Voleur se joue seul du niveau 1 au niveau 20, en solo comme à la table, et le relevé le dit à 100 %.

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Attaque sournoise (1, l'Avantage ou l'allié au contact vérifiés par le moteur), Visée appliquée (3), Frappe malicieuse (5, le dé retiré avant le jet, la taille de la cible), Esquive instinctive (5, « un assaillant que vous voyez »), Esquive totale (7), Frappe malicieuse améliorée (11), Coups vicieux (14), Esprit fuyant (15), Insaisissable (18), Faveur épique (19) ; pour le Voleur : Mains lestes (3), Monte-en-l'air (3), Furtivité suprême (9), Utilisation d'objets magiques (13), Réflexes de voleur (17).
- **Se cacher en combat solo** (absent, `docs/audit/2026-12-09-inventaire-regles-jouables.md` §4) : la Ruse et la Furtivité suprême en dépendent.
- **Vérifier en jeu les règles déjà jouables** depuis le tour en plusieurs gestes (V4-64) : Ruse en action bonus, Savoir-faire, Coup de chance.
- Les réactions sur événement (V4-109, PR 300) ne sont pas dupliquées : ce ticket part de `master` et s'y adapte quand elle fusionne.
- Toute interface neuve passe par des esquisses et le choix de l'auteur avant d'être codée.

**Critères d'acceptation**
- [x] Le relevé régénéré donne le roublard à 23 / 23, moins deux morceaux sortis en tickets : les charges d'Utilisation d'objets magiques (V4-111, aucun moteur de charges encore) et Réflexes de voleur (V4-126, l'interface de la table passe par des esquisses).
- [x] Un roublard Voleur de niveau 20 joue un combat solo complet : se cacher, Attaque sournoise avec l'avantage, deux Frappes malicieuses dont un Coup vicieux, Esquive instinctive, Esquive totale contre un souffle.
- [x] Tests du noyau d'abord.

**Dépend de.** V4-64 à V4-68 (faits) ; V4-109 utile, pas bloquant.

**Ce qui a été fait (10 décembre 2026).**
- **Noyau** (`src/core/rules/roublard.ts`, `cache.ts`) : la condition de l'Attaque sournoise (`conditionSournoise`, déclencheur `edge`), « un assaillant que vous voyez » (`sees_roller`, Esquive instinctive), Esquive totale (sauvegarde de Dextérité à moitié : rien, sinon moitié), Insaisissable, Visée appliquée (marque `visee-stable`, Vitesse 0), la Frappe malicieuse (lexique de la phrase, vérification, coût en dés, `sournoiseSansLesDes`), se cacher et chercher.
- **Fiches** (`data/srd/*-2024.json`) : Esquive totale, Esprit fuyant, Insaisissable, Coups vicieux et Attaque furtive par retouche de variantes (`activation.<id>.variants`), Mains lestes, Monte-en-l'air (escalade, saut à la Dextérité calculé sur la fiche, sans affichage), Utilisation d'objets magiques (quatre harmonisations, limite vérifiée à l'harmonisation), Faveur épique ; noms du SRD français.
- **Solo** : la condition d'Attaque sournoise lue à la touche (zones de la scène) ; Frappe malicieuse choisie par la phrase, vérifiée à la pose, ses dés sortis de l'Attaque sournoise, ses effets joués après les dégâts ; se cacher en combat (Discrétion contre DD 15, jamais au contact d'un ennemi debout), les PNJ cherchent (passive, sinon l'action Chercher), attaquer révèle sauf Attaque furtive ; Ruse et Mains lestes en action bonus une fois l'action dépensée ; Esquive totale contre les souffles, sorts et sauvegardes des PNJ ; Insaisissable contre leurs attaques.
- **Table** : la condition d'Attaque sournoise portée par le jeton de dégâts signé ; Insaisissable ; Esquive totale aux sauvegardes demandées ; la Frappe malicieuse dans la fenêtre de l'Attaque sournoise (esquisse A, choix de l'auteur) : pastilles, choix revérifié, écrit sur le compte de tour (`turn_usage.once`, aucune migration), effets après les dégâts.
- **Limites** : à la table, l'Attaque furtive est laissée au MJ (l'attaque a déjà révélé le Caché) ; le Repli pose « désengagé » pour tout le tour ; Esquive totale contre une zone d'un PJ allié à la table n'est pas lue ; le saut n'est pas affiché ; le solo ne mesure ni abri ni ligne de vue pour se cacher.
- **Après la fusion** : `npx tsx scripts/ingest-srd.ts --only=Features,Subclasses,Classes`, puis régénérer `docs/couverture-srd.md`.
