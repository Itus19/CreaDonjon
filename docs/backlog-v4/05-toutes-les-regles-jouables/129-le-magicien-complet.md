# ☑ V4-129 — Le magicien complet, niveaux 1 à 20, Évocateur compris · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Troisième classe rendue jouable de bout en bout, après le guerrier (V4-70) et le roublard (V4-125), demandée par l'auteur le 10 décembre. D'après le relevé, 6 aptitudes sur 14 sont jouables (`docs/couverture-srd.md`, « Magicien »). Une fois le ticket fait, un magicien Évocateur se joue du niveau 1 au niveau 20, en solo comme à la table, et le relevé le donne à 14 / 14. Les sorts du magicien restent comptés à part (57 jouables sur 214) : ils avancent avec les briques (V4-106 à V4-108, V4-112 à V4-116) et le sort joué par l'exécuteur unique (V4-120).

**À faire.**
- **Les aptitudes qui manquent**, d'après le relevé :
  - pour la classe : Érudition (2), Mémorisation de sort (5), Maîtrise des sorts (18), Sorts de prédilection (20), et Faveur épique (19) par un choix de don ;
  - pour l'Évocateur : Sort mineur appuyé (3), Façonneur de sorts (6), Évocation améliorée (10), Surcharge magique (14).
- **Le lancer gratuit d'un sort accordé** (`grantedSpells[].freeCast`) : il était porté par la fiche mais jamais dépensé (Initié à la magie et les autres dons le promettaient sans le tenir). Ce ticket le fait vivre une fois pour toutes, à volonté ou compté, rechargé au repos.
- Aucune des huit n'attend V4-106 à V4-108. Façonneur de sorts est joué en code par l'aptitude : la brique générale B3 (« exclure des créatures choisies d'une zone ») reste à V4-107.
- Toute interface neuve passe par des esquisses et le choix de l'auteur avant d'être codée (`/mnt/project-files/magicien-complet/esquisses.html`).

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le magicien à 14 / 14 (après la fusion et le réimport).
- [ ] Un Évocateur de niveau 20 joue un combat solo complet : Boule de feu surchargée deux fois (contrecoup la seconde), en épargnant un allié ; un sort mineur raté qui inflige la moitié de ses dégâts ; un sort de prédilection sans emplacement, puis le même avec un emplacement ; un sort maîtrisé à volonté ; après un repos court, un sort préparé échangé. (chaque geste a son test du solo ; la partie jouée reste à vérifier par l'auteur, en fin de V4)
- [x] Tests du noyau d'abord.

**Dépend de.** V4-64 à V4-68, V4-57 (faits).

**Ce qui a été fait (10 décembre 2026).**
- **Noyau** (`src/core/rules/magicien.ts`, tests d'abord) : la moitié d'un sort mineur raté ou sauvegardé, les épargnés du Façonneur (1 + niveau du sort, une évocation), les mots de la phrase (« en épargnant », « sauf », « je surcharge », « avec un emplacement »), la Surcharge permise et son contrecoup (rien, puis 2d12, 3d12… par niveau d'emplacement), le lancer sans emplacement (à volonté, compté, au bonus de maîtrise) et ses compteurs rechargés au repos ; les dés au maximum (`resolveDamageRoll`, `maximize`) ; `checkMemorisation` (un seul échange) ; la cible de modificateur `damage.spell.school.<école>`.
- **Fiches** (`data/srd/*-2024.json`) : Érudition (expertise au choix parmi six compétences), Maîtrise des sorts (un sort de niveau 1 et un de niveau 2 du grimoire, lancés en une action, rouverts au repos long), Sorts de prédilection (deux sorts de niveau 3 du grimoire, une fois par repos), Faveur épique (choix de don), Évocation améliorée (Intelligence aux dégâts d'une évocation), Surcharge magique (compteur `surcharge`, remis à zéro au repos long). Le choix de sort sait maintenant exiger « du grimoire » et « une action ».
- **Le lancer gratuit d'un sort accordé** (`castSpell`) se dépense enfin, pour toutes les règles qui le promettent (Initié à la magie compris) : `auto` par défaut, `never` pour garder l'usage, `only` pour le bouton de la table.
- **Solo** : par la phrase ; la Mémorisation rouvre les étoiles du grimoire après un repos court, jusqu'à l'action suivante ; la barre d'intention propose « niveau N — sans emplacement ».
- **Table** (esquisses A, A, A choisies par l'auteur) : les pastilles « Surcharge » et « Épargner cette cible » dans l'outil de dés au lancer ciblé ; le second bouton « Sans emplacement » sur la ligne d'initiative ; dans l'onglet Magie, la Mémorisation en brouillon (un retrait, un ajout, « Valider »). Catalogue : section « Outil de dés unique ».
- **Limites** : à la table, un sort de zone se lance encore cible par cible, avec un emplacement par cible (V4-120) : la borne « 1 + niveau » du Façonneur n'y est pas comptée, et chaque cible coche son épargne ; le bouton « Sans emplacement » ne dit pas combien d'usages restent (le serveur refuse quand il n'y en a plus) ; depuis la fiche (hors ligne d'initiative), le lancer gratuit est pris d'office et les pastilles ne sont pas proposées ; le solo n'épargne que les présents nommés dans la phrase.
- **Après la fusion** : `npx tsx scripts/ingest-srd.ts --only=Features,Subclasses,Classes`, puis régénérer `docs/couverture-srd.md`.
