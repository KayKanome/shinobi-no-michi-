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

export function combatEmbed(session, characters) {
  const embed=new EmbedBuilder().setColor(0xB85C38).setTitle("⚔️ SHINOBI NO MICHI — COMBATE")
    .setDescription(session.scenario.slice(0,3500)).addFields(
      {name:"📍 Distância inicial",value:"Média distância • 20 metros",inline:true},
      {name:"🎴 Sessão",value:session.title,inline:true}
    );
  for(const c of characters){
    embed.addFields({name:"🥷 "+c.name+" • "+c.clan,value:
      "❤️ PV "+c.current_pv+"/"+c.max_pv+"\n"+resourceBar(c.current_pv,c.max_pv,"pv")+
      "\n🔵 CHK "+c.current_chk+"/"+c.max_chk+"\n"+resourceBar(c.current_chk,c.max_chk,"chk")+
      "\nAções: 3/3 • Reação: disponível\nCondições: "+((c.conditions||[]).join(", ")||"Nenhuma"),inline:true});
  }
  return embed.setFooter({text:"Ações de personagem somente por mensagens iniciadas com RP:"});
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
