import { EmbedBuilder } from "discord.js";
import { ATTRIBUTE_LABELS, normalize } from "./engine.js";

export const TEST_KIT = {
  jutsus: [
    {id:"bunshin",name:"Bunshin no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:10,actions:1,seals:["Bode","Carneiro"],effect:"Imagem ilusória simples.",type:"utility"},
    {id:"henge",name:"Henge no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Cão","Javali","Carneiro"],effect:"Transformação de aparência.",type:"utility"},
    {id:"kawarimi",name:"Kawarimi no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Boi","Cão","Cobra"],effect:"Técnica defensiva.",type:"defense"},
    {id:"elemental",name:"Projétil Elemental de Treino",rank:"D",element:"Variável",cost:3,baseDamage:4,range:20,actions:1,seals:["Cobra","Carneiro","Macaco"],effect:"Ataque elemental básico.",type:"ninjutsu"}
  ],
  weapons: [
    {id:"sword",name:"Espada de treino",category:"Arma",range:2,baseDamage:3,quantity:1,consumable:false},
    {id:"katana",name:"Katana de treino",category:"Arma",range:2,baseDamage:4,quantity:1,consumable:false},
    {id:"bo",name:"Bastão de treino",category:"Arma",range:2,baseDamage:3,quantity:1,consumable:false}
  ],
  tools: [
    {id:"kunai",name:"Kunai",category:"Ferramenta",range:30,baseDamage:2,quantity:5,consumable:true},
    {id:"shuriken",name:"Shuriken",category:"Ferramenta",range:30,baseDamage:2,quantity:5,consumable:true},
    {id:"smoke",name:"Bomba de fumaça",category:"Ferramenta",range:10,baseDamage:0,quantity:1,consumable:true,effect:"Cria cobertura narrativa."},
    {id:"wire",name:"Rolo de fios",category:"Ferramenta",range:10,baseDamage:0,quantity:1,consumable:false,effect:"Permite preparar uma armadilha fictícia."},
    {id:"explosive-tag",name:"Selo explosivo",category:"Ferramenta",range:10,baseDamage:5,quantity:2,consumable:true,effect:"Ferramenta fictícia de jutsu."}
  ]
};

const num=(v,f=1)=>Number.isFinite(Number(v))?Number(v):f;
const pick=(obj,keys,fallback=1)=>{for(const k of keys)if(obj?.[k]!==undefined&&obj?.[k]!==null)return num(obj[k],fallback);return fallback;};
const pairKey=(a,b)=>[String(a),String(b)].sort().join(":");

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
      guild_id TEXT NOT NULL,user_id TEXT NOT NULL,data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(guild_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS mestre_sessions (
      channel_id TEXT PRIMARY KEY,guild_id TEXT NOT NULL,title TEXT NOT NULL,scenario TEXT NOT NULL,
      player_ids JSONB NOT NULL DEFAULT '[]'::jsonb,state JSONB NOT NULL DEFAULT '{}'::jsonb,
      active BOOLEAN NOT NULL DEFAULT TRUE,owner_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export function starterKit(element) {
  return {
    weapons:structuredClone(TEST_KIT.weapons),
    tools:structuredClone(TEST_KIT.tools),
    jutsus:TEST_KIT.jutsus.map(j=>({...j,element:j.element==="Variável"?(element||"Neutro"):j.element}))
  };
}

export function calculateResources(attributes,level=1) {
  const tai=pick(attributes,["tai","TAI","forca","força"]);
  const con=pick(attributes,["con","CON","controleChakra","controlechakra"]);
  return {maxPv:30+5*num(level)+5*tai,maxChk:20+5*num(level)+5*con};
}

export function distanceCategory(meters) {
  const d=Math.max(0,num(meters,0));
  return d<=2?"Corpo a corpo":d<=10?"Curta":d<=30?"Média":d<=60?"Longa":"Muito longa";
}

export function resourceBar(current,max,kind="pv") {
  const pct=max>0?Math.max(0,Math.min(1,num(current,0)/num(max,1))):0;
  const filled=Math.round(pct*10);
  const color=kind==="pv"?(pct>.6?"🟩":pct>.3?"🟨":"🟥"):"🟦";
  return color.repeat(filled)+"⬛".repeat(10-filled);
}

export function combatEmbed(session) {
  return new EmbedBuilder().setColor(0xB85C38).setTitle("⚔️ SHINOBI NO MICHI — SESSÃO")
    .setDescription(String(session.scenario||"").slice(0,3500)).addFields(
      {name:"📍 Distância inicial",value:"Média distância • 20 metros",inline:true},
      {name:"🎴 Sessão",value:String(session.title||"Sessão"),inline:true}
    ).setFooter({text:"Fichas de combate são privadas. Ações somente por mensagens iniciadas com RP:"});
}

export function privateCombatEmbed(c) {
  const e=new EmbedBuilder().setColor(0xB85C38).setTitle("🥷 FICHA DE COMBATE — "+c.name)
    .setDescription("🔒 Ficha privada, visível somente para você. Sincronizada com a ficha principal da Momoka.")
    .addFields(
      {name:"Clã • Nível • Especialização",value:[c.clan,"Nível "+c.level,c.primary_style].join(" • ")},
      {name:"❤️ PV • Pontos de vida",value:c.current_pv+"/"+c.max_pv+"\n"+resourceBar(c.current_pv,c.max_pv,"pv"),inline:true},
      {name:"🔵 CHK • Chakra",value:c.current_chk+"/"+c.max_chk+"\n"+resourceBar(c.current_chk,c.max_chk,"chk"),inline:true},
      {name:"🧬 Atributos",value:Object.entries(c.attributes||{}).map(([k,v])=>(ATTRIBUTE_LABELS[k]||k)+": "+v).join("\n").slice(0,1000)},
      {name:"✨ Elemento",value:c.element||"Não definido",inline:true},
      {name:"📈 Maestrias",value:Object.entries(c.masteries||{}).map(([k,v])=>k+": "+(typeof v==="object"?(v.stage||v.level||"Iniciante"):v)).join("\n").slice(0,1000)||"Iniciante em todas",inline:true},
      {name:"📜 Jutsus conhecidos",value:(c.known_jutsus||[]).map(j=>typeof j==="string"?j:j.name).join(", ").slice(0,1000)||"Nenhum"},
      {name:"⚔️ Armas",value:(c.inventory?.weapons||[]).map(x=>x.name+" ×"+x.quantity).join(", ")||"Nenhuma",inline:true},
      {name:"🎯 Ferramentas",value:(c.inventory?.tools||[]).map(x=>x.name+" ×"+x.quantity).join(", ")||"Nenhuma",inline:true},
      {name:"⚠️ Condições",value:(c.conditions||[]).join(", ")||"Nenhuma",inline:true},
      {name:"🪆 Marionete ativa",value:(c.puppets||[]).find(p=>p.id===c.active_puppet_id)?(()=>{const p=c.puppets.find(x=>x.id===c.active_puppet_id);return p.name+" — "+p.integrity+"/"+(p.maxIntegrity||100)+" integridade\\nCompartimentos: "+(p.equipped||[]).map(x=>x.name).join(", ");})():"Nenhuma",inline:true}
    );
  if(c.image_url)e.setThumbnail(c.image_url);
  return e.setFooter({text:"Somente você recebe esta ficha por mensagem privada."});
}

// Momoka é a fonte oficial. Estado transitório de combate é mantido no Renkage.
export async function syncCombatSheet(pool,guildId,userId) {
  const source=await pool.query("SELECT data FROM shinobi_players WHERE id=$1",["discord:"+userId]);
  if(!source.rowCount)return null;
  const p=source.rows[0].data||{},attrs=p.attributes||{};
  const mapped={
    tai:pick(attrs,["tai","TAI","forca","força"]),
    nin:pick(attrs,["nin","NIN","inteligencia","inteligência","ninjutsu"]),
    gen:pick(attrs,["gen","GEN","controleChakra","controlechakra","genjutsu"]),
    con:pick(attrs,["con","CON","vitalidade"]),
    vel:pick(attrs,["vel","VEL","agilidade"]),
    per:pick(attrs,["per","PER","percepcao","percepção"])
  };
  const level=num(p.level,1),resource=calculateResources(mapped,level);
  const oldResult=await pool.query("SELECT data FROM mestre_combat_sheets WHERE guild_id=$1 AND user_id=$2",[guildId,userId]);
  const old=oldResult.rows[0]?.data||{};
  const element=p.element||p.naturezaChakra||p.chakraNature||old.element||null;
  const kit=starterKit(element);
  const supplied=p.inventory||p.inventario||{};
  const sourceWeapons=Array.isArray(supplied.weapons)?supplied.weapons:(Array.isArray(supplied.armas)?supplied.armas:null);
  const sourceTools=Array.isArray(supplied.tools)?supplied.tools:(Array.isArray(supplied.ferramentas)?supplied.ferramentas:null);
  const mergeInventory=(defaults,previous,source)=>{
    const combined=new Map();
    for(const item of defaults||[])combined.set(item.id||normalize(item.name),structuredClone(item));
    for(const item of previous||[])combined.set(item.id||normalize(item.name),{...combined.get(item.id||normalize(item.name)),...item});
    for(const item of source||[])combined.set(item.id||normalize(item.name),{...combined.get(item.id||normalize(item.name)),...item});
    return [...combined.values()];
  };
  const inventory={
    weapons:mergeInventory(kit.weapons,old.inventory?.weapons,sourceWeapons),
    tools:mergeInventory(kit.tools,old.inventory?.tools,sourceTools)
  };
  const learned=p.knownJutsus||p.known_jutsus||p.jutsus;
  const suppliedJutsus=Array.isArray(learned)?learned:[];
  const jutsus=[...kit.jutsus,...suppliedJutsus].filter((j,i,a)=>a.findIndex(x=>(x.id||x.name||x)===(j.id||j.name||j))===i);
  const next={
    guild_id:guildId,user_id:userId,name:p.name||p.nome||old.name||"Shinobi",
    clan:p.clan||p.cla||"Sem clã",primary_style:p.style||p.primary_style||p.estilo||null,
    level,rank:p.rank||p.classificacao||"Estudante",element,
    image_url:p.imageUrl||p.image_url||p.imagem||"",description:p.description||p.descricao||"",
    attributes:mapped,masteries:p.masteries||p.maestrias||p.mastery||{},
    attribute_points:num(p.attributePoints,0),initial_attribute_points_remaining:num(p.initialAttributePointsRemaining,0),
    max_pv:resource.maxPv,max_chk:resource.maxChk,
    current_pv:Math.min(resource.maxPv,old.current_pv??resource.maxPv),
    current_chk:Math.min(resource.maxChk,old.current_chk??resource.maxChk),
    inventory,known_jutsus:jutsus,conditions:old.conditions||[],
    puppets:Array.isArray(p.puppets)?p.puppets:(p.puppet?[{...p.puppet,id:p.puppet.id||"legacy-puppet",equipped:p.puppet.equipped||[]}]:old.puppets||[]),
    active_puppet_id:p.activePuppetId||old.active_puppet_id||(p.puppet?.id||null),
    combat_actions:old.combat_actions??3,combat_reaction:old.combat_reaction??true
  };
  await pool.query("INSERT INTO mestre_combat_sheets(guild_id,user_id,data,updated_at) VALUES($1,$2,$3::jsonb,NOW()) ON CONFLICT(guild_id,user_id) DO UPDATE SET data=EXCLUDED.data,updated_at=NOW()",[guildId,userId,JSON.stringify(next)]);
  return next;
}

export async function saveCombatSheet(pool,c) {
  await pool.query("INSERT INTO mestre_combat_sheets(guild_id,user_id,data,updated_at) VALUES($1,$2,$3::jsonb,NOW()) ON CONFLICT(guild_id,user_id) DO UPDATE SET data=EXCLUDED.data,updated_at=NOW()",[c.guild_id,c.user_id,JSON.stringify(c)]);
  if(Array.isArray(c.puppets)) {
    await pool.query("UPDATE shinobi_players SET data=jsonb_set(jsonb_set(jsonb_set(jsonb_set(data,'{puppets}',$2::jsonb,TRUE),'{activePuppetId}',COALESCE(to_jsonb($3::text),'null'::jsonb),TRUE),'{masteries}',$4::jsonb,TRUE),'{inventory}',$5::jsonb,TRUE),updated_at=NOW() WHERE id=$1",["discord:"+c.user_id,JSON.stringify(c.puppets),c.active_puppet_id||null,JSON.stringify(c.masteries||{}),JSON.stringify(c.inventory||{})]);
  }
  return c;
}

export async function createSession(pool,{channelId,guildId,title,scenario,ownerId,playerIds}) {
  const ids=[...new Set(playerIds||[])];
  if(ids.length<2||ids.length>4)throw new Error("Uma sessão precisa ter de 2 a 4 jogadores diferentes.");
  if(!ids.includes(ownerId))throw new Error("Quem iniciou a sessão também precisa participar.");
  const chars=[];
  for(const userId of ids){
    const c=await syncCombatSheet(pool,guildId,userId);
    if(!c)throw new Error("Todos precisam ter uma ficha shinobi na Momoka.");
    if(!c.clan||c.clan==="Sem clã"||!c.primary_style)throw new Error("Todos precisam sortear o clã e a especialização na ficha shinobi da Momoka antes da sessão.");
    if(!c.element)throw new Error("Todos precisam sortear o elemento na ficha shinobi da Momoka antes da sessão.");
    if(c.attribute_points>0||c.initial_attribute_points_remaining>0)throw new Error("Todos precisam distribuir os pontos de atributo antes de iniciar a sessão.");
    chars.push(c);
  }
  const initiative=chars.map(character=>({user_id:character.user_id,total:Math.floor(Math.random()*20)+1+Number(character.attributes?.vel||1)})).sort((a,b)=>b.total-a.total);
  const state={
    round:1,turnOrder:initiative.map(x=>x.user_id),turnIndex:0,initiative,
    actions:Object.fromEntries(ids.map(id=>[id,3])),
    reactions:Object.fromEntries(ids.map(id=>[id,true])),
    distances:Object.fromEntries(ids.flatMap((a,i)=>ids.slice(i+1).map(b=>[pairKey(a,b),20]))),
    traps:[],history:[],aiHistory:[],masteryAwards:{}
  };
  await pool.query(`INSERT INTO mestre_sessions(channel_id,guild_id,title,scenario,player_ids,state,active,owner_id)
    VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,TRUE,$7)
    ON CONFLICT(channel_id) DO UPDATE SET guild_id=EXCLUDED.guild_id,title=EXCLUDED.title,scenario=EXCLUDED.scenario,
    player_ids=EXCLUDED.player_ids,state=EXCLUDED.state,active=TRUE,owner_id=EXCLUDED.owner_id,updated_at=NOW()`,
    [channelId,guildId,title,scenario,JSON.stringify(ids),JSON.stringify(state),ownerId]);
  return chars;
}

export { pairKey };
