import { EmbedBuilder } from "discord.js";

export const TEST_KIT = {
  jutsus: [
    { id:"bunshin", name:"Bunshin no Jutsu", rank:"E", element:"Neutro", cost:1, baseDamage:0, range:10, actions:1, seals:["Bode","Carneiro"], effect:"Cria uma imagem ilusória simples; não causa dano." },
    { id:"henge", name:"Henge no Jutsu", rank:"E", element:"Neutro", cost:1, baseDamage:0, range:0, actions:1, seals:["Cão","Javali","Carneiro"], effect:"Altera temporariamente a aparência." },
    { id:"kawarimi", name:"Kawarimi no Jutsu", rank:"E", element:"Neutro", cost:1, baseDamage:0, range:0, actions:1, seals:["Boi","Cão","Cobra"], effect:"Técnica defensiva; exige reação disponível e uma substituição plausível." },
    { id:"elemental", name:"Projétil Elemental de Treino", rank:"D", element:"Variável", cost:3, baseDamage:4, range:20, actions:1, seals:["Cobra","Carneiro","Macaco"], effect:"Ataque elemental básico de treino; elemento definido na ficha." }
  ],
  weapons: [{id:"tanto",name:"Tantō de treino",category:"Arma",range:"Corpo a corpo",baseDamage:3,quantity:1}],
  tools: [
    {id:"kunai",name:"Kunai",category:"Ferramenta",range:"Curta/média",baseDamage:2,quantity:5},
    {id:"shuriken",name:"Shuriken",category:"Ferramenta",range:"Curta/média",baseDamage:2,quantity:5},
    {id:"smoke",name:"Bomba de fumaça",category:"Ferramenta",range:"Curta",baseDamage:0,quantity:1,effect:"Cria cobertura narrativa; não causa dano."},
    {id:"wire",name:"Rolo de fios",category:"Ferramenta",range:"Curta",baseDamage:0,quantity:1,effect:"Permite preparar armadilhas simples com ação e teste."}
  ]
};

export async function ensureCombatSchema(pool) {
  await pool.query(`
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS element TEXT;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '';
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS max_pv INTEGER NOT NULL DEFAULT 60;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS current_pv INTEGER NOT NULL DEFAULT 60;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS max_chk INTEGER NOT NULL DEFAULT 35;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS current_chk INTEGER NOT NULL DEFAULT 35;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS inventory JSONB NOT NULL DEFAULT '{}'::jsonb;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS known_jutsus JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS conditions JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS combat_actions INTEGER NOT NULL DEFAULT 3;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS combat_reaction BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS draft JSONB;
    CREATE TABLE IF NOT EXISTS mestre_combat_sheets (
      guild_id TEXT NOT NULL, user_id TEXT NOT NULL, data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(guild_id,user_id)
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS mestre_sessions (
      channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, title TEXT NOT NULL,
      scenario TEXT NOT NULL, player_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      state JSONB NOT NULL DEFAULT '{}'::jsonb, active BOOLEAN NOT NULL DEFAULT TRUE,
      owner_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

export function starterKit(element) {
  return { weapons:structuredClone(TEST_KIT.weapons), tools:structuredClone(TEST_KIT.tools),
    jutsus:TEST_KIT.jutsus.map(j=>({...j,element:j.element==="Variável"?(element||"Neutro"):j.element})) };
}

export function calculateResources(attributes, level=1) {
  const tai=Number(attributes?.tai ?? attributes?.forca ?? 1);
  const con=Number(attributes?.con ?? attributes?.controleChakra ?? 1);
  return { maxPv:30+(5*level)+(5*tai), maxChk:20+(5*level)+(5*con) };
}

export function resourceBar(current,max,kind="pv") {
  const pct=max>0?Math.max(0,Math.min(1,current/max)):0;
  const filled=Math.round(pct*10);
  const color=kind==="pv"?(pct>.6?"🟩":pct>.3?"🟨":"🟥"):"🟦";
  return color.repeat(filled)+"⬛".repeat(10-filled);
}

export function combatEmbed(session) {
  return new EmbedBuilder().setColor(0xB85C38).setTitle("⚔️ SHINOBI NO MICHI — SESSÃO")
    .setDescription(session.scenario.slice(0,3500)).addFields(
      {name:"📍 Distância inicial",value:"Média distância • 20 metros",inline:true},
      {name:"🎴 Sessão",value:session.title,inline:true}
    ).setFooter({text:"Fichas de combate são privadas. Ações somente por mensagens iniciadas com RP:"});
}

export function privateCombatEmbed(character) {
  const embed=new EmbedBuilder().setColor(0xB85C38).setTitle("🥷 FICHA DE COMBATE — "+character.name)
    .setDescription("🔒 Visível somente para você. Esta ficha acompanha os dados da Momoka.")
    .addFields(
      {name:"Clã • Nível • Estilo",value:[character.clan,"Nível "+character.level,character.primary_style].join(" • ")},
      {name:"❤️ Pontos de vida",value:character.current_pv+"/"+character.max_pv+"\\n"+resourceBar(character.current_pv,character.max_pv,"pv"),inline:true},
      {name:"🔵 Chakra",value:character.current_chk+"/"+character.max_chk+"\\n"+resourceBar(character.current_chk,character.max_chk,"chk"),inline:true},
      {name:"🧬 Atributos",value:Object.entries(character.attributes||{}).map(([k,v])=>k.toUpperCase()+": "+v).join(" • ").slice(0,1000)},
      {name:"✨ Elemento",value:character.element||"Ainda não definido",inline:true},
      {name:"📈 Maestrias",value:Object.entries(character.masteries||{}).map(([k,v])=>k+": "+(typeof v==="object"?(v.stage||v.level||"Iniciante"):v)).join("\\n").slice(0,1000)||"Iniciante em todas",inline:true},
      {name:"📜 Jutsus conhecidos",value:(character.known_jutsus||[]).map(j=>typeof j==="string"?j:j.name).join(", ").slice(0,1000)||"Nenhum cadastrado"},
      {name:"🎒 Equipamentos",value:JSON.stringify(character.inventory||{}).slice(0,1000)},
      {name:"⚠️ Condições",value:(character.conditions||[]).join(", ")||"Nenhuma",inline:true}
    );
  if(character.image_url) embed.setThumbnail(character.image_url);
  return embed.setFooter({text:"Atualizada automaticamente a partir da ficha principal da Momoka"});
}

export async function syncCombatSheet(pool,guildId,userId) {
  const source=await pool.query("SELECT data FROM shinobi_players WHERE id=$1",[userId]);
  if(!source.rowCount) return null;
  const p=source.rows[0].data||{};
  const attrs=p.attributes||{};
  const level=Number(p.level||1);
  const mapped={forca:Number(attrs.forca??1),agilidade:Number(attrs.agilidade??1),vitalidade:Number(attrs.vitalidade??1),inteligencia:Number(attrs.inteligencia??1),percepcao:Number(attrs.percepcao??1),controleChakra:Number(attrs.controleChakra??attrs.controlechakra??1)};
  const resource=calculateResources(mapped,level);
  const existing=await pool.query("SELECT data FROM mestre_combat_sheets WHERE guild_id=$1 AND user_id=$2",[guildId,userId]);
  const old=existing.rows[0]?.data||{};
  const kit=starterKit(p.element||p.naturezaChakra);
  const momokaJutsus=p.knownJutsus||p.known_jutsus||p.jutsus;
  const jutsus=Array.isArray(momokaJutsus)&&momokaJutsus.length?momokaJutsus:(old.known_jutsus?.length?old.known_jutsus:kit.jutsus);
  const inventory=p.inventory||old.inventory||{weapons:kit.weapons,tools:kit.tools};
  const next={
    guild_id:guildId,user_id:userId,name:p.name||old.name||"Shinobi",clan:p.clan||"Sem clã",
    primary_style:p.style||p.primary_style||old.primary_style||"Ninjutsu",level,rank:p.rank||"Estudante",
    element:p.element||p.naturezaChakra||old.element||null,image_url:p.imageUrl||p.image_url||"",
    description:p.description||"",attributes:mapped,masteries:p.masteries||p.maestrias||old.masteries||{},
    max_pv:resource.maxPv,max_chk:resource.maxChk,
    current_pv:Math.min(resource.maxPv,old.current_pv??resource.maxPv),
    current_chk:Math.min(resource.maxChk,old.current_chk??resource.maxChk),
    inventory,known_jutsus:jutsus,conditions:old.conditions||[],
    combat_actions:old.combat_actions??3,combat_reaction:old.combat_reaction??true
  };
  await pool.query("INSERT INTO mestre_combat_sheets(guild_id,user_id,data,updated_at) VALUES($1,$2,$3::jsonb,NOW()) ON CONFLICT(guild_id,user_id) DO UPDATE SET data=EXCLUDED.data,updated_at=NOW()",[guildId,userId,JSON.stringify(next)]);
  return next;
}

export async function createSession(pool,{channelId,guildId,title,scenario,ownerId,playerIds}) {
  const chars=[];
  for(const userId of playerIds){
    const sheet=await syncCombatSheet(pool,guildId,userId);
    if(!sheet) throw new Error("Todos os participantes precisam ter personagem registrado na Momoka.");
    chars.push(sheet);
  }
  const state={distanceMeters:20,distanceCategory:"Média",round:1,turnIndex:0,actions:{},reactions:{}};
  await pool.query(`INSERT INTO mestre_sessions(channel_id,guild_id,title,scenario,player_ids,state,active,owner_id)
    VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,TRUE,$7)
    ON CONFLICT(channel_id) DO UPDATE SET title=EXCLUDED.title,scenario=EXCLUDED.scenario,
    player_ids=EXCLUDED.player_ids,state=EXCLUDED.state,active=TRUE,owner_id=EXCLUDED.owner_id,updated_at=NOW()`,
    [channelId,guildId,title,scenario,JSON.stringify(playerIds),JSON.stringify(state),ownerId]);
  return chars;
}
export async function createSession(pool,{channelId,guildId,title,scenario,ownerId,playerIds}) {
  const chars=await pool.query("SELECT * FROM mestre_characters WHERE guild_id=$1 AND owner_id = ANY($2::text[])",[guildId,playerIds]);
  if(chars.rowCount!==playerIds.length) throw new Error("Todos os jogadores precisam ter uma ficha criada na Momoka/Renkage antes da sessão.");
  for(const c of chars.rows){
    const kit=starterKit(c.element);
    await pool.query(`UPDATE mestre_characters SET
      max_pv=GREATEST(max_pv,30+5*level+5*COALESCE((attributes->>'tai')::int,(attributes->>'forca')::int,1)),
      max_chk=GREATEST(max_chk,20+5*level+5*COALESCE((attributes->>'con')::int,(attributes->>'controleChakra')::int,1)),
      current_pv=GREATEST(max_pv,30+5*level+5*COALESCE((attributes->>'tai')::int,(attributes->>'forca')::int,1)),
      current_chk=GREATEST(max_chk,20+5*level+5*COALESCE((attributes->>'con')::int,(attributes->>'controleChakra')::int,1)),
      inventory=CASE WHEN inventory='{}'::jsonb THEN $2::jsonb ELSE inventory END,
      known_jutsus=CASE WHEN known_jutsus='[]'::jsonb THEN $3::jsonb ELSE known_jutsus END,
      combat_actions=3,combat_reaction=TRUE,conditions='[]'::jsonb
      WHERE id=$1`,[c.id,JSON.stringify({weapons:kit.weapons,tools:kit.tools}),JSON.stringify(kit.jutsus)]);
  }
  const state={distanceMeters:20,distanceCategory:"Média",round:1,turnIndex:0,actions:{},reactions:{}};
  await pool.query(`INSERT INTO mestre_sessions(channel_id,guild_id,title,scenario,player_ids,state,active,owner_id)
    VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,TRUE,$7)
    ON CONFLICT(channel_id) DO UPDATE SET title=EXCLUDED.title,scenario=EXCLUDED.scenario,
    player_ids=EXCLUDED.player_ids,state=EXCLUDED.state,active=TRUE,owner_id=EXCLUDED.owner_id,updated_at=NOW()`,
    [channelId,guildId,title,scenario,JSON.stringify(playerIds),JSON.stringify(state),ownerId]);
  return chars.rows;
}
