# ☑ V4-407 — Jauger la facture, reconnaître une propriété, lire l'inscription · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'identification actuelle (V4-95) révèle tout d'un coup. Une fois le ticket fait, on découvre un objet par morceaux, et une propriété reconnue une fois l'est pour toujours.

**À faire.**
- Les trois gestes de la spec §9, lus sans IA par la phrase (comme la fabrication) : jauger (métier ou outil), reconnaître (Arcanes, DD 10 + le poids ; le sort Identification les reconnaît toutes), lire (la langue, V4-375).
- Le savoir des propriétés reconnues, gardé avec le personnage, et sa page du wiki de la partie.
- Une propriété manifestée trois fois est reconnue sans jet.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Reconnaître une propriété sur un objet la montre aussitôt sur un autre objet qui la porte (test).
- [x] Sans lire la langue, le nom propre et la provenance restent cachés (test).
- [x] Un objet non reconnu joue ses effets constants (test).

**Dépend de.** V4-402, V4-406.

**Ce qui a été fait** (31 décembre 2026). Le noyau vit dans `src/core/butin/savoir.ts`. Le savoir du personnage est une liste de clés dans le bloc du sac (`lore`), déduite à chaque écriture (`writeInventory`, `avantEcritureDuSac`) : ce qu'on reconnaît sur un objet se voit aussitôt sur les autres. Une propriété a sa page dans le wiki de la partie.
- **Reconnaître** : une phrase qui nomme l'objet tente une propriété par jour ; une heure de repos les tente toutes ; Identification les dit toutes. Le dé du jour est fixe : recommencer ne sert à rien. À la table, l'étude garde la règle du SRD (tout d'un coup).
- **Ce qui se montre** : les propriétés qui jouent à chaque touche se comptent aux touches, celles qui jouent sans cesse à chaque repos ; à la troisième, elles sont reconnues. Une propriété sous condition (contre les dragons, de nuit) attend l'étude.
- **Lire** : la langue du peuple de la ville d'origine ; sinon un scribe d'ici, contre une journée de gages. Là où tout le monde se comprend, on lit toujours.
- **Jauger** (outil du métier, DD 10) dit la facture et les traits, puis combien de choses restent à reconnaître. La matière et la facture restent visibles sans jauger : les chiffres du sac les disent déjà.
- Un objet assemblé inconnu se porte et se lie sans se révéler ; le sort qu'il enferme ne se lance qu'une fois reconnu.
