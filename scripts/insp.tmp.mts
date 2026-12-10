import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const { data: entries } = await sb.from("ruleset_entries").select("id,entry_key,ruleset_id").in("ruleset_id", ["110d20e9-dd80-4752-a57e-a957601b4eae","0e2b6e26-4303-4938-b1c9-14b6f4bb74e2"]).eq("entry_type","background");
const ids = entries!.map(e=>e.id);
const { data: blocks } = await sb.from("ruleset_entry_blocks").select("entry_id,block_type,data,schema_version").in("entry_id", ids);
for (const e of entries!) {
  const bs = blocks!.filter(x=>x.entry_id===e.id);
  console.log(e.ruleset_id.slice(0,4), e.entry_key, bs.map(b=>b.block_type).join(","));
}
const one = blocks!.filter(b=>b.entry_id===entries!.find(e=>e.entry_key==="acolyte")!.id);
for (const b of one) console.log(b.block_type, JSON.stringify(b.data).slice(0,900));
const p = entries!.find(e=>e.ruleset_id.startsWith("0e2b"));
for (const b of blocks!.filter(b=>b.entry_id===p!.id)) console.log("PERSO", b.block_type, JSON.stringify(b.data).slice(0,400));
