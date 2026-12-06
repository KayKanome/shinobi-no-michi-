import http from "node:http";
import { Client, GatewayIntentBits, Partials, ChannelType } from "discord.js";
import pg from "pg";
import { ATTRIBUTE_LABELS, STYLES, CLANS, SKILLS, normalize, resolveCheck, getSkillBonus, getClanBonus, formatCheck } from "./engine.js";
import { ensureCombatSchema, createSession, combatEmbed, privateCombatEmbed, syncCombatSheet, saveCombatSheet, distanceCategory, pairKey } from "./combat.js";

const { Pool } = pg;
const token = process.env.MESTRE_DISCORD_TOKEN;
const databaseUrl = process.env.DATABASE_URL;
const openRouterKey = process.env.OPENROUTER_API_KEY;
const model = process.env.MESTRE_AI_MODEL || "openai/gpt-4o-mini";
const port = Number(process.env.PORT || 3001);
if (!token) throw new Error("MESTRE_DISCORD_TOKEN não configurado.");
if (!databaseUrl) throw new Error("DATABASE_URL não configurado.");
if (!openRouterKey) throw new Error("OPENROUTER_API_KEY não configurado.");

const pool = new Pool({ connectionString: databaseUrl, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
await pool.query("CREATE TABLE IF NOT EXISTS mestre_campaigns (channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, title TEXT NOT NULL, history JSONB NOT NULL DEFAULT '[]'::jsonb, active BOOLEAN NOT NULL DEFAULT TRUE, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
await pool.query("CREATE TABLE IF NOT EXISTS mestre_characters (id BIGSERIAL PRIMARY KEY, guild_id TEXT NOT NULL, owner_id TEXT NOT NULL, name TEXT NOT NULL, attributes JSONB NOT NULL DEFAULT '{\"forca\":1,\"agilidade\":1,\"vitalidade\":1,\"inteligencia\":1,\"percepcao\":1,\"controleChakra\":1}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (guild_id, owner_id))");

await pool.query("ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS clan TEXT NOT NULL DEFAULT 'Sem clã'");
await pool.query("ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS primary_style TEXT NOT NULL DEFAULT 'Ninjutsu'");
await pool.query("ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS rolls JSONB NOT NULL DEFAULT '[]'::jsonb");
await pool.query("ALTER TABLE mestre_characters ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '{}'::jsonb");
await pool.query("ALTER TABLE mestre_campaigns ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'server'");
await pool.query("ALTER TABLE mestre_campaigns ADD COLUMN IF NOT EXISTS owner_id TEXT");
await pool.query("ALTER TABLE mestre_campaigns ADD COLUMN IF NOT EXISTS player_ids JSONB NOT NULL DEFAULT '[]'::jsonb");
await ensureCombatSchema(pool);

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent], partials: [Partials.Channel] });
const SYSTEM_PROMPT = "Você é Renkage, mestre narrativo do Shinobi no Michi. Só recebe ações de RP durante sessões ativas. Narre o mundo, NPCs e consequências em português brasileiro, de forma envolvente e objetiva. Nunca controle o personagem do jogador, nunca invente rolagens, dano, custos, itens, alterações de PV/CHK ou resultados mecânicos. Os resultados mecânicos enviados no contexto são definitivos.\n" +
  "Use apenas os atributos TAI, NIN, GEN, CON, VEL e PER. A especialização principal concede bônus apenas à sua área; outras áreas continuam possíveis, mas sem esse bônus.\n" +
  "Responda somente JSON válido com a propriedade narration (string curta, 1 a 3 frases). Não inclua outras propriedades.";


const slashCommands = [
  { name: "ajuda", description: "Mostra os comandos do Renkage" },
  { name: "criar", description: "Abre a criação privada da sua ficha" },
  { name: "ficha", description: "Consulta sua ficha de personagem" },
  { name: "ficha-combate", description: "Abre sua ficha de combate privada" },
  { name: "encerrar", description: "Encerra a campanha neste canal" },
  { name: "teste", description: "Rola um teste de perícia", options: [{ type: 3, name: "pericia", description: "Nome da perícia", required: true }, { type: 4, name: "dificuldade", description: "Dificuldade entre 5 e 30", required: true, min_value: 5, max_value: 30 }] },
  { name: "solo", description: "Cria uma sala privada de RP com um amigo", options: [{ type: 6, name: "amigo", description: "Jogador que participará", required: true }, { type: 3, name: "nome", description: "Nome da aventura", required: false }] },
  { name: "sessao", description: "Inicia uma sessão de RPG", options: [{type:3,name:"nome",description:"Nome da sessão",required:true},{type:3,name:"cenario",description:"Cenário e situação inicial",required:true},{type:6,name:"jogador1",description:"Primeiro jogador",required:true},{type:6,name:"jogador2",description:"Segundo jogador",required:true},{type:6,name:"jogador3",description:"Terceiro jogador",required:false},{type:6,name:"jogador4",description:"Quarto jogador",required:false}] }
];

async function handleSlashCommand(interaction) {
  const name = interaction.commandName;
  if (name === "ajuda") return interaction.reply({ content: helpText().replaceAll("!renkage ", "/").replaceAll("!mestre ", "/"), ephemeral: true });
  if (name === "criar") return interaction.reply({content:"Crie ou selecione seu personagem em /personagem na Momoka. Conclua o sorteio de clã e elemento e distribua os pontos de atributo. Depois use /sessao para começar.",ephemeral:true});
  if (name === "ficha-combate") {
    const character=await syncCombatSheet(pool,interaction.guildId,interaction.user.id);
    if(!character) return interaction.reply({content:"Você precisa ter um personagem registrado na Momoka.",ephemeral:true});
    return interaction.reply({embeds:[privateCombatEmbed(character)],ephemeral:true});
  }
  if (name === "ficha") {
    const character = await getCharacter(interaction.guildId, interaction.user.id);
    if (!character) return interaction.reply({ content: "Você ainda não tem ficha. Use /criar para abrir o painel.", ephemeral: true });
    const attributes = Object.entries(character.attributes).map(([key, value]) => "• " + (ATTRIBUTE_LABELS[key] || key) + ": **" + value + "**");
    return interaction.reply({ content: "**FICHA — " + character.name + "**\nClã: **" + character.clan + "**\nEspecialização: **" + character.primary_style + "**\n" + attributes.join("\n") + "\n*Bônus de especialização: +3 na área escolhida; outras áreas não recebem esse bônus.*", ephemeral: true });
  }
  if (name === "campanha") return interaction.reply({content:"Para iniciar uma sessão com jogadores e fichas sincronizadas, use /sessao. Para uma aventura privada com um amigo, use /solo.",ephemeral:true});
  if (name === "encerrar") {
    const current = await getCampaign(interaction.channelId);
    if (!current) return interaction.reply({ content: "Não há campanha ativa neste canal.", ephemeral: true });
    const canManage = interaction.memberPermissions?.has("ManageGuild") || interaction.memberPermissions?.has("Administrator");
    if (current.owner_id && current.owner_id !== interaction.user.id && !canManage) return interaction.reply({ content: "Apenas quem iniciou a campanha ou a administração pode encerrá-la.", ephemeral: true });
    await pool.query("UPDATE mestre_campaigns SET active=FALSE,updated_at=NOW() WHERE channel_id=$1", [interaction.channelId]);
    await pool.query("UPDATE mestre_sessions SET active=FALSE,updated_at=NOW() WHERE channel_id=$1", [interaction.channelId]);
    return interaction.reply({ content: "Sessão encerrada neste canal. O histórico permanece salvo." });
  }
  if (name === "teste") {
    const rawSkill = normalize(interaction.options.getString("pericia", true)).replace(/ /g, "");
    const skillKey = Object.keys(SKILLS).find(item => normalize(item) === rawSkill || normalize(SKILLS[item].label).replace(/ /g, "") === rawSkill);
    const difficulty = interaction.options.getInteger("dificuldade", true);
    if (!skillKey) return interaction.reply({ content: "Perícia inválida. Confira /ajuda.", ephemeral: true });
    const character = await getCharacter(interaction.guildId, interaction.user.id);
    if (!character) return interaction.reply({ content: "Crie sua ficha primeiro com /criar.", ephemeral: true });
    const skill = SKILLS[skillKey];
    const check = resolveCheck({ attributeValue: Number(character.attributes[skill.attribute] || 0), skillBonus: getSkillBonus(character, skillKey), clanBonus: getClanBonus(character, skillKey), difficulty });
    return interaction.reply({ content: formatCheck(check, skill.label) });
  }
  if (name === "sessao") {
    const title=interaction.options.getString("nome",true).trim();
    const scenario=interaction.options.getString("cenario",true).trim();
    const users=[1,2,3,4].map(n=>interaction.options.getUser("jogador"+n)).filter(Boolean);
    if(users.some(u=>u.bot) || new Set(users.map(u=>u.id)).size!==users.length) return interaction.reply({content:"Selecione jogadores humanos e diferentes.",ephemeral:true});
    const ids=users.map(u=>u.id);
    if(!ids.includes(interaction.user.id)) ids.unshift(interaction.user.id);
    if(ids.length<2||ids.length>4)return interaction.reply({content:"A sessão precisa ter de 2 a 4 jogadores, contando quem a iniciou.",ephemeral:true});
    await interaction.deferReply();
    try {
      const chars=await createSession(pool,{channelId:interaction.channelId,guildId:interaction.guildId,title,scenario,ownerId:interaction.user.id,playerIds:ids});
      await pool.query("INSERT INTO mestre_campaigns(channel_id,guild_id,title,history,active,mode,owner_id,player_ids) VALUES($1,$2,$3,'[]'::jsonb,TRUE,'server',$4,$5::jsonb) ON CONFLICT(channel_id) DO UPDATE SET title=EXCLUDED.title,history='[]'::jsonb,active=TRUE,mode='server',owner_id=EXCLUDED.owner_id,player_ids=EXCLUDED.player_ids,updated_at=NOW()",[interaction.channelId,interaction.guildId,title,interaction.user.id,JSON.stringify(ids)]);
      const dmResults=await Promise.allSettled(chars.map(async character=>{
        const user=await client.users.fetch(character.user_id);
        await user.send({content:"🔒 Sua ficha de combate privada para **"+title+"** está pronta. Use /ficha-combate para consultá-la novamente.",embeds:[privateCombatEmbed(character)]});
      }));
      const dmFailed=dmResults.filter(r=>r.status==="rejected").length;
      const sessionState=(await pool.query("SELECT state FROM mestre_sessions WHERE channel_id=$1",[interaction.channelId])).rows[0]?.state||{};
      const initiativeText=(sessionState.initiative||[]).map(x=>"<@"+x.user_id+"> ("+x.total+")").join(" → ");
      return interaction.editReply({content:"🥷 **Sessão iniciada!** Distância inicial: média (20 metros). Ordem de iniciativa: "+initiativeText+". Primeiro turno: <@"+sessionState.turnOrder?.[0]+">. Cada jogador tem 3 ações por turno e uma reação defensiva por rodada. O Renkage só considera mensagens iniciadas com RP:. As fichas individuais foram enviadas por DM."+(dmFailed?" Não consegui enviar "+dmFailed+" ficha(s) por DM; os jogadores podem usar /ficha-combate.":"") ,embeds:[combatEmbed({title,scenario})]});
    } catch(error) { return interaction.editReply({content:error.message||"Não consegui iniciar a sessão."}); }
  }
  if (name === "solo") {
    const friend = interaction.options.getUser("amigo", true);
    const title = (interaction.options.getString("nome") || "Aventura de Renkage").trim();
    if (friend.bot || friend.id === interaction.user.id) return interaction.reply({ content: "Escolha outro jogador (não pode ser bot nem você mesmo).", ephemeral: true });
    if (!interaction.channel?.threads) return interaction.reply({ content: "Este canal não permite salas privadas.", ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    let thread;
    try {
      thread = await interaction.channel.threads.create({ name: title.slice(0, 90), type: ChannelType.PrivateThread, invitable: false, autoArchiveDuration: 1440, reason: "Campanha privada de Renkage" });
      await thread.members.add(interaction.user.id);
      await thread.members.add(friend.id);
      const chars=await createSession(pool,{channelId:thread.id,guildId:interaction.guildId,title,scenario:"Aventura privada. O mestre apresenta a cena inicial.",ownerId:interaction.user.id,playerIds:[interaction.user.id,friend.id]});
      await pool.query("INSERT INTO mestre_campaigns (channel_id,guild_id,title,history,active,mode,owner_id,player_ids) VALUES ($1,$2,$3,'[]'::jsonb,TRUE,'private',$4,$5::jsonb) ON CONFLICT(channel_id) DO UPDATE SET active=TRUE,updated_at=NOW()",[thread.id,interaction.guildId,title,interaction.user.id,JSON.stringify([interaction.user.id,friend.id])]);
      const sessionState=(await pool.query("SELECT state FROM mestre_sessions WHERE channel_id=$1",[thread.id])).rows[0]?.state||{};
      const initiativeText=(sessionState.initiative||[]).map(x=>"<@"+x.user_id+"> ("+x.total+")").join(" → ");
      await thread.send({content:"Sessão privada iniciada. Ordem de iniciativa: "+initiativeText+". Primeiro turno: <@"+sessionState.turnOrder?.[0]+">. Cada jogador tem 3 ações por turno e uma reação defensiva por rodada. Comecem as ações com RP:. Distância inicial: 20 metros."});
      for(const character of chars) try { await (await client.users.fetch(character.user_id)).send({content:"Sua ficha de combate privada para "+title+" está pronta.",embeds:[privateCombatEmbed(character)]}); } catch {}
      return interaction.editReply("Sala privada criada: " + thread.toString() + ". Renkage já está ativo nela.");
    } catch(error) {
      if(thread) await thread.delete("Não foi possível iniciar a sessão privada").catch(()=>{});
      return interaction.editReply(error.message||"Não consegui criar a sessão privada.");
    }
  }
}

async function getCampaign(channelId) {
  const result = await pool.query("SELECT * FROM mestre_campaigns WHERE channel_id=$1 AND active=TRUE", [channelId]);
  return result.rows[0] ?? null;
}
async function getCharacter(guildId, ownerId) {
  return syncCombatSheet(pool,guildId,ownerId);
}
async function callGM(history, playerContext) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + openRouterKey, "Content-Type": "application/json", "HTTP-Referer": "https://shinobi-no-michi.onrender.com", "X-Title": "Shinobi no Michi - Mestre RPG" },
    body: JSON.stringify({ model, temperature: 0.8, messages: [{ role: "system", content: SYSTEM_PROMPT + "\n\nContexto dos personagens: " + playerContext }, ...history], response_format: { type: "json_object" } })
  });
  if (!response.ok) throw new Error("OpenRouter HTTP " + response.status + ": " + (await response.text()).slice(0, 250));
  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("A IA não retornou resposta.");
  return JSON.parse(content);
}
async function replyLong(message, content) {
  const value = String(content ?? "").trim();
  for (let i = 0; i < value.length; i += 1900) await message.reply(value.slice(i, i + 1900));
}
function helpText() {
  return ["**MESTRE RPG — COMANDOS**", "!mestre encerrar — encerra a campanha", "!renkage criar — abre a criação privada da ficha", "!renkage solo @amigo Nome — abre RP privado com um amigo", "!mestre ficha — consulta ficha", "!mestre teste perícia dificuldade — rola 1d20 + atributo + bônus", "!mestre ajuda — mostra ajuda", "", "Use /sessao ou /solo. Durante a sessão, o Renkage só considera mensagens iniciadas com RP:."].join("\n");
}
async function handleCommand(message, args) {
  const sub = normalize(args[0]);
  if (sub === "ajuda" || !sub) return replyLong(message, helpText());
  if (sub === "criar" || sub === "personagem") return message.reply("Crie ou selecione seu personagem em /personagem na Momoka. Conclua o sorteio de clã e elemento e distribua os pontos de atributo. Depois use /sessao ou /solo.");
  if (sub === "solo") {
    const friend = message.mentions.users.first();
    const title = args.slice(2).join(" ").trim() || "Aventura de Renkage";
    if (!friend || friend.bot || friend.id === message.author.id) return message.reply("Use !renkage solo @amigo Nome da aventura.");
    if (!message.channel.threads) return message.reply("Este canal não permite salas privadas.");
    const thread = await message.channel.threads.create({name:title.slice(0,90),type:ChannelType.PrivateThread,invitable:false,autoArchiveDuration:1440,reason:"Campanha privada de Renkage"});
    await thread.members.add(message.author.id);
    await thread.members.add(friend.id);
    await createSession(pool,{channelId:thread.id,guildId:message.guildId,title,scenario:"Aventura privada. O mestre apresenta a cena inicial.",ownerId:message.author.id,playerIds:[message.author.id,friend.id]});
    await pool.query("INSERT INTO mestre_campaigns(channel_id,guild_id,title,history,active,mode,owner_id,player_ids) VALUES($1,$2,$3,'[]'::jsonb,TRUE,'private',$4,$5::jsonb) ON CONFLICT(channel_id) DO UPDATE SET active=TRUE,updated_at=NOW()",[thread.id,message.guildId,title,message.author.id,JSON.stringify([message.author.id,friend.id])]);
    const sessionState=(await pool.query("SELECT state FROM mestre_sessions WHERE channel_id=$1",[thread.id])).rows[0]?.state||{};
    const initiativeText=(sessionState.initiative||[]).map(x=>"<@"+x.user_id+"> ("+x.total+")").join(" → ");
    await thread.send({content:"Sessão privada iniciada. Ordem de iniciativa: "+initiativeText+". Primeiro turno: <@"+sessionState.turnOrder?.[0]+">. Cada jogador tem 3 ações por turno. Comecem as ações com RP:. Distância inicial: 20 metros."});
    return message.reply("Sala privada criada: "+thread.toString()+". Renkage já está ativo nela.");
  }
  if (sub === "campanha") return message.reply("Para iniciar uma sessão com jogadores e fichas sincronizadas, use /sessao. Para uma aventura privada com um amigo, use /solo.");
  if (sub === "encerrar") {
    const current = await getCampaign(message.channelId);
    if (!current) return message.reply("Não há campanha ativa neste canal.");
    const canManage = message.memberPermissions?.has("ManageGuild") || message.memberPermissions?.has("Administrator");
    if (current.owner_id && current.owner_id !== message.author.id && !canManage) {
      return message.reply("Apenas quem iniciou a campanha ou a administração pode encerrá-la.");
    }
    await pool.query("UPDATE mestre_campaigns SET active=FALSE,updated_at=NOW() WHERE channel_id=$1", [message.channelId]);
    await pool.query("UPDATE mestre_sessions SET active=FALSE,updated_at=NOW() WHERE channel_id=$1", [message.channelId]);
    return message.reply("Sessão encerrada neste canal. O histórico permanece salvo.");
  }
  if (sub === "personagem-antigo") {
    const fields = args.slice(1).join(" ").split(";").map(value => value.trim());
    const [name, clan = "Sem clã", primary = "Ninjutsu"] = fields;
    if (!name || name.length < 2 || name.length > 24) return message.reply("Formato: !mestre personagem Nome;Clã;Especialização");
    const chosenClan = CLANS.find(value => normalize(value) === normalize(clan));
    const chosenPrimary = STYLES.find(value => normalize(value) === normalize(primary));
    if (!chosenClan || !chosenPrimary) return message.reply("Clã ou especialização inválida. Clãs: " + CLANS.join(", ") + ". Especializações: " + STYLES.join(", ") + ".");
    const existing = await getCharacter(message.guildId, message.author.id);
    if (existing) return message.reply("Você já possui a ficha de " + existing.name + ". Use !mestre ficha.");
    const result = await pool.query("INSERT INTO mestre_characters (guild_id,owner_id,name,clan,primary_style) VALUES ($1,$2,$3,$4,$5) RETURNING *", [message.guildId, message.author.id, name, chosenClan, chosenPrimary]);
    return message.reply("Ficha criada para **" + result.rows[0].name + "**.\nClã: **" + chosenClan + "**\nEspecialização: **" + chosenPrimary + "** (+3 nas perícias correspondentes).\nVocê pode usar outras áreas, mas sem bônus de especialização. Todos os atributos começam em 1. Use !mestre ficha.");
  }
  if (sub === "ficha") {
    const character = await getCharacter(message.guildId, message.author.id);
    if (!character) return message.reply("Você ainda não tem ficha. Use !renkage criar para abrir o painel privado.");
    const attributes = Object.entries(character.attributes).map(([key, value]) => "• " + (ATTRIBUTE_LABELS[key] || key) + ": **" + value + "**");
    return message.reply("**FICHA — " + character.name + "**\nClã: **" + character.clan + "**\nEspecialização: **" + character.primary_style + "**\n" + attributes.join("\n") + "\n*Bônus de especialização: +3 na área escolhida; outras áreas não recebem esse bônus.*");
  }
  if (sub === "teste") {
    const rawSkill = normalize(args[1]).replace(/ /g, "");
    const skillKey = Object.keys(SKILLS).find(item => normalize(item) === rawSkill || normalize(SKILLS[item].label).replace(/ /g, "") === rawSkill);
    const difficulty = Number(args[2]);
    if (!skillKey || !Number.isInteger(difficulty) || difficulty < 5 || difficulty > 30) return message.reply("Formato: !mestre teste genjutsu 15. Dificuldade de 5 a 30.");
    const character = await getCharacter(message.guildId, message.author.id);
    if (!character) return message.reply("Crie sua ficha primeiro: !mestre personagem SeuNome.");
    const skill = SKILLS[skillKey];
    const check = resolveCheck({ attributeValue: Number(character.attributes[skill.attribute] || 0), skillBonus: getSkillBonus(character, skillKey), clanBonus: getClanBonus(character, skillKey), difficulty });
    return message.reply(formatCheck(check, skill.label));
  }
  return message.reply("Comando não reconhecido. Use !mestre ajuda.");
}

const JUTSU_RANK_COST = {E:1,D:3,C:5,B:7,A:9,S:11};
function masteryCostReduction(character,technique) {
  const type=technique.type==="genjutsu"?"genjutsu":"ninjutsu";
  const points=Number(character.masteries?.[type]||0);
  return points>=50?4:points>=30?3:points>=15?2:points>=5?1:0;
}
function getDistance(state,a,b) {
  return Number(state.distances?.[pairKey(a,b)] ?? 20);
}
function setDistance(state,a,b,value) {
  state.distances ||= {};
  state.distances[pairKey(a,b)] = Math.max(0,Math.min(200,Number(value)||0));
}
function findTarget(message,session) {
  const mentioned=message.mentions.users.find(user=>session.player_ids.includes(user.id)&&user.id!==message.author.id);
  if(mentioned) return mentioned.id;
  const others=session.player_ids.filter(id=>id!==message.author.id);
  return others.length===1?others[0]:null;
}
function parseSeals(text) {
  const match=text.match(/selos?\s*[:=-]\s*([^.;]+)/i);
  if(!match) return null;
  return match[1].split(/[,>+\-]/).map(x=>normalize(x)).filter(Boolean);
}
function checkSealSequence(text,technique) {
  if(!Array.isArray(technique.seals)||!technique.seals.length) return {ok:true};
  const supplied=parseSeals(text);
  if(!supplied) return {ok:false,missing:true};
  return {ok:supplied.length===technique.seals.length&&supplied.every((seal,i)=>seal===normalize(technique.seals[i]))};
}
function rollBonus(character,skillKey) {
  return getSkillBonus(character,skillKey)+getClanBonus(character,skillKey);
}
function targetDefense(target,state,targetId,kind,d20) {
  const guards=state.guards||{};
  if(guards[targetId]) {
    const mode=guards[targetId];
    delete guards[targetId];
    const attr=mode==="chakra"||mode==="puppet"?Number(target.attributes.con||1):mode==="physical"?Number(target.attributes.tai||1):Number(target.attributes.vel||1);
    const skillKey=mode==="chakra"?"controleChakra":mode==="puppet"?"marionetes":mode==="physical"?"taijutsu":"furtividade";
    const bonus=rollBonus(target,skillKey);
    return {total:d20()+attr+bonus,mode,bonus};
  }
  const reactions=state.reactions||{};
  if(reactions[targetId]) {
    reactions[targetId]=false;
    const bonus=rollBonus(target,"furtividade");
    return {total:d20()+Number(target.attributes.vel||1)+bonus,mode:"esquiva",bonus};
  }
  const bonus=rollBonus(target,"furtividade");
  return {total:10+Number(target.attributes.vel||1)+bonus,mode:"defesa passiva",bonus};
}
function applyDamage(target,damage,defenseMode) {
  if(defenseMode==="puppet") {
    const puppet=(target.puppets||[]).find(p=>p.id===target.active_puppet_id&&Number(p.integrity)>0);
    if(puppet) {
      const absorbed=Math.min(Number(puppet.integrity),damage);
      puppet.integrity=Math.max(0,Number(puppet.integrity)-absorbed);
      const overflow=Math.max(0,damage-absorbed);
      if(puppet.integrity<=0)target.active_puppet_id=null;
      if(overflow>0)target.current_pv=Math.max(0,target.current_pv-overflow);
      return "A marionete "+puppet.name+" absorveu "+absorbed+" PV"+(puppet.integrity<=0?" e foi sacrificada":"")+(overflow>0?"; "+overflow+" PV atingiram o personagem":"")+".";
    }
  }
  target.current_pv=Math.max(0,target.current_pv-damage);
  return damage+" PV de dano ao personagem.";
}
function awardMastery(character,state,category) {
  state.masteryAwards ||= {};
  const key=character.user_id+":"+Number(state.round||1)+":"+category;
  if(state.masteryAwards[key])return false;
  character.masteries ||= {};
  character.masteries[category]=Math.min(50,Number(character.masteries[category]||0)+1);
  state.masteryAwards[key]=true;
  return true;
}
function actionCost(state,userId,cost) {
  const remaining=Number(state.actions?.[userId]??3);
  if(cost>remaining) return false;
  state.actions[userId]=remaining-cost;
  return true;
}
function advanceTurn(state,playerIds) {
  const order=Array.isArray(state.turnOrder)&&state.turnOrder.length?state.turnOrder:playerIds;
  let index=Number(state.turnIndex||0)+1,roundEnded=false;
  if(index>=order.length) {
    index=0;roundEnded=true;state.round=Number(state.round||1)+1;
    state.actions=Object.fromEntries(playerIds.map(id=>[id,3]));
    state.reactions=Object.fromEntries(playerIds.map(id=>[id,true]));
    state.guards={};state.masteryAwards={};
  } else {
    state.actions[order[index]]=3;
  }
  state.turnIndex=index;
  return {next:order[index],roundEnded};
}

client.on("messageCreate", async message => {
  if (message.author.bot || !message.guildId) return;
  const content=message.content.trim();
  if (normalize(content).startsWith("!mestre") || normalize(content).startsWith("!renkage")) {
    try { await handleCommand(message, content.split(/\s+/).slice(1)); }
    catch (error) { console.error("Erro no comando:",error); await message.reply("Ocorreu um erro ao executar o comando."); }
    return;
  }
  const rpMatch = content.match(/^RP(?:zinho|zão|zao)?\s*:\s*([\s\S]*)$/i);
  if (!rpMatch) return;
  const found=await pool.query("SELECT * FROM mestre_sessions WHERE channel_id=$1 AND active=TRUE",[message.channelId]).catch(error=>{console.error("Falha ao localizar sessão RP:",error);return {rows:[]};});
  const session=found.rows[0];
  if(!session) return message.reply("⚠️ Não encontrei uma sessão ativa neste canal. Inicie uma sessão com /sessao ou use a sala privada criada por /solo.");
  if(!(session.player_ids||[]).includes(message.author.id)) return message.reply("⚠️ Você não está registrado como participante desta sessão. Encerre e crie a sessão novamente incluindo seu usuário na lista de jogadores.");
  const actionText=rpMatch[1].trim();
  if(!actionText) return message.reply("Depois de RP:, descreva a ação.");
  try {
    const c=await syncCombatSheet(pool,message.guildId,message.author.id);
    if(!c) return message.reply("Sua ficha shinobi não foi encontrada na Momoka.");
    const ids=session.player_ids||[],state=session.state||{};
    state.actions ||= Object.fromEntries(ids.map(id=>[id,3]));
    state.reactions ||= Object.fromEntries(ids.map(id=>[id,true]));
    state.turnOrder ||= ids;
    state.turnIndex ??= 0;
    state.distances ||= Object.fromEntries(ids.flatMap((a,i)=>ids.slice(i+1).map(b=>[pairKey(a,b),20])));
    state.guards ||= {};
    state.traps ||= [];
    const lower=normalize(actionText),targetId=findTarget(message,session);
    const target=targetId?await syncCombatSheet(pool,message.guildId,targetId):null;
    const d20=()=>Math.floor(Math.random()*20)+1;
    const isGuard=/\b(bloqueio|bloquear|me defendo|preparo defesa|esquiva|esquivar|kawarimi|marionete na frente|protejo com marionete|sacrifico a marionete|sacrifico minha marionete)\b/.test(lower);
    const passTurn=/\b(fim do meu turno|encerro meu turno|passo meu turno|termino meu turno)\b/.test(lower);
    const currentTurn=state.turnOrder[state.turnIndex]||ids[0];
    if(currentTurn!==message.author.id&&!isGuard)return message.reply("Ainda não é seu turno. Agora é a vez de <@"+currentTurn+">. Você pode usar RP: para uma reação defensiva.");
    let outcome="",usedReaction=false,modifiedTarget=false,masteryCategory=null;
    if(passTurn) {
      state.actions[message.author.id]=0;
      outcome="Você encerrou seu turno. Aguardando os outros participantes.";
    } else if(isGuard) {
      if(!state.reactions[message.author.id]) return message.reply("Sua reação defensiva já foi usada nesta rodada.");
      const defensiveJutsu=(c.known_jutsus||[]).find(x=>typeof x!=="string"&&x.type==="defense"&&lower.includes(normalize(x.name||"")));
      if(defensiveJutsu) {
        const seals=checkSealSequence(actionText,defensiveJutsu);
        if(!seals.ok&&seals.missing)return message.reply("Informe os selos de "+defensiveJutsu.name+": "+(defensiveJutsu.seals||[]).join(", ")+".");
        const cost=Math.max(1,(JUTSU_RANK_COST[String(defensiveJutsu.rank||"E").toUpperCase()]||Number(defensiveJutsu.cost||1))-masteryCostReduction(c,defensiveJutsu));
        if(c.current_chk<cost)return message.reply("CHK insuficiente para "+defensiveJutsu.name+".");
        c.current_chk-=seals.ok?cost:Math.max(1,Math.ceil(cost/2));
        if(seals.ok) state.guards[message.author.id]="dodge";
        outcome=seals.ok?defensiveJutsu.name+" preparado como reação. Custo: "+cost+" CHK.":"Selos incorretos: "+defensiveJutsu.name+" falhou e consumiu CHK parcial.";
        masteryCategory="ninjutsu";
      } else {
        const activePuppet=(c.puppets||[]).find(p=>p.id===c.active_puppet_id&&Number(p.integrity)>0);
        if(/marionete/.test(lower)&&!activePuppet)return message.reply("Você não tem uma marionete ativa em condições de proteger seu personagem.");
        if(/chakra/.test(lower)&&c.current_chk<1)return message.reply("Você não tem CHK suficiente para bloquear com chakra.");
        if(/chakra/.test(lower))c.current_chk-=1;
        state.guards[message.author.id]=/marionete/.test(lower)?"puppet":/chakra/.test(lower)?"chakra":/bloqueio|bloquear/.test(lower)?"physical":"dodge";
        outcome="Reação preparada: "+(state.guards[message.author.id]==="puppet"?"marionete na defesa":state.guards[message.author.id]==="chakra"?"bloqueio de chakra":state.guards[message.author.id]==="physical"?"bloqueio físico":"esquiva")+".";
      }
      state.reactions[message.author.id]=false;
      usedReaction=true;
    } else {
      const j=(c.known_jutsus||[]).find(x=>lower.includes(normalize(typeof x==="string"?x:(x.name||x.id||""))));
      const tool=c.inventory?.tools?.find(x=>lower.includes(normalize(x.name))&&Number(x.quantity)>0);
      const weapon=c.inventory?.weapons?.find(x=>lower.includes(normalize(x.name)));
      const moveIntent=/\b(corro|corre|avanço|avanco|aproximo|aproxima|recuo|recuar|fujo|fugir|movimento)\b/.test(lower);
      const attackIntent=/\b(ataco|atacar|golpeio|golpear|acerto|chuto|soco|corto|cortar|arremesso|lanco|lanço)\b/.test(lower);
      const trapIntent=/\b(preparo|armar|coloco|instalo)\b/.test(lower)&&/\b(armadilha|fio|fios)\b/.test(lower);
      const detectIntent=/\b(procuro|procurar|detecto|detectar|examino)\b/.test(lower)&&/\b(armadilha|fio|fios)\b/.test(lower);
      const switchPuppet=/\b(troco|trocar|mudo|ativo)\b/.test(lower)&&/\bmarionete\b/.test(lower);
      const puppetAttack=/\bmarionete\b/.test(lower)&&/\b(ataca|atacar|golpeia|golpear)\b/.test(lower);
      if(switchPuppet) {
        const puppet=(c.puppets||[]).find(p=>lower.includes(normalize(p.name))&&Number(p.integrity)>0);
        if(!puppet)return message.reply("Informe uma marionete existente e íntegra para trocar.");
        if(puppet.id===c.active_puppet_id)return message.reply("Essa marionete já está ativa.");
        if(!actionCost(state,message.author.id,1))return message.reply("Você já utilizou suas três ações nesta rodada.");
        c.active_puppet_id=puppet.id;
        masteryCategory="marionetes";
        outcome="Marionete ativa trocada para "+puppet.name+". A troca consumiu 1 ação.";
      } else if(puppetAttack) {
        if(!target)return message.reply(ids.length>2?"Marque o alvo com @menção.":"Não encontrei o outro participante.");
        const puppet=(c.puppets||[]).find(p=>p.id===c.active_puppet_id&&Number(p.integrity)>0);
        if(!puppet)return message.reply("Você precisa ter uma marionete ativa e íntegra.");
        if(getDistance(state,message.author.id,targetId)>10)return message.reply("A marionete está fora do alcance de 10 metros.");
        if(!actionCost(state,message.author.id,1))return message.reply("Você já utilizou suas três ações nesta rodada.");
        const equipped=(puppet.equipped||[]).find(x=>Number(x.baseDamage)>0);
        const base=Number(equipped?.baseDamage||3),attack=d20()+Number(c.attributes.con||1)+rollBonus(c,"marionetes"),def=targetDefense(target,state,targetId,"physical",d20),margin=attack-def.total;
        masteryCategory="marionetes";
        if(margin>0){const damage=base+Math.floor(margin/3),damageText=applyDamage(target,damage,def.mode);modifiedTarget=true;outcome=puppet.name+" atacou ("+attack+" vs "+def.total+"). "+damageText;}
        else outcome=puppet.name+" não conseguiu atingir o alvo ("+attack+" vs "+def.total+").";
      } else if(moveIntent) {
        if(!actionCost(state,message.author.id,1)) return message.reply("Você já utilizou suas três ações nesta rodada.");
        const meters=5+(2*Number(c.attributes.vel||1)),retreat=/\b(recuo|recuar|fujo|fugir)\b/.test(lower);
        for(const otherId of ids.filter(id=>id!==message.author.id)) {
          const before=getDistance(state,message.author.id,otherId);
          setDistance(state,message.author.id,otherId,retreat?before+meters:before-meters);
        }
        const triggered=[];
        for(const trap of state.traps.filter(x=>x.owner_id!==message.author.id)) {
          const before=Number(trap.positions?.[message.author.id]??20);
          const after=getDistance(state,message.author.id,trap.owner_id);
          trap.positions ||= {};trap.positions[message.author.id]=after;
          if(before>2&&after<=2) {
            const detection=d20()+Number(c.attributes.per||1)+rollBonus(c,"percepcao");
            if(detection>=Number(trap.difficulty||15))outcome+=" Você percebeu uma armadilha antes de acioná-la (PER "+detection+").";
            else {
              c.current_pv=Math.max(0,c.current_pv-3);
              c.conditions=[...(c.conditions||[]),"Preso em armadilha de fios"];
              outcome+=" Uma armadilha de fios foi acionada: -3 PV e condição Preso.";
            }
            triggered.push(trap);
          }
        }
        state.traps=state.traps.filter(x=>!triggered.includes(x));
        const distance=targetId?getDistance(state,message.author.id,targetId):null;
        outcome=(retreat?"Recuou ":"Avançou ")+meters+" metros."+(distance===null?"":" Distância do alvo: "+distance+" m ("+distanceCategory(distance)+").")+outcome;
      } else if(detectIntent) {
        masteryCategory="armadilhas";
        if(!actionCost(state,message.author.id,1)) return message.reply("Você já utilizou suas três ações nesta rodada.");
        const trap=state.traps.find(x=>x.owner_id!==message.author.id);
        if(!trap) outcome="Você procurou, mas não encontrou nenhuma armadilha ativa.";
        else {
          const total=d20()+Number(c.attributes.per||1)+rollBonus(c,"percepcao");
          if(total>=Number(trap.difficulty||15)){state.traps=state.traps.filter(x=>x!==trap);outcome="Armadilha detectada e desativada. Teste: "+total+".";}
          else outcome="Você não percebeu a armadilha. Teste: "+total+".";
        }
      } else if(trapIntent||tool?.id==="wire") {
        masteryCategory="armadilhas";
        if(!tool||tool.id!=="wire") return message.reply("Você precisa ter um rolo de fios no inventário.");
        if(!actionCost(state,message.author.id,1)) return message.reply("Você já utilizou suas três ações nesta rodada.");
        state.traps.push({owner_id:message.author.id,difficulty:15,created_round:state.round,description:"Armadilha simples de fios",positions:Object.fromEntries(ids.filter(id=>id!==message.author.id).map(id=>[id,getDistance(state,message.author.id,id)]))});
        outcome="Armadilha simples preparada com fios. Um oponente pode tentar percebê-la com PER.";
      } else if(j) {
        const technique=typeof j==="string"?{name:j,cost:1,baseDamage:0,actions:1,range:10,seals:[]}:j;
        masteryCategory=technique.type==="genjutsu"?"genjutsu":"ninjutsu";
        const rankCost=JUTSU_RANK_COST[String(technique.rank||"").toUpperCase()]??Number(technique.cost??1);
        const cost=Math.max(1,rankCost-masteryCostReduction(c,technique)),actionsNeeded=technique.type==="defense"?0:Math.max(1,Number(technique.actions||1));
        if(c.current_chk<cost)return message.reply("CHK insuficiente para "+technique.name+".");
        if((technique.type==="genjutsu"||Number(technique.baseDamage||0)>0)&&!target)return message.reply("Marque o alvo com @menção para usar "+technique.name+".");
        if(target&&Number(technique.range||0)>0&&getDistance(state,message.author.id,targetId)>Number(technique.range))return message.reply("O alvo está fora do alcance de "+technique.name+". Distância: "+getDistance(state,message.author.id,targetId)+" m.");
        const seals=checkSealSequence(actionText,technique);
        if(!seals.ok&&seals.missing)return message.reply("Informe os selos na própria ação. Exemplo: RP: uso "+technique.name+"; selos: "+(technique.seals||[]).join(", ")+".");
        if(!seals.ok) {
          if(!actionCost(state,message.author.id,1))return message.reply("Você já utilizou suas três ações nesta rodada.");
          const partial=Math.max(1,Math.ceil(cost/2));c.current_chk=Math.max(0,c.current_chk-partial);
          outcome="Sequência de selos incorreta. A técnica falhou; foram gastos "+partial+" CHK e 1 ação.";
        } else {
          if(!actionCost(state,message.author.id,actionsNeeded))return message.reply("Você não tem ações suficientes para executar essa técnica.");
          c.current_chk-=cost;
          if(technique.type==="defense") {
            if(!state.reactions[message.author.id])return message.reply("Sua reação defensiva já foi usada nesta rodada.");
            state.reactions[message.author.id]=false;
            state.guards[message.author.id]="dodge";
            outcome=technique.name+" preparado como reação defensiva. Custo: "+cost+" CHK.";
          } else if(technique.type==="genjutsu"&&target) {
            const application=d20()+Number(c.attributes.gen||1)+rollBonus(c,"genjutsu"),resistance=d20()+Number(target.attributes.per||1)+rollBonus(target,"percepcao");
            if(application>resistance) {
              const control=d20()+Number(c.attributes.con||1)+rollBonus(c,"controleChakra"),controlDifficulty=10+Number(target.attributes.per||1)+rollBonus(target,"percepcao");
              if(control>=controlDifficulty) {
                target.conditions=[...(target.conditions||[]),"Genjutsu: "+technique.name];
                modifiedTarget=true;
                outcome=technique.name+" aplicado. Aplicação "+application+" vs "+resistance+"; controle "+control+" vs "+controlDifficulty+".";
              } else outcome="O genjutsu foi aplicado, mas o controle falhou ("+control+" vs "+controlDifficulty+").";
            } else outcome="O alvo resistiu ao genjutsu ("+application+" vs "+resistance+").";
          } else if(Number(technique.baseDamage||0)>0&&target) {
            const attack=d20()+Number(c.attributes.nin||1)+rollBonus(c,"ninjutsu"),def=targetDefense(target,state,targetId,"chakra",d20),margin=attack-def.total;
            if(margin>0) {
              const damage=Number(technique.baseDamage)+Math.floor(margin/3);
              const damageText=applyDamage(target,damage,def.mode);modifiedTarget=true;
              outcome=technique.name+" acertou ("+attack+" vs "+def.total+"; "+def.mode+"). "+damageText;
            } else outcome=technique.name+" foi evitado ("+attack+" vs "+def.total+"; "+def.mode+").";
          } else outcome=technique.name+" executado. Custo: "+cost+" CHK. "+(technique.effect||"");
        }
      } else if(tool) {
        masteryCategory="ferramentas";
        const toolRange=Number(tool.range||10);
        if(target&&getDistance(state,message.author.id,targetId)>toolRange)return message.reply("Alvo fora do alcance da ferramenta. Distância: "+getDistance(state,message.author.id,targetId)+" m.");
        if((tool.baseDamage||0)>0&&!target)return message.reply("Marque o alvo com @menção para usar "+tool.name+".");
        if(!actionCost(state,message.author.id,1))return message.reply("Você já utilizou suas três ações nesta rodada.");
        if(tool.consumable!==false)tool.quantity-=1;
        if(tool.id==="smoke") {
          state.coveredBy=message.author.id;
          outcome="Bomba de fumaça utilizada. A área está encoberta para a próxima ação narrativa.";
        } else if(Number(tool.baseDamage||0)>0&&target) {
          const attack=d20()+Number(c.attributes.con||1)+rollBonus(c,"controleChakra"),def=targetDefense(target,state,targetId,"physical",d20),margin=attack-def.total;
          if(margin>0){const damage=Number(tool.baseDamage)+Math.floor(margin/3),damageText=applyDamage(target,damage,def.mode);modifiedTarget=true;outcome=tool.name+" acertou ("+attack+" vs "+def.total+"; "+def.mode+"). "+damageText+" Restam "+tool.quantity+".";}
          else outcome=tool.name+" foi evitada. Restam "+tool.quantity+".";
        } else outcome="Utilizou "+tool.name+". "+(tool.consumable===false?"Item reutilizável.":"Restam "+tool.quantity+".");
      } else if(attackIntent) {
        if(weapon)masteryCategory="armas";
        if(!target)return message.reply(ids.length>2?"Marque o alvo com @menção para atacar.":"Não encontrei o outro participante.");
        if(getDistance(state,message.author.id,targetId)>2)return message.reply("Armas corpo a corpo exigem até 2 metros. Distância atual: "+getDistance(state,message.author.id,targetId)+" m.");
        if(!actionCost(state,message.author.id,1))return message.reply("Você já utilizou suas três ações nesta rodada.");
        const base=Number(weapon?.baseDamage||2),attack=d20()+Number(c.attributes.tai||1)+rollBonus(c,weapon?"armamentos":"taijutsu"),def=targetDefense(target,state,targetId,"physical",d20),margin=attack-def.total;
        if(margin>0){const damage=base+Math.floor(margin/3),damageText=applyDamage(target,damage,def.mode);modifiedTarget=true;outcome=(weapon?.name||"Ataque desarmado")+" acertou ("+attack+" vs "+def.total+"; "+def.mode+"). "+damageText;}
        else outcome="Ataque evitado ("+attack+" vs "+def.total+"; "+def.mode+").";
      } else {
        if(!actionCost(state,message.author.id,1))return message.reply("Você já utilizou suas três ações nesta rodada.");
        outcome="Ação narrativa registrada: "+actionText.slice(0,300)+".";
      }
    }
    await saveCombatSheet(pool,c);
    if(modifiedTarget&&target)await saveCombatSheet(pool,target);
    const turnAdvance=(passTurn||Number(state.actions[message.author.id]??0)<=0)?advanceTurn(state,ids):null;
    const roundEnded=Boolean(turnAdvance?.roundEnded);
    if(masteryCategory)awardMastery(c,state,masteryCategory);
    c.combat_actions=Number(state.actions[message.author.id]??3);
    await saveCombatSheet(pool,c);
    const history=Array.isArray(state.history)?state.history:[];
    history.push({user_id:message.author.id,action:actionText,result:outcome,round:state.round,at:new Date().toISOString()});
    state.history=history.slice(-40);
    const playerContext=ids.map(id=>{
      const ch=id===message.author.id?c:(id===targetId?target:null);
      return ch?ch.name+" — clã "+ch.clan+", especialização "+ch.primary_style+", atributos "+JSON.stringify(ch.attributes):"Jogador "+id;
    }).join("\\n");
    const aiHistory=Array.isArray(state.aiHistory)?state.aiHistory:[];
    let narration="";
    try {
      const gm=await callGM([...aiHistory,{role:"user",content:"Cenário: "+session.scenario+"\\nAção de "+c.name+": "+actionText+"\\nResultado mecânico obrigatório: "+outcome+"\\nNarre somente a consequência, sem mudar os números ou decidir a próxima ação."}],playerContext);
      narration=String(gm.narration||"").trim();
      aiHistory.push({role:"user",content:c.name+": "+actionText},{role:"assistant",content:narration||outcome});
      state.aiHistory=aiHistory.slice(-12);
    } catch(error) {
      console.warn("Falha na narração por IA; usando resultado do sistema:",error.message);
    }
    await pool.query("UPDATE mestre_sessions SET state=$1::jsonb,updated_at=NOW() WHERE channel_id=$2",[JSON.stringify(state),message.channelId]);
    const remaining=Number(state.actions[message.author.id]??0);
    const reply=[narration,outcome,"Ações restantes: "+remaining+"/3 • Reação: "+(state.reactions[message.author.id]?"disponível":"usada")+" • Rodada: "+state.round+(turnAdvance?" • Próximo turno: <@"+turnAdvance.next+">":"")+(roundEnded?" (nova rodada iniciada)":"")].filter(Boolean).join("\\n");
    await message.reply("**"+c.name+"**\\n"+reply);
    const fresh=await syncCombatSheet(pool,message.guildId,message.author.id);
    try{await (await client.users.fetch(message.author.id)).send({embeds:[privateCombatEmbed(fresh)]});}catch(e){console.warn("DM privada indisponível:",e.message);}
    if(targetId&&target){const freshTarget=await syncCombatSheet(pool,message.guildId,targetId);try{await (await client.users.fetch(targetId)).send({embeds:[privateCombatEmbed(freshTarget)]});}catch(e){console.warn("DM do alvo indisponível:",e.message);}}
  } catch(error) {
    console.error("Erro ao resolver RP:",error);
    await message.reply("Não consegui resolver a ação. Nenhuma alteração foi confirmada.");
  }
});
const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, service: "mestre-rpg" }));
  }
  res.writeHead(404);
  res.end("Not found");
});
server.listen(port, "0.0.0.0", () => console.log("Mestre RPG health server na porta " + port));
client.once("ready", async () => {
  console.log("Mestre RPG conectado como " + client.user.tag);
  for (const guild of client.guilds.cache.values()) {
    try { await client.application.commands.set(slashCommands, guild.id); console.log("Comandos / sincronizados no servidor " + guild.id); }
    catch (error) { console.error("Falha ao registrar comandos / no servidor " + guild.id, error); }
  }
});
client.on("guildCreate", async guild => {
  try { await client.application.commands.set(slashCommands, guild.id); console.log("Comandos / sincronizados no novo servidor " + guild.id); }
  catch (error) { console.error("Falha ao registrar comandos / no novo servidor " + guild.id, error); }
});
client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  try { await handleSlashCommand(interaction); }
  catch (error) {
    console.error("Erro no comando /:", error);
    const payload = { content: "Ocorreu um erro ao executar o comando. Confira os logs.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});
await client.login(token);
async function shutdown() {
  await client.destroy();
  await pool.end();
  server.close();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
