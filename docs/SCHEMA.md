# Phase 0 — Schéma technique de données

**Version :** 0.6 (consolidée)
**Statut :** Prêt à implémenter
**Cible :** Supabase (PostgreSQL 15+, pgvector, RLS)
**Dernière mise à jour :** 29 juillet 2026

**Documents complémentaires :**
`Project_Design_Document_v0_2.md` · `Spec_Couche_Regles_v0_1.md` · `Spec_Blocs_de_Regles_v0_1.md` · `Spec_Wiki_Liens_et_Personnages_v0_1.md` · `Spec_Blocs_de_Wiki_v0_1.md` · `CLAUDE.md` · `Backlog_Phase0_V0.md`

---

## 0. Comment lire ce document

Ce document traduit les décisions du PDD en tables concrètes et en SQL exécutable. Il est conçu pour être donné à Claude Code comme première tâche d'implémentation.

Rien ici ne concerne l'interface. Aucune page, aucun composant ne doit être écrit avant que ces tables existent, soient couvertes par des politiques RLS et validées par les tests d'acceptation de la section 24.

### 0.1 Historique

| Version | Changements |
|---|---|
| 0.1 | Première version : tables descriptives |
| 0.2 | Visibilité en deux colonnes ; identifiants en anglais ; SQL réel ; 11 tables manquantes ajoutées ; correction de la règle « l'IA voit tout » |
| 0.3 | Graphe de renvois entre règles ; surcharge des règles ; versions figées ; résumé IA |
| 0.4 | Segments narratifs en nœuds typés ; mentions du wiki ; modèles de fiche ; images attachées ; effets actifs |
| 0.5 | Les fiches de règles deviennent des conteneurs de blocs typés ; surcharge au niveau du bloc |
| 0.6 | État de jeu séparé ; vocabulaire fermé des relations ; calendrier du monde |

### 0.2 Les décisions structurantes, en un coup d'œil

| Décision | Raison |
|---|---|
| Visibilité = `visibility_level` + `visibility_scope_id`, jamais une chaîne encodée | Indexable, jointable, vérifiable par contrainte |
| Identifiants techniques en anglais, libellés français dans l'interface | Les données SRD sont en anglais ; une traduction future coûte zéro migration |
| Toute donnée mécanique modifiable est versionnée par révision immuable | Une vieille sauvegarde ne change pas quand on modifie une règle |
| Une fiche — de wiki comme de règle — est un conteneur de blocs typés | Modulaire et standardisé ; on ajoute des types, jamais des tables |
| Les valeurs dérivées ne sont jamais stockées | Une valeur stockée diverge de sa cause ; une valeur dérivée ne peut pas |
| Les formules sont des arbres syntaxiques, jamais du texte re-parsé | Aucun `eval()`, exécution bornée, résultats reproductibles |
| Le journal d'événements est en ajout seul | C'est lui, la sauvegarde |

---

### 0.3 Appliquer une migration : le registre suit (V3.2-265)

L'auteur applique les migrations **à la main**, dans l'éditeur SQL de Supabase. La CLI n'en sait rien : `supabase_migrations.schema_migrations`, le registre qu'elle lit, ne retient que ce qu'elle a passé elle-même. Le 18 novembre, onze migrations appliquées à la main y manquaient, et `supabase db push` les aurait rejouées.

**Décision : on garde le registre aligné**, plutôt que de l'abandonner. `supabase db push`, `supabase db reset` et la base embarquée de l'app sur le poste (V4) s'y fient.

1. **Chaque migration montrée à l'auteur finit par son inscription**, dans le même bloc SQL, après le script : `insert into supabase_migrations.schema_migrations (version, name) values ('AAAAMMJJHHMMSS', 'nom') on conflict (version) do nothing;`. Cette ligne n'est **jamais** dans le fichier de migration : la CLI inscrit elle-même ce qu'elle passe, et une base neuve (`supabase db reset`) ne doit rien voir deux fois. `npm run migrations:registre -- inscrire AAAAMMJJHHMMSS` l'imprime.
2. **Vérifier l'écart** : `npm run migrations:registre` imprime une requête à coller dans l'éditeur. Elle rend chaque version « absente du registre » (appliquée à la main, ou jamais appliquée) et « absente du dépôt » (fichier renommé ou supprimé). Rien ne doit sortir.
3. **Rattraper un écart** : pour chaque version absente du registre, vérifier en base que ses objets existent (table, colonne, fonction). Appliquée : l'inscrire (étape 1). Jamais appliquée : appliquer le script, puis l'inscrire.
4. **Un numéro par fichier.** Le registre ne retient que le numéro : deux fichiers au même numéro, l'un passe pour appliqué, l'autre jamais, et `supabase db reset` échoue. `migrationsNumerotees.test.ts` le vérifie, et le script refuse de tourner. `20261108120000_player_save_requests` est devenu `20261108120001_player_save_requests` (même contenu ; la règle 14 interdit de modifier un script appliqué, pas de corriger un nom que le registre n'a jamais retenu). L'ordre d'exécution est inchangé.

## 1. Conventions générales

1. **Clés primaires** : `uuid` généré par `gen_random_uuid()`. Jamais de `serial` exposé publiquement.
2. **Identifiants techniques en anglais**, `snake_case`. Les libellés français vivent dans `src/i18n/fr.ts`, jamais en base.
3. **`text` + `CHECK`** plutôt que `ENUM` Postgres. Ajouter une valeur à un enum est irréversible et bloquant en transaction ; un `CHECK` se modifie par migration ordinaire.
4. **Horodatage systématique** : `created_at`, `updated_at` (par trigger), et `deleted_at` pour la suppression logique de tout ce qui est éditable.
5. **`on delete cascade`** depuis `worlds` vers tout ce qui appartient au monde.
6. **RLS activée sur toutes les tables sans exception.** Une table sans RLS dans Supabase est lisible par n'importe quel porteur de la clé anonyme.
7. **Concurrence optimiste** : les tables éditables portent `version int`. L'API refuse une écriture dont la version ne correspond pas (`409 Conflict`).
8. **JSONB validé côté application** par des schémas Zod, source de vérité de la forme des `data`.

---

## 2. Extensions et fonctions utilitaires

```sql
-- migration 001_extensions.sql
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
create extension if not exists unaccent;
create extension if not exists vector;

create schema if not exists app;

create or replace function app.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
```

> Appliquer ce trigger sur **chaque** table possédant `updated_at`. Une date de modification fausse rend l'invalidation du cache d'embeddings et l'historique inutilisables.

---

## 3. Comptes, mondes, appartenance

```sql
create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  locale       text not null default 'fr',
  handle_name  text not null,   -- V3.1-10, ADR 0031 : nom affiche, pas unique seul
  handle_tag   text not null,   -- V3.1-10 : 4 chiffres genere, unique avec handle_name, jamais affiche hors reglages du compte
  account_role text not null default 'member' check (account_role in ('member', 'superadmin')),
  must_change_password boolean not null default false,        -- V3.1-10 : reinitialisation forcee
  password_reset_requested_at timestamptz,                    -- V3.1-10 : demande "mot de passe oublie" en attente, jamais un jeton utilisable ; effacee quand un MJ ou le superadmin force une reinitialisation (V3.1-87) ou quand le mot de passe change
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (handle_name, handle_tag)
);

create table worlds (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  slug                text not null,
  owner_id            uuid not null references auth.users(id),
  default_ruleset_id  uuid,                                -- FK en migration 004
  calendar            jsonb not null default '{}'::jsonb,  -- mois, jours, ères ; un seul par monde en V1
  wiki_welcome_message text,                               -- V2-G2 : remplace le titre par defaut du wiki public ; null = message calcule (nom de campagne), jamais stocke tant que non personnalise
  wiki_background     jsonb,                               -- V3.1-59 (ADR 0047) : fond par défaut du wiki ; null = aucun. Validé par zWorldWikiBackground (fond fourni, ou copie d'une image de bibliothèque dans le monde)
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz,
  unique (owner_id, slug)
);

create table world_members (
  world_id  uuid not null references worlds(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null check (role in ('owner','editor','viewer')),
  added_at  timestamptz not null default now(),
  primary key (world_id, user_id)
);
```

`profiles` est créé par trigger sur `auth.users`. Ne jamais lire `auth.users` directement depuis l'application.

`world_members` prépare le multi-MJ sans le construire. Coût aujourd'hui : une table. Coût plus tard : réécriture de toutes les politiques RLS.

### 3.1 Invitations et réinitialisation (V2-M4, V3.1-10)

```sql
create table campaign_invites (
  id                 uuid primary key default gen_random_uuid(),
  campaign_id        uuid references campaigns(id) on delete cascade,
  world_id           uuid references worlds(id) on delete cascade,   -- l'un des deux au moins
  token              text,                        -- jeton en clair, conserve (recopiable depuis la liste)
  token_hash         text not null unique,
  intended_role      text check (intended_role in ('gm', 'player')),
  password_hash      text,                        -- scrypt, src/core/shareLinks/password.ts, reutilise tel quel
  password_attempts  int not null default 0,
  claimed_by_user_id uuid references auth.users(id),  -- role gm seulement depuis V3.1-10 (ADR 0031) ; role player : campaign_members fait foi
  claimed_name       text,
  revoked_at         timestamptz,
  created_by         uuid not null references auth.users(id),
  created_at         timestamptz not null default now(),
  entity_id          uuid references entities(id) on delete set null  -- V3.1-100 : lien joueur nominatif, réserve ce PJ ; check : role player seulement
);

create table account_reset_tokens (       -- V3.1-10, ADR 0031 §5
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  token_hash  text not null unique,       -- jamais le jeton en clair : secret a usage unique, pas un lien permanent
  created_by  uuid not null references auth.users(id),
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);
```

Un lien MJ reste nominatif et à usage unique (`claimed_by_user_id` en fait foi). Un lien joueur est réutilisable depuis V3.1-10 : qui a rejoint un monde par ce lien se lit dans `campaign_members`, jamais dans `campaign_invites`. Toute mutation privilégiée (résoudre un jeton sans session, réclamer, réinitialiser un mot de passe de lien, révoquer) passe par une fonction `security definer` dans le schéma `app`, jamais par une écriture directe depuis le rôle `anon`/`authenticated` — RLS refuse tout le reste.

**Lien joueur nominatif (V3.1-100, ADR 0049).** Un lien joueur avec `entity_id` est à usage unique : la personne qui l'utilise est retenue dans `claimed_by_user_id`. Tant qu'il n'est pas révoqué, il **réserve** son PJ : seule cette personne peut le réclamer, même s'il n'est pas encore ouvert dans la campagne ; un lien pas encore utilisé le réserve pour tout le monde. Rejoindre ne choisit plus de PJ : la joueuse le réclame ensuite par `public.claim_campaign_character`, et l'écran de choix lit `public.list_claimable_characters`.

`account_reset_tokens` n'a aucune politique RLS (refus par défaut) : seul le client service-role confiné à `src/server/services/accountAuth.ts` y touche (ADR 0031 §6), même discipline que `accountProvisioning.ts` pour les comptes invités.

---

## 4. Visibilité — le modèle

Traité en premier parce que six tables en dépendent.

### 4.1 Le modèle

```sql
-- Fragment réutilisé dans blocks, relations, assets, chunks
visibility_level    text not null default 'public'
  check (visibility_level in ('public','players','gm','campaign','user','private')),
visibility_scope_id uuid,

constraint <table>_visibility_scope_ck check (
  (visibility_level in ('campaign','user') and visibility_scope_id is not null)
  or
  (visibility_level not in ('campaign','user') and visibility_scope_id is null)
)
```

| Niveau | Qui voit | `visibility_scope_id` |
|---|---|---|
| `public` | tout le monde, y compris un lien de partage anonyme | `null` |
| `players` | tout membre d'une campagne du monde | `null` |
| `gm` | MJ et propriétaires/éditeurs du monde | `null` |
| `campaign` | membres de cette campagne précise | `campaigns.id` |
| `user` | cet utilisateur précis | `auth.users.id` |
| `private` | l'auteur seul | `null` (implicitement `created_by`) |

Une chaîne encodée du type `campagne:<id>` serait ni indexable, ni vérifiable par clé étrangère, et obligerait tout le code à faire du `split(':')`.

### 4.2 Contrat de résolution

Fonction **pure**, implémentée une seule fois dans `src/core/visibility/`, testée par une table de vérité exhaustive (6 niveaux × 5 profils de lecteur, minimum 30 cas).

```ts
type Viewer =
  | { kind: 'anonymous' }
  | { kind: 'user'; userId: string; worldRole: 'owner'|'editor'|'viewer'|null;
      campaignRoles: Record<string, 'gm'|'player'> };

function canSee(v: { level: VisibilityLevel; scopeId: string|null; createdBy: string|null },
                viewer: Viewer, ctx: { campaignId?: string }): boolean;
```

**Règle absolue :** la résolution s'effectue côté serveur avant l'envoi au client. Le texte caché ne transite jamais vers un navigateur qui n'a pas le droit de le voir, même masqué par CSS, même dans une propriété inutilisée d'un objet JSON. La RLS Postgres est le **dernier filet**, pas la seule défense.

---

## 5. `entities` — le cœur du modèle unifié

```sql
create table entities (
  id            uuid primary key default gen_random_uuid(),
  world_id      uuid not null references worlds(id) on delete cascade,
  slug          text not null,
  name          text not null,
  aliases       text[] not null default '{}',
  summary       text not null default '',
  narrative_content jsonb not null default '[]'::jsonb,   -- voir §6
  tags          text[] not null default '{}',
  entity_kind   text not null default 'other',
  current_mechanical_revision_id uuid,                     -- FK en migration 006
  version       int not null default 1,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  deleted_by    uuid references auth.users(id) on delete set null, -- V3.1-143, posé par la base

  search_fr tsvector generated always as (
    to_tsvector('french',
      coalesce(name,'') || ' ' || coalesce(summary,'') || ' ' ||
      array_to_string(aliases, ' '))
  ) stored,

  unique (world_id, slug)
);

create index entities_world_idx     on entities (world_id) where deleted_at is null;
create index entities_search_idx    on entities using gin (search_fr);
create index entities_tags_idx      on entities using gin (tags);
create index entities_aliases_idx   on entities using gin (aliases);
create index entities_name_trgm_idx on entities using gin (name gin_trgm_ops);
create index entities_kind_idx      on entities (world_id, entity_kind) where deleted_at is null;
```

**Qui a supprimé (V3.1-143)** : `deleted_by` est rempli par le déclencheur `stamp_entities_deleted_by` (`before insert or update`), jamais par l'application : `auth.uid()` quand `deleted_at` passe de null à une date, `null` quand la fiche est vivante ou rétablie, l'ancienne valeur sinon. Une écriture directe par un client est toujours écrasée. `public.list_deleted_entities` le rend ; les suppressions d'avant V3.1-143 restent sans auteur.

**Valeurs recommandées pour `entity_kind`** : `character`, `creature`, `location`, `faction`, `item`, `event`, `quest`, `concept`, `other`.

Pas de table `characters`, `npcs`, `locations`. La distinction se fait par les blocs attachés (§7) et `entity_kind` (purement indicatif, pour filtrer et afficher).

**Le `slug`** rend l'URL stable et partageable. Unique par monde, généré depuis le nom, immuable après création.

**Les entités qui ne sont pas des fiches du wiki.** Quatre genres servent d'autres outils, et ne rejoignent ni l'arborescence, ni la recherche, ni le wiki public :
- `notes` : le cahier privé de chaque compte (bloc `note_tree`, visibilité `user`) ;
- `session_journal` : une entrée du Livre de sessions, dans son groupe épinglé. Depuis V3.1-150 (ADR 0071), le MJ la crée en assignant le devoir (`session_journal_entries`, trois états `pending` → `written` → `validated`, colonne `validated_at`). Tant que le devoir est `pending`, la fiche n'est montrée qu'à l'autrice (octroi d'édition) et au MJ : `listPlayerVisibleEntityIds` et `getPlayerEntityDetail` l'écartent pour les autres. La modification d'un devoir est réservée au MJ ; l'autrice le rend par `public.submit_journal_assignment` (migration `20261102130000`), qui ne passe que son propre devoir `pending` à `written`. Le Livre ne liste que les devoirs `written` et `validated` ;
- `shared_note` (V3.1-41, ADR 0037) : une page du cahier partagée avec la table. Son bloc `text` porte le titre (son libellé) et le contenu. Il est en visibilité `players` quand la page est partagée, `user` de l'autrice sinon. L'autrice écrit par un octroi (`entity_grants`) qu'elle ne peut réclamer qu'à la création (`public.claim_shared_note_grant`, migration `20261013130000`), et que le MJ peut reprendre. Le nom de l'entité est toujours « Page du cahier » : la RLS d'`entities` laisse lire tout nom à tout membre du monde, le titre n'y est donc jamais.
- `world_timeline` (V3.1-96, ADR 0048) : la **Chronologie du monde**, une par monde (index unique partiel `entities_world_timeline_unique`), créée au premier événement ajouté directement à la frise générale. Son bloc `timeline` porte ces événements. Seul un MJ du monde peut la créer (`entities_insert`, migration `20261013160000`). La liste de ces genres vit dans `src/core/entities/systemKinds.ts` (`WIKI_HIDDEN_KINDS`), sauf `notes` et `session_journal`, traités à part. Un genre système (`SYSTEM_KINDS` : `session_journal`, `shared_note`, `world_timeline`) ne se choisit jamais à la main : le sélecteur de type ne le propose pas, et `updateEntity` refuse d'y entrer ou d'en sortir (`canChangeEntityKind`, V3.1-150).

**Le nom pour la table** (AG-12, ADR 0105). `entity_true_names (entity_id pk, world_id, true_name, true_aliases text[])`, RLS : MJ du monde seul. Une ligne existe tant que le MJ a rempli le « Nom pour la table » d'une fiche : `entities.name` est alors ce nom (le seul que lise la table) et le vrai nom, avec ses alias, vit ici. `public.blocks_citing_entity(world, entity)` (security invoker) liste les blocs texte et Encadré qui citent la fiche, pour renommer leurs liens.

**L'ordre du Livre de sessions** (AG-13) suit `entities.display_order`, décroissant, rangé à la main par le MJ ; le wiki public le reprend.

**Une entrée de chronologie** (bloc `timeline`) porte une portée facultative `scope` (`major`, `notable`, `detail`) ; absente, elle vaut le défaut de son genre (`resolveScope`, `src/core/timeline/worldTimeline.ts`). La frise générale (`getWorldTimeline`) lit les blocs `timeline` et `character` du monde en une requête, et filtre chaque date pour le lecteur (visibilité du bloc, puis de l'entrée).

---

## 6. Structure de `narrative_content`

Un champ de texte n'est jamais stocké comme du markdown brut dès lors qu'un caviardage ou un lien est possible.

```json
[
  { "id": "s1",
    "visibility": { "level": "public", "scopeId": null },
    "content": [
      { "t": "text", "v": "Le tavernier de " },
      { "t": "ref", "kind": "entity", "id": "ent_9b1c", "label": "L'Ancre Rouillée" },
      { "t": "text", "v": " semble jovial et accueillant. " }
    ] },
  { "id": "s2",
    "visibility": { "level": "gm", "scopeId": null },
    "content": [
      { "t": "text", "v": "En réalité, il travaille pour " },
      { "t": "ref", "kind": "entity", "id": "ent_3d7f", "label": "la Main Silencieuse" },
      { "t": "text", "v": "." }
    ] }
]
```

Types de nœuds : `text`, `em`, `strong`, `code`, `ref`. Un `ref` cible une entité (par identifiant), une règle (par clé, pour survivre à la surcharge) ou un asset.

**Signe distinctif dissimulé (V3.2-81, ADR 0122)** : un segment peut porter `concealed: { "dc": 15 }` (5 à 30). C'est qui le VOIT dans l'histoire, pas qui le lit (`visibility`) : la vue joueur ne le montre qu'une fois la facette `mark:<id du segment>` découverte (`entity_facet_discoveries`), quel que soit son niveau ; la personne qui joue ce personnage le lit toujours. Un partage public ou un aperçu ne le montrent jamais. La difficulté ne part jamais vers un autre lecteur.

**Liste des signes distinctifs (V3.2-103)** : `concealed` peut aussi porter `under` (« sous un bandage », 60 caractères au plus), ce qui cache le signe d'après le geste du personnage ; un segment peut porter `distinctive: true`, posé par le geste de cacher ou de montrer, pour qu'un signe révélé reste dans la liste. Sans migration (données du bloc texte). La vue joueur ajoute aux données d'un bloc texte une liste calculée `distinctiveMarks` (`src/core/rules/concealedMarks.ts`), même filtrage que les paragraphes : jamais stockée.

**Image posée dans la phrase (V3.1-189, ADR 0079)** : `{ "t": "image", "blockId": "<id d'un bloc image de la même fiche>" }`. Le nœud ne porte que la position ; légende, habillage (`anchorFlow`), alignement et taille vivent sur le bloc image, qui garde sa visibilité. Une image que le lecteur ne voit pas est retirée du texte côté serveur avant l'envoi (`applyInlineImageVisibility`), et un paragraphe qui ne contenait qu'elle disparaît. Une valeur d'infobox n'accepte pas ce nœud (`zMentionNode`).

**Le contenu est une liste de nœuds**, pas une chaîne balisée ni un texte accompagné de décalages de caractères. Aucun décalage à maintenir, aucun parsing à l'affichage, extraction des mentions triviale — et c'est nativement ce que produit un éditeur de texte riche. Justification complète en §A1 de `Spec_Wiki_Liens_et_Personnages_v0_1.md`.

**Contraintes :**
- Le `summary` n'est jamais caviardé. Si un résumé doit contenir un secret, l'information n'a rien à faire dans un résumé.
- Le `id` par segment est indispensable : sans lui, pas de diff propre entre deux révisions, ni de modification ciblée proposée par l'IA.
- Un segment supprimé laisse ses `ref` en place ailleurs ; ils deviennent des liens brisés visibles, jamais retirés en silence.

---

## 7. `blocks`

```sql
create table blocks (
  id            uuid primary key default gen_random_uuid(),
  entity_id     uuid not null references entities(id) on delete cascade,
  block_type    text not null,
  data          jsonb not null default '{}'::jsonb,
  display_order numeric not null default 1000,
  version       int not null default 1,

  visibility_level    text not null default 'public'
    check (visibility_level in ('public','players','gm','campaign','user','private')),
  visibility_scope_id uuid,

  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint blocks_visibility_scope_ck check (
    (visibility_level in ('campaign','user') and visibility_scope_id is not null)
    or (visibility_level not in ('campaign','user') and visibility_scope_id is null)
  )
);

create index blocks_entity_idx on blocks (entity_id, display_order);
create index blocks_type_idx   on blocks (block_type);
```

**`display_order` est un `numeric`.** Insérer entre le 3ᵉ et le 4ᵉ s'écrit `3.5` — une seule ligne modifiée. Avec des entiers, il faut réécrire toute la liste à chaque déplacement.

**Types de blocs.** V0 : `description`, `infobox` (V4-31 : sur la page d'un PNJ, l'encadré titré « Traits physiques » garde les traits tirés par le moteur, une ligne par trait, relus par `lireLesTraits` ; V5-82 : les traits du visage et le genre s'y ajoutent, le genre seul à la naissance de la page d'un notable ; sans migration ; V4-32 : la ville dont ils viennent garde ses lignées dans `history_present.ancestry` du bloc `settlement`, facultatif, sans changer `__v` ; V5-13 : `site`, ce que la carte dit de la ville (`sea`, `river`, `roads`, en degrés), écrit une fois à la naissance de la page, et `places`, la place notée de chaque lieu par identifiant de page : tous deux dans `settlement`, facultatifs, sans changer `__v` ; V5-14 : `map_edits`, les retouches de la carte par le MJ, réservé au MJ et hors palette, sur la page de la frise pour le Monde et sur la page d'une ville pour sa contrée et son plan ; V5-78 : `map_backup`, la carte d'avant le dernier réimport (`gz`, compressée), pour l'annuler, réservé au MJ et hors palette, jamais copié avec un monde ; sans migration), `gallery`, `custom_table`. V1 : `character`, `inventory`, `spellcasting`, `resources`, `statblock`, `timeline`, `relationships`. V2 : `genealogy`, `random_table`, `quest`, `loot`, `map_pins`, `quote`. V2.1 : `note_tree` (V2.1-2, cahier de notes — remplace `session_log`, jamais attachable via "+ Bloc"). V3.2 : `price_list` (V3.2-9, ADR 0110, « Carte et tarifs » d'un lieu : offres à prix structuré, richesse et graine du tirage ; V4-85, champ facultatif `family` sur une offre : la famille de denrées que suit son prix, `price` étant alors le prix de base et le prix d'ici calculé à la lecture, sans changer `__v` ; V4-80, champs facultatifs `shop` (`market` ou `herbalist` : un étal que le moteur remplit à la lecture) et `follow_country` (la carte suit-elle la saison et le pays ; absent, oui pour une carte tirée ou un étal) ; `local` et `wild` (avec `altered` pour une denrée altérée, V4-103) sur une offre n'existent que dans la carte rendue, jamais écrits par le moteur ; aucune migration, `block_type` n'est pas contraint en base) ; `known_prices` (V4-86, ADR 0186, « Cours connus » d'une ville, hors palette, lisible par la personne qui joue, sans migration) : `entries`, quarante au plus, une par denrée en gros (`good`, clé de `DENREES_EN_GROS`), avec le niveau d'abondance appris (`level`), le prix du lot en cuivre (`price_cp`, `null` pour une rumeur), le jour de jeu où c'était vrai (`day`), sa date en toutes lettres (`date`, `null` sans calendrier) et la source (`seen` ou `rumour`) ; c'est un souvenir, jamais le prix d'aujourd'hui, qui se calcule à la lecture ; `language` (V4-382, « Langue », hors palette, écrit par le moteur, lisible par la personne qui joue, jamais sur un lien de partage, sans migration) : sur la page d'une langue entendue, sa clé, son nom, et par ville le jour où on l'y a entendue (`heard`, 80 au plus) ; sa force, sa parenté et son histoire se relisent dans le monde ; `species` et `place_finds` (V4-76, « Espèce » et « Trouvailles », hors palette, écrits par le moteur, lisibles par la personne qui joue, jamais sur un lien de partage, sans migration) : le premier, sur la page d'une plante ou d'une bête, garde sa clé du catalogue de la nature (`key`), son vrai nom (`real_name`), ce qu'on en sait et quarante lieux datés au plus (`finds`) ; le second, sur la page d'un lieu, cent vingt trouvailles datées au plus (`entries`), une espèce inconnue n'y ayant que ses signes et `page` à `null`, et un champ facultatif `magic` (V4-98) : ce que le personnage sait de la magie du pays, avec sa date et sa source (`how`, `from`), un signe en texte, et `level`, `tint` et `origin` à `null` tant qu'il n'en a vu que des signes, et un champ facultatif `fossils` (V4-101, six au plus) : le pays, l'endroit (`spot`, `lost_land` pour une terre perdue), le nom et la légende qu'on lui donne (`place`, `legend`, `from`) et l'espèce, à `null` tant qu'elle n'est pas comprise ; la scène garde `fossiles` (quarante au plus : `contree`, `pris`) ; les objets de `inventory` gagnent un champ facultatif `wild` (V4-76 : `family`, `known`, et `species` et `edible` seulement si l'espèce est reconnue ; sinon sa clé va dans `inventory_item_secrets.secret.species` ; V4-100 : champ facultatif `remains` sur un objet, `kind` (`hide`, `bone`, `organ`) et `species`, ce qu'une bête altérée a laissé, sans sa valeur ; V4-101 : `remains` peut aussi être un fossile, `kind` `fossil`, `from` (la contrée du site), `size` (`small`, `large`, `giant`) et `species` seulement une fois la bête comprise ; V4-99 : `wild.sign`, ce qu'un pied altéré par la magie a d'étrange, sa propriété et son nom restant dans `inventory_item_secrets.secret` (`altered`, `label`), puis `wild.altered` une fois sue ; `species` gagne alors `altered` : `property`, `name`, `sign` et la date ; un ouvrage de `crafting` peut porter `doses`; V4-77 : `wild` gagne `uses` si elle est reconnue ; une plante prise pour son sosie est au sac comme le sosie, et le secret garde la vraie, `portions` et `total` si le tas est mélangé, et `place`, le lieu où elle a été prise ; `terroir` dans la scène solo : le biome d'où vient chaque personnage) et un champ facultatif `trade_good` (V4-86 : la clé d'un lot de denrée en gros), et la scène solo `ventes` (ce qu'on a vendu par ville et par denrée, soixante lignes au plus, oublié d'une unité par jour) et `marchandage` (l'essai du jour dans un lieu et son facteur), sans changer `__v` ; elle garde aussi `connaisseurs` (V4-102, facultatif, sans migration : qui le personnage a rencontré, ce que sa bourse a dépensé, sa pièce du mois, la commande en cours ; vingt au plus, jamais un prix) et `estimations` (les objets du sac dont il a cherché la valeur, et s'il la sait) ; `etals` (V4-409, facultatif, sans migration : les pièces déjà prises à chaque étal ce mois-ci, par leur rang dans le tirage, jamais un prix) ; la scène solo garde aussi `prelevements` (V4-75, ADR 0149, facultatif, sans migration : ce qui a été chassé, pêché ou cueilli, par contrée et par famille de réserve, en crans au jour où c'était compté, cent vingt lignes au plus ; la pression s'efface à la lecture, et le niveau d'une réserve n'est jamais stocké) ; les objets de `inventory` gagnent un champ facultatif `concealed` (V3.2-48 : porté mais caché, ne se voit pas sans indice) ; `statblock` gagne un champ facultatif `based_on` (V3.2-47, ADR 0118 : la fiche du SRD 2024 dont part la fiche allégée d'un PNJ, sans changer `__v`), puis `life` (V5-47, ADR 0226 : dans un monde sans classes, l'âge, les heures de pratique, les dons et le métier dont tous ses chiffres se recalculent) ; `quest` gagne un champ facultatif `grant` sur chaque récompense (V3.2-94, ADR 0128 : `coins` + `coin` + `amount`, `xp` + `amount`, ou `item` + `name`, remis par le moteur ; sans lui la récompense reste du texte) ; et, V3.2-95, un champ facultatif `check` sur chaque étape (`have_item` + `name`, `npc_dead` + `entity_id`, `reach_location` + `entity_id` : ce que le moteur vérifie avant de la cocher) et un `deadline` `{ day, hour, minute }` facultatif (l'heure de jeu passée laquelle la quête échoue) ; `rooms` (V3.2-19, « Pièces » d'un lieu : nom et description de chaque espace, une pièce secrète dans un second bloc réservé au MJ ; V5-13 : `floor`, l'étage, et `next_to`, les pièces voisines, facultatifs, sans changer `__v` ; V5-63 : `size` `{ w, d }` en mètres et `doors` `[{ to, side, at }]` (16 au plus, `to` = une pièce ou `@lieu`), facultatifs, qui l'emportent sur le plan tiré ; champ facultatif `features` sur chaque pièce, V3.2-122, ADR 0132 : les repères que son plan tiré à la demande doit contenir, sans changer `__v`). `space_plan` (V3.2-124, ADR 0132, « Plans des pièces », toujours réservé au MJ par `GM_ONLY_BLOCK_TYPES`, jamais dans la palette ; V5-13 : `tirage`, facultatif, absent = 1, dit que le lieu a été retouché quand ses pièces tenaient déjà dans leur bâtiment) : par espace (`spaces`, clé = identifiant de pièce, ou `@lieu` pour l'espace principal), la liste ordonnée des retouches du plan tiré à la demande (`move`, `remove`, `break`, `add`) ; le plan affiché se recalcule à chaque lecture (`applyPlanEdits`), rien du tirage n'est stocké. La scène solo garde `positions` (V3.2-125, champ facultatif de l'état de scène, sans changer `__v`) : le lieu, la pièce (`null` : l'espace principal) et un point en mètres par acteur dans le plan de cette pièce. Elle garde aussi, V3.2-163, le tronçon de rue de la ville où se tient le personnage (`street` : ville, identifiant du tronçon `rue-<rue>-<tronçon>` ou `place`, gabarit, longueur, voisins et leur direction, lieux dont la porte y donne, lieu d'où il est sorti ; `src/core/worldgen/ville/marcheEnVille.ts`), gardé pendant qu'il est dans un lieu de cette ville, et les tronçons parcourus par ville (`streetsWalked`, 400 au plus par ville), deux champs facultatifs sans changer `__v`, sans migration. Le tronçon tient lieu de pièce quand la scène est sur la ville elle-même, hors de toute pièce ; ses retouches de plan sont rangées dans le `space_plan` de la ville sous l'identifiant du tronçon. La scène solo garde la pièce courante (`room`) et les esquisses de pièces (`roomSketches`), champs facultatifs de l'état de scène, sans changer `__v` ; chaque présent et chaque esquisse de personnage garde aussi sa pièce (`room`, V3.2-28). La scène garde enfin la vie du lieu (`life`, V3.2-31, `src/core/rules/sceneLife.ts`) : type du lieu, ville en agrégat et PNJ reliés par `works_at`, lus au changement de lieu ; les personnes que le moteur a fait entrer ; les allées et venues à raconter. V4 : `dungeon` (V4-359, « Donjon », toujours réservé au MJ par `GM_ONLY_BLOCK_TYPES`, écarté des liens de partage, sans migration) : ce que le MJ fixe d'un lieu d'aventure, son nombre de niveaux (`depth`), ce que garde le dernier (`bottom`) et l'énigme d'une porte (`doors` : niveau, question, réponses) ; `null` laisse l'histoire décider ; `traps` (V4-96, « Pièges » d'un lieu, toujours réservé au MJ par `GM_ONLY_BLOCK_TYPES`, écarté des liens de partage, sans migration) : chaque piège dit sa fiche du SRD (`cle`, `data/srd/pieges-2024.json`), le premier niveau de sa tranche (`palier`), sa pièce (nom, `null` : l'espace principal), l'objet qui le porte (`objet`, ou `null` : le sol), son état (`arme`, `neutralise`, `inerte`), le nombre de fois qu'il a joué et, facultatif sans changer `__v` (esquisse C), sa place sur le plan d'un combat (`plan` : `combatId` et ses cases `{ c, r }`, 60 au plus) ; ce que la personne qui joue en a remarqué vit dans `entity_facet_discoveries` (facettes `trap:<id>--<chose>`, sur le lieu), jamais dans le bloc. `place_traits` (V4-196, « Particularités du lieu », hors palette, jamais affiché comme bloc : les deux pastilles de l'en-tête d'une page de lieu, `other_plane` et `teleport_circle`, booléens ; remplace les étiquettes, la colonne `entities.tags` n'existant plus) ; `world_magic` (V4-196, « Magie du lieu », toujours réservé au MJ par `GM_ONLY_BLOCK_TYPES`, écarté des liens de partage, sans migration) : les objets du monde (`objets`, 40 au plus, forme de `objetDuMonde.ts`) et les illusions (`illusions`, 24 au plus, forme de `illusion.ts`, avec qui les a percées ; `engluage` facultatif, le DD d'évasion d'une mimique déguisée ; `appat` facultatif, V4-198, le bruit trompeur d'un PNJ et la pièce voisine d'où il vient) d'un lieu à la table, et son temps écoulé (`minutes`, facultatif, avancé par « Le temps passe » et par les rounds du combat en cours, dix par minute, `combat` facultatif gardant le combat et le round déjà comptés). En solo, la scène reprend ce bloc une fois par lieu (`magieLue`, 60 lieux au plus). Les objets de `inventory` gagnent un champ facultatif `taken_from` (`location_id`, `site_id`, `day` : d'où vient l'objet, pour la familiarité « objet lié »), et la scène solo `tempsEnVille`, `derniereVille`, `cerclesConnus`, `magieLue`, `mimiquesTirees` (les tirages du moteur : mimique cachée, piège d'un PNJ) `concentrationsPnj` (la concentration des PNJ sur une image, V4-198) et `usagesPnj` (leurs usages bornés jusqu'à leur repos long, avec la minute où ils leur reviennent, V4-198), champs facultatifs sans changer `__v`. `wrongs` (V4-235, ADR 0184, « Torts », sur la page d'une ville, toujours réservé au MJ par `GM_ONLY_BLOCK_TYPES`, hors palette, jamais affiché comme bloc, écarté des liens de partage, sans migration) : `{ __v: 1, live, past }`, la mémoire des torts de la ville (`src/core/intrigues/wrongs.ts`) ; `live` (quarante au plus) garde chaque tort vivant (nature parmi douze, gravité `notable`, `marquant` ou `legendaire`, semaine, année pour un tort venu de l'histoire, victime et sa maison, auteur et sa maison, `knownBy` : qui sait qui est l'auteur, douze au plus, cause et tort dont il découle, rang dans la chaîne, statut, réponses données, quatre au plus) ; `past` (soixante au plus, facultatif à la lecture) garde les éteints en forme courte, assez pour remonter une chaîne. Qui porte un tort et avec quel poids n'est jamais stocké (règle 16) : `porteursDuTort` le recalcule. Le moteur seul l'écrit, au passage des intrigues d'une ville ; « Annuler ce tour » le défait par le relevé `block_before` ou `block_created`. `threat` (V4-240, ADR 0184, « Menace », sur sa propre page, toujours réservé au MJ par `GM_ONLY_BLOCK_TYPES`, hors palette, jamais affiché comme bloc, écarté des liens de partage, sans migration) : une menace née de l'histoire (`src/core/threats/threats.ts`) ; son genre parmi cinq, la ville menacée (`siteId`), sa source, sa cause (le fait et son année), sa graine, son étape et la plus haute atteinte, son statut (`active`, `lost`, `destroyed`), ses semaines, les réponses de la ville (huit au plus), ses victimes (quarante au plus), le proche qui demande de l'aide, les indices posés et la quête née d'elle. Aucune créature ni aucun chiffre de jeu n'y est stocké : ils viennent des fiches du ruleset. La scène solo garde `menace` (la menace dont les créatures sont là, si c'est à sa source, et leurs pages) jusqu'à la fin du combat, et le voyage en cours `menaces` (celles qui rôdent sur les routes, vingt au plus), champs facultatifs sans changer `__v` ; et `justice` (V4-47, facultatif : par ville, le délit, la peine, le montant, le statut et l'heure des démêlés du personnage avec la loi, `src/core/reputation/justice.ts`). Le bloc `inventory` gagne aussi, V4-89, un champ facultatif `crafting` (les ouvrages en cours, `works`, 20 au plus : l'objet visé, le sort d'un parchemin, l'objet de base d'un objet magique, le travail fait en journées-personnes, les matières payées, le jour du début, et à la table l'outil et le nombre d'aides choisis par le MJ ; `checks`, les essais ratés de trouver les matières d'un objet magique ; V4-408, facultatifs : sur un ouvrage, `make` (la matière et les traits voulus d'un objet assemblé) et `to_pay_cp` (la matière à racheter après un ouvrage raté), et `orders`, les commandes payées à un atelier, dix au plus : la base, `make`, la facture promise, la ville et le jour où c'est prêt ; `src/core/rules/fabricationOuvrage.ts`) et ses objets un champ facultatif `scroll` (le DD, le bonus d'attaque et le niveau d'un sort mineur que garde un parchemin écrit) ; aucun coût ni durée n'y est stocké, sans changer `__v`, sans migration. La fiche d'un outil (`item_properties`) gagne `crafts`, sa liste « Artisanat ». V4-285 (ADR 0215), le monde généré rangé par rythme d'écriture, trois blocs de la fiche de la frise, sans migration : `generated_world` garde le monde abstrait et le résumé de l'histoire sans son présent (`places` et `factions` vides) ; `world_pages` (« Pages du monde », réservé au MJ par `GM_ONLY_BLOCK_TYPES`, hors palette, écarté des liens de partage) garde `places`, `factions`, `roads` avec leurs `relais`, `ruinPages`, `fallenStates`, `figurePages`, `artefactPages`, `placePages`, `storyPages` ; `world_season` (« Saison du monde », mêmes garde-fous) garde `present` (le présent de l'histoire, ailleurs cité `generated_world.history.present`) et `simulation` (l'instantané compressé, ailleurs cité « bloc `generated_world`, instantané »). Un monde d'avant n'a que `generated_world`, entier : il se lit tel quel et se range à sa première écriture. Le générateur de rencontres (V1-E3) n'est **pas** un bloc de wiki : refonte en outil MJ autonome (table `campaign_encounters`), décision explicite de l'utilisateur — voir `docs/BACKLOG_V1.md` §V1-E3.

Chaque type a un schéma Zod dans `src/core/schemas/blocks/<type>.ts` et une version stockée dans `data.__v`. Catalogue et spécification détaillée dans `Spec_Blocs_de_Wiki_v0_1.md`.

**Enregistrement groupé (V3.1-31, ADR 0065).** L'éditeur plein écran du téléphone écrit plusieurs blocs d'une fiche d'un seul geste : `public.save_entity_blocks(p_entity uuid, p_changes jsonb) returns setof blocks`, `security invoker` (la RLS `blocks_update` s'applique, la fonction n'ouvre aucun droit). Chaque changement porte l'état complet du bloc et sa version attendue ; tout ou rien — une version périmée ou un bloc d'une autre fiche lève `PT409` (PostgREST : 409) et annule la transaction entière. 100 blocs au plus. Appelée seulement par `saveEntityBlocks` (`src/server/services/blocks.ts`), qui vérifie avant elle `canEditEntity`, l'appartenance de chaque bloc et chaque `data` (Zod), et n'enregistre qu'une révision d'entité. L'écriture d'un bloc seul (`PATCH /api/blocks/[id]`) ne change pas.

### 7.1 Modèles, images attachées

> **`entity_mentions` a été supprimée le 16 septembre 2026**
> (`20260916200000_drop_entity_mentions.sql`), à la demande de l'auteur : le
> panneau « Mentionné dans » ne lui servait pas. La table n'avait qu'un lecteur
> et qu'un écrivain, tous deux retirés du code dans le même lot. Ce sont les
> **relations** qui portent seules la mise en évidence des liens entre fiches.
> Les liens dans le texte (nœud `ref`) ne sont pas concernés : ils vivent dans
> le contenu des blocs, pas ici.

```sql
create table entity_templates (
  id          uuid primary key default gen_random_uuid(),
  world_id    uuid references worlds(id) on delete cascade,  -- null = modèle fourni
  name        text not null,
  entity_kind text not null,
  icon        text,
  blocks      jsonb not null default '[]'::jsonb,
  is_builtin  boolean not null default false,
  created_at  timestamptz not null default now()
);

create table entity_assets (
  entity_id     uuid not null references entities(id) on delete cascade,
  asset_id      uuid not null references assets(id) on delete cascade,
  role          text not null check (role in ('portrait','banner','gallery','map')),
  display_order numeric not null default 1000,
  primary key (entity_id, asset_id)
);
```

**Une mention hérite de la visibilité du segment dont elle provient.** Sans cette colonne, le panneau « mentionné dans » affiche à un joueur le titre d'une fiche secrète — fuite invisible pendant les tests, puisque la fiche cible, elle, est correctement filtrée. Même piège que sur les chunks du RAG (§17), même parade.

**Mentions et relations sont deux choses distinctes.** Une relation est sémantique et voulue (« Bram travaille à L'Ancre ») ; une mention est mécanique et dérivée (« le mot apparaît au paragraphe 3 »). Ne pas les fusionner.

---

## 8. `relations` — le graphe de connaissances

```sql
create table relations (
  id                uuid primary key default gen_random_uuid(),
  world_id          uuid not null references worlds(id) on delete cascade,
  source_entity_id  uuid not null references entities(id) on delete cascade,
  target_entity_id  uuid not null references entities(id) on delete cascade,
  relation_type     text not null check (relation_type in (
                      -- famille
                      'parent_of','sibling_of','married_to','adopted_by','ancestor_of',
                      'partner_of','ex_partner_of','half_sibling_of','step_parent_of',
                      -- social
                      'friend_of','rival_of','mentor_of','serves','member_of','leads',
                      'works_at',
                      -- spatial
                      'part_of','located_in','origin_of',
                      -- possession
                      'owns','created','carries',
                      -- narratif
                      'knows','loves','hates','participated_in','witnessed')),
  metadata          jsonb not null default '{}'::jsonb,

  visibility_level    text not null default 'public'
    check (visibility_level in ('public','players','gm','campaign','user','private')),
  visibility_scope_id uuid,

  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),

  constraint relations_no_self check (source_entity_id <> target_entity_id),
  constraint relations_visibility_scope_ck check (
    (visibility_level in ('campaign','user') and visibility_scope_id is not null)
    or (visibility_level not in ('campaign','user') and visibility_scope_id is null)
  ),
  unique (source_entity_id, target_entity_id, relation_type)
);

create index relations_source_idx on relations (source_entity_id);
create index relations_target_idx on relations (target_entity_id);
create index relations_world_idx  on relations (world_id, relation_type);
```

**Vocabulaire fermé.** Sans contrainte, chacun écrira `pere_de`, `parent` et `father_of` — et le bloc `genealogy`, qui lit ce graphe, deviendra inexploitable. Ajouter un type est une migration d'une ligne ; c'est le bon niveau de friction.

**`works_at`** (personne → lieu, migration `20261126160000_relation_works_at.sql`, V3.2-30) : le lien de travail. Une entité reliée à un lieu par `works_at` fait partie de son personnel et prend la place de l'occupant tiré de même rang (`src/core/worldgen/occupants.ts`, `specs/vie-du-monde.md` §3). Les quatre types de la généalogie (`partner_of` à `step_parent_of`) viennent de `20260827170001_genealogy_relations.sql`.

Chaque type déclare son inverse dans `src/core/relations/inverses.ts` (`parent_of` ↔ `child_of`, `owns` ↔ `owned_by`, `married_to` ↔ lui-même) : une seule ligne stockée, deux sens navigables. Stocker les deux sens en base crée un problème de synchronisation sans bénéfice.

**Une relation porte sa propre visibilité**, ce qui permet à « Bram est le fils du duc » d'être en `gm` alors que les deux fiches sont publiques. Conséquence obligatoire : **le graphe généalogique est construit côté serveur, après filtrage.** Un graphe « dessiné côté client » à partir de données complètes met la parenté secrète dans la réponse HTTP, quelle que soit la façon dont on la masque à l'écran.

**`world_id` est dupliqué ici volontairement.** Seule dénormalisation du schéma : sans elle, chaque politique RLS sur `relations` ferait une double jointure vers `entities` puis `worlds`, à chaque ligne. Un trigger vérifie que les deux entités appartiennent bien à ce monde.

### 8.1 Hiérarchie des lieux

La relation `part_of` fait autorité ; la navigation se construit par requête récursive bornée. Pas de colonne `parent_id` — elle doublonnerait le graphe et divergerait.

```sql
create or replace function app.entity_path(p_entity uuid)
returns table (id uuid, name text, depth int)
language sql stable as $$
  with recursive up as (
    select e.id, e.name, 0 as depth from entities e where e.id = p_entity
    union all
    select p.id, p.name, up.depth + 1
      from up
      join relations r on r.source_entity_id = up.id and r.relation_type = 'part_of'
      join entities p on p.id = r.target_entity_id
     where up.depth < 10
  )
  select * from up order by depth desc;
$$;
```

Un déclencheur interdit les cycles sur `part_of` uniquement : sans lui, une ville qui contient son continent fait tourner la requête jusqu'à la limite à chaque affichage de fil d'Ariane.

---

## 9. Règles

```sql
create table rulesets (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  base_system        text not null check (base_system in ('dnd_srd_51','dnd_srd_52','custom')),
  parent_ruleset_id  uuid references rulesets(id),
  version            int not null default 1,
  is_official_base   boolean not null default false,
  lineage_id         uuid not null default gen_random_uuid(),  -- identité stable d'une variante
  published_at       timestamptz,                              -- non nul = figé, toute édition crée v+1
  created_by         uuid references auth.users(id),
  created_at         timestamptz not null default now(),
  check (is_official_base = false or created_by is null)
);

create index rulesets_lineage_idx on rulesets (lineage_id, version desc);

create table ruleset_entries (
  id           uuid primary key default gen_random_uuid(),
  ruleset_id   uuid not null references rulesets(id) on delete cascade,
  entry_key    text not null,        -- clé canonique anglaise stable : 'fireball'
  entry_type   text not null check (entry_type in
                 ('spell','item','weapon','armor','class','subclass','feature',
                  'monster','condition','rule','background','species')),
  ai_digest    text,                 -- forme compressée pour le contexte IA, <= 120 tokens
  ai_digest_generated_at timestamptz,
  source_attribution text,           -- 'SRD 5.1' | 'SRD 5.2.1' | null
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (ruleset_id, entry_key)
);

create index ruleset_entries_type_idx on ruleset_entries (ruleset_id, entry_type);
```

### 9.1 Blocs de règles

Une fiche de règle est un conteneur de blocs typés, comme une entité du wiki. `data` est validé par un schéma Zod déterminé par `block_type` : le moteur demande un bloc et reçoit une forme garantie. **Jamais de contenu libre ici** — sans typage, `resolveAction` devient une exploration hasardeuse et le moteur cesse d'être déterministe.

```sql
create table ruleset_entry_blocks (
  id             uuid primary key default gen_random_uuid(),
  entry_id       uuid not null references ruleset_entries(id) on delete cascade,
  block_type     text not null,
  schema_version int not null default 1,
  display        jsonb not null default '{}'::jsonb,  -- { label, layout, collapsed }
  data           jsonb not null default '{}'::jsonb,
  display_order  numeric not null default 1000,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (entry_id, block_type, display_order)
);

create index entry_blocks_entry_idx on ruleset_entry_blocks (entry_id, display_order);
create index entry_blocks_type_idx  on ruleset_entry_blocks (block_type);
```

Blocs V1 : `description`, `spell_casting`, `effects`, `scaling`, `class_progression`, `custom_table`. Détail complet dans `Spec_Blocs_de_Regles_v0_1.md`.

**Règles de personnage** (V3.1-115, ADR 0046). Chaque ruleset porte une fiche `character-rules` (type `rule`) avec un bloc `character_rules` : plafonds de niveau et de caractéristique, génération des caractéristiques, charge, revente, table du multiclassé, départ à haut niveau. Une variante la surcharge comme toute fiche. `assembleResolvedRuleset` la lit (`readCharacterRules`) et `characterSheet()` l'applique ; sans elle, rien n'est inventé, un avertissement le dit. Valeurs officielles : `data/srd/character-rules.json`, posées par l'import.

**Identité et naissance** (V3.1-48, ADR 0063). Le bloc `character` porte `given_name`, `family_name` (le nom de l'entité est recomposé « Prénom Nom » à l'enregistrement) et `birth` (`GameDate`) ; l'âge est dérivé de `birth` et de `calendar.currentDate`, jamais stocké. L'ancien `age` reste lisible. `ancestries` (V4-34, facultatif, deux références au plus) garde l'autre espèce d'une personne de deux espèces : pour la page et le portrait seulement, le moteur ne lit que `species`.
`gifts` et `upbringing` (V5-25, facultatifs, aucune migration) : sans classe, les dons et les tares portés (`{ key, of? }`, ceux du sang et du sort compris), et qui a élevé (`homes` : un foyer ou deux, chacun avec son `home`, la clé de son `origin` et les pages `by` ; `literate`). Les heures de départ, elles, vont dans `state.practice`.
`death` (V3.1-74, `GameDate`, optionnel) : la mort. « Défunt » = `death` renseigné ; l'âge s'arrête à la mort ; la généalogie ne l'envoie qu'au lecteur qui voit le bloc `character` (ADR 0063).

**Choix accordés** (V3.1-116, ADR 0046). Une fiche (trait d'espèce, don, historique, aptitude) porte un bloc `choices` : des `zChoiceGrant` (compétence, langue, outil, don, sort, caractéristique, type de dégâts, ou option nommée avec ses modificateurs, ses sorts par niveau et ses propres choix), et des `presets` (réponse imposée à un choix d'une autre fiche, ex. Acolyte → liste du clerc). La réponse vit dans `character.choices[<source>.<choix>]`, sous `<clé>.<option>.<choix>` ou `<clé>.<don>.<choix>` quand elle est imbriquée. `resolveChoices` (noyau) en tire les effets ; aucun n'est stocké. Valeurs SRD : `data/srd/choices-2024.json`, posées par l'import (SRD 2024 seulement).

**Aptitudes de sous-classe** (V3.1-117, ADR 0046 ; refondu par V4-57, ADR 0155). Le bloc `subclass_features` (v2) cite des fiches `feature` par renvoi `{ feature, level }`, comme `class_progression` ; leur mécanique vit sur leur fiche : `modifiers`, `choices`, et `granted_spells` (sorts toujours préparés, niveau de CLASSE). La sous-classe choisie (`CreationSelection.classes[].subclass`, lue sur `character.classes[].subclass`) rejoint le lot résolu ; ses aptitudes atteintes donnent leurs effets (couche 3) et leurs choix, toujours sous la clé `<sous-classe>.<aptitude>.<choix>` (ex. `circle-of-the-land-subclass.circle-of-the-land-spells.land`). Une colonne propre à la sous-classe (`columns`, `rows`) se fond dans la progression de la classe. Valeurs SRD : `data/srd/modifiers-2024.json`, `choices-2024.json`, `granted-spells-2024.json`.

**Options au jet** (V4-211, ADR 0190). Le bloc `roll_options` d'une fiche `feature` ou `spell` dit ce que la règle propose de cocher à un jet ; forme au §5 de `specs/regles-blocs.md`, lu dans le lot résolu (`features[].rollOptions`, `spellRollOptions`), jamais stocké sur le personnage. Les réponses qui ouvrent une option (`if_option`) se lisent dans `character.choices`. Valeurs SRD : `data/srd/roll-options-2024.json`.

### 9.2 Traductions

```sql
create table ruleset_entry_translations (
  entry_id uuid not null references ruleset_entries(id) on delete cascade,
  locale   text not null,
  name     text not null,
  blocks   jsonb not null default '{}'::jsonb,   -- surcharges de libellés par bloc
  source   text not null check (source in ('official_srd','community','machine','user')),
  primary key (entry_id, locale)
);
```

Indispensable : les données `5e-bits` sont en anglais. Des versions françaises officielles du SRD existent sous la même licence CC-BY-4.0 (voir PDD §33).

### 9.3 Graphe entre règles

Les renvois sont pour l'essentiel **déduits** de la structure des blocs, jamais saisis à la main : un graphe maintenu manuellement diverge en trois semaines.

```sql
create table ruleset_entry_refs (
  id              uuid primary key default gen_random_uuid(),
  source_entry_id uuid not null references ruleset_entries(id) on delete cascade,
  target_key      text not null,     -- clé, pas id : stable à travers la chaîne d'héritage
  target_entry_id uuid references ruleset_entries(id) on delete set null,  -- cache de résolution
  ref_kind        text not null check (ref_kind in
                    ('uses_rule','applies_condition','damage_type','requires',
                     'replaces','see_also','part_of','grants')),
  origin          text not null check (origin in ('derived','declared')),
  path            text,              -- 'blocks.effects.e1.save.dc', pour surligner dans la fiche
  note            text,
  created_at      timestamptz not null default now(),
  unique (source_entry_id, target_key, ref_kind, coalesce(path,''))
);

create index refs_source_idx on ruleset_entry_refs (source_entry_id);
create index refs_target_idx on ruleset_entry_refs (target_key, ref_kind);
```

`target_key` plutôt que `target_entry_id` comme référence principale : si une variante surcharge `saving_throw`, le renvoi doit pointer vers la version résolue dans le ruleset courant. La clé traverse la chaîne d'héritage ; l'identifiant non.

### 9.4 Surcharge — personnalisation des règles

Une variante ne duplique pas sa base : elle stocke uniquement ce qu'elle change, bloc par bloc. Une variante maison typique tient en quinze lignes.

```sql
create table ruleset_overrides (
  id          uuid primary key default gen_random_uuid(),
  ruleset_id  uuid not null references rulesets(id) on delete cascade,
  entry_key   text not null,
  block_type  text,          -- null = l'action porte sur l'entrée entière
  action      text not null check (action in
                ('add_entry','disable_entry','replace_entry',
                 'add_block','patch_block','replace_block','remove_block')),
  payload     jsonb,
  patch       jsonb,         -- JSON Merge Patch (RFC 7386) si action = 'patch_block'
  note        text,          -- « pourquoi j'ai changé ça », affiché dans la fiche
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  constraint overrides_block_required check (
    (action in ('add_entry','disable_entry','replace_entry') and block_type is null)
    or (action in ('add_block','patch_block','replace_block','remove_block') and block_type is not null)
  )
);

create unique index overrides_target_uniq
  on ruleset_overrides (ruleset_id, entry_key, coalesce(block_type,''));
```

L'algorithme de résolution (remontée de la chaîne, empilement des patchs, détection de cycles, profondeur maximale 8) est une fonction pure de `src/core/rules/resolve.ts`, appliquée bloc par bloc. Spécification en §3.3 de `Spec_Couche_Regles_v0_1.md`, révisée par §8 de `Spec_Blocs_de_Regles_v0_1.md`.

**Copie propre à un monde (AG-18, ADR 0106).** `rulesets.copied_from_ruleset_id` (source, `on delete set null`) et `rulesets.copy_baseline` (jsonb, `entry_key` → empreinte md5 des surcharges de la source au dernier choix). Un ruleset personnel choisi à la création d'un monde devient une copie de même parent, avec ses lignes de `ruleset_overrides` copiées (`copy_ruleset_for_world`). `ruleset_override_digests` donne l'empreinte de chaque règle, `sync_ruleset_copy_entry` reprend ou ignore une règle changée dans la source. Migration `20261124150000`.

### 9.5 Protection des bases officielles

Le principe PDD 3.6 doit être appliqué par la base, pas seulement par convention :

```sql
create or replace function app.forbid_official_ruleset_write()
returns trigger language plpgsql as $$
begin
  if (tg_op = 'DELETE') then
    if old.is_official_base then raise exception 'Ruleset officiel non modifiable'; end if;
    return old;
  end if;
  if old.is_official_base and new.is_official_base then
    raise exception 'Ruleset officiel non modifiable';
  end if;
  return new;
end;
$$;
```

Le même verrou s'applique à `ruleset_entries` et `ruleset_entry_blocks` dont le ruleset est officiel. Les migrations d'import SRD contournent le trigger explicitement, et c'est le seul endroit autorisé à le faire.

**Un ruleset publié est figé.** Toute modification crée une nouvelle ligne, même `lineage_id`, `version + 1`. Une campagne épingle un `rulesets.id` précis. Sans ce mécanisme, corriger une coquille dans sa variante change rétroactivement les règles de trois campagnes en cours.

---

## 10. `entity_mechanical_revisions`

```sql
create table entity_mechanical_revisions (
  id                        uuid primary key default gen_random_uuid(),
  entity_id                 uuid not null references entities(id) on delete cascade,
  revision_number           int not null,
  mechanical_data           jsonb not null,     -- snapshot immuable de la fiche dérivée
  based_on_ruleset_entry_id uuid references ruleset_entries(id),
  change_note               text,
  created_by                uuid references auth.users(id),
  created_at                timestamptz not null default now(),
  unique (entity_id, revision_number)
);

-- migration 006 : FK circulaire, posée après création des deux tables
alter table entities
  add constraint entities_current_revision_fk
  foreign key (current_mechanical_revision_id)
  references entity_mechanical_revisions(id)
  deferrable initially deferred;
```

Une entité mécanique n'est **jamais éditée en place**. Aucun `UPDATE` n'est autorisé — un trigger `before update` lève une exception. Une donnée dite immuable qui peut être modifiée n'est pas immuable.

Articulation avec le build (§B1 de la spec personnage) : le bloc `character` est la **source**, cette table conserve la fiche **dérivée** à un instant donné, pour qu'une vieille sauvegarde reste cohérente.

---

## 11. Campagnes et parties

```sql
create table campaigns (
  id         uuid primary key default gen_random_uuid(),
  world_id   uuid not null references worlds(id) on delete cascade,
  name       text not null,
  ruleset_id uuid not null references rulesets(id),   -- version précise épinglée
  gm_user_id uuid references auth.users(id),          -- null en solo, le MJ est l'IA
  mode       text not null check (mode in ('campaign','solo')),
  rng_seed   text not null default encode(gen_random_bytes(16),'hex'),
  party_entity_id uuid references entities(id) on delete set null,  -- entite `faction` du groupe de joueurs (V1-C1, migration 20260804140001)
  table_settings jsonb not null default '{}'::jsonb   -- reglages de table (V3.1-108, ADR 0043), voir ci-dessous
    check (jsonb_typeof(table_settings) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Un monde = une campagne (decision produit, migration 20260826100001) : au
-- plus une campagne vivante par monde. Index partiel, pas une contrainte
-- simple sur la colonne — une campagne soft-supprimee ne doit jamais
-- bloquer la creation de la suivante.
create unique index campaigns_world_id_unique on campaigns (world_id) where deleted_at is null;

create table campaign_members (
  campaign_id uuid not null references campaigns(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('gm','player')),
  joined_at   timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

create table campaign_characters (
  campaign_id uuid not null references campaigns(id) on delete cascade,
  entity_id   uuid not null references entities(id) on delete cascade,
  user_id     uuid references auth.users(id),   -- null = PNJ contrôlé par le MJ
  is_pc       boolean not null default true,
  primary key (campaign_id, entity_id)
);
-- Écriture directe : MJ seulement (`campaign_characters_write`, migration 20261016090000).
-- Une joueuse réclame par `public.claim_campaign_character` : un PJ ouvert non réservé,
-- le PJ que lui réserve un lien nominatif, ou une fiche qu'elle vient de créer.

create table campaign_entity_snapshots (
  campaign_id            uuid not null references campaigns(id) on delete cascade,
  entity_id              uuid not null references entities(id) on delete cascade,
  mechanical_revision_id uuid not null references entity_mechanical_revisions(id),
  pinned_at              timestamptz not null default now(),
  primary key (campaign_id, entity_id)
);
```

`rng_seed` permet de rejouer une partie solo à l'identique et de diagnostiquer un bug de règle.

**Réglages de table** (`campaigns.table_settings`, V3.1-108, ADR 0036 §5 et 0043) : « ce que les joueurs modifient eux-mêmes ». Forme validée par `zCampaignTableSettings` (`src/core/campaigns/tableSettings.ts`) et lue par `parseTableSettings`, qui complète champ par champ avec les défauts ; un objet vide vaut donc les défauts :

```json
{ "inspiration_max": 1,
  "player_can_edit": { "conditions": false, "inspiration": false, "hp": true,
                       "currency": true, "spell_slots": true, "hit_dice": true } }
```

Lecture par tout membre du monde, écriture par le MJ (`campaigns_write` : `is_world_admin`), par la route `/api/campaigns/[campaignId]/table-settings`. Les interrupteurs ne règlent que les gestes **manuels** d'une joueuse en campagne (`guardSheetActionRoute`) ; le MJ et le moteur (repos, résolution) n'y passent pas. L'épuisement compte comme un état (`conditions`).

`player_can_end_turn` (booléen, défaut `true`, V4-170, ADR 0177) : à la table, une joueuse finit son tour depuis son écran ; seul un `false` écrit le coupe, et `public.end_own_turn` lit la même valeur.

`harmonisation` (objet `{ limit, count, bond }` ou `null`, défaut `null`, V5-51) : combien d'objets se lient à la fois (`none`, `fixed` de 1 à 6, `grows` selon la Volonté) et ce que demande un lien (`instant`, `short_rest`, `long_rest`) ; `null` suit les règles de la partie (`src/core/rules/harmonisation.ts`). Dans le bloc `inventory`, `items[].bonding: true` marque un lien voulu, noué au prochain repos ; `attuned` reste le lien noué.

`aging` (booléen, défaut `true`, V5-28) : dans des règles sans classes, l'âge use-t-il le corps ? Seul un `false` écrit le coupe ; les années se comptent toujours, sans jet, sans perte et sans mort. Sans effet avec des règles à classes.

`gods` (`answer`, `distant` ou `silent`, défaut `answer`, V5-34) : dans des règles où la magie vient du monde, les dieux prêtent-ils des prières ? `distant` : seulement dans un lieu de culte ou en terre sacrée (à la table, le MJ en juge) ; `silent` : ni prière ni Faveur. Changeable en cours de partie.

`solo_show_outcome` (booléen, défaut `false`, V3.2-20) : le mode solo affiche-t-il le DD (ou la CA) et l'issue des jets ? Réglage d'affichage seulement : le moteur calcule l'issue et la transmet au narrateur dans tous les cas.

`world_seed` (entier de 1 à 2^32 - 1, défaut `0` = aucune, V3.2-90, ADR 0126) : la graine du monde d'une partie solo, mêlée aux tirages des gens, des esquisses et de la météo (`src/core/worldgen/gameSeed.ts`). `source_world_id` (uuid ou `null`, V3.2-89, ADR 0126) : le monde dont celui de la partie est la copie, une trace sans propagation ni clé étrangère. Les deux se posent à la création de la partie (`createCampaign`) et sont **absents du schéma d'écriture** : ils ne changent plus ensuite.

`sources` (objet `{ domaine: source }` ou `null`, V4-416, ADR 0219) : la source des domaines partagés entre les règles et le monde, quand elle s'écarte de la lecture d'une partie d'avant (`specs/debut-de-partie.md` §4). Posée à la création, absente du schéma d'écriture.
`birth` (objet `{ channeling, gift_budget, starting_hours }`, V5-37, `specs/regles-sans-classes.md` §8, sans migration) : ce que la création fixe pour toute entité sans classe ; absent, il se lit comme avant ce réglage. Absent du schéma d'écriture.

**`campaign_encounters`** (migration `20260818110001_campaign_encounters.sql`, V1-E3) — rencontres composées par le générateur MJ (outil autonome, jamais un bloc de wiki, voir §7) :

```sql
create table campaign_encounters (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  name         text not null default 'Rencontre',
  party_size   int not null check (party_size > 0),
  party_level  int not null check (party_level between 1 and 20),
  band         text check (band in ('low','moderate','high')),
  participants jsonb not null default '[]'::jsonb,  -- instantané figé : cle/nom/FP/PX au moment de la sauvegarde
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
```

`participants` n'est jamais recalculé depuis le ruleset à la lecture — une rencontre sauvegardée ne doit pas changer de composition si une traduction ou une entrée de ruleset est modifiée plus tard. RLS : même politique que `dice_rolls`/`entity_discoveries` (`app.is_world_member(app.campaign_world_id(campaign_id))`).

**Calendrier réel — planification des séances** (migration `20260913140000_real_scheduling.sql`, V2.1-4 ; complétée par `20260929120000_availability_requests.sql`, V3.1-8, et `20261109150000_availability_requests_multiples.sql`, V3.1-190) — distinct du calendrier ingame (dates fictives du monde, voir les outils MJ) :

```sql
create table real_session_availabilities (
  id          uuid primary key default gen_random_uuid(),               -- V3.1-190
  campaign_id uuid not null references campaigns(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  date        date not null,
  starts_at   time not null,
  ends_at     time not null,
  updated_at  timestamptz not null default now(),
  request_id  uuid references availability_requests(id) on delete cascade,  -- V3.1-8, nullable
  unique (request_id, user_id, date),                                    -- V3.1-190 (avant : clé (campaign_id, user_id, date))
  check (ends_at > starts_at)
);

create table real_sessions (
  id               uuid primary key default gen_random_uuid(),
  campaign_id      uuid not null references campaigns(id) on delete cascade,
  scheduled_date   date not null,
  starts_at        time not null,
  duration_minutes int not null check (duration_minutes > 0),
  source           text not null check (source in ('availability', 'manual')),
  created_by       uuid not null references auth.users(id),
  created_at       timestamptz not null default now()
);

create table availability_requests (
  id              uuid primary key default gen_random_uuid(),
  campaign_id     uuid not null references campaigns(id) on delete cascade,
  title           text not null,
  candidate_dates date[] not null,
  starts_at       time not null,
  ends_at         time not null,
  status          text not null default 'open' check (status in ('open', 'closed')),
  created_by      uuid not null references auth.users(id),
  created_at      timestamptz not null default now(),
  check (cardinality(candidate_dates) > 0),
  unique (id, campaign_id)                                               -- V3.1-190, cible de la clé composée ci-dessous
);

create table availability_declines (                                     -- V3.1-190 : « aucune date ne me va »
  request_id  uuid not null,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (request_id, user_id),
  foreign key (request_id, campaign_id) references availability_requests(id, campaign_id) on delete cascade
);
```

`real_session_availabilities` : une seule plage par demande/joueuse/jour (personne n'indique deux disponibilités disjointes le même soir). V3.1-190 : la clé était le jour seul ; deux demandes qui proposent le même jour se seraient écrasées. `real_sessions` : une ligne par séance confirmée, aucune limite par mois — `source` distingue une confirmation issue du classement d'un réglage manuel, jamais utilisé pour filtrer.

`availability_requests` (V3.1-8) porte la notion de **ronde de demande** : le MJ propose un ensemble de dates candidates (`candidate_dates`, résolu en dates concrètes côté assistant — que l'origine soit une sélection au clic ou un motif « jours de semaine sur une fenêtre » n'a plus d'importance une fois écrit) et une plage horaire suggérée. V3.1-190 : **plusieurs demandes `open` à la fois** (l'index partiel « une seule ouverte » est retiré, ADR 0080) ; fixer une date ferme sa demande, les autres restent ouvertes. Une réponse (`real_session_availabilities.request_id`) répond toujours à une ronde précise ; les réponses antérieures à ce ticket (`request_id null`) restent lisibles pour l'historique mais ne sont rattachées à aucune ronde.

`availability_declines` (V3.1-190) : une joueuse sans aucune date disponible le dit, et compte comme ayant répondu. Répondre = au moins une date cochée, ou une ligne ici ; cocher une date efface cette ligne (service). La clé composée interdit un refus visant une demande d'une autre campagne.

RLS sur les quatre tables, même motif que `combats` : lecture ouverte à tout membre du monde (`app.is_world_member`), écriture réservée au MJ (`app.is_world_admin`) sauf `real_session_availabilities` et `availability_declines`, où chaque joueuse n'écrit que sa propre ligne.


### Combats : `combats` et `combat_participants` (V1-E4, V3.1-101)

Un combat appartient à une campagne (`combats.campaign_id`). Il a un nom, un `status` (`draft`, `rolling` — « jets d'initiative », V3.1-103 —, `running`, `paused` — « suspendu », V3.1-38 — ou `ended`), un `round` et un `turn_index`. Ses participants sont les lignes de `combat_participants` : un PJ ou un PNJ (`entity_id`), un monstre du ruleset (`rule_key`) ou une saisie libre. Chaque participant porte son initiative, sa CA, ses PV (`hp_current`, `hp_max`, `temp_hp`), ses états, sa concentration, et `is_ally`.

**RLS (ADR 0040, migration `20261010120000_combats_gm_only`).**
- `combats` est **lisible de tout membre du monde** : statut, round et tour n'ont rien de secret, et c'est le signal temps réel des écrans joueurs.
- `combats` ne **s'écrit que par un administrateur du monde** (`app.is_world_admin` : propriétaire, éditeur ou MJ d'une campagne du monde).
- `combat_participants` se **lit et s'écrit par l'administrateur seulement** (`app.combat_world_id`). Les PV et la CA des adversaires n'arrivent jamais à un joueur ; sa vue filtrée passe par `public.combat_player_view` (ci-dessous).

**Vue des joueurs (V3.1-102, ADR 0040, migration `20261016120000_combat_player_view`).** `public.combat_player_view(p_combat)` (`security definer`, `row_security = off`) refuse tout non-membre du monde (code `42501`) et renvoie, par participant : `id`, `label`, `initiative`, `display_order`, `side` (`ally` : PJ de la campagne ou `is_ally` ; sinon `enemy`), `conditions` ; pour un allié seulement `entity_id`, `hp_current`, `hp_max`, `temp_hp` ; pour un adversaire seulement `wound` (`unhurt` PV ≥ max, `hurt` > ½, `bloodied` > 0, `down` 0 ; `null` sans PV saisis). Jamais `ac`, `rule_key`, ni la fiche d'un adversaire. L'ordre et le tour en cours se calculent côté serveur par le tri de l'écran du MJ (`orderPlayerCombatView`). Trois déclencheurs par instruction sur `combat_participants` touchent `combats.updated_at` : c'est le signal temps réel des joueurs.

**Combat suspendu et temps réel (V3.1-38, migration `20261024090000_combat_paused_realtime`).** « Quitter le combat » met `status = 'paused'` sans rien toucher d'autre (ordre, round, tour, PV, états). « Reprendre tel quel » rend `running` si `round ≥ 1`, `rolling` sinon, sans recalculer round ni tour ; « Recommencer » efface toutes les initiatives et revient à `rolling`, round 0. Un combat suspendu n'est pas en cours pour les joueuses (`getPlayerCombatView` répond « aucun »). `combats` est dans la publication `supabase_realtime` (pas `combat_participants`, fermée au MJ) : les joueuses écoutent leur ligne et relisent leur vue filtrée. Le déclencheur `sync_combat_participants_from_runtime_state` (sur `entity_runtime_state`, `security definer`) recopie les PV, PV temporaires et états d'un PJ vers ses lignes de combat non terminées de la même campagne : ce qu'une joueuse change sur sa fiche se voit dans l'initiative du MJ (l'autre sens existait déjà).

**Recharge d'une instance (V3.1-129, ADR 0060, migration `20261103120000_combat_participants_resources_used`).** `combat_participants.resources_used jsonb not null default '{}'` (un objet, contrainte `check`) : les usages consommés de l'INSTANCE, sous la clé de la capacité, de la même forme que `state.resources` d'un personnage — 1 = capacité à recharge dépensée. Le bloc de la créature reste un modèle : chaque « Gobelin » a sa ligne et son état. Le seuil du d6 se lit dans le modèle (bloc `statblock` du wiki ou actions de la fiche de monstre) ; le d6 est lancé par le serveur au début du tour de l'instance et par « Recharge d6 » (`POST …/participants/[id]/recharge`), chaque fois écrit et journalisé (annulable). RLS inchangée (MJ seulement) ; `combat_player_view` ne la renvoie pas.

**Initiative des joueurs (V3.1-103, migration `20261017090000_combat_rolling_own_initiative`).** `public.set_own_initiative(p_participant, p_value)` est la seule écriture d'une joueuse dans `combat_participants` : l'initiative du participant qui est SON PJ (`campaign_characters.user_id`), seulement en statut `rolling`, valeur −10 à 40. Elle renvoie `{ before, after }` (la ligne complète, pour le journal et l'annulation) ou `null` si elle refuse.

**Sauvegardes demandées (V3.1-111, ADR 0044, migration `20261017120000_save_requests`).**

```sql
create table save_requests (
  id, campaign_id, combat_id null, origin_roll_id null (session_events : le jet de l'auteur),
  author_user_id default auth.uid(), target_kind ('entity'|'participant'), target_id,
  target_entity_id null, target_user_id null (le joueur qui répond ; null : le MJ),
  label, ability ('str'..'cha'), dc (1-40),
  effect jsonb,            -- zSaveRequestEffect : { on_fail, on_success } { damage, damage_type?, conditions[] }, figé à la demande
  status ('pending'|'answered'|'cancelled'), natural_roll null (1-20), total null (-10-60),
  answered_by null, created_at, answered_at null
);
```

RLS : lecture par l'auteur, le joueur de la cible et le MJ ; création par le MJ seulement, à son nom (les joueurs ne ciblent pas avant V3.1-104) ; modification et suppression par le MJ. La réponse passe par `public.answer_save_request(p_request, p_natural, p_total)` : le joueur de la cible ou le MJ, une seule fois, n'écrit que le résultat. `public.set_own_participant_vitals(p_participant, p_hp_current, p_temp_hp, p_conditions)` laisse un joueur recopier sur la ligne de combat de SON PJ les PV, PV temporaires et états qu'il change déjà sur sa fiche ; elle renvoie avant/après pour le journal du combat.

**Temps réel (V3.1-112, migration `20261024120000_save_requests_realtime`).** `save_requests` est dans la publication `supabase_realtime`, RLS respectée : chacun reçoit les lignes qu'il peut lire (auteur, joueur de la cible, MJ). Un seul canal par page, filtré sur la campagne (`SauvegardesProvider`) : il tient la liste en attente (pastille du dé encoché, bandeau de la cible, listes du MJ) et l'issue revenue à l'auteur. « Laisser le MJ saisir » n'écrit rien : le bandeau se replie chez la joueuse ; le MJ voit toujours toutes les demandes en attente et peut répondre à chacune.

**Fenêtres de réaction (V3.1-160, ADR 0075, migration `20261107120000_roll_windows`).** Le jet suspendu : si quelqu'un peut réagir, le serveur fige le jet et attend les réponses.

```sql
create table roll_windows (            -- la partie LISIBLE, sans CA ni DD d'un adversaire
  id, campaign_id, combat_id null, author_user_id,
  kind ('attack'|'save'|'check'|'damage'), label (1-300),
  view jsonb,                          -- { total, natural, outcome } : ce que tout répondant lit
  choices jsonb,                       -- [{ user_id (null : le MJ), actor_label, rule_key, activation_id, label, changes_outcome }]
  answers jsonb default '{}',          -- { "<index>": { use, by, at } }
  status ('pending'|'closed'), created_at, closed_at null, resumed_at null
);
create table app_private.roll_window_states (window_id, state jsonb);  -- l'état figé (zRollWindowState), aucun droit client
alter table combat_participants add column turn_usage jsonb;           -- { reaction_at: "<round>:<turn_index>" | null, once: { "<règle>:<activation>": "<round>:<turn_index>" } }
```

RLS de `roll_windows` : lecture par l'auteur, les répondants (`choices[].user_id`) et le MJ ; **aucune écriture directe**. Ouverture par `public.engine_open_roll_window` (demande signée, ADR 0041 : partie lisible et état figé entrent ensemble ; l'appelant doit être membre de la campagne). Réponse par `public.answer_roll_window(p_window, p_index, p_use)` (sa propre ligne ; le MJ pour celles d'un participant ; une fois). Fermeture par `public.close_roll_window` (tout le monde a répondu, ou le MJ : « Continuer »). Reprise par `public.engine_resume_roll_window` (demande signée, fenêtre fermée, **auteur du jet seulement, une fois** : `resumed_at`). La réaction revient au début du prochain tour du participant : calculée depuis `reaction_at` (`reactionAvailable`), jamais remise à zéro par une écriture. `turn_usage` s'écrit par le MJ, ou par le changement signé `turn_usage` (`apply_engine_change`). `roll_windows` est publiée en temps réel.

**Budget du tour (V3.1-165, ADR 0076, migration `20261107140000_turn_budget`).** `turn_usage.budget` = `{ at, action, bonus, attacks, extraNotMagic }`, daté du dernier tour du participant (`ownTurnStamp`) : un tour nouveau le rend neuf, sans écriture au passage de tour. Écrit par le MJ, ou par le changement signé `turn_usage` (la fonction accepte la clé `budget` et n'y admet que ces cinq champs). Jamais bloquant : un dépassement est signalé (ADR 0029).

**Le plan du combat (V3.1-169, ADR 0077, migration `20261108120000_combat_positions`).** `combat_participants.pos_x`, `pos_y numeric` (mètres, `check` ±1000, `null` : pas encore posé). Le MJ les écrit comme le reste de la ligne ; une joueuse, pour son seul PJ, par `public.set_own_position(p_participant, p_x, p_y)` (combat `rolling`, `running` ou `paused` ; rend `{ before, after }` ou `null`). `combat_player_view` rend en plus `pos_x`, `pos_y` de tous (et `budget` des alliés, migration `20261107160000`). `turn_usage.budget.moved` : mètres parcourus pendant le tour du participant (`spendMovement`, vitesse lue en pieds × 0,3), admis par `apply_engine_change`. Rien de dérivé n'est stocké : distances, zones, portées et auras se recalculent (`geometry.ts`, `auras.ts`).

**Les obstacles du plan (V4-161, ADR 0167, migration `20261212100000_obstacles_du_combat`).** `combats.obstacles jsonb not null default '[]'` (un tableau de 2 000 cases au plus, contrainte `check`) : les cases de 1,50 m que le MJ peint, `{ c, r, k }` avec `k` parmi `wall` (abri total), `three_quarters`, `half`, `difficult` (terrain difficile), puis `water`, `sheer`, `void`, `low`, `high` (V4-182) et `trap` (V4-96 : les cases d'un piège repéré ou qui a joué, recopiées depuis le bloc « Pièges » ; ni abri ni gêne, aucune migration : la base ne contraint que la forme). Validée par Zod (`zObstacles`) ; écrite d'un bloc par le MJ (`PUT …/combats/[id]/obstacles`), lue par les membres comme le reste de `combats` (les joueuses voient les cases). Rien de dérivé n'est stocké : l'abri (`abriParLesObstacles`) et le coût du pas se recalculent.

**Finir son tour depuis son téléphone (V4-170, ADR 0177, migration `20261217180000_finir_son_tour`).** `combats.turn_end_request jsonb` (objet ou `null`) : la demande d'une joueuse, `{ participant, round, turn_index, user_id, at }` — un drapeau d'accès, pas une valeur de jeu. Elle ne s'écrit que par `public.end_own_turn(p_participant, p_round, p_turn_index)` (`security definer`) : sa ligne (son PJ, ou une créature qu'elle contrôle, `controlled_by`), combat `running` au round et au tour donnés, réglage de table `player_can_end_turn` non coupé ; rend `true` ou `false`, jamais « précédent ». Le déclencheur `combats_clear_turn_end_request` l'efface à toute bascule (round, tour, statut). L'écran de bataille du MJ la voit par le temps réel de `combats`, `POST …/combats/[id]/turn/demande` la juge avec `orderParticipants`, la prend d'une écriture conditionnelle et passe le tour par `advanceCombatTurnWithPcStart`. Hors de `COMBAT_COLUMNS` : lue à part (`getTurnEndRequest`).

**Le budget complet au nom d'une joueuse (V4-66, migration `20261209180000_budget_du_tour_complet`).** `apply_engine_change` admet dans `turn_usage.budget` tout ce que `zTurnBudget` porte : `at` (texte), `action`, `bonus`, `attacks`, `extraNotMagic`, `moved`, `extraMovement`, `gestures` (nombres), `lightAttack`, `disengaged` (booléens), rien d'autre. Se désengager (`disengaged`) et Foncer (`extraMovement`) se jouent ainsi à la table au nom d'une joueuse. Esquiver est une marque `dodging` dans `conditions`, et Aider une marque `aide:<participant>` sur la ligne de l'allié aidé : aucune colonne nouvelle.

**Une seule réponse à une offre (V4-169, ADR 0168, migration `20261212130000_une_seule_reponse_a_une_offre`).** Le changement `turn_usage` d'`apply_engine_change` accepte `expect_once` (texte, 1 à 300) : la clé de `turn_usage.once` que la réponse prend (`opportunite:<ligne>`, `reaction:<règle>:<ligne>`, `sort_de_monstre_en_attente`). L'écriture ne se fait que si la ligne porte encore cette clé ; sinon la fonction lève « offre déjà prise » (`CD409`). Aucune table ni colonne nouvelle.

**Porté par le vent (V4-172, ADR 0170, migration `20261212170000_porte_par_le_vent`).** `apply_engine_change` accepte un genre `position` = `{ x, y }` (mètres du plan, −1000 à 1000) : la place d'une créature emportée par le moine d'une joueuse, calculée et signée par le serveur. La base ne déplace ainsi qu'une ligne **alliée** (`is_ally`, ou le PJ d'une personne de la campagne) d'un combat de la campagne nommée. Aucune table ni colonne nouvelle.

**La perception (V3.1-181, ADR 0078, migration `20261116120000_perception_et_mouvement`).** `combats.lighting` (`bright`, `dim`, `dark`, défaut `bright`) : lumière ambiante, écrite par le MJ ; `sunlight` (V4-146, migration `20261211090000_plein_soleil_du_combat`) : le plein soleil, une lumière vive pour la vue et du soleil pour les règles (`in_sunlight`). `combat_participants.hidden_from_players boolean` : **drapeau d'accès** (comme `visibility_level`, pas une valeur de jeu) — vrai quand aucun PJ du combat ne voit la créature ; recalculé par le serveur (`recomputeMasking`) après un déplacement, un état, la lumière, un effet ; le MJ l'écrit directement, une joueuse par le changement signé `perception` d'`apply_engine_change`. `combat_participants.stealth_total int` (−10 à 60) : total du test de Discrétion d'un Caché (lancé par le serveur), jamais rendu aux joueuses. `combat_player_view` rend un adversaire masqué sous le nom « Quelqu'un », sans position, état ni blessure, à sa place dans l'ordre du tour. Cette migration réunit aussi deux versions d'`apply_engine_change` écrites sur deux branches sous la même version `20261108120000` (`combat_positions` et `player_save_requests`) : la seconde avait effacé `budget.moved`.

**L'attaque d'opportunité à la table (V4-65, esquisse A, migration `20261209170000_offres_d_opportunite`).** Aucune colonne neuve : l'offre vit sur la ligne de celui qui peut frapper, dans `turn_usage.once`, sous la clé `opportunite:<ligne de celui qui part>`, datée du tour (`round:turn_index`) ; elle ne vaut que ce tour-là, la réponse la retire (et date `reaction_at` s'il frappe). Une joueuse la pose sur une ligne de monstre par le changement signé `turn_usage` (déjà admis). `combat_player_view`, recréée, rend en plus `opportunities` (objet `clé → tour`) pour un allié seulement ; le serveur ne garde que celles du tour en cours.

**Les réactions offertes à la table (V4-109, esquisse A, migration `20261209190000_offres_de_reaction`).** Même forme : l'offre (Représailles, après un coup reçu au contact) vit sur la ligne du personnage, clé `reaction:<règle>:<ligne source>` de `turn_usage.once`, datée du tour. `combat_player_view`, remplacée (même type de retour), rend aussi ces clés dans `opportunities`.

**L'objet de sort sur le plan (V4-107, esquisse A, migration `20261210160000_objet_de_sort_vue_joueuse`).** Aucune colonne neuve : une ligne convoquée dont `rule_key` égale `source_rule_key` (le sort s'est convoqué lui-même, l'Arme spirituelle) est un objet de sort (`estObjetDeSort`) : jamais une cible, sans tour, sans PV. Au lancer, sa ligne reçoit `turn_usage.once["spell_object:placement"]`, la date du tour du lanceur (pose à 18 m ce tour-là, puis 6 m par tour, comptés dans son `budget.moved` au tour du lanceur). `combat_player_view`, supprimée puis recréée (le type de retour change), rend en plus `spell_object boolean`.

**« Dans l'aura de… » sans plan (V4-146, esquisse A, migration `20261211120000_dans_l_aura_de`).** `combat_participants.in_aura_of uuid[]` (défaut `{}`, douze au plus) : les lignes de PJ porteuses d'aura dans l'aura desquelles le MJ a dit cet allié, à la main. Écrite par le MJ seul (route du participant ; le serveur ne garde que des lignes alliées du même combat, jamais elle-même). Le moteur ne la lit que si l'un des deux n'a pas de jeton : posés tous deux, la distance l'emporte (`aurasCovering`, `declared`). `combat_player_view`, supprimée puis recréée, rend en plus `in_aura_of uuid[]` pour un allié (vide pour un adversaire).

**Lecture signée des fiches du combat (V4-128, migration `20261210090000_lecture_signee_des_fiches_du_combat`).** `engine_read_combat_statblocks(p_payload, p_signature)`, `security definer`, même demande signée que `engine_read_combat` (ADR 0041) : rend `(entity_id, data)` des blocs `statblock` des entités participantes du combat. Le moteur s'en sert au nom d'une joueuse (Contresort d'un PNJ au bloc réservé au MJ) ; rien n'en est rendu au client.

**Les pièges du plan au pas (V4-96, ADR 0178, migration `20261217210000_pieges_au_pas`).** `engine_read_combat_traps(p_payload, p_signature)`, `security definer`, même demande signée que `engine_read_combat` : rend `(block_id, entity_id, version, data)` des blocs `traps` du monde de la campagne qui portent un piège posé sur ce combat (`data.traps[].plan.combatId`). `engine_spring_trap(p_payload, p_signature)` (corps signé fermé : `combat_id`, `block_id`, `expected_version`, `trap`, `obstacles`) remplace ce piège dans son bloc (même identifiant, déjà posé sur ce combat, version vérifiée, `version + 1`), écrit la facette `trap:<id>--declenche` pour toute la table et `combats.obstacles`. Aucune table ni politique ne change ; rien n'est rendu au client.

**Le sort d'un monstre en attente (V4-127, sans migration).** Quand le MJ fait lancer un sort à un monstre et qu'un personnage peut le contrer, l'offre `reaction:counterspell:<monstre>` se pose sur la ligne du personnage, et la demande (`{stamp, quoi, cibleIds}`, en JSON) attend sur la ligne du monstre, clé `sort_de_monstre_en_attente` de `turn_usage.once`. Les usages des sorts et des actions d'un monstre restent dans `resources_used` (`spell:<clé>`, clé de la capacité).

**Usages signés d'un participant (V4-127, migration `20261210130000_usages_signes_d_un_participant`).** `engine_set_participant_usage(p_payload, p_signature)`, `security definer`, même demande signée que `apply_engine_change` (ADR 0041) mais à part : écrit seulement `resources_used` (objet d'entiers positifs) et `concentration` (objet ou `null`) d'une ligne d'un combat de la campagne nommée. Le moteur s'en sert quand une joueuse répond au Contresort offert contre le sort d'un monstre, et que le sort part.
**La mort datée (V4-175, ADR 0176, migration `20261216120000_la_mort_datee`).** `combat_participants.zero_hp_at jsonb` (objet ou `null`) : quand la ligne est tombée à 0 PV, `{ combat?: { id, round }, time?: { day, hour, minute } }` (`zDateDeMort`) ; `entity_runtime_state.state.died_at`, même forme, quand la fiche a trois échecs aux jets contre la mort. Posés et effacés par les déclencheurs `stamp_participant_zero_hp` et `stamp_runtime_death` (`security definer`, lecture du combat et de `scene_states` de la même campagne par `app.repere_du_moment`), jamais par le code : une valeur envoyée est remplacée ; une ligne insérée telle quelle (sauvegarde rendue) garde la sienne. `public.engine_raise_dead(p_payload, p_signature)` (`security definer`, demande signée comme `engine_set_participant_usage`) : une fiche (`entity_id`) ou une ligne (`participant_id`) de la campagne nommée revient avec `hp` PV, jets contre la mort à zéro, sans Inconscient. Aucune politique RLS ne change. Migration `20261217160000_mort_dans_la_vue_joueuse` : `combat_player_view` rend en plus `dead` (fiche à trois échecs, créature sans fiche à 0 PV ; jamais pour une ligne masquée) et `died_minutes_ago` (`app.minutes_depuis_la_mort`, le calcul de `minutesDepuisLaMort` ; `null` : moment inconnu), jamais la date elle-même : l'aperçu « dans le délai » (esquisse A).
- Les routes `/api/campaigns/[id]/combats/**` vérifient la même chose avant toute lecture ou écriture (`guardCombatRoute`).
- En solo, le joueur est propriétaire du monde, donc administrateur : rien ne change pour lui.

---

## 12. Sessions et journal d'événements

**C'est la sauvegarde.** Le PDD §15 demande de « reprendre une partie à un état cohérent » : c'est ce journal qui le permet.

**La sauvegarde en un fichier (V3.2-237 à 239, ADR 0140).** Une partie solo s'enregistre dans un fichier : un en-tête (partie, nombre d'actions, dernier événement du journal, version dont elle part) et les lignes exactes de 43 tables, dont la liste, l'ordre d'écriture et les tables laissées dehors vivent dans `src/core/saves/tables.ts` (un test la confronte aux types de la base). La reprise passe par `import_game_save(p_world_id, p_game_id, p_tables jsonb)` (migration `20261208090000_reprendre_une_partie`) : `security invoker`, une transaction, suppression du monde puis réécriture de chaque table sous la RLS de l'appelant. La version dont la partie part est retenue dans `campaigns.table_settings.save_base` (`{ turn, head }`), écrite par la reprise seule. `table_settings.descendue` (V5-74, ADR 0240) garde la date à laquelle la partie en ligne est descendue sur une machine ; ni l'une ni l'autre ne voyage dans la sauvegarde.

```sql
create table sessions (
  id          uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  title       text,
  summary     text,              -- résumé glissant, réinjecté dans le contexte IA
  started_at  timestamptz not null default now(),
  ended_at    timestamptz
);

create table session_events (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid not null references sessions(id) on delete cascade,
  seq           int not null,
  kind          text not null check (kind in
                  ('player_action','narration','roll','rule_application',
                   'world_update','note','system')),
  actor         text not null check (actor in ('player','gm','ai','system')),
  actor_user_id uuid references auth.users(id),
  payload       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  unique (session_id, seq)
);

create index session_events_session_idx on session_events (session_id, seq desc);
```

Journal en **ajout seul**. Annuler un tour ne supprime rien : on ajoute un événement de compensation. C'est ce qui permet de reconstruire l'état, de déboguer une partie solo, et d'auditer ce que l'IA a réellement fait.

**V3.2-94 — les quêtes du solo (ADR 0128).** Deux formes d'événement `world_update` : `quest_offer` `{ block_id, entity_id, title, giver_name, objectives[], reward_text }`, la carte d'une offre dans le fil ; `quest_change` `{ block_id, entity_id, title, from, to, decision? }`, un changement d'état (`decision` : `accepted` ou `refused` pour la réponse à une offre). Un événement qui change un bloc `quest` porte aussi `quest_before` `{ block_id, data }`, le bloc d'avant, que « Annuler ce tour » remet. L'état d'une offre se lit dans le journal (`etatDesOffres`), jamais stocké. V3.2-95 : `quest_change` porte aussi `objective_id` (une étape cochée) ou `reason` (`donneur_mort`, `delai_passe` pour un échec) ; le bilan d'une partie se lit dans ces événements (`bilanDesQuetes`). V3.2-116 : `quest_offer` porte aussi `budget_po` et `stakes`, ce que le donneur peut payer, tiré une fois à l'offre : un secret du MJ que le fil ne lit jamais ; `quest_negotiation` `{ block_id, outcome, amount, reward_text }` dit l'issue d'une négociation (`accord`, `maintenue`, `vexe`) et le texte des récompenses qui remplace celui de la carte. La somme convenue est une récompense `grant` en pièces d'or (`id = negociee`) du bloc `quest`, qui peut aussi n'avoir aucun donneur (`giver = null`, une annonce). **V4-24** : `quest_change` d'une étape porte `objective_ids[]` (les étapes cochées ; `actor` = `player` quand la personne qui joue l'a cochée). Une étape du bloc `quest` peut porter `check` : `have_item`, `npc_dead`, `reach_location`, `talked_to`, `item_given`, `threat_destroyed`, `intrigue_foiled` ; jamais un nom ni un identifiant secret.

**V3-F2 — annuler un tour du solo.** Le premier événement d'un tour (`player_action` ou `roll` d'acteur `player`) porte `payload.undo_before` : `{ entity_id, runtime, scene }`, l'état de jeu du personnage et la scène relevés avant ce que le tour applique. L'annulation (`turnUndo.ts`, réservée au MJ de la campagne solo) écrit un événement `system` dont `payload.undo_turn` vaut `{ event_ids, from_seq, reverted }` : les événements défaits restent, le fil et le contexte du modèle les écartent. Elle restaure l'état relevé, retire les effets posés depuis, les découvertes dont `source_event_id` est dans le tour, met à la corbeille les fiches nées automatiquement et passe leurs propositions (et celles en attente) à `ai_proposals.status = 'reverted'` (migration `20261117120000_ai_proposals_reverted`).

**V3.1-149 (ADR 0070) — les chiffres du MJ à part.** Un événement `combat` se lit par l'administrateur du monde et son auteur ; les autres genres par tout membre. Insérer : membre ; modifier, supprimer : administrateur. Le numéro suivant : `public.next_session_event_seq(p_session)`.

```sql
create table session_event_gm_details (
  event_id   uuid primary key references session_events(id) on delete cascade,
  payload    jsonb not null,   -- recouvre `session_events.payload` clé par clé, pour le MJ
  created_at timestamptz not null default now()
);
-- RLS : lecture et écriture par app.is_world_admin (lecture aussi par le superadmin).
```

### 12.0 bis Jeu à distance (ADR 0103)

Le fil d'une partie à distance EST le journal de session : le MJ humain y écrit en `narration` / `gm` (`payload.text`), un joueur en `player_action` / `player`.

```sql
alter table session_events add column visible_to uuid[];  -- null = toute la table ; liste = ces joueurs ; '{}' = le MJ seul
-- + l'administrateur du monde et l'auteur lisent toujours.

create table roll_requests (
  id uuid primary key, campaign_id uuid not null, session_id uuid not null,
  event_id uuid,                 -- le message du MJ qui porte la demande
  author_user_id uuid not null default auth.uid(),
  target_user_id uuid not null,  -- le joueur qui répond
  target_entity_id uuid,         -- son personnage, pour le bonus
  check_kind text not null check (check_kind in ('skill','ability','save')),
  check_key text not null, label text not null,
  advantage text not null default 'none' check (advantage in ('none','advantage','disadvantage')),
  dc_shown int,                  -- le DD annoncé ; nul quand il est caché
  status text not null default 'pending' check (status in ('pending','answered','cancelled')),
  natural_roll int, total int, by_hand boolean, answer_event_id uuid,
  created_at timestamptz not null default now(), answered_at timestamptz
);
create table roll_request_gm_details (request_id uuid primary key references roll_requests(id) on delete cascade, dc int not null);
create table session_reads (session_id uuid, user_id uuid, last_seq int not null default 0, updated_at timestamptz, primary key (session_id, user_id));
```

RLS :
- `session_events` : lecture selon `visible_to` (plus l'administrateur et l'auteur). Insertion : `actor_user_id` nul ou soi-même ; `narration` / `gm` réservé à l'administrateur ; un joueur ne restreint qu'au MJ (`'{}'`).
- `roll_requests` : lecture par les membres du monde (« Lyra doit lancer ») ; création, modification, suppression par l'administrateur. La réponse passe par `public.answer_roll_request(p_request, p_natural, p_total, p_by_hand, p_answer_event)`, le joueur visé seul, une fois.
- `roll_request_gm_details` : l'administrateur seul (le DD caché ne part jamais chez le joueur).
- `session_reads` : sa propre ligne seulement.
- Temps réel : `session_events` et `roll_requests` sont publiés ; Realtime applique la RLS.

La façon de jouer (`table`, `remote`, `both`) vit dans `campaigns.table_settings.play_style`.

### 12.0 Chat de campagne (V2-M12/M13, V3.1-22, ADR 0038)

```sql
create table campaign_chat_messages (
  id             uuid primary key default gen_random_uuid(),
  campaign_id    uuid not null references campaigns(id) on delete cascade,
  sender_id      uuid not null references auth.users(id) on delete cascade,
  thread_user_id uuid references auth.users(id),   -- null = salon de table ; sinon le joueur du fil privé
  related_entity_id uuid references entities(id) on delete set null, -- ancienne « Demande de modification », plus écrite ni lue
  body           text not null check (char_length(body) between 1 and 2000),
  created_at     timestamptz not null default now()
);
create table campaign_chat_reads (
  campaign_id    uuid not null references campaigns(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  thread_user_id uuid references auth.users(id),   -- null = le salon
  last_read_at   timestamptz not null default now()
);
create unique index campaign_chat_reads_key on campaign_chat_reads (campaign_id, user_id, thread_user_id) nulls not distinct;
```

RLS : le salon se lit et s'écrit par tout membre de la campagne (`campaign_members`) et l'administrateur du monde ; un fil privé par son joueur et le MJ ; on n'écrit qu'à son nom. Les jets ne sont jamais recopiés en message : le salon lit `dice_rolls` et les intercale par l'heure.

### 12.1 État de jeu

Ni build, ni valeur dérivée : ce qui change à chaque tour et dépend de la campagne.

```sql
create table entity_runtime_state (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references entities(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete cascade,  -- null = état hors partie
  state       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create unique index runtime_state_uniq on entity_runtime_state
  (entity_id, coalesce(campaign_id, '00000000-0000-0000-0000-000000000000'::uuid));
```

Contenu : points de vie courants et temporaires, dés de vie, épuisement, expérience, usages de ressources, emplacements de sorts consommés, conditions, jets de sauvegarde contre la mort, harmonisation, et (V3.1-119) `choices_to_refresh`, les choix qu'un repos a rouverts et qui attendent une réponse.

**La pratique (V5-20, ADR 0223, aucune migration).** `state.practice`, facultatif : `{ hours: { <clé de compétence>: heures }, day?: { key, hours } }`. Les heures d'une entité dont le ruleset est `sans_classes`, jamais un niveau (règle 16) ; `day` compte les heures déjà créditées dans la journée de jeu (huit au plus). `aged?: { age, day, hours? }` (V5-28) : l'âge au dernier compte, le jour de scène où il a été fait, et les heures d'alors pour qui oublie. `last?` (V5-27) : d'où viennent les vingt-quatre dernières entrées (`{ key, hours, from, day }`), pour la fiche seule. Écrit par le moteur après un jet, un entraînement ou une année, et par le MJ (`/actions/practice`). Absent partout ailleurs.

**La foi en jeu (V5-34, aucune migration).** `state.faith`, facultatif (`src/core/schemas/foi.ts`) : `{ of, creed: { facts, ways }, points, acts, pilgrimages }`. `of` nomme la foi où ces points furent gagnés ; `creed` garde de quoi en relire la doctrine, relevé au dernier rite ; `points` est la Faveur qui reste ; `acts` date chaque acte (une fois par jour), `pilgrimages` donne l'année du dernier pèlerinage par lieu. La Ferveur vit dans `state.practice` ; le maximum de Faveur et ce que la foi pense d'un acte se recalculent (règle 16). Écrit par le moteur après un acte ou une prière, et par `/actions/faith`.

**Le pacte (V5-35, aucune migration).** `state.pact`, facultatif (`src/core/schemas/pacte.ts`) : `{ power: { kind, name, source }, points, debt, served, ended?, betrayed }`. `power.source` cite la puissance du résumé d'histoire, ou commence par `table:` quand le MJ l'a nommée ; elle ne part jamais au client. `points` est le crédit qui reste ; `debt` porte son poids, son échéance (jour de jeu, `null` à la table), puis la graine de l'intrigue et la quête qui la réclament ; `betrayed` garde les puissances à qui un service fut refusé. Le Lien vit dans `state.practice`. Écrit par le moteur pendant et après le tour solo, et par `/actions/pact`.

Séparer cette table permet au même personnage d'exister dans deux campagnes sans que ses points de vie se mélangent, et évite qu'une fiche de wiki soit modifiée quarante fois par séance.

**Droits** (V3.1-108, ADR 0043) : lecture par tout membre du monde ; écriture de `entity_runtime_state` et `entity_active_effects` par `app.can_edit_entity(entity_id)` seulement (administrateur du monde, joueuse qui a revendiqué ce PJ, octroi). Un lecteur sans droit voit l'état de départ calculé, jamais enregistré (route de la fiche).

### 12.1 bis Changements signés du moteur (V3.1-104, ADR 0041)

```sql
create schema app_private;                 -- aucun droit pour anon ni authenticated
create table app_private.engine_signing_keys (
  id     text primary key,                 -- l'identifiant envoyé dans le changement
  secret bytea not null,                   -- 32 octets au moins
  active boolean not null default true     -- deux actives à la fois : rotation
);
create table app_private.engine_change_nonces (
  nonce   uuid primary key,                -- un changement ne se rejoue pas
  seen_at timestamptz not null default now()
);
-- public.apply_engine_change(p_payload text, p_signature text), security definer
```

Le moteur écrit au nom d'un joueur ce que le joueur n'a pas le droit d'écrire (PV et états d'un adversaire, ou d'un autre PJ) par un **changement signé** : un objet fermé `{ key_id, nonce, issued_at, campaign_id, changes: [{ kind: "participant" | "runtime", id, hp?, temp_hp?, conditions? }] }`, sérialisé sous forme canonique (clés triées, `canonicalJson`) et signé en HMAC-SHA256 par le serveur. La fonction recalcule l'HMAC sur le **texte reçu** (pas sur un `jsonb`, qui réordonne ses clés), puis refuse une clé inconnue ou inactive, une signature fausse, un `issued_at` à plus de 60 s, un `nonce` déjà vu, une clé hors liste, une ligne hors de la campagne nommée. Tout ou rien, dans une transaction ; les `nonce` de plus d'une heure sont purgés. Migration `20261031120000_engine_signed_changes`.

**Lecture signée (V3.1-107, ADR 0069).** `public.engine_read_combat(p_payload text, p_signature text)` rend les participants d'un combat de la campagne nommée, à une demande `{ key_id, nonce, issued_at, campaign_id, combat_id }` signée de la même façon (mêmes refus, table de `nonce` commune ; une demande d'écriture ne passe pas pour une lecture). Le moteur lit ainsi la cible d'un joueur, qui ne lit pas `combat_participants` (ADR 0040). Migration `20261101090000_engine_signed_read`.

### 12.2 Effets actifs

```sql
create table entity_active_effects (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references entities(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  source_kind text not null check (source_kind in ('spell','condition','item','custom')),
  source_key  text,
  label       text not null,
  modifiers   jsonb not null default '[]'::jsonb,
  duration    jsonb not null default '{}'::jsonb,
  applied_at_event uuid references session_events(id),
  expires_at_event uuid references session_events(id),
  created_at  timestamptz not null default now()
);

create index active_effects_entity_idx on entity_active_effects (entity_id, campaign_id);
```

**Sorts à sauvegarde d'une joueuse (V3.1-200, ADR 0099, migration `20261108120001_player_save_requests`, d'abord numérotée `20261108120000` comme `combat_positions`, renommée par V3.2-265).** `apply_engine_change` gagne le genre `save_request` : `id` (la nouvelle demande), `request` = `{ combat_id, target_id, label, ability, dc, effect, origin_roll_id }`, fermé. La fonction insère dans `save_requests` à la place de la joueuse (la RLS d'insertion reste MJ) : la cible doit être un participant d'un combat de la campagne nommée ; `target_entity_id` et `target_user_id` sont déduits de la ligne de combat et de `campaign_characters`, `author_user_id` est l'appelant.

**Règles jouables (V3.1-130, ADR 0060 §3 et 0073, migration `20261103130000_active_effects_feature_and_instances`).** `source_kind` accepte `feature` (un effet posé par une règle) ; `payload jsonb` (objet) reçoit la description validée par Zod (`zStoredEffectPayload` : effet, activation, source, états, fins, concentration, jeton, round de pose) ; `duration` le temps restant (`zStoredEffectDuration` : rounds restants, fin de tour, jusqu'au repos) ; `modifiers` les modificateurs **déclarés**, recalculés par `characterSheet()` en couche 7. Le porteur est **une entité** (`entity_id`, un PJ, en combat ou non) **ou une instance de combat** (`combat_participant_id`, supprimée avec elle) — exactement l'un des deux (`num_nonnulls = 1`). Droits : une ligne d'entité suit `app.can_edit_entity` ; une ligne d'instance se lit et s'écrit par l'administrateur du monde seulement (politique `entity_active_effects_participant`, l'instance doit être d'un combat de la même campagne). Au nom d'un joueur : `apply_engine_change` gagne `effect_add` (`bearer` `participant` ou `entity`, `effect` = `{ label, source_key, modifiers, duration, payload }`) et `effect_remove` ; `engine_read_combat_effects` rend au moteur les effets du combat et des fiches de la campagne, sur une demande signée (même forme qu'`engine_read_combat`). L'expiration (bascule de tour, dégâts subis, concentration rompue, repos) est décidée par le noyau (`expireEffects`) et appliquée par `effectExpiry.ts` ; un effet retiré emporte ses états et se journalise.

La durée est ancrée sur des **événements de session**, pas sur des horodatages. « Trois rounds » n'a aucun sens en temps réel, et une partie qui reprend trois semaines plus tard doit retrouver ses effets intacts.


**Afflictions prises à son insu (V4-94, choix A de l'auteur, migration `20261214120000_secrets_des_afflictions`).** Un poison ou une maladie est un effet actif dont le `payload` porte `affliction` (`zEtatDAffliction`) : aucune colonne. Quand le porteur l'ignore, la ligne d'effet n'en garde que le déguisement (`{ cle: "mal", famille, ignore: true, dormante? }`, libellé « Un mal inconnu » : `effectToRow` l'impose) ; le vrai état va dans `affliction_secrets` :

```sql
create table affliction_secrets (
  effect_id    uuid primary key references entity_active_effects(id) on delete cascade,
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  label        text not null,            -- le vrai nom, pour le MJ
  affliction   jsonb not null,           -- le vrai état (zEtatDAffliction)
  updated_at   timestamptz not null default now()
);
```

Droits : lecture et écriture par qui mène la partie seulement (`app.is_world_admin` du monde de la partie, ou rôle `gm` de la partie) ; un secret ne se pose que sur un effet de sa partie. Le serveur rejoint le secret aux effets lus (`afflictionsSecretes.ts`, une lecture de plus seulement s'il y a un déguisement) ; un geste lancé par une joueuse ne voit que le déguisement, et le mal avance au prochain geste du MJ.


**Le savoir vendu (V4-275, sans migration).** Champ optionnel de la scène (`scene_states.state.savoir`, `zRegistreDuSavoir`) : `ventes` (80 au plus), `depenses` (60) et `recettes` (40, clés de règle). Le renom n'y est jamais écrit. L'acheteur retient le fait par `npc_knowledge`, facette `sold:<clé>`.

**La foi en vue (V5-80, sans migration).** Champ optionnel de la scène (`scene_states.state.foiEnVue`, `zFoiEnVue`), par personnage : la foi et de quoi en relire la doctrine (`of`, `creed`), le signe porté (`signe`), qui la connaît et depuis quel jour (`sus`, 300 au plus), et les villes où on l'a vue (`villes` : premier jour, témoins). Jamais envoyé tel quel au client. `history_present.worship` et `present.worship` (`1`, facultatif) disent qu'une foi se juge ici à ses rites.

**Le ciel appelé et les oublis (V5-40, sans migration).** Champs optionnels de la scène (`scene_states.state`) : `ciel` (le temps qu'un sort a posé : `ciel`, `lieuId`, `jusquA` en minutes de l'horloge, qui l'a lancé, par quel sort, et s'il tient par concentration) et `oublis` (60 au plus : `knowerId` et `cle`, la facette ou l'affirmation que ce PNJ ne sait plus du personnage ; la ligne de `npc_knowledge` reste, qui lit l'écarte).

**Les bêtes et la viande (V4-78, sans migration).** Champs optionnels de la scène (`scene_states.state`) : `betes` (les créatures du combat qui sont des bêtes, leur espèce et leur contrée), `carcasses` (douze au plus : espèce, lieu, jour, kilos restants, peau), et `proie` sur l'esprit d'un combattant qui ne cherche qu'à fuir. Dans le bloc `inventory`, `wild.fresh_until` est le dernier jour où une viande ou un poisson se mange, et l'usage `hide` marque une peau.

**Objets inconnus (V4-95, « Compléter d'abord » de l'auteur, migration `20261217200000_secrets_des_objets_inconnus`).** Une ligne du bloc `inventory` peut porter `identified: false` (objet magique pas encore identifié) et `curse_known: true` (sa malédiction est connue). La ligne ne garde alors que ce qu'on voit de l'objet (son objet de base, ou une apparence : « Fiole au contenu inconnu ») ; sa vraie identité est rangée à part : V4-407 : un objet assemblé (`made`) se découvre par morceaux dans la ligne même, sans secret à part en solo : `known` et `seen` (au plus 2 manifestations) sur chaque propriété, `read` sur l'inscription ; V4-410 : `deeds` (douze faits au plus : `year`, `kind`, `ref`, et `lived` quand le personnage l'a vécu), `named` (le nom vient d'un fait vécu, il se voit sans rien lire), `page` (l'entité du wiki de l'objet) et `since` (l'année où l'on a commencé à le porter), et le réglage de partie `eveils` (`none`, `rare` par défaut, `common`) ; V4-411 : `base` (`crown`, `signet`), la base d'un artefact qu'aucune fiche de règle ne porte (la ligne n'a alors qu'un `label`), et `set` (`id` de l'État, `name`, `size`, `piece`, `purpose`), la panoplie dont il est une pièce ; V4-430 : `gem` (`kind`, `cut` : `cracked`, `rough`, `cut`, `fine` ou `perfect`, et `prop`, sa propriété), la gemme de son chaton ; une gemme hors de tout objet est une ligne à elle seule, avec un `label` et ce même `gem` ; `lore`, à la racine du bloc `inventory`, liste les propriétés que ce personnage a reconnues un jour. `lore` se déduit à chaque écriture ; celui que renvoie le navigateur ne compte pas. Sans migration.

```sql
create table inventory_item_secrets (
  entity_id   uuid not null references entities(id) on delete cascade,
  item_id     text not null,             -- l'id de la ligne du sac
  secret      jsonb not null,            -- { ref?, label?, magic?, spell? }
  updated_at  timestamptz not null default now(),
  primary key (entity_id, item_id)
);
```

Droits : lecture et écriture par le MJ du monde de la fiche seulement (`app.is_world_admin`). Le serveur réunit le secret à la ligne pour le MJ d'une table, et l'y range quand il coche « inconnu de… ». La fonction `public.reveal_inventory_item(p_block_id, p_item_id)` (`security definer`, vérifie `app.can_edit_entity`) remet l'identité dans la ligne, monte la version du bloc et efface le secret d'un seul geste ; le serveur l'appelle après la règle (Repos court, Identification, gorgée, objet qu'on enfile ou auquel on se lie). Un appel direct dévoile l'objet dans le sac : on ne lit pas le secret sans le révéler. En solo, la personne qui joue est MJ de son monde : la barrière ne la vise pas.
---

## 13. Découvertes — le wiki progressif

```sql
create table entity_discoveries (
  id            uuid primary key default gen_random_uuid(),
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  entity_id     uuid not null references entities(id) on delete cascade,
  user_id       uuid references auth.users(id),   -- null = toute la table le sait
  detail_level  text not null default 'known'
                  check (detail_level in ('mentioned','known','detailed')),
  discovered_at timestamptz not null default now(),
  source_event_id uuid references session_events(id)
);

create unique index entity_discoveries_uniq on entity_discoveries
  (campaign_id, entity_id, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid));
```

`detail_level` distingue « le joueur a entendu ce nom » de « le joueur a lu la fiche ». C'est ce qui permet à l'IA de dire « un nom qui ne vous dit rien » plutôt que de tout révéler.

### 13.1 Les facettes découvertes (V3.2-49, ADR 0118)

`entity_facet_discoveries (id, campaign_id, entity_id, user_id null, facet, source_event_id, discovered_at)`, migration `20261127150000_indices_decouverts`. Une ligne par détail d'un PNJ qu'une partie a découvert : `ability:<clé>`, `ac`, `hp`, `speed`, `action:<rang>`, `trait:<rang>`, `item:<id d'objet>`, `purse`, `speech` (V3.2-64 : la façon de parler du bloc `personality`, entendue), et V3.2-63 les facettes de psyché `pole:<clé>`, `worldview:<clé>`, `aspiration:<id>`, `line:<rang>`, `limit:<rang>` (`src/core/psyche/psycheDecouverte.ts`), et V4-47 sur une ville `law:<délit>` (une loi apprise) (`check` sur la forme ; `src/core/rules/facets.ts`). `user_id` nul : toute la table le sait. Index unique (partie, entité, facette, personne). RLS : lecture par le MJ du monde, ou par un membre de la partie pour les lignes de toute la table et les siennes ; ajout et retrait par le MJ du monde ou le MJ de la partie ; aucune mise à jour. La vue joueur des blocs `statblock` et `inventory` se construit côté serveur à partir de ces facettes (`readNpcPlayerViews`) ; les objets portés et non cachés (`concealed`) sont découverts dès qu'on partage la pièce du PNJ. V3.2-62 : une attaque ciblée révèle `ac` (liée au tour) ; la vue affichée (`readNpcDisplayView`) ne montre jamais `hp`, dit la CA estimée d'après l'armure vue tant que `ac` est inconnue, et la bourse en un mot.

**`public.npc_player_view(p_campaign, p_entity) → jsonb`** (migration `20261128120000_indices_a_table`, V3.2-87) : à une table, une joueuse ne lit pas les blocs du MJ ; cette fonction `security definer` construit en base la même vue que `playerViewOfStatblock` et `playerViewOfInventory` (`{ sheet, gear }`), avec les seules facettes de toute la table et de l'appelant. Elle rend `null` hors de la partie ou pour un PNJ d'un autre monde. Appelable par tout compte connecté : elle ne rend jamais un bloc entier.

`npc_knowledge (id, campaign_id, knower_entity_id, subject_entity_id, facet null, claim null, is_true, source, told_by_entity_id null, source_event_id, learned_at)`, migration `20261128100000_savoir_des_pnj` (ADR 0122, V3.2-80). Le miroir de la table précédente : ce qu'un PNJ (`knower`) sait du personnage joué (`subject`), dans une partie. Une facette (même grammaire) ou une affirmation en mots (`claim`, 300 caractères au plus), au moins l'une des deux ; `claim` est ce que le PNJ en retient, figé quand il l'apprend. `is_true` faux : une rumeur fausse. `source` : `observation` (vu, ou jet réussi), `told` (de `told_by_entity_id`), `rumour`. Index unique (partie, PNJ, sujet, facette) quand la facette existe. RLS : lecture, ajout et retrait par le MJ du monde ou le MJ de la partie seulement ; aucune mise à jour. La personne qui joue à une table ne la lit jamais ; la narration solo la reçoit dans la partie réservée au MJ (ADR 0117).

`life_agenda (id, campaign_id, who_entity_id null, who_seed null, kind, place_entity_id null, starts_at, ends_at null, reason, source, proposal_id null, created_at)`, migration `20261129170000_agenda_de_la_vie` (V3.2-32, `specs/vie-du-monde.md` §5.1). L'agenda d'une partie : les exceptions datées qui écrasent la routine d'une personne. Qui : une entité ou la graine d'une personne calculée, exactement l'une des deux. `kind` : `agenda` (un rendez-vous dans `place_entity_id`, une journée au plus), `prison`, `injured` ou `fled` (un état ; sans fin, jusqu'à nouvel ordre). `starts_at` et `ends_at` en heures absolues de l'horloge de la partie (`jour × 24 + heure`), fin exclue. `source` : `ai` (proposé par la narration, `proposal_id` vers la ligne `ai_proposals` `set_agenda`), `gm` (saisie à la main), `event` (V3.2-34). Une ligne passée s'efface à l'inscription suivante ; la scène garde les lignes utiles (`scene.life.agenda`), lues au changement de lieu. RLS : lecture, ajout et retrait par le MJ du monde ou le MJ de la partie seulement ; aucune mise à jour. La même migration ajoute `set_agenda` à `ai_proposals.kind`.

---

## 14. Jets de dés

```sql
create table dice_rolls (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid references sessions(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  expression  text not null,          -- '1d20+5', trace lisible
  ast         jsonb not null,
  context     jsonb not null default '{}'::jsonb,
  result      int not null,
  detail      jsonb not null,         -- tirages, avantage, relances
  rolled_by   text not null check (rolled_by in ('player','gm','ai','system')),
  seed_step   bigint,
  created_at  timestamptz not null default now()
);
```

**Aucun dé n'est jamais lancé par un modèle d'IA.** Un LLM ne produit pas de hasard uniforme ; il produit du texte qui y ressemble. Le serveur lance, l'IA raconte le résultat.

**Attribution (V3.1-89, ADR 0064).** Deux colonnes ajoutées par `20261014090000_dice_rolls_attribution.sql` :

```sql
rolled_by_user_id uuid default auth.uid() references auth.users(id) on delete set null,  -- posé par la base
entity_id         uuid references entities(id) on delete set null                        -- le personnage du jet
```

`detail` porte en plus `kind` (`attack`, `damage`, `check`, `save`, `spell`, `heal`, `free`) et, pour un jet de d20, `naturalD20` (le dé gardé, 1 à 20). La politique `dice_rolls_insert` refuse un `rolled_by_user_id` autre que `auth.uid()` et un `entity_id` hors du monde de la campagne ou que l'auteur ne peut pas modifier (`app.can_edit_entity`). Les jets antérieurs gardent les deux colonnes nulles et sont exclus des statistiques ; les jets non publics n'y entrent jamais.

**Visibilité et outil de dés (V3.1-33, ADR 0035, 0038).** `visibility_level` vaut `public` (tout membre), `gm` (le MJ seul) ou `roller` (migration `20261017170000_dice_rolls_roller_visibility.sql` : le lanceur — `rolled_by_user_id` — et le MJ). Un jet secret du MJ s'écrit `gm`, celui d'un joueur `roller` ; `dice_rolls_select` et `dice_rolls_insert` le filtrent, Realtime compris. Le jet de l'outil (`POST /api/campaigns/[id]/dice-rolls`) porte en plus un modificateur, l'avantage (`2d20kh1` / `2d20kl1`, un seul d20 dans la réserve) et un libellé (`detail.what`). Un « DD privé » du MJ n'est jamais écrit : `detail.dc` est nul et `detail.dcPrivate` vaut `true` (les joueurs lisent « contre DD ? ») ; seule la réponse au MJ porte la valeur.

```sql
create table player_title_tiers (            -- réglages de la plateforme, pas des règles
  id, family ('luck','bad_luck','purse','favorite_action'), position,
  range_from numeric, range_to numeric,      -- bornes du ratio, pour les familles à seuil
  action_kind ('sneak_attack','attack','spell','heal','check'),  -- seulement pour favorite_action
  name, template, icon_key, color_token, updated_at
);
```

Lecture pour tout compte connecté, écriture superadmin. La forme d'une ligne est validée par `zPlayerTitleTier` (`src/core/stats/titleTiers.ts`). Dans `template`, une partie entre crochets est facultative (V3.2-99) : « [ ; record : {record} dégâts] » disparaît entière quand l'une de ses variables manque (`renderTemplate`) ; la migration `20261128190000_titres_record_facultatif` passe les paliers d'action préférée restés au texte d'origine à cette forme.

---

## 15. Historique du wiki

```sql
create table entity_revisions (
  id              uuid primary key default gen_random_uuid(),
  entity_id       uuid not null references entities(id) on delete cascade,
  revision_number int not null,
  snapshot        jsonb not null,   -- entité + blocs, en entier
  change_source   text not null check (change_source in ('user','ai','import','system')),
  change_note     text,
  changed_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  unique (entity_id, revision_number)
);
```

Snapshot complet plutôt que diff : simple, robuste, et le volume est négligeable au regard du coût d'une reconstruction de diff bugguée.

Parce que l'instantané contient les blocs réservés au MJ, sa lecture est réservée au MJ du monde, au superadmin et à qui peut modifier la fiche (migration `20261124130000`, ADR 0105) : jamais à tout membre.

---

## 16. IA : propositions, contexte, quotas

### 16.1 Le contexte est borné par l'audience de la sortie

| Destinataire de la sortie | Contexte autorisé |
|---|---|
| MJ humain | tout, sans filtre |
| Joueur en campagne | ce que ce joueur peut voir, rien d'autre |
| Joueur en solo | tout — il est aussi propriétaire du monde |
| Contenu public | `public` uniquement |

En campagne, un modèle qui a lu les blocs `gm` laisse l'intrigue transparaître dans une formulation, sans même « désobéir ».

### 16.2 `ai_proposals` — l'IA n'écrit jamais directement

```sql
create table ai_proposals (
  id               uuid primary key default gen_random_uuid(),
  campaign_id      uuid references campaigns(id) on delete cascade,
  world_id         uuid not null references worlds(id) on delete cascade,
  session_event_id uuid references session_events(id),
  kind             text not null check (kind in
                     ('create_entity','update_entity','create_block','update_block',
                      'create_relation','set_discovery','update_mechanical','set_agenda',
                      'set_attitude','set_deed','set_title','set_rule_blocks')),
  target_entity_id uuid references entities(id),
  payload          jsonb not null,
  status           text not null default 'pending'
                     check (status in ('pending','applied','rejected','failed','reverted')),
  validation_errors jsonb,
  auto_applied     boolean not null default false,
  reviewed_by      uuid references auth.users(id),
  applied_at       timestamptz,
  created_at       timestamptz not null default now()
);

create index ai_proposals_pending_idx on ai_proposals (world_id, status) where status = 'pending';
```

**V3.2-270 — `set_rule_blocks`** (migration `20261208150000_briques_proposees`) : les briques jouables d'une règle proposées depuis son texte. `campaign_id` et `target_entity_id` nuls (une règle n'est pas une entité) ; `payload` : `{ entryKey, blocks: { resources?, activation?, coverage? }, applied? }`, `applied` étant ce que la personne a réellement écrit quand elle a corrigé. Une proposition qui n'a pas tenu après deux tentatives est rangée `failed`, ses erreurs dans `validation_errors`.

Chaîne obligatoire : sortie structurée (appel d'outil) → validation Zod → validation métier → `ai_proposals` → application transactionnelle (mutation + `session_event` + `entity_revision`).

**Garde-fou anti-hallucination le plus efficace :** l'IA ne peut référencer que des identifiants explicitement fournis dans le contexte du tour. Tout identifiant inventé fait échouer la validation.

### 16.3 `ai_usage_log`

```sql
create table ai_usage_log (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references auth.users(id),
  campaign_id   uuid references campaigns(id) on delete set null,
  purpose       text not null,   -- 'solo_turn','solo_classify','generate_npc','structure_rule','embed','summarize'
  model         text not null,
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  cached_tokens int not null default 0,
  cost_micros   bigint not null default 0,
  created_at    timestamptz not null default now()
);

create index ai_usage_user_idx on ai_usage_log (user_id, created_at desc);
```

À créer dès le premier appel d'API, pas quand la facture surprend.

---

## 17. RAG : chunks et file d'embeddings

```sql
create table chunks (
  id            uuid primary key default gen_random_uuid(),
  world_id      uuid not null references worlds(id) on delete cascade,
  source_kind   text not null check (source_kind in
                  ('entity_summary','narrative_segment','block','ruleset_entry','session_summary')),
  source_id     uuid not null,
  content       text not null,
  content_hash  text not null,
  token_count   int,
  visibility_level text not null default 'public'
    check (visibility_level in ('public','players','gm','campaign','user','private')),
  visibility_scope_id uuid,
  embedding       vector(1024),
  embedding_model text,
  embedded_at     timestamptz,
  created_at      timestamptz not null default now(),
  unique (source_kind, source_id, content_hash)
);

create index chunks_embedding_idx on chunks using hnsw (embedding vector_cosine_ops);
create index chunks_world_idx     on chunks (world_id, source_kind);
create index chunks_pending_idx   on chunks (world_id) where embedding is null;

create table embedding_queue (
  id          bigserial primary key,
  chunk_id    uuid not null references chunks(id) on delete cascade,
  attempts    int not null default 0,
  last_error  text,
  enqueued_at timestamptz not null default now()
);
```

- **`vector(1024)`** correspond aux modèles Voyage. L'API Claude ne fournit pas d'endpoint d'embeddings. La dimension est figée dans le schéma ; `embedding_model` permet une cohabitation le temps d'une migration.
- **Le chunking est déjà fait par le modèle de données** : un chunk = un segment, un bloc, une entrée de règle. Granularité de sens, et visibilité héritée de la source.
- **La visibilité est recopiée sur le chunk.** Sinon la recherche vectorielle contourne toutes les permissions — faille classique des RAG maison.
- **Jamais d'appel d'embedding dans la transaction d'écriture.** Trigger vers `embedding_queue`, job qui la vide.
- **`content_hash`** évite de re-facturer un texte inchangé.

**Ce qui est codé (V3.2-261, ADR 0143, migration `20261208120000_rag_du_wiki`).**
- **Dimension 1024, modèle de référence `bge-m3`** (local, multilingue). Un vecteur d'une autre taille est refusé. La recherche ne compare qu'avec les vecteurs du modèle qui encode la question (`embedding_model`).
- **Ce qui est indexé** : les paragraphes des blocs `text`, regroupés par voisins de même visibilité (≈ 1 200 caractères au plus), préfixés du nom de la fiche (`src/core/rag/chunks.ts`). `source_kind = 'narrative_segment'`, `source_id` = **le bloc**. Jamais un paragraphe dissimulé (ADR 0122) ni `private`, ni une fiche du cahier ou système. `entity_summary` n'est plus produit (le résumé a quitté `entities`).
- **La visibilité d'un chunk est celle commune au bloc et au paragraphe** (`visibiliteCommune`) : un paragraphe public d'un bloc MJ donne un chunk `gm`. Quand aucun niveau ne dit l'intersection (paragraphe `campaign` dans un bloc `gm`), le passage n'est pas indexé. La recherche revérifie en plus le bloc vivant et le lecteur (`keepVisibleChunks`).
- **Écriture réservée aux administrateurs du monde** (`app.is_world_admin` sur insert, update, delete de `chunks` et `embedding_queue`) : une joueuse ne glisse pas de passage dans l'index. Lecture inchangée.
- **La file** : le déclencheur `chunks_enqueue_embedding` (`after insert`, `security invoker`) met chaque chunk sans vecteur dans `embedding_queue`. Un pas d'indexation (`indexWorldStep`, après chaque tour solo, par `after`) synchronise l'index avec le wiki (repère : le dernier chunk écrit) puis encode seize chunks ; un échec compte un essai (cinq au plus).
- **`public.match_chunks(p_world_id, p_query vector(1024), p_model, p_limit)`**, `security invoker` : les plus proches d'un monde, distance exacte sans l'index HNSW (partagé entre tous les mondes copiés, il filtrerait mal par monde), 64 au plus.

---

## 18. Fichiers et partage

```sql
create table assets (
  id           uuid primary key default gen_random_uuid(),
  world_id     uuid not null references worlds(id) on delete cascade,
  storage_path text not null unique,
  mime_type    text not null,
  byte_size    bigint not null,
  width        int,
  height       int,
  alt_text     text,
  visibility_level text not null default 'public'
    check (visibility_level in ('public','players','gm','campaign','user','private')),
  visibility_scope_id uuid,
  uploaded_by  uuid references auth.users(id),
  created_at   timestamptz not null default now()
);

create table share_links (
  id          uuid primary key default gen_random_uuid(),
  world_id    uuid not null references worlds(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete cascade,
  token_hash  text not null unique,      -- SHA-256 du jeton, utilisé pour la résolution (resolve_share_link)
  token       text,                      -- jeton en clair (migration 20260826180001, décision explicite) — voir note ci-dessous
  scope       text not null check (scope in ('public_only','players')),
  expires_at  timestamptz,
  revoked_at  timestamptz,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);
```

**Ruleset personnel** (ADR 0194, migration `20261229200000`) : sur un monde ou une campagne en `personal_reference`, seul un lien `public_only` s'insère ; le wiki public n'y montre aucune carte de règle.

**`token` en clair, conservé par choix explicite.** Un lien de partage n'ouvre jamais qu'une vue en lecture seule du contenu public d'un monde — jamais une capacité de modification — donc pas le même profil de risque qu'un mot de passe ou une clé d'API : le conserver permet de le retrouver et de le recopier depuis l'interface à tout moment, plutôt que de le perdre définitivement s'il n'a pas été copié au moment de la création. `token_hash` reste la colonne utilisée pour la résolution, inchangée. Colonne `token` nullable : les liens créés avant cette décision n'ont jamais eu leur jeton en clair conservé nulle part, impossible de le reconstituer après coup.

**Une image est effacée quand plus rien ne la désigne** (ADR 0057). `app.asset_reference_count(asset_id)`, `security definer` avec `row_security = off`, compte dans tout le monde de l'image : les blocs dont les données contiennent l'identifiant (fiches à la corbeille comprises), `block_images`, `entity_assets`, `background_images`. Elle ne répond qu'à un membre de ce monde, et seulement par un nombre ; sinon `null`. L'historique des fiches ne compte pas. Enveloppe `public.asset_reference_count` pour PostgREST (migration `20261012120000`). Depuis `20261012130000`, le compte des blocs se fait dans **tous** les mondes : une copie de monde faite avant l'ADR 0058 partage ses images de carte avec l'original.

**`block_images.asset_id` part avec son image** (`on delete cascade`, migration `20261012140000`). La colonne est obligatoire depuis `20260902190005`, mais sa clé étrangère disait encore `on delete set null` : supprimer un monde contenant un bloc Image échouait.

**Supabase Storage, buckets privés, URLs signées de courte durée.** Un bucket public réduirait à néant tout le travail sur la visibilité — une carte avec les emplacements secrets serait accessible par URL directe.

### 18.0 `app_identity` — l'identité de l'application (V3.1-84, ADR 0061)

```sql
create table public.app_identity (
  id boolean primary key default true check (id),   -- une ligne au plus
  name text not null check (char_length(btrim(name)) between 1 and 32),
  tagline text not null default '' check (char_length(tagline) <= 80),
  logo_key text not null default 'd20',             -- une des douze clés de src/core/brand/identity.ts
  logo_storage_path text,                           -- logo téléversé, bucket `brand`, 'logo/…'
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
```

Lecture par tous, `anon` compris : l'écran-titre la lit avant connexion. Écriture et suppression par le superadmin (`app.is_superadmin()`). Aucune ligne : les valeurs par défaut du code (« Antre Nous », d20). Le logo téléversé vit dans le bucket privé **`brand`** (WebP seulement, 1 Mo au plus ; lecture pour tous, écriture au superadmin), servi par `/api/app-identity/logo` avec un cache long et versionné. Migration `20261013120000`.

### 18.1 `background_images` — fond d'écran personnel (V2-G4 reformulé)

Distincte d'`assets` : ce n'est jamais un fichier d'un monde, mais un réglage **du joueur**, indépendant de toute partie ouverte (`specs/coquille-et-design.md` §2b). Le fichier d'origine n'est jamais conservé tel quel — l'image est retraitée une fois à l'envoi (`src/server/backgroundImageProcessing.ts`) en deux formes distinctes, plus la teinte/chroma OKLCH (`src/core/theme/oklch.ts`) :
- `thumb_data_url` : miniature CARRÉE nette 64×64 en base64, pour la grille de sélection des Réglages seulement — un recadrage carré y est un choix d'icône assumé.
- `backdrop_image` : le fond réellement affiché, aspect d'origine préservé (jamais recadré en carré — un recadrage carré, une fois étiré plein écran par le CSS, centrait mal l'image), plafonné à 1920px sur son plus grand côté. Correction après coup (retour utilisateur) : une image plus petite que ça devenait visiblement pixelisée dès que `--bg-blur` (réglable) descend vers 0. Stocké en `bytea` (pas en base64/texte comme `thumb_data_url`) et servi par sa propre route (`GET /api/settings/background/[id]/image`, cache `immutable`), jamais embarqué dans le HTML — à la différence de la miniature, minuscule et faite pour ça.

Le flou du fond se règle à l'affichage (`--bg-blur`, `app/globals.css`), jamais à la source.

```sql
create table background_images (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users(id) on delete cascade,
  thumb_data_url  text not null,
  backdrop_image  bytea not null,
  hue             numeric not null,
  chroma          numeric not null,
  available_modes text[] not null,
  created_at      timestamptz not null default now()
);
```

RLS : `owner_id = auth.uid()`, même motif le plus simple que `profiles` (§3) — aucune notion de monde ou de membre, un compte est seul propriétaire de ses lignes. Bibliothèque strictement personnelle, jamais partagée entre comptes (décision explicite). La sélection courante (laquelle des images — personnelles ou fournies par l'application — est active) est un cookie, pas une colonne : même mécanisme que `data-mode` (`app/layout.tsx`, `components/shell/SettingsMenu.tsx`), pour la même raison (préférence de session, aucune synchronisation multi-appareil demandée).

---

## 19. Row Level Security

### 19.1 Le piège de la récursion

Une politique sur `campaign_members` qui interroge `campaign_members` provoque une récursion infinie. Erreur la plus fréquente sur Supabase. Parade : des fonctions `security definer`.

```sql
create or replace function app.is_world_member(p_world uuid)
returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from worlds w where w.id = p_world and w.owner_id = auth.uid())
      or exists (select 1 from world_members m where m.world_id = p_world and m.user_id = auth.uid());
$$;

create or replace function app.campaign_role(p_campaign uuid)
returns text
language sql stable security definer set search_path = public, app as $$
  select role from campaign_members where campaign_id = p_campaign and user_id = auth.uid();
$$;

revoke execute on function app.is_world_member(uuid) from public;
grant  execute on function app.is_world_member(uuid) to authenticated;
```

### 19.2 Politiques de base

```sql
alter table worlds   enable row level security;
alter table entities enable row level security;
alter table blocks   enable row level security;
-- ... et toutes les autres, sans exception

create policy worlds_select on worlds for select using (app.is_world_member(id));
create policy worlds_write  on worlds for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy entities_select on entities for select
  using (deleted_at is null and app.is_world_member(world_id));
create policy entities_write on entities for all
  using (app.is_world_member(world_id)) with check (app.is_world_member(world_id));

create policy blocks_select on blocks for select
  using (exists (select 1 from entities e
                 where e.id = blocks.entity_id and app.is_world_member(e.world_id)));
```

> **Périmètre Phase 0, assumé :** la RLS filtre par appartenance au monde. Elle ne distingue **pas encore** MJ et joueur au sein d'une campagne, ni la visibilité fine des blocs. Ce filtrage est fait par la couche service dès la Phase 1, puis descendu en RLS en Phase 2. **Ne pas ouvrir l'application à des joueurs tiers avant la fin de la Phase 2.** C'est un choix de séquencement, pas un oubli.

---

## 20. Mini-langage de formules

### 20.1 Grammaire de surface

```
formule       ::= terme (('+' | '-') terme)*
terme         ::= facteur (('*' | '/') facteur)*
facteur       ::= nombre | de | reference | fonction | '(' formule ')'
de            ::= entier 'd' entier [ ('kh'|'kl') entier ]   // 4d6kh3
reference     ::= '{' identifiant '}'                        // {STR_MOD}, {level}
fonction      ::= nom_fonction '(' formule (',' formule)* ')'
nom_fonction  ::= 'min' | 'max' | 'floor' | 'ceil' | 'round'
```

### 20.2 L'AST, pas la chaîne

Le texte est parsé **une fois, à la saisie** ; c'est l'AST qui est stocké. Re-parser à chaque évaluation, c'est payer le parsing des milliers de fois et risquer une divergence entre deux versions du parser.

```json
{ "op": "add", "args": [
    { "op": "dice", "count": 2, "faces": 6 },
    { "op": "ref", "name": "STR_MOD" } ] }
```

Types de nœuds : `num`, `dice`, `ref`, `add`, `sub`, `mul`, `div`, `min`, `max`, `floor`, `ceil`, `round`.

### 20.3 Contrat d'évaluation

```ts
type EvalMode = 'roll' | 'average' | 'min' | 'max';
interface Rng { nextInt(maxExclusive: number): number; }

function evaluate(ast: FormulaNode, ctx: Readonly<Record<string, number>>,
                  rng: Rng, mode: EvalMode): { value: number; trace: TraceNode[] };
```

- `mode: 'average'` affiche « ~7 dégâts » sans lancer les dés. Indispensable pour une fiche de règles.
- `rng` est **injecté**, jamais `Math.random()` à l'intérieur. C'est ce qui rend les tests déterministes et le rejeu possible.
- `trace` produit l'explication lisible : `2d6 (3, 5) = 8 + STR_MOD (+3) = 11`. Pour un compagnon de règles, l'explication vaut autant que le résultat.

### 20.4 Limites de sécurité

Aucune formule n'est jamais évaluée via `eval()`, `Function()` ou un interpréteur généraliste. Et même un parser fermé doit être borné :

| Limite | Valeur | Raison |
|---|---|---|
| Dés par nœud | 1000 | `999999d6` gèlerait le serveur |
| Faces par dé | 1 000 000 | idem |
| Profondeur de l'AST | 32 | parenthèses imbriquées à l'infini |
| Nœuds au total | 500 | AST généré par IA bugué ou malveillant |
| Référence inconnue | **erreur explicite** | jamais un `0` silencieux — le bug le plus insidieux d'un moteur de règles |

---

## 21. Vue d'ensemble

```
auth.users
   └── profiles
   └── worlds ──────────────────────────────────────────┐
         ├── world_members                              │
         ├── entity_templates                           │
         ├── entities ──┬── blocks                      │
         │              ├── relations                   │
         │              ├── entity_revisions            │
         │              ├── entity_assets               │
         │              └── entity_mechanical_revisions │
         ├── assets                                     │
         ├── share_links                                │
         ├── chunks ── embedding_queue                  │
         └── campaigns ──────────────────────────────── │
               ├── campaign_members                     │
               ├── campaign_characters                  │
               ├── campaign_entity_snapshots ───────────┘
               ├── entity_discoveries
               ├── entity_runtime_state
               ├── entity_active_effects
               ├── dice_rolls
               ├── ai_proposals
               └── sessions ── session_events

rulesets ── ruleset_entries ─┬── ruleset_entry_blocks
   (hiérarchie via           ├── ruleset_entry_translations
    parent_ruleset_id,       └── ruleset_entry_refs
    lignée via lineage_id)
        └── ruleset_overrides
```

---

## 22. Ordre des migrations

| # | Fichier | Contenu |
|---|---|---|
| 001 | `extensions.sql` | extensions, schéma `app`, `touch_updated_at` |
| 002 | `accounts.sql` | `profiles` + trigger, `worlds` (dont `calendar`), `world_members` |
| 003 | `entities.sql` | `entities`, `blocks`, `relations`, `entity_mentions` (supprimée depuis — voir `20260916200000`), `entity_templates`, index, triggers, anti-cycle `part_of`, `app.entity_path` |
| 004 | `rules.sql` | `rulesets`, `ruleset_entries`, `ruleset_entry_blocks`, traductions, `ruleset_entry_refs`, `ruleset_overrides`, verrou officiel, FK `worlds.default_ruleset_id` |
| 005 | `campaigns.sql` | `campaigns`, membres, personnages, snapshots |
| 006 | `mechanical.sql` | `entity_mechanical_revisions`, FK circulaire différée |
| 007 | `sessions.sql` | `sessions`, `session_events`, `dice_rolls`, `entity_discoveries`, `entity_runtime_state`, `entity_active_effects` |
| 008 | `history.sql` | `entity_revisions` |
| 009 | `ai.sql` | `ai_proposals`, `ai_usage_log` |
| 010 | `rag.sql` | `chunks`, `embedding_queue`, index HNSW |
| 011 | `storage.sql` | `assets`, `entity_assets`, `share_links` |
| 012 | `rls.sql` | fonctions `security definer`, activation RLS, politiques |
| 013 | `seed_dev.sql` | modèles fournis et données de démonstration (§23) |

**Ajouts postérieurs à la Phase 0** (le tableau ci-dessus décrit l'amorçage, pas l'état courant) :

| Migration | Contenu |
|---|---|
| `20260921210000` | `scene_states` — la scène courante d'une campagne (§26) |
| `20261013120000` | `app_identity` et le bucket `brand` — l'identité de l'application (§18.0, ADR 0061) |
| `20261013130000` | `claim_shared_note_grant` — l'octroi de l'autrice d'une page partagée (§5, ADR 0037) |
| `20261013140000` | `worlds.wiki_background` ; `asset_reference_count` compte la copie du fond (§3, ADR 0047) |
| `20261024090000` | `combats.status` accepte `paused` ; `combats` publiée en temps réel (ADR 0040, V3.1-38) |

**Règle absolue :** une migration appliquée n'est jamais modifiée. On en écrit une nouvelle. Y compris pendant le développement, y compris « juste pour corriger une faute de frappe ».

---

## 23. Jeu de données de démonstration

En environnement de développement uniquement.

- 1 monde `Valdoria`, avec son calendrier par défaut
- 1 ruleset officiel importé (SRD 5.1) + 1 dérivé `Valdoria — variante maison` avec `parent_ruleset_id` et une surcharge de bloc
- Modèles fournis : PNJ, créature, lieu, faction, objet, quête, événement
- 4 entités : `Bram le Tavernier` (`character`), `L'Ancre Rouillée` (`location`), `La Main Silencieuse` (`faction`), `Dague` (`item`)
- `Bram` porte : un bloc `description` public à deux segments dont un `ref`, un bloc `description` en `gm`, un bloc `character` (build minimal), un bloc `inventory`
- 3 relations : `Bram —member_of→ La Main Silencieuse` en visibilité `gm`, `Bram —owns→ Dague`, `L'Ancre —part_of→ Valdoria`
- `Dague` : 2 révisions mécaniques
- 1 campagne `campaign` (1 MJ + 1 joueur) et 1 campagne `solo`
- 1 état de jeu pour `Bram` dans la campagne solo
- 1 session avec 5 `session_events` couvrant chaque `kind`

---

## 24. Critères d'acceptation de la Phase 0

**Structure**
- [ ] Les 13 migrations s'appliquent sur une base vide ; `supabase db reset` est reproductible.
- [ ] Types TypeScript générés, compilation en mode strict.

**Intégrité**
- [ ] Supprimer un monde supprime en cascade tout ce qui lui appartient, sans laisser d'orphelin (requête de vérification incluse aux tests).
- [ ] Modifier un ruleset `is_official_base = true` lève une exception.
- [ ] `UPDATE` sur `entity_mechanical_revisions` lève une exception.
- [ ] Un bloc `visibility_level='campaign'` avec `visibility_scope_id` nul est rejeté.
- [ ] Une relation entre deux mondes différents est rejetée par le trigger.
- [ ] Un cycle `part_of` est rejeté par le trigger.
- [ ] `relation_type` hors vocabulaire est rejeté par la contrainte.

**Sécurité**
- [ ] Toutes les tables ont `rowsecurity = true` (vérification sur `pg_tables`).
- [ ] Un utilisateur B authentifié ne lit aucune ligne du monde de A (deux clients Supabase distincts, jamais `service_role`).
- [ ] Le client anonyme ne lit rien.
- [ ] Aucune récursion infinie sur `campaign_members`.

**Fonctionnel**
- [ ] `select * from entities where search_fr @@ plainto_tsquery('french','tavernier')` retourne `Bram`.
- [ ] `app.entity_path` retourne le fil d'Ariane attendu.
- [ ] Le jeu de démonstration est cohérent dans l'éditeur de tables Supabase.

**Noyau pur** (`src/core`, sans base ni réseau)
- [ ] `2d6+{STR_MOD}` se parse, s'évalue, et redonne le même résultat avec la même graine.
- [ ] Le mode `average` retourne 7 + `STR_MOD` sans consommer le RNG.
- [ ] Une référence inconnue lève une erreur typée, jamais 0.
- [ ] `9999999d6` est refusé par la limite en moins de 10 ms.
- [ ] Table de vérité de visibilité : 6 niveaux × 5 profils, un test par case.
- [ ] Couverture > 90 % sur `src/core/formula` et `src/core/dice`, > 95 % sur `src/core/visibility`.

**Validation manuelle finale :** ouvrir l'éditeur de tables Supabase. Pas via une interface maison — elle n'existe pas encore, et c'est volontaire.

---

## 25. Décisions restant à trancher

| Sujet | Options | Recommandation |
|---|---|---|
| Fournisseur d'embeddings | Voyage (1024), OpenAI (1536), local | Voyage `voyage-3.5` — la dimension du schéma en dépend, décider avant d'indexer |
| Vue matérialisée de résolution des rulesets | dès la V1 / quand la lenteur se mesure | quand elle se mesure |
| Suppression | logique partout / physique pour les journaux | logique sur les contenus, physique sur les journaux au-delà de N mois |
| Plusieurs calendriers par monde | oui / non | non en V1, un seul en JSON |
| Multi-tenant | par `world_id` / par schéma | par `world_id`, largement suffisant |

---

## 26. L'état de scène (V3-A4)

`scene_states` porte **la scène courante** d'une campagne : où l'on est, qui est présent et à quelle distance, quelle heure il est, quelle lumière, et si un combat est en cours.

```
scene_states
  campaign_id  uuid  primary key  references campaigns(id) on delete cascade
  state        jsonb not null      -- validé par zSceneState (src/core/rules/scene.ts)
  updated_at   timestamptz
  updated_by   uuid  references auth.users(id)
```

**Une table, pas un `jsonb` sur `campaigns`.** La scène change à chaque tour. La poser sur `campaigns` en ferait une table chaude, réécrite sans cesse, alors qu'elle porte le nom du monde, le ruleset et les réglages — des données froides lues partout dans l'application.

**Une ligne par campagne**, d'où la clé primaire sur `campaign_id`. C'est un état courant, pas une collection : « reprendre une partie trois semaines plus tard restitue la scène exacte » ne demande rien de plus.

**L'historique n'est pas ici.** C'est le rôle de `session_events` (§7) ; `state.recentEvents` n'en garde que les cinq derniers identifiants, pour que le contexte envoyé à un modèle tienne sans requête supplémentaire.

**`state` n'est pas éclaté en colonnes.** Aucune requête ne filtre sur l'heure de jeu ni sur l'éclairage, et les éclater imposerait une migration à chaque champ ajouté au moteur. La forme est garantie par Zod à la lecture comme à l'écriture — une colonne `jsonb` ne garantit rien par elle-même.

**Les faits qui pèsent (V4-220).** Ce qui s'est passé en jeu et que l'histoire du monde vivra au pas de son année (`zFaitQuiPese`, `specs/histoire-du-monde.md` §13.8), sans table ni colonne nouvelle :
- `state.faitsQuiPesent` (facultatif, deux cents au plus) : l'argent, les réserves détruites, le fléau porté, avec leur année ; ceux d'avant l'année précédente s'effacent. Jamais envoyé à l'écran. Un fait pèse environ 150 octets, une partie en garde rarement plus de vingt.
- bloc `regime`, clé `shocks` (facultative) : les chocs de prospérité et de stabilité des quatre-vingts dernières semaines, `{ week, aggregate, delta }`.
- bloc `generated_world`, instantané, clé `rattrapage.faits` (facultative) : la part des faits qu'un rattrapage a déjà comptée cette année.
- les morts et les hauts faits se lisent dans `pc_deeds` et sur les fiches (`death`), au pas annuel.

**Le trafic des routes (V4-214).** Trois ajouts facultatifs, sans table ni colonne :
- bloc `generated_world`, instantané, clé `routes` : `usage`, `genre` (0 effacé, 1 sentier, 2 route) et `depuis`, un nombre par lien de terre. Le trafic lui-même n'est jamais gardé.
- bloc `generated_world`, `roads[].relais` : les relais déjà nés en page, `{ rang, nom, entity }`.
- `state.voyage` : `troncons[].trafic` (`cran`, `garde`), figé pour le trajet, et `relais`, celui où l'on fait étape.

**Les gens qui passent (V4-215).** Ajouts facultatifs, sans table ni colonne :
- bloc `generated_world`, instantané, clé `routes` : `foireDepuis` (l'année où la ville a pris sa foire, ou `null`) et `foireSerie`, un nombre par ville. Le calendrier des passages n'est jamais gardé.
- bloc `generated_world`, `history.present.passages` : `[genre, ville, semaines ou null, d'où ou quelle foi]` ; bloc `settlement`, `history_present.passages` : les mêmes, pour la ville (`genre`, `weeks` de 0 à 51 à partir du cœur de l'hiver, `from`).
- `state.life.annee` et `state.voyage.annee` : où tombe l'année au lieu (`longueur`, `decalage`), lu une fois du calendrier.
- `state.voyage.troncons[].passages` : ceux qui passent sur ce tronçon, figés pour le trajet ; `state.sketches[].archetype` : le métier d'une personne croisée.

**Les bandes (V4-216).** Ajouts facultatifs, sans table ni colonne :
- bloc `generated_world`, instantané, clé `bandes` : les bandes vivantes (soixante-quatre au plus), leur effectif, leur territoire, leur butin et leur graine. Le chef et le repaire n'y sont jamais : ils se recalculent.
- bloc `generated_world`, `history.present.bands`, et bloc `settlement`, `history_present.bands` : les bandes dont une ville entend parler.
- V5-38, sans migration : bloc `generated_world`, `world.sorts` (`[clé, nom, coût en points]`, le catalogue où l'histoire puise ; absent quand la magie ne vient pas du monde), et instantané, clé `recettes` : `trouvees` (`[sort, année, ville]`), `villes` et `ruines` (des rangs dans ce catalogue).
- V5-38 : bloc `generated_world`, `history.present.spells` : `found` (`[clé, nom, coût, année, ville, qui]`), `towns` et `ruins` (des rangs dans `found`) ; bloc `settlement`, `history_present.spells` : `known` et `found` ; objet du sac, `book.read` : `{ kind: "spell", spell }`, écrit seulement une fois le livre lu.
- `state.voyage.troncons[].bande` : celle qui tient ce tronçon, figée pour le trajet (`null` : aucune ; absent : histoire plus ancienne).
- `state.bandeCroisee` : les gens d'une bande que l'on affronte, jusqu'à la fin du combat ; `state.chefsDeBande` : la page des douze derniers chefs croisés. Jamais envoyés à l'écran.

**Le tamis du présent (V4-222).** `state.fils` (facultatif, `zFilsDeLaScene`) : `faits`, les faits simulés qui attendent d'arriver au personnage (vingt-quatre au plus, secrets compris : une affaire sans `phrase` ne se dit jamais), et `montres`, les vingt derniers fils montrés (`id`, `forme`, `jour`, `genre`, `lieu`). Jamais envoyé à l'écran.

**RLS** alignée sur la campagne, sans règle parallèle : `app.is_world_member(app.campaign_world_id(...))` en lecture, `app.is_world_admin(...)` en écriture — le même idiome que `campaign_characters` et `campaign_members`.

**Tenue par le moteur, jamais par un modèle.** L'heure avance parce que le code la fait avancer (repos, voyage, action longue). Un modèle *reçoit* cet état ; il ne le modifie que par une proposition passée par `ai_proposals` (§16). C'est le trou n° 1 de l'ADR 0009, où les PNJ « présents » restaient une liste figée toute la session.

---

## 27. Les fournisseurs d'IA d'un compte (V3.1-224, ADR 0108)

`ai_providers` — **les fournisseurs d'un compte, dix au plus** (`id` en clé primaire, `user_id references auth.users on delete cascade`). Chacun déclare les siens : sa clé chez un fournisseur distant, ou l'adresse de sa propre machine. Personne ne consomme les ressources d'un autre. Décisions : [ADR 0103](adr/0103-le-fournisseur-d-ia-de-chaque-compte.md), puis [ADR 0108](adr/0108-plusieurs-fournisseurs-ia.md) (plusieurs fournisseurs, plusieurs modèles ; migration `20261125120000_plusieurs_fournisseurs_ia`).

| Colonne | Type | Rôle |
|---|---|---|
| `id` | `uuid` | clé primaire |
| `user_id` | `uuid` | le compte, seule clé de la RLS |
| `label` | `text` | ce que l'utilisateur en dit (« Venice », « mon PC ») |
| `base_url` | `text` | l'adresse de l'API, compatible OpenAI (`…/v1`) |
| `models` | `text[]` | les identifiants de modèles proposés, 1 à 12 (contrainte `check`) |
| `secret` | `text` | la clé d'API **déjà chiffrée** par l'application ; `null` pour un fournisseur sans clé |
| `created_at`, `updated_at` | `timestamptz` | — |

**`secret` n'est jamais écrit en clair, nulle part.** Le chiffrement (AES-256-GCM, `src/server/ai/secrets.ts`) a lieu **avant** que la valeur quitte le processus : ni la requête SQL, ni les journaux du serveur de base ne la voient. Et elle ne redescend jamais vers un client, pas même vers son propriétaire (`docs/SECURITE.md` §4).

**RLS : chacun chez soi, sur les quatre opérations.** `user_id = auth.uid()` en lecture, insertion, modification et suppression. Aucun rôle applicatif n'a de raison de lire la ligne d'un autre — pas même l'administrateur d'un monde, qui n'a rien à faire du fournisseur de ses joueurs. C'est la seule table du schéma dont **aucune** politique ne mentionne un monde ou une campagne.

**L'adresse est revérifiée avant chaque appel**, pas seulement à l'enregistrement : `verifierUrlFournisseur` (noyau pur) refuse les schémas autres que `http(s)`, les identifiants dans l'URL, le clair hors machine locale, et les adresses privées en production. Une ligne peut avoir été écrite autrement depuis, et c'est notre serveur qui appellera l'adresse.

`ai_provider_choices` — **le couple qui sert**, une ligne par compte au plus (`user_id` en clé primaire). `provider_id references ai_providers(id) on delete cascade` : retirer un fournisseur emporte le choix qui le désignait. `model` n'a pas de clé étrangère (un tableau ne s'y prête pas) : un modèle retiré de la liste laisse un choix caduc, que `choixEffectif` (`src/core/ai/providerChoice.ts`) corrige à la lecture, avec la même règle pour l'écran et l'appel (premier modèle du même fournisseur ; sans choix valable, premier modèle du fournisseur modifié le plus récemment).

**RLS du choix.** `user_id = auth.uid()` sur les quatre opérations, et en insertion comme en modification, **le fournisseur désigné doit être au compte** (`exists` sur `ai_providers`). Sans ce second test, un compte pourrait désigner le fournisseur d'un autre, et la résolution, qui lit sous l'identité de l'appelant, ne le trouverait pas ; mais la règle ne doit pas reposer sur cette coïncidence.

---

## Attitude perçue (ADR 0111, V3.2-13)

`entity_attitudes` et `attitude_events` sont créées par `20260829120001_psyche_tables.sql` (ADR 0013). La migration `20261125150000_attitude_percue.sql` leur ajoute ce qu'un PNJ **laisse voir**, à côté de ce qu'il ressent :

```sql
alter table entity_attitudes add column shown_axes jsonb;                                     -- NULL = il montre ce qu'il ressent
alter table attitude_events  add column shown_deltas jsonb not null default '{}'::jsonb;    -- journal de la façade, rejoué comme deltas
```

La perception se calcule par `perceptionPercue` (`src/core/psyche/perception.ts`) : la façade l'emporte axe par axe, un axe absent retombe sur le ressenti. Seules des bandes partent vers l'écran ; la valeur ressentie jamais (règle absolue 5).

**Écrire la façade (V3.2-15).** `shown_deltas` porte des axes et, peut-être, `"reset": true` : la façade d'avant tombe avant d'appliquer les deltas. Poser une façade exacte s'écrit `{"reset": true, "friendship_hostility": 50}` (depuis zéro, `applyDelta(0, v)` vaut `v`) ; la lever, `{"reset": true}`. Le même pas (`appliquerSouvenir`, `src/core/psyche/attitudeFacade.ts`) sert l'écriture et le rejeu. Trois auteurs : le MJ (route `attitude-facade`, origine `gm`), la narration par proposition validée (`ai_proposals.kind = 'set_attitude'`, migration `20261205120000_facade_proposee.sql`, origine `ai`), et l'annulation d'un tour, qui remet la façade d'avant (origine `system`). Les listes de souvenirs envoyées à l'écran ne portent pas `shown_deltas`.

## Hauts faits du personnage (ADR 0136, V3.2-166)

`pc_deeds (id, campaign_id, subject_entity_id, kind, gravity, place_entity_id null, occurred_hour, witness_ids uuid[], anonymous_witnesses int, victim_entity_id null, faction_entity_id null, named bool, is_true bool, summary, origin, source_event_id null, proposal_id null, created_at)`. Migration `20261207100000_hauts_faits` (ajoute aussi `set_deed` à `ai_proposals.kind`). Un acte notable du personnage joué dans une partie (`specs/reputation.md` §2). La ville se déduit du lieu (premier ancêtre `part_of` qui porte un bloc `settlement`), jamais stockée. `kind` et `gravity` en `text` + `CHECK` (listes de la spec). RLS : lecture, ajout et retrait par le MJ du monde ou le MJ de la partie seulement ; aucune mise à jour (comme `npc_knowledge`). Index (campaign_id, subject_entity_id, occurred_hour) et (source_event_id). La rumeur, sa portée, sa déformation, la renommée et le jugement d'une ville ne sont **pas** stockés : ils se recalculent depuis ces lignes (règle 16). Ce que le personnage a entendu de lui est une facette `rumour:<id>` de la ville dans `entity_facet_discoveries`.

`pc_titles (id, campaign_id, subject_entity_id, city_entity_id, title, deed_id, source_event_id null, proposal_id null, created_at)`. Migration `20261207200000_surnoms` (ajoute aussi `set_title` à `ai_proposals.kind`). Le surnom qu'une ville donne au personnage (V3.2-170), un par ville (unique campaign_id, subject_entity_id, city_entity_id), justifié par un haut fait que la ville raconte (`deed_id`, `on delete cascade` : effacer le haut fait efface le surnom). `title` de 3 à 60 caractères. RLS comme `pc_deeds` : MJ seulement, ajout et retrait ; la personne qui joue le lit par la facette `title:<id>` de la ville. Retiré par « Annuler ce tour » (`source_event_id`). La réaction de la rue se recalcule (règle 16).
