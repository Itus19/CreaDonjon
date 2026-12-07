-- V3.2-261 (ADR 0143) — Le RAG sur le wiki : qui écrit l'index, la file
-- d'embeddings, et la recherche. `chunks` et `embedding_queue` existent
-- depuis la migration rag (SCHEMA.md §17) ; aucune ligne n'y a encore été
-- écrite, rien n'est donc à reprendre.

-- 1. Seul un administrateur du monde (propriétaire, éditeur, MJ d'une de ses
--    campagnes) écrit l'index. Jusqu'ici tout membre le pouvait : une joueuse
--    aurait pu y glisser un passage inventé, que la recherche aurait servi au
--    récit comme une vérité du wiki. La lecture ne change pas (membre du monde
--    ET visibilité du chunk, migration 20260804150001).
drop policy if exists chunks_insert on chunks;
drop policy if exists chunks_update on chunks;
drop policy if exists chunks_delete on chunks;
create policy chunks_insert on chunks for insert with check (app.is_world_admin(world_id));
create policy chunks_update on chunks for update using (app.is_world_admin(world_id)) with check (app.is_world_admin(world_id));
create policy chunks_delete on chunks for delete using (app.is_world_admin(world_id));

-- La file ne contient que des identifiants et des messages d'erreur : sa
-- lecture reste aux membres du monde, son écriture passe aux administrateurs.
drop policy if exists embedding_queue_insert on embedding_queue;
drop policy if exists embedding_queue_update on embedding_queue;
drop policy if exists embedding_queue_delete on embedding_queue;
drop policy if exists embedding_queue_write on embedding_queue;
create policy embedding_queue_insert on embedding_queue for insert
  with check (exists (select 1 from chunks c where c.id = embedding_queue.chunk_id and app.is_world_admin(c.world_id)));
create policy embedding_queue_update on embedding_queue for update
  using (exists (select 1 from chunks c where c.id = embedding_queue.chunk_id and app.is_world_admin(c.world_id)))
  with check (exists (select 1 from chunks c where c.id = embedding_queue.chunk_id and app.is_world_admin(c.world_id)));
create policy embedding_queue_delete on embedding_queue for delete
  using (exists (select 1 from chunks c where c.id = embedding_queue.chunk_id and app.is_world_admin(c.world_id)));

-- 2. Jamais d'appel d'embedding dans la transaction d'écriture : un chunk
--    inséré sans vecteur entre dans la file, qu'un pas d'indexation vide
--    ensuite (src/server/services/wikiIndex.ts). `security invoker` : la
--    ligne de file passe par la RLS ci-dessus, sous l'identité de qui écrit.
create or replace function app.enqueue_chunk_embedding()
returns trigger
language plpgsql
security invoker
set search_path = public, app
as $$
begin
  if new.embedding is null then
    insert into embedding_queue (chunk_id) values (new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists chunks_enqueue_embedding on chunks;
create trigger chunks_enqueue_embedding after insert on chunks
  for each row execute function app.enqueue_chunk_embedding();

create index if not exists embedding_queue_chunk_idx on embedding_queue (chunk_id);

-- 3. La recherche : les chunks d'UN monde les plus proches d'une question,
--    encodée par le MÊME modèle (ADR 0143 §3). `security invoker` : la RLS de
--    `chunks` (membre du monde ET visibilité) s'applique ; le serveur
--    refiltre ensuite par lecteur, bloc vivant et fiches connues
--    (`keepVisibleChunks`), défense en profondeur.
--
--    Distance calculée exactement, sans l'index HNSW : chaque partie solo
--    copie son monde, l'index serait partagé entre tous ces mondes, et son
--    filtrage après coup par `world_id` peut ne rien rendre. Le `+ 0` empêche
--    le planificateur de prendre l'index. Un monde de quelques milliers de
--    chunks se parcourt en quelques dizaines de millisecondes.
create or replace function public.match_chunks(
  p_world_id uuid,
  p_query vector(1024),
  p_model text,
  p_limit int default 24
)
returns table (
  id uuid,
  source_kind text,
  source_id uuid,
  content text,
  visibility_level text,
  visibility_scope_id uuid,
  distance double precision
)
language sql
stable
security invoker
set search_path = public
as $$
  select c.id, c.source_kind, c.source_id, c.content, c.visibility_level, c.visibility_scope_id,
         (c.embedding <=> p_query) as distance
  from chunks c
  where c.world_id = p_world_id
    and c.embedding_model = p_model
    and c.embedding is not null
  order by (c.embedding <=> p_query) + 0
  limit least(greatest(coalesce(p_limit, 24), 1), 64);
$$;

revoke execute on function public.match_chunks(uuid, vector, text, int) from public, anon;
grant execute on function public.match_chunks(uuid, vector, text, int) to authenticated;
