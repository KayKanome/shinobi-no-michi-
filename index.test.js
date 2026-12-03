import test from "node:test";
import assert from "node:assert/strict";
import { handleCommand, addExperience, createPlayer, normalizeShinobiAttributes } from "./index.js";
import { SOCIAL_ACTIONS, formatSocialAction, isSocialPanelOwner, calculateShipResult } from "./social.js";
import { handleRpgCommand } from "./rpg-system.js";

function memoryStore() {
  const players = new Map();
  return {
    async getPlayer(id) { return players.get(id) ?? null; },
    async savePlayer(player) { players.set(player.id, structuredClone(player)); return player; },
    async getAllPlayers() { return [...players.values()]; }
  };
}

test("cadastro cria uma ficha inicial", async () => {
  const repository = memoryStore();
  const reply = await handleCommand({ from: "discord:123456789012345678", text: "!registrar Sakura Haruno", repository, now: 1000 });
  const player = await repository.getPlayer("discord:123456789012345678");
  assert.match(reply, /Sakura Haruno/);
  assert.equal(player.level, 1);
  assert.equal(player.ryos, 100);
});

test("treino concede XP e respeita o intervalo", async () => {
  const repository = memoryStore();
  await repository.savePlayer(createPlayer("jogador", "Naruto", 1000));
  const first = await handleCommand({ from: "jogador", text: "!treinar", repository, now: 2000 });
  const second = await handleCommand({ from: "jogador", text: "!treinar", repository, now: 3000 });
  const player = await repository.getPlayer("jogador");
  assert.match(first, /25 XP/);
  assert.match(second, /treinou recentemente/i);
  assert.equal(player.xp, 25);
  assert.equal(player.ryos, 110);
});

test("XP suficiente aumenta nível e patente", () => {
  const player = createPlayer("jogador", "Hinata", 1000);
  const gained = addExperience(player, 120);
  assert.equal(gained, 1);
  assert.equal(player.level, 2);
  assert.equal(player.xp, 20);
  assert.equal(player.rank, "Genin");
});

test("missão concede recompensa uma vez por intervalo", async () => {
  const repository = memoryStore();
  await repository.savePlayer(createPlayer("jogador", "Kakashi", 1000));
  const reply = await handleCommand({ from: "jogador", text: "!missao 1", repository, now: 2000 });
  const player = await repository.getPlayer("jogador");
  assert.match(reply, /MISSÃO CONCLUÍDA/);
  assert.equal(player.missionsCompleted, 1);
  assert.equal(player.xp, 40);
  assert.equal(player.ryos, 130);
  assert.equal(player.masteries.ferramentas, 1);
});

test("ações sociais têm rótulos e mensagens próprias", () => {
  assert.deepEqual(Object.keys(SOCIAL_ACTIONS), ["hug", "pat", "wave", "facepalm", "attack"]);
  for (const action of Object.values(SOCIAL_ACTIONS)) {
    assert.ok(action.label);
    assert.ok(action.verb);
  }
  assert.match(formatSocialAction("Momoka", "Naruto", "hug"), /Momoka.*Naruto/);
  assert.match(formatSocialAction("Momoka", "Sakura", "pat"), /carinho/);
  assert.match(formatSocialAction("Momoka", "Sasuke", "wave"), /acenou/);
});

test("ship gera resultado estável, simétrico e com porcentagem válida", () => {
  const first = calculateShipResult("111", "222");
  const reversed = calculateShipResult("222", "111");
  assert.deepEqual(first, reversed);
  assert.ok(Number.isInteger(first.percentage));
  assert.ok(first.percentage >= 1 && first.percentage <= 100);
  assert.ok(first.label);
  assert.ok(first.description);
  assert.throws(() => calculateShipResult("111", "111"), /duas pessoas diferentes/);
});

test("painel social só pode ser controlado pelo dono", () => {
  assert.equal(isSocialPanelOwner("social:cat:interacoes:123", "123"), true);
  assert.equal(isSocialPanelOwner("social:target:hug:123", "456"), false);
  assert.equal(isSocialPanelOwner("social:back:123", "123"), true);
});


test("ficha nova usa os seis atributos oficiais", () => {
  const player = createPlayer("novo", "Shinobi", 1000);
  assert.deepEqual(player.attributes, { tai: 1, nin: 1, gen: 1, con: 1, vel: 1, per: 1 });
  assert.equal(player.attributePoints, 6);
  assert.equal(player.village, "Dawnagakure");
});

test("migração preserva atributos antigos e converte os equivalentes", () => {
  const player = { attributes: { forca: 4, agilidade: 3, vitalidade: 2, inteligencia: 5, percepcao: 4, controleChakra: 3 }, attributePoints: 1 };
  normalizeShinobiAttributes(player);
  assert.deepEqual(player.attributes, { tai: 4, nin: 1, gen: 1, con: 3, vel: 3, per: 4 });
  assert.deepEqual(player.legacyAttributes, { forca: 4, agilidade: 3, vitalidade: 2, inteligencia: 5, percepcao: 4, controleChakra: 3 });
  assert.equal(player.attributePoints, 1);
  assert.equal(player.initialAttributePointsRemaining, 1);
  assert.equal(player.attributeSchemaVersion, 2);
  assert.equal(player.village, "Dawnagakure");
});


test("progressão inicial e bônus de atributo do clã funcionam", () => {
  const player=createPlayer("clan-level","Shinobi",1000);
  player.clan="Uchiha";
  assert.equal(player.initialAttributePointsRemaining,6);
  assert.deepEqual(player.attributes,{tai:1,nin:1,gen:1,con:1,vel:1,per:1});
  addExperience(player,100);
  assert.equal(player.level,2);
  assert.equal(player.attributePoints,7);
  assert.equal(player.attributes.gen,2);
});

test("marionete pode ser criada com imagem e receber equipamento nos compartimentos", async () => {
  const repository=memoryStore();
  const player=createPlayer("puppet-user","Kankuro",1000);
  player.style="Marionetista";
  await repository.savePlayer(player);
  const created=await handleRpgCommand({from:player.id,text:"!marionete criar Karasu;https://example.com/karasu.png",repository,now:2000});
  assert.match(created,/Karasu/);
  const equipped=await handleRpgCommand({from:player.id,text:"!marionete equipar Karasu;Katana de treino",repository,now:3000});
  assert.match(equipped,/equipado/);
  const saved=await repository.getPlayer(player.id);
  assert.equal(saved.puppets[0].imageUrl,"https://example.com/karasu.png");
  assert.equal(saved.puppets[0].slots,2);
  assert.equal(saved.puppets[0].equipped[0].name,"Katana de treino");
  assert.equal(saved.inventory.weapons.find(x=>x.id==="katana").quantity,0);
});

test("treino de maestria bloqueia repetição diária", async () => {
  const repository=memoryStore();
  const player=createPlayer("mastery-user","Shinobi",1000);
  await repository.savePlayer(player);
  const first=await handleRpgCommand({from:player.id,text:"!maestria treinar ninjutsu",repository,now:100000});
  const second=await handleRpgCommand({from:player.id,text:"!maestria treinar ninjutsu",repository,now:200000});
  assert.match(first,/1\/50/);
  assert.match(second,/24 horas/);
});
