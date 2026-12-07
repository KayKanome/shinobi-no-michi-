import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setupSocialInteractions, handleRpMessage } from "./social.js";
import { handleRpgCommand } from "./rpg-system.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number.parseInt(process.env.PORT ?? "3000", 10);
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN ?? "";
const DATA_DIRECTORY = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIRECTORY, "players.json");
const DATABASE_URL = process.env.DATABASE_URL ?? "";
const MAX_BODY_BYTES = 1024 * 1024;
const TRAINING_COOLDOWN_MS = 60 * 60 * 1000;
const MISSION_COOLDOWN_MS = 3 * 60 * 60 * 1000;

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT precisa ser um número entre 1 e 65535.");
}

export const missions = [
  { id: 1, name: "Entrega na área comercial", description: "Leve um pacote importante até a área comercial da vila.", xp: 40, ryos: 30, mastery: "ferramentas" },
  { id: 2, name: "Ajuda na biblioteca", description: "Organize pergaminhos e ajude os moradores na biblioteca.", xp: 55, ryos: 40, mastery: "armadilhas" },
  { id: 3, name: "Coleta de ervas", description: "Encontre ervas medicinais para a equipe da academia.", xp: 70, ryos: 50, mastery: "ninjutsu" }
];

export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

export function rankForLevel(level) {
  if (level >= 10) return "Jounin";
  if (level >= 5) return "Chuunin";
  if (level >= 2) return "Genin";
  return "Estudante";
}

export function normalizeShinobiAttributes(player) {
  const old = player.attributes || {};
  const legacyKeys = ["forca","agilidade","vitalidade","inteligencia","percepcao","controleChakra"];
  if (!player.legacyAttributes && legacyKeys.some(key => old[key] !== undefined)) {
    player.legacyAttributes = Object.fromEntries(legacyKeys.filter(key => old[key] !== undefined).map(key => [key, old[key]]));
  }
  const pick = (keys, fallback = 1) => {
    for (const key of keys) if (old[key] !== undefined && old[key] !== null) {
      const value = Number(old[key]);
      if (Number.isFinite(value)) return value;
    }
    return fallback;
  };
  player.attributes = {
    tai: pick(["tai","TAI","forca","força"]),
    nin: pick(["nin","NIN","ninjutsu"]),
    gen: pick(["gen","GEN","genjutsu"]),
    con: pick(["con","CON","controleChakra","controlechakra","controle de chakra"]),
    vel: pick(["vel","VEL","agilidade"]),
    per: pick(["per","PER","percepcao","percepção"])
  };
  player.attributePoints = Number.isFinite(Number(player.attributePoints)) ? Number(player.attributePoints) : 6;
  if(player.initialAttributePointsRemaining===undefined||player.initialAttributePointsRemaining===null)player.initialAttributePointsRemaining=Math.min(6,Math.max(0,player.attributePoints));
  if (!player.village || player.village === "Konohagakure") player.village = "Dawnagakure";
  player.attributeSchemaVersion = 2;
  return player;
}

export const STARTER_INVENTORY = {
  weapons: [
    {id:"sword",name:"Espada de treino",baseDamage:3,quantity:1,consumable:false},
    {id:"katana",name:"Katana de treino",baseDamage:4,quantity:1,consumable:false},
    {id:"bo",name:"Bastão de treino",baseDamage:3,quantity:1,consumable:false}
  ],
  tools: [
    {id:"kunai",name:"Kunai",baseDamage:2,range:30,quantity:5,consumable:true},
    {id:"shuriken",name:"Shuriken",baseDamage:2,range:30,quantity:5,consumable:true},
    {id:"smoke",name:"Bomba de fumaça",baseDamage:0,range:10,quantity:1,consumable:true},
    {id:"wire",name:"Rolo de fios",baseDamage:0,range:10,quantity:1,consumable:false},
    {id:"explosive-tag",name:"Selo explosivo",baseDamage:5,range:10,quantity:2,consumable:true}
  ]
};

export const CLAN_KEY_ATTRIBUTE = {
  "Kazekage":"nin","Kaguya":"tai","Inuzuka":"vel","Nara":"gen","Hyūga":"per",
  "Uzumaki":"con","Uchiha":"gen","Senju":"con","Ōtsutsuki":"nin","Hatake":"vel",
  "Akimichi":"tai","Yamanaka":"gen","Yuki":"nin","Aburame":"con","Hoshikage":"nin"
};

export function createPlayer(id, name, now = new Date()) {
  return {
    id,
    name,
    village: "Dawnagakure",
    clan: "Sem clã",
    rank: "Estudante",
    level: 1,
    xp: 0,
    ryos: 100,
    chakra: 100,
    maxChakra: 100,
    style: null,
    attributes: { tai: 1, nin: 1, gen: 1, con: 1, vel: 1, per: 1 },
    attributeSchemaVersion: 2,
    attributePoints: 6,
    initialAttributePointsRemaining: 6,
    element: null,
    knownJutsus: [
      {id:"bunshin",name:"Bunshin no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:10,actions:1,seals:["Bode","Carneiro"],effect:"Imagem ilusória simples."},
      {id:"henge",name:"Henge no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Cão","Javali","Carneiro"],effect:"Transformação de aparência."},
      {id:"kawarimi",name:"Kawarimi no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Boi","Cão","Cobra"],effect:"Técnica defensiva."},
      {id:"elemental",name:"Projétil Elemental de Treino",rank:"D",element:"Variável",cost:3,baseDamage:4,range:20,actions:1,seals:["Cobra","Carneiro","Macaco"],effect:"Ataque elemental básico."}
    ],
    masteries: { ninjutsu: 0, genjutsu: 0, armas: 0, ferramentas: 0, armadilhas: 0, marionetes: 0 },
    inventory: structuredClone(STARTER_INVENTORY),
    puppets: [],
    activePuppetId: null,
    puppet: null,
    companion: null,
    missionsCompleted: 0,
    lastTrainingAt: null,
    lastMissionAt: null,
    createdAt: new Date(now).toISOString()
  };
}

export function addExperience(player, amount) {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Quantidade de XP inválida.");
  player.xp += amount;
  player.attributePoints = Number(player.attributePoints ?? 0);
  let levelsGained = 0;
  while (player.xp >= player.level * 100) {
    player.xp -= player.level * 100;
    player.level += 1;
    player.attributePoints += 1;
    const clanKey = CLAN_KEY_ATTRIBUTE[player.clan];
    if (clanKey && Number(player.attributes?.[clanKey] ?? 1) < 10) player.attributes[clanKey] = Number(player.attributes[clanKey] ?? 1) + 1;
    levelsGained += 1;
  }
  player.rank = rankForLevel(player.level);
  return levelsGained;
}

function remainingTime(lastAction, cooldown, now) {
  if (!lastAction) return 0;
  const elapsed = now - new Date(lastAction).getTime();
  return Math.max(0, cooldown - elapsed);
}

function formatRemaining(milliseconds) {
  const totalMinutes = Math.ceil(milliseconds / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}min`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}min`;
}

function helpMessage() {
  return [
    "*SHINOBI NO MICHI — MENU*",
    "",
    "• !registrar Nome — criar personagem",
    "• !ficha — ver seus dados",
    "• !treinar — ganhar experiência e Ryos",
    "• !missoes — ver missões disponíveis",
    "• !missao 1 — realizar uma missão",
    "• !ranking — ver os shinobi em destaque",
    "• !rpg — sistema de estilos, clãs e atributos",
    "• !ajuda — mostrar este menu",
    "",
    "Comece com: !registrar Naruto"
  ].join("\n");
}

export async function handleCommand({ from, text, repository, now = Date.now() }) {
  if (!repository) throw new Error("O armazenamento de jogadores não foi configurado.");
  const raw = String(text ?? "").trim();
  if (!raw.startsWith("!")) return "Olá! Para ver os comandos do RPG, envie !ajuda.";

  const parts = raw.slice(1).trim().split(/\s+/);
  const command = normalizeText(parts.shift());
  const argument = parts.join(" ").trim();

  const rpgReply = await handleRpgCommand({ from, text: raw, repository, now });
  if (rpgReply !== null) return rpgReply;

  if (["ajuda", "help", "menu"].includes(command)) return helpMessage();

  if (command === "registrar") {
    const name = argument.replace(/\s+/g, " ");
    const validName = /^[\p{L}\p{M}]+(?:[ '-][\p{L}\p{M}]+)*$/u.test(name);
    if (name.length < 2 || name.length > 20 || !validName) {
      return "Escolha um nome de 2 a 20 letras. Exemplo: !registrar Naruto Uzumaki";
    }
    const existing = await repository.getPlayer(from);
    if (existing) return `Você já tem um personagem, *${existing.name}*. Envie !ficha para consultar sua ficha.`;
    const player = createPlayer(from, name, now);
    await repository.savePlayer(player);
    return [
      `Bem-vindo ao mundo shinobi, *${player.name}*!`,
      "",
      "Sua jornada começa em *Konohagakure*.",
      "Patente: Estudante",
      "Nível: 1 | XP: 0/100",
      "Ryos: 100",
      "",
      "Envie !ajuda para conhecer os comandos."
    ].join("\n");
  }

  if (command === "ficha") {
    const player = await repository.getPlayer(from);
    if (!player) return "Você ainda não tem personagem. Crie um com !registrar SeuNome.";
    return [
      `*FICHA DE ${player.name.toLocaleUpperCase("pt-BR")}*`,
      `Vila: ${player.village}`,
      `Clã: ${player.clan}`,
      `Patente: ${player.rank}`,
      `Nível: ${player.level}`,
      `Experiência: ${player.xp}/${player.level * 100} XP`,
      `Chakra: ${player.chakra}/${player.maxChakra}`,
      `Ryos: ${player.ryos}`,
      `Missões concluídas: ${player.missionsCompleted}`,
      `Pontuação em jogos: ${player.gameStats?.totalPoints ?? 0} pts`,
      `Conquistas: ${(player.gameStats?.achievements ?? []).join(", ") || "Nenhuma ainda"}`
    ].join("\n");
  }

  if (command === "treinar") {
    const player = await repository.getPlayer(from);
    if (!player) return "Você precisa criar seu personagem primeiro: !registrar SeuNome.";
    const wait = remainingTime(player.lastTrainingAt, TRAINING_COOLDOWN_MS, now);
    if (wait > 0) return `Você já treinou recentemente. Tente novamente em ${formatRemaining(wait)}.`;
    player.lastTrainingAt = new Date(now).toISOString();
    player.ryos += 10;
    const gainedLevels = addExperience(player, 25);
    await repository.savePlayer(player);
    const levelMessage = gainedLevels > 0 ? `\nVocê avançou para o nível *${player.level}* e agora é *${player.rank}*!` : "";
    return `Treino concluído! Você ganhou *25 XP* e *10 Ryos*.${levelMessage}\nEnvie !ficha para ver sua evolução.`;
  }

  if (command === "missoes") {
    return [
      "*QUADRO DE MISSÕES*",
      ...missions.map((mission) => `${mission.id}. *${mission.name}* — ${mission.xp} XP e ${mission.ryos} Ryos`),
      "",
      "Para realizar uma, envie !missao número. Exemplo: !missao 1",
      "Você pode concluir uma missão a cada 3 horas."
    ].join("\n");
  }

  if (command === "missao") {
    const player = await repository.getPlayer(from);
    if (!player) return "Você precisa criar seu personagem primeiro: !registrar SeuNome.";
    if (!/^\d+$/.test(argument)) return "Informe o número da missão. Envie !missoes para ver o quadro.";
    const mission = missions.find((item) => item.id === Number(argument));
    if (!mission) return "Missão não encontrada. Envie !missoes para consultar o quadro.";
    const wait = remainingTime(player.lastMissionAt, MISSION_COOLDOWN_MS, now);
    if (wait > 0) return `Você já concluiu uma missão recentemente. Volte em ${formatRemaining(wait)}.`;
    player.lastMissionAt = new Date(now).toISOString();
    player.missionsCompleted += 1;
    player.ryos += mission.ryos;
    player.masteries ||= {ninjutsu:0,genjutsu:0,armas:0,ferramentas:0,armadilhas:0,marionetes:0};
    player.masteries[mission.mastery]=Math.min(50,Number(player.masteries[mission.mastery]||0)+1);
    const gainedLevels = addExperience(player, mission.xp);
    await repository.savePlayer(player);
    const levelMessage = gainedLevels > 0 ? `\nVocê avançou para o nível *${player.level}* e agora é *${player.rank}*!` : "";
    return [
      `*MISSÃO CONCLUÍDA: ${mission.name}*`,
      mission.description,
      `Recompensa: *${mission.xp} XP*, *${mission.ryos} Ryos* e *+1 maestria em ${mission.mastery}*.`,
      `Missões concluídas: ${player.missionsCompleted}.${levelMessage}`
    ].join("\n");
  }

  if (["ranking", "rank"].includes(command)) {
    const players = await repository.getAllPlayers();
    if (players.length === 0) return "Ainda não há shinobi registrados. Seja o primeiro com !registrar SeuNome.";
    const topPlayers = players
      .sort((a, b) => (b.level * 1000 + b.xp) - (a.level * 1000 + a.xp))
      .slice(0, 5);
    return [
      "*RANKING SHINOBI*",
      ...topPlayers.map((player, index) => `${index + 1}. *${player.name}* — Nv. ${player.level} (${player.rank})`)
    ].join("\n");
  }

  return "Não reconheci esse comando. Envie !ajuda para ver a lista.";
}

let writeQueue = Promise.resolve();

async function readDatabase() {
  try {
    const content = await fs.readFile(DATA_FILE, "utf8");
    const database = JSON.parse(content);
    if (!database || typeof database !== "object" || !database.players || typeof database.players !== "object") {
      throw new Error("O arquivo de dados está em um formato inválido.");
    }
    if (!Array.isArray(database.processedMessageIds)) database.processedMessageIds = [];
    if (!database.rpCharacters || typeof database.rpCharacters !== "object") database.rpCharacters = {};
    if (!database.rpActiveCharacters || typeof database.rpActiveCharacters !== "object") database.rpActiveCharacters = {};
    if (!database.momokaChannels || typeof database.momokaChannels !== "object") database.momokaChannels = {};
    if (!database.muralChannels || typeof database.muralChannels !== "object") database.muralChannels = {};
    if (!database.communityStates || typeof database.communityStates !== "object") database.communityStates = {};
    if (!database.momokaRelationships || typeof database.momokaRelationships !== "object") database.momokaRelationships = {};
    if (!database.momokaMemories || typeof database.momokaMemories !== "object") database.momokaMemories = {};
    return database;
  } catch (error) {
    if (error.code === "ENOENT") return { players: {}, processedMessageIds: [], rpCharacters: {}, rpActiveCharacters: {}, momokaChannels: {}, muralChannels: {}, communityStates: {}, momokaRelationships: {}, momokaMemories: {} };
    throw error;
  }
}

async function writeDatabase(database) {
  await fs.mkdir(DATA_DIRECTORY, { recursive: true });
  const temporaryFile = `${DATA_FILE}.${process.pid}.tmp`;
  await fs.writeFile(temporaryFile, JSON.stringify(database, null, 2), "utf8");
  await fs.rename(temporaryFile, DATA_FILE);
}

function serializeWrite(operation) {
  const result = writeQueue.then(operation);
  writeQueue = result.catch(() => {});
  return result;
}

const localStore = {
  async getPlayer(id) {
    await writeQueue;
    const database = await readDatabase();
    return database.players[id] ?? null;
  },
  async savePlayer(player) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      database.players[player.id] = player;
      await writeDatabase(database);
      return player;
    });
  },
  async resetShinobiPlayer(id) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      delete database.players[id];
      await writeDatabase(database);
      return true;
    });
  },
  async getAllPlayers() {
    await writeQueue;
    const database = await readDatabase();
    return Object.values(database.players);
  },
  async getMomokaChatChannel(guildId) {
    await writeQueue;
    const database = await readDatabase();
    return database.momokaChannels[guildId] ?? null;
  },
  async setMomokaChatChannel(guildId, channelId) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      database.momokaChannels[guildId] = channelId;
      await writeDatabase(database);
      return channelId;
    });
  },
  async getMomokaRelationship(guildId, userId) {
    await writeQueue;
    const database = await readDatabase();
    return database.momokaRelationships[guildId]?.[userId] ?? null;
  },
  async setMomokaRelationship(guildId, userId, relationship) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      if (!database.momokaRelationships[guildId]) database.momokaRelationships[guildId] = {};
      database.momokaRelationships[guildId][userId] = relationship;
      await writeDatabase(database);
      return relationship;
    });
  },
  async clearMomokaRelationship(guildId, userId) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      if (database.momokaRelationships[guildId]) {
        delete database.momokaRelationships[guildId][userId];
        if (!Object.keys(database.momokaRelationships[guildId]).length) delete database.momokaRelationships[guildId];
      }
      await writeDatabase(database);
      return true;
    });
  },
  async getMomokaMemories(guildId, userId) {
    await writeQueue;
    const database = await readDatabase();
    const all = database.momokaMemories[guildId] ?? [];
    return all.filter(item => item.scope === "shared" || item.userId === userId).slice(-30);
  },
  async addMomokaMemory(guildId, memory) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      if (!Array.isArray(database.momokaMemories[guildId])) database.momokaMemories[guildId] = [];
      const list = database.momokaMemories[guildId];
      const duplicate = list.some(item => item.scope === memory.scope && item.userId === memory.userId && item.text.toLocaleLowerCase("pt-BR") === memory.text.toLocaleLowerCase("pt-BR"));
      if (!duplicate) list.push(memory);
      database.momokaMemories[guildId] = list.slice(-150);
      await writeDatabase(database);
      return !duplicate;
    });
  },
  async getMuralChannel(guildId) {
    await writeQueue;
    const database = await readDatabase();
    return database.muralChannels[guildId] ?? null;
  },
  async setMuralChannel(guildId, channelId) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      database.muralChannels[guildId] = channelId;
      await writeDatabase(database);
      return channelId;
    });
  },
  async getCommunityState(guildId) {
    await writeQueue;
    const database = await readDatabase();
    return database.communityStates[guildId] ?? null;
  },
  async setCommunityState(guildId, state) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      database.communityStates[guildId] = state;
      await writeDatabase(database);
      return state;
    });
  },
  async getRpCharacters(ownerId) {
    await writeQueue;
    const database = await readDatabase();
    return database.rpCharacters[ownerId] ?? [];
  },
  async saveRpCharacter(ownerId, character) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      const characters = database.rpCharacters[ownerId] ?? [];
      const index = characters.findIndex(item => item.id === character.id);
      if (index >= 0) characters[index] = character; else characters.push(character);
      database.rpCharacters[ownerId] = characters;
      await writeDatabase(database);
      return character;
    });
  },
  async deleteRpCharacter(ownerId, characterId) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      const characters = database.rpCharacters[ownerId] ?? [];
      const filtered = characters.filter(item => item.id !== characterId);
      database.rpCharacters[ownerId] = filtered;
      if (database.rpActiveCharacters[ownerId] === characterId) delete database.rpActiveCharacters[ownerId];
      await writeDatabase(database);
      return filtered.length !== characters.length;
    });
  },
  async getActiveRpCharacter(ownerId) {
    await writeQueue;
    const database = await readDatabase();
    const activeId = database.rpActiveCharacters[ownerId];
    return (database.rpCharacters[ownerId] ?? []).find(item => item.id === activeId) ?? null;
  },
  async setActiveRpCharacter(ownerId, characterId) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      const exists = (database.rpCharacters[ownerId] ?? []).some(item => item.id === characterId);
      if (!exists) return false;
      database.rpActiveCharacters[ownerId] = characterId;
      await writeDatabase(database);
      return true;
    });
  },
  async claimMessage(messageId) {
    return serializeWrite(async () => {
      const database = await readDatabase();
      if (database.processedMessageIds.includes(messageId)) return false;
      database.processedMessageIds.push(messageId);
      if (database.processedMessageIds.length > 5000) database.processedMessageIds.splice(0, database.processedMessageIds.length - 5000);
      await writeDatabase(database);
      return true;
    });
  }
};

function createPostgresStore() {
  let pool;
  let initialization;

  async function initialize() {
    if (!initialization) {
      initialization = (async () => {
        const { Pool } = await import("pg");
        pool = new Pool({
          connectionString: DATABASE_URL,
          max: 5,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 10000
        });
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_players (
            id TEXT PRIMARY KEY,
            data JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_processed_messages (
            message_id TEXT PRIMARY KEY,
            processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_momoka_settings (
            guild_id TEXT PRIMARY KEY,
            chat_channel_id TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`ALTER TABLE shinobi_momoka_settings ADD COLUMN IF NOT EXISTS mural_channel_id TEXT`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_momoka_relationships (
            guild_id TEXT NOT NULL, user_id TEXT NOT NULL, state JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (guild_id, user_id)
          )
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_momoka_memories (
            id BIGSERIAL PRIMARY KEY, guild_id TEXT NOT NULL, user_id TEXT,
            scope TEXT NOT NULL CHECK (scope IN ('user','shared')), memory TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS shinobi_momoka_memories_guild_idx ON shinobi_momoka_memories(guild_id, created_at DESC)`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_community_state (
            guild_id TEXT PRIMARY KEY, state JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_rp_characters (
            id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL,
            image_url TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
            introduction TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS shinobi_rp_characters_owner_idx ON shinobi_rp_characters(owner_id)`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_rp_active_characters (
            owner_id TEXT PRIMARY KEY,
            character_id TEXT NOT NULL REFERENCES shinobi_rp_characters(id) ON DELETE CASCADE,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_family_adoptions (
            id BIGSERIAL PRIMARY KEY,
            parent_id TEXT NOT NULL,
            child_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            responded_at TIMESTAMPTZ,
            CHECK (parent_id <> child_id)
          )
        `);
        await pool.query(`
          ALTER TABLE shinobi_family_adoptions
          DROP CONSTRAINT IF EXISTS shinobi_family_adoptions_status_check
        `);
        await pool.query(`
          ALTER TABLE shinobi_family_adoptions
          ADD CONSTRAINT shinobi_family_adoptions_status_check
          CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled'))
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS shinobi_marriages (
            id BIGSERIAL PRIMARY KEY,
            person_a TEXT NOT NULL,
            person_b TEXT NOT NULL,
            requester_id TEXT NOT NULL,
            recipient_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            responded_at TIMESTAMPTZ,
            CHECK (person_a <> person_b)
          )
        `);
        await pool.query(`ALTER TABLE shinobi_marriages ADD COLUMN IF NOT EXISTS role_a TEXT NOT NULL DEFAULT 'conjuge'`);
        await pool.query(`ALTER TABLE shinobi_marriages ADD COLUMN IF NOT EXISTS role_b TEXT NOT NULL DEFAULT 'conjuge'`);
        await pool.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS shinobi_marriages_active_pair
          ON shinobi_marriages (person_a, person_b) WHERE status IN ('pending', 'accepted')
        `);
        await pool.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS shinobi_marriages_one_active_a
          ON shinobi_marriages (person_a) WHERE status = 'accepted'
        `);
        await pool.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS shinobi_marriages_one_active_b
          ON shinobi_marriages (person_b) WHERE status = 'accepted'
        `);
        await pool.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS shinobi_family_active_pair
          ON shinobi_family_adoptions (parent_id, child_id)
          WHERE status IN ('pending', 'accepted')
        `);
      })().catch((error) => {
        initialization = null;
        throw error;
      });
    }
    return initialization;
  }

  return {
    initialize,
    async getPlayer(id) {
      await initialize();
      const result = await pool.query(
        "SELECT data FROM shinobi_players WHERE id = $1",
        [id]
      );
      const player = result.rows[0]?.data ?? null;
      if (!player) return null;
      const needsMigration = player.attributeSchemaVersion !== 2;
      normalizeShinobiAttributes(player);
      if (needsMigration) {
        await pool.query("UPDATE shinobi_players SET data=$2::jsonb, updated_at=NOW() WHERE id=$1", [id, JSON.stringify(player)]);
      }
      return player;
    },
    async savePlayer(player) {
      await initialize();
      normalizeShinobiAttributes(player);
      await pool.query(
        `INSERT INTO shinobi_players (id, data, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE
         SET data = EXCLUDED.data, updated_at = NOW()`,
        [player.id, JSON.stringify(player)]
      );
      return player;
    },
    async resetShinobiPlayer(id) {
      await initialize();
      const userId = String(id).replace(/^discord:/, "");
      await pool.query("DELETE FROM mestre_combat_sheets WHERE user_id=$1", [userId]);
      await pool.query("DELETE FROM shinobi_players WHERE id=$1", [id]);
      return true;
    },
    async getAllPlayers() {
      await initialize();
      const result = await pool.query("SELECT data FROM shinobi_players");
      return result.rows.map((row) => row.data);
    },
    async getMomokaChatChannel(guildId) {
      await initialize();
      const result = await pool.query("SELECT chat_channel_id FROM shinobi_momoka_settings WHERE guild_id=$1", [guildId]);
      return result.rows[0]?.chat_channel_id ?? null;
    },
    async setMomokaChatChannel(guildId, channelId) {
      await initialize();
      await pool.query(`INSERT INTO shinobi_momoka_settings (guild_id, chat_channel_id) VALUES ($1, $2) ON CONFLICT (guild_id) DO UPDATE SET chat_channel_id=EXCLUDED.chat_channel_id, updated_at=NOW()`, [guildId, channelId]);
      return channelId;
    },
    async getMomokaRelationship(guildId, userId) {
      await initialize();
      const result = await pool.query("SELECT state FROM shinobi_momoka_relationships WHERE guild_id=$1 AND user_id=$2", [guildId, userId]);
      return result.rows[0]?.state ?? null;
    },
    async setMomokaRelationship(guildId, userId, relationship) {
      await initialize();
      await pool.query(`INSERT INTO shinobi_momoka_relationships (guild_id, user_id, state, updated_at) VALUES ($1, $2, $3::jsonb, NOW()) ON CONFLICT (guild_id, user_id) DO UPDATE SET state=EXCLUDED.state, updated_at=NOW()`, [guildId, userId, JSON.stringify(relationship)]);
      return relationship;
    },
    async clearMomokaRelationship(guildId, userId) {
      await initialize();
      await pool.query("DELETE FROM shinobi_momoka_relationships WHERE guild_id=$1 AND user_id=$2", [guildId, userId]);
      return true;
    },
    async getMomokaMemories(guildId, userId) {
      await initialize();
      const result = await pool.query(`SELECT user_id AS "userId", scope, memory AS text, created_at AS "createdAt"
        FROM shinobi_momoka_memories WHERE guild_id=$1 AND (scope='shared' OR user_id=$2)
        ORDER BY created_at DESC LIMIT 30`, [guildId, userId]);
      return result.rows.reverse();
    },
    async addMomokaMemory(guildId, memory) {
      await initialize();
      const duplicate = await pool.query(`SELECT 1 FROM shinobi_momoka_memories
        WHERE guild_id=$1 AND scope=$2 AND COALESCE(user_id,'')=COALESCE($3,'')
        AND lower(memory)=lower($4) LIMIT 1`, [guildId, memory.scope, memory.userId ?? null, memory.text]);
      if (duplicate.rowCount) return false;
      await pool.query(`INSERT INTO shinobi_momoka_memories (guild_id,user_id,scope,memory)
        VALUES ($1,$2,$3,$4)`, [guildId, memory.userId ?? null, memory.scope, memory.text]);
      await pool.query(`DELETE FROM shinobi_momoka_memories WHERE id IN (
        SELECT id FROM shinobi_momoka_memories WHERE guild_id=$1 ORDER BY created_at DESC OFFSET 150
      )`, [guildId]);
      return true;
    },
    async getMuralChannel(guildId) {
      await initialize();
      const result = await pool.query("SELECT mural_channel_id FROM shinobi_momoka_settings WHERE guild_id=$1", [guildId]);
      return result.rows[0]?.mural_channel_id ?? null;
    },
    async setMuralChannel(guildId, channelId) {
      await initialize();
      await pool.query(`INSERT INTO shinobi_momoka_settings (guild_id, chat_channel_id, mural_channel_id) VALUES ($1, $2, $3) ON CONFLICT (guild_id) DO UPDATE SET mural_channel_id=EXCLUDED.mural_channel_id, updated_at=NOW()`, [guildId, "", channelId]);
      return channelId;
    },
    async getCommunityState(guildId) {
      await initialize();
      const result = await pool.query("SELECT state FROM shinobi_community_state WHERE guild_id=$1", [guildId]);
      return result.rows[0]?.state ?? null;
    },
    async setCommunityState(guildId, state) {
      await initialize();
      await pool.query(`INSERT INTO shinobi_community_state (guild_id, state) VALUES ($1, $2::jsonb) ON CONFLICT (guild_id) DO UPDATE SET state=EXCLUDED.state, updated_at=NOW()`, [guildId, JSON.stringify(state)]);
      return state;
    },
    async getRpCharacters(ownerId) {
      await initialize();
      const result = await pool.query('SELECT id, name, image_url AS "imageUrl", description, introduction FROM shinobi_rp_characters WHERE owner_id=$1 ORDER BY created_at', [ownerId]);
      return result.rows;
    },
    async saveRpCharacter(ownerId, character) {
      await initialize();
      await pool.query('INSERT INTO shinobi_rp_characters (id, owner_id, name, image_url, description, introduction) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, image_url=EXCLUDED.image_url, description=EXCLUDED.description, introduction=EXCLUDED.introduction, updated_at=NOW() WHERE shinobi_rp_characters.owner_id=EXCLUDED.owner_id', [character.id, ownerId, character.name, character.imageUrl ?? "", character.description ?? "", character.introduction ?? ""]);
      return character;
    },
    async deleteRpCharacter(ownerId, characterId) {
      await initialize();
      const result = await pool.query("DELETE FROM shinobi_rp_characters WHERE owner_id=$1 AND id=$2", [ownerId, characterId]);
      return result.rowCount === 1;
    },
    async getActiveRpCharacter(ownerId) {
      await initialize();
      const result = await pool.query(`SELECT c.id, c.name, c.image_url AS "imageUrl", c.description, c.introduction
        FROM shinobi_rp_active_characters a
        JOIN shinobi_rp_characters c ON c.id=a.character_id AND c.owner_id=a.owner_id
        WHERE a.owner_id=$1`, [ownerId]);
      return result.rows[0] ?? null;
    },
    async setActiveRpCharacter(ownerId, characterId) {
      await initialize();
      const result = await pool.query(`INSERT INTO shinobi_rp_active_characters (owner_id, character_id)
        SELECT $1, id FROM shinobi_rp_characters WHERE owner_id=$1 AND id=$2
        ON CONFLICT (owner_id) DO UPDATE SET character_id=EXCLUDED.character_id, updated_at=NOW()
        RETURNING character_id`, [ownerId, characterId]);
      return result.rowCount === 1;
    },
    async claimMessage(messageId) {
      await initialize();
      const result = await pool.query(
        `INSERT INTO shinobi_processed_messages (message_id)
         VALUES ($1)
         ON CONFLICT (message_id) DO NOTHING
         RETURNING message_id`,
        [messageId]
      );
      return result.rowCount === 1;
    },
    async createAdoptionRequest(parentId, childId) {
      await initialize();
      const result = await pool.query(
        `INSERT INTO shinobi_family_adoptions (parent_id, child_id, status)
         VALUES ($1, $2, 'pending')
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [parentId, childId]
      );
      return result.rowCount === 1 ? "created" : "duplicate";
    },
    async getFamily(userId) {
      await initialize();
      const [directParents, stepParents, directChildren, stepChildren, siblings, grandparents, grandchildren] = await Promise.all([
        pool.query(`SELECT p.id, p.data->>'name' AS name, CASE p.data->>'familyGender' WHEN 'masculino' THEN 'Pai' WHEN 'feminino' THEN 'Mãe' ELSE 'Responsável' END AS tag
          FROM shinobi_family_adoptions a JOIN shinobi_players p ON p.id=a.parent_id
          WHERE a.child_id=$1 AND a.status='accepted' ORDER BY name`,[userId]),
        pool.query(`SELECT DISTINCT p.id, p.data->>'name' AS name, CASE p.data->>'familyGender' WHEN 'masculino' THEN 'Pai' WHEN 'feminino' THEN 'Mãe' ELSE 'Responsável' END AS tag
          FROM shinobi_family_adoptions a
          JOIN shinobi_marriages m ON (m.person_a=a.parent_id OR m.person_b=a.parent_id) AND m.status='accepted'
          JOIN shinobi_players p ON p.id=CASE WHEN m.person_a=a.parent_id THEN m.person_b ELSE m.person_a END
          WHERE a.child_id=$1 AND a.status='accepted' AND p.id<>$1
            AND NOT EXISTS (SELECT 1 FROM shinobi_family_adoptions direct WHERE direct.child_id=$1 AND direct.parent_id=p.id AND direct.status='accepted')
          ORDER BY name`,[userId]),
        pool.query(`SELECT p.id, p.data->>'name' AS name, 'Filho(a)' AS tag
          FROM shinobi_family_adoptions a JOIN shinobi_players p ON p.id=a.child_id
          WHERE a.parent_id=$1 AND a.status='accepted' ORDER BY name`,[userId]),
        pool.query(`SELECT DISTINCT p.id, p.data->>'name' AS name, 'Filho(a)' AS tag
          FROM shinobi_marriages m
          JOIN shinobi_family_adoptions a ON a.parent_id=CASE WHEN m.person_a=$1 THEN m.person_b ELSE m.person_a END AND a.status='accepted'
          JOIN shinobi_players p ON p.id=a.child_id
          WHERE (m.person_a=$1 OR m.person_b=$1) AND m.status='accepted'
            AND a.child_id<>$1
            AND NOT EXISTS (SELECT 1 FROM shinobi_family_adoptions direct WHERE direct.parent_id=$1 AND direct.child_id=a.child_id AND direct.status='accepted')
          ORDER BY name`,[userId]),
        pool.query(`SELECT DISTINCT s.id, s.data->>'name' AS name
          FROM shinobi_family_adoptions mine
          JOIN shinobi_family_adoptions shared ON shared.parent_id=mine.parent_id
          JOIN shinobi_players s ON s.id=shared.child_id
          WHERE mine.child_id=$1 AND mine.status='accepted' AND shared.status='accepted' AND shared.child_id<>$1
          ORDER BY name`,[userId]),
        pool.query(`SELECT DISTINCT g.id, g.data->>'name' AS name
          FROM shinobi_family_adoptions mine
          JOIN shinobi_family_adoptions middle ON middle.child_id=mine.parent_id AND middle.status='accepted'
          JOIN shinobi_players g ON g.id=middle.parent_id
          WHERE mine.child_id=$1 AND mine.status='accepted' ORDER BY name`,[userId]),
        pool.query(`SELECT DISTINCT g.id, g.data->>'name' AS name
          FROM shinobi_family_adoptions mine
          JOIN shinobi_family_adoptions nextgen ON nextgen.parent_id=mine.child_id AND nextgen.status='accepted'
          JOIN shinobi_players g ON g.id=nextgen.child_id
          WHERE mine.parent_id=$1 AND mine.status='accepted' ORDER BY name`,[userId])
      ]);
      const [spouse, auntsUncles, cousins, niecesNephews] = await Promise.all([
        pool.query(`SELECT p.id, p.data->>'name' AS name,
          CASE p.data->>'familyGender' WHEN 'masculino' THEN 'Marido' WHEN 'feminino' THEN 'Esposa' ELSE 'Cônjuge' END AS role
          FROM shinobi_marriages m JOIN shinobi_players p
          ON p.id=CASE WHEN m.person_a=$1 THEN m.person_b ELSE m.person_a END
          WHERE (m.person_a=$1 OR m.person_b=$1) AND m.status='accepted'`,[userId]),
        pool.query(`SELECT DISTINCT p.id, p.data->>'name' AS name
          FROM shinobi_family_adoptions mine
          JOIN shinobi_family_adoptions pl ON pl.child_id=mine.parent_id AND pl.status='accepted'
          JOIN shinobi_family_adoptions al ON al.parent_id=pl.parent_id AND al.status='accepted'
          JOIN shinobi_players p ON p.id=al.child_id
          WHERE mine.child_id=$1 AND mine.status='accepted' AND pl.child_id<>al.child_id ORDER BY name`,[userId]),
        pool.query(`SELECT DISTINCT p.id, p.data->>'name' AS name
          FROM shinobi_family_adoptions mine
          JOIN shinobi_family_adoptions pl ON pl.child_id=mine.parent_id AND pl.status='accepted'
          JOIN shinobi_family_adoptions al ON al.parent_id=pl.parent_id AND al.status='accepted'
          JOIN shinobi_family_adoptions cl ON cl.parent_id=al.child_id AND cl.status='accepted'
          JOIN shinobi_players p ON p.id=cl.child_id
          WHERE mine.child_id=$1 AND mine.status='accepted' AND pl.child_id<>al.child_id ORDER BY name`,[userId]),
        pool.query(`SELECT DISTINCT p.id, p.data->>'name' AS name
          FROM shinobi_family_adoptions mine
          JOIN shinobi_family_adoptions sl ON sl.parent_id=mine.parent_id AND sl.status='accepted'
          JOIN shinobi_family_adoptions nl ON nl.parent_id=sl.child_id AND nl.status='accepted'
          JOIN shinobi_players p ON p.id=nl.child_id
          WHERE mine.child_id=$1 AND mine.status='accepted' AND sl.child_id<>$1 ORDER BY name`,[userId])
      ]);
      const merge=(a,b)=>[...new Map([...a.rows,...b.rows].map(x=>[x.id,x])).values()];
      return {
        parents:merge(directParents,stepParents), children:merge(directChildren,stepChildren),
        siblings:siblings.rows, grandparents:grandparents.rows, grandchildren:grandchildren.rows,
        spouse:spouse.rows, auntsUncles:auntsUncles.rows, cousins:cousins.rows, niecesNephews:niecesNephews.rows
      };
    },
    async getPendingAdoptions(childId) {
      await initialize();
      const result = await pool.query(
        `SELECT a.parent_id AS "parentId", p.data->>'name' AS "parentName"
         FROM shinobi_family_adoptions a
         JOIN shinobi_players p ON p.id = a.parent_id
         WHERE a.child_id = $1 AND a.status = 'pending'
         ORDER BY a.created_at`,
        [childId]
      );
      return result.rows.map(row => ({
        ...row,
        parentDiscordId: String(row.parentId).replace(/^discord:/, "")
      }));
    },
    async cancelAdoption(actorId, otherId) {
      await initialize();
      const result = await pool.query(
        `UPDATE shinobi_family_adoptions
         SET status = 'cancelled', responded_at = NOW()
         WHERE status IN ('pending', 'accepted')
           AND (
             (status = 'pending' AND ((parent_id = $1 AND child_id = $2) OR (parent_id = $2 AND child_id = $1)))
             OR
             (status = 'accepted' AND (
               (parent_id = $1 AND child_id = $2)
               OR (parent_id = $2 AND child_id = $1)
             ))
           )`,
        [actorId, otherId]
      );
      return result.rowCount > 0;
    },
    async createMarriageRequest(requesterId, targetId) {
      await initialize();
      const [a, b] = [requesterId, targetId].sort();
      const related = await pool.query(`WITH RECURSIVE parent_edges(parent_id,child_id) AS (
          SELECT parent_id,child_id FROM shinobi_family_adoptions WHERE status='accepted'
          UNION
          SELECT CASE WHEN m.person_a=a.parent_id THEN m.person_b ELSE m.person_a END,a.child_id
          FROM shinobi_family_adoptions a
          JOIN shinobi_marriages m ON (m.person_a=a.parent_id OR m.person_b=a.parent_id) AND m.status='accepted'
          WHERE a.status='accepted'
        ), ancestors(person_id,ancestor_id) AS (
          SELECT child_id,parent_id FROM parent_edges
          UNION
          SELECT x.person_id,f.parent_id FROM ancestors x
          JOIN parent_edges f ON f.child_id=x.ancestor_id
        )      SELECT 1 FROM ancestors WHERE (person_id=$1 AND ancestor_id=$2) OR (person_id=$2 AND ancestor_id=$1)
      UNION
      SELECT 1 FROM ancestors x JOIN ancestors y ON x.ancestor_id=y.ancestor_id
      WHERE x.person_id=$1 AND y.person_id=$2 LIMIT 1`,[a,b]);
      if (related.rowCount) return "related";
      const occupied = await pool.query(`SELECT 1 FROM shinobi_marriages WHERE status='accepted'
        AND (person_a IN ($1,$2) OR person_b IN ($1,$2)) LIMIT 1`, [a,b]);
      if (occupied.rowCount) return "married";
      const result = await pool.query(`INSERT INTO shinobi_marriages (person_a,person_b,requester_id,recipient_id,status)
        VALUES ($1,$2,$3,$4,'pending') ON CONFLICT DO NOTHING RETURNING id`, [a,b,requesterId,targetId]);
      return result.rowCount ? "created" : "duplicate";
    },
    async getPendingMarriages(userId) {
      await initialize();
      const result = await pool.query(`SELECT CASE WHEN person_a=$1 THEN person_b ELSE person_a END AS other_id
        FROM shinobi_marriages WHERE recipient_id=$1 AND status='pending'`, [userId]);
      if (!result.rowCount) return [];
      const players = await pool.query(`SELECT id,data->>'name' AS name FROM shinobi_players WHERE id=ANY($1::text[])`,
        [result.rows.map(x=>x.other_id)]);
      return players.rows.map(x=>({name:x.name,discordId:x.id.replace(/^discord:/,"")}));
    },
    async declineMarriageRequest(proposerId, recipientId) {
      await initialize();
      const [a,b]=[proposerId,recipientId].sort();
      const r=await pool.query(`UPDATE shinobi_marriages SET status='declined',responded_at=NOW()
        WHERE person_a=$1 AND person_b=$2 AND requester_id=$3 AND recipient_id=$4 AND status='pending'`,[a,b,proposerId,recipientId]);
      return r.rowCount===1;
    },
    async acceptMarriageRequest(proposerId, recipientId) {
      await initialize();
      const [a,b]=[proposerId,recipientId].sort();
      const c=await pool.connect();
      try {
        await c.query("BEGIN");
        await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [a]);
        await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [b]);
        const req=await c.query(`SELECT id FROM shinobi_marriages WHERE person_a=$1 AND person_b=$2
          AND requester_id=$3 AND recipient_id=$4 AND status='pending' FOR UPDATE`,[a,b,proposerId,recipientId]);
        if(!req.rowCount){await c.query("ROLLBACK");return "missing";}
        const related=await c.query(`WITH RECURSIVE parent_edges(parent_id,child_id) AS (
          SELECT parent_id,child_id FROM shinobi_family_adoptions WHERE status='accepted'
          UNION
          SELECT CASE WHEN m.person_a=a.parent_id THEN m.person_b ELSE m.person_a END,a.child_id
          FROM shinobi_family_adoptions a
          JOIN shinobi_marriages m ON (m.person_a=a.parent_id OR m.person_b=a.parent_id) AND m.status='accepted'
          WHERE a.status='accepted'
        ), ancestors(person_id,ancestor_id) AS (
          SELECT child_id,parent_id FROM parent_edges
          UNION
          SELECT x.person_id,f.parent_id FROM ancestors x
          JOIN parent_edges f ON f.child_id=x.ancestor_id
        )        SELECT 1 FROM ancestors WHERE (person_id=$1 AND ancestor_id=$2) OR (person_id=$2 AND ancestor_id=$1)
        UNION
        SELECT 1 FROM ancestors x JOIN ancestors y ON x.ancestor_id=y.ancestor_id
        WHERE x.person_id=$1 AND y.person_id=$2 LIMIT 1`,[a,b]);
        if(related.rowCount){await c.query("ROLLBACK");return "related";}
        const occupied=await c.query(`SELECT 1 FROM shinobi_marriages WHERE status='accepted'
          AND (person_a IN ($1,$2) OR person_b IN ($1,$2)) LIMIT 1`,[a,b]);
        if(occupied.rowCount){await c.query("ROLLBACK");return "married";}
        await c.query(`UPDATE shinobi_marriages SET status='accepted',responded_at=NOW() WHERE id=$1`,[req.rows[0].id]);
        await c.query("COMMIT"); return "accepted";
      } catch(e) {
        await c.query("ROLLBACK").catch(()=>{});
        if(e.code==="23505") return "married";
        throw e;
      } finally {c.release();}
    },
    async setMarriageRole(userId, role) {
      await initialize();
      if(!["conjuge","marido","esposa"].includes(role))return false;
      const r=await pool.query(`UPDATE shinobi_marriages SET role_a=CASE WHEN person_a=$1 THEN $2 ELSE role_a END, role_b=CASE WHEN person_b=$1 THEN $2 ELSE role_b END WHERE status='accepted' AND (person_a=$1 OR person_b=$1)`,[userId,role]);
      return r.rowCount>0;
    },
    async cancelMarriage(actorId, otherId) {
      await initialize();
      const [a,b]=[actorId,otherId].sort();
      const r=await pool.query(`UPDATE shinobi_marriages SET status='cancelled',responded_at=NOW()
        WHERE person_a=$1 AND person_b=$2 AND status IN ('pending','accepted')`,[a,b]);
      return r.rowCount>0;
    },
    async declineAdoptionRequest(parentId, childId) {
      await initialize();
      const result = await pool.query(
        `UPDATE shinobi_family_adoptions
         SET status = 'declined', responded_at = NOW()
         WHERE parent_id = $1 AND child_id = $2 AND status = 'pending'`,
        [parentId, childId]
      );
      return result.rowCount === 1;
    },
    async acceptAdoptionRequest(parentId, childId) {
      await initialize();
      const connection = await pool.connect();
      try {
        await connection.query("BEGIN");
        const request = await connection.query(
          `SELECT id FROM shinobi_family_adoptions
           WHERE parent_id = $1 AND child_id = $2 AND status = 'pending'
           FOR UPDATE`,
          [parentId, childId]
        );
        if (request.rowCount !== 1) {
          await connection.query("ROLLBACK");
          return "missing";
        }
        const cycle = await connection.query(
          `WITH RECURSIVE descendants(id) AS (
             SELECT child_id FROM shinobi_family_adoptions
             WHERE parent_id = $1 AND status = 'accepted'
             UNION
             SELECT a.child_id FROM shinobi_family_adoptions a
             JOIN descendants d ON a.parent_id = d.id
             WHERE a.status = 'accepted'
           )
           SELECT 1 FROM descendants WHERE id = $2 LIMIT 1`,
          [childId, parentId]
        );
        if (cycle.rowCount > 0) {
          await connection.query("ROLLBACK");
          return "cycle";
        }
        await connection.query(
          `UPDATE shinobi_family_adoptions
           SET status = 'accepted', responded_at = NOW()
           WHERE id = $1`,
          [request.rows[0].id]
        );
        await connection.query("COMMIT");
        return "accepted";
      } catch (error) {
        await connection.query("ROLLBACK").catch(() => {});
        if (error.code === "23505") return "exists";
        throw error;
      } finally {
        connection.release();
      }
    },
    async close() {
      if (pool) await pool.end();
    }
  };
}

// Em produção, use DATABASE_URL para que reinicializações não apaguem os personagens.
export const store = DATABASE_URL ? createPostgresStore() : localStore;

export async function startDiscordBot() {
  if (!DISCORD_BOT_TOKEN) {
    console.log("Discord desativado: configure DISCORD_BOT_TOKEN para conectar a Momoka.");
    return null;
  }

  const { Client, GatewayIntentBits } = await import("discord.js");
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildPresences,
      GatewayIntentBits.MessageContent
    ]
  });
  await setupSocialInteractions(client, store);
  const { noteCommunityActivity, initializeCommunityPresence, updateCommunityPresence, startCommunityAutomation } = await import("./community.js");
  const { startNewspaperWeekly } = await import("./newspaper.js");
  client.on("presenceUpdate", (oldPresence, newPresence) => updateCommunityPresence(oldPresence, newPresence));

  client.once("ready", () => {
    initializeCommunityPresence(client);
    startCommunityAutomation(client, store);
    startNewspaperWeekly(client, store);
    console.log(`Momoka conectada ao Discord como ${client.user.tag}.`);
  });

  client.on("messageCreate", async (message) => {
    try {
      if (!message.guild || message.author.bot || !message.content.trim()) return;
      noteCommunityActivity(message);
      if (/^RP(?:zinho|zão|zao)?\s*:/i.test(message.content.trimStart())) {
        console.log("[RP-DIAG] mensagem recebida", JSON.stringify({ userId: message.author.id, messageId: message.id, channelId: message.channelId, guildId: message.guildId, contentStart: message.content.slice(0, 35) }));
        const firstRpDelivery = await store.claimMessage(`discord:${message.id}`);
        console.log("[RP-DIAG] claimMessage", JSON.stringify({ messageId: message.id, firstRpDelivery }));
        if (!firstRpDelivery) return;
        const handled = await handleRpMessage(message, client, store);
        console.log("[RP-DIAG] handleRpMessage concluído", JSON.stringify({ userId: message.author.id, handled }));
        return;
      }
      if (!message.content.trim().startsWith("!")) return;

      const firstDelivery = await store.claimMessage(`discord:${message.id}`);
      if (!firstDelivery) return;
      console.log("Comando recebido no Discord:", JSON.stringify(message.content));

      const reply = await handleCommand({
        from: `discord:${message.author.id}`,
        text: message.content,
        repository: store
      });
      if (reply) await message.channel.send({ content: reply.slice(0, 1900), allowedMentions: { repliedUser: false } });
    } catch (error) {
      console.error("Falha ao processar mensagem do Discord:", error.message);
      if (message.channel?.isTextBased()) {
        await message.channel.send("A Momoka encontrou um problema ao processar esse comando. Tente novamente em instantes.").catch(() => {});
      }
    }
  });

  await client.login(DISCORD_BOT_TOKEN);
  return client;
}

function send(response, statusCode, body, contentType = "text/plain; charset=utf-8") {
  response.writeHead(statusCode, {
    "Content-Type": contentType,
    "Cache-Control": "no-store"
  });
  response.end(body);
}

export async function startServer() {
  if (process.env.NODE_ENV === "production" && !DATABASE_URL) {
    throw new Error("DATABASE_URL é obrigatório em produção para proteger o progresso dos jogadores.");
  }
  if (typeof store.initialize === "function") await store.initialize();
  const discordClient = await startDiscordBot();

  const server = http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

    if (request.method === "GET" && requestUrl.pathname === "/health") {
      return send(response, 200, JSON.stringify({
        ok: true,
        name: "Shinobi no Michi",
        platform: "discord"
      }), "application/json; charset=utf-8");
    }

    return send(response, 404, "Rota não encontrada.");
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Shinobi no Michi ativo na porta ${PORT}.`);
    console.log("Integração ativa: Discord Gateway.");
  });

  const shutdown = () => server.close(async () => {
    try {
      if (discordClient) await discordClient.destroy();
      if (typeof store.close === "function") await store.close();
    } finally {
      process.exit(0);
    }
  });
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((error) => {
    console.error("Não foi possível iniciar o Shinobi no Michi:", error.message);
    process.exitCode = 1;
  });
}
