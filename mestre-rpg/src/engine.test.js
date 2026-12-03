import test from "node:test";
import assert from "node:assert/strict";
import { ATTRIBUTE_LABELS, STYLES, CLANS, SKILLS, normalize, resolveCheck, resolveOpposed, getSkillBonus, getClanBonus } from "./engine.js";
import { TEST_KIT, calculateResources, starterKit, distanceCategory, syncCombatSheet, createSession } from "./combat.js";

test("engine usa somente os seis atributos oficiais", () => {
  assert.deepEqual(Object.keys(ATTRIBUTE_LABELS), ["tai","nin","gen","con","vel","per"]);
  assert.ok(STYLES.includes("Ninjutsu"));
  assert.ok(STYLES.includes("Especialista em Armamentos"));
  assert.equal(CLANS.length, 15);
  assert.equal(SKILLS.ninjutsu.attribute, "nin");
  assert.equal(SKILLS.genjutsu.attribute, "gen");
  assert.equal(SKILLS.taijutsu.attribute, "tai");
});

test("especialização dá bônus somente na área principal", () => {
  assert.equal(getSkillBonus({primary_style:"Ninjutsu"},"ninjutsu"),3);
  assert.equal(getSkillBonus({primary_style:"Ninjutsu"},"genjutsu"),0);
  assert.equal(getSkillBonus({primary_style:"Especialista em Armamentos"},"armamentos"),3);
});

test("clãs concedem bônus definidos nas perícias relacionadas", () => {
  assert.equal(getClanBonus({clan:"Uchiha"},"genjutsu"),1);
  assert.equal(getClanBonus({clan:"Hyūga"},"percepcao"),1);
  assert.equal(getClanBonus({clan:"Kaguya"},"taijutsu"),1);
  assert.equal(getClanBonus({clan:"Yuki"},"medicina"),0);
});

test("testes e disputas usam d20 e margem", () => {
  const check=resolveCheck({attributeValue:4,skillBonus:3,clanBonus:1,difficulty:15,random:()=>0.5});
  assert.equal(check.die,11);
  assert.equal(check.total,19);
  assert.equal(check.success,true);
  const values=[0.8,0.2];
  const opposed=resolveOpposed({attackerAttribute:4,defenderAttribute:3,random:()=>values.shift()});
  assert.equal(opposed.attack,21);
  assert.equal(opposed.defense,8);
  assert.equal(opposed.success,true);
});

test("recursos seguem fórmulas oficiais e kit inclui armas e ferramentas", () => {
  assert.deepEqual(calculateResources({tai:2,con:3},1),{maxPv:45,maxChk:40});
  const kit=starterKit("Fogo");
  assert.deepEqual(kit.weapons.map(x=>x.name),["Espada de treino","Katana de treino","Bastão de treino"]);
  assert.ok(kit.tools.some(x=>x.id==="explosive-tag"));
  assert.ok(kit.tools.some(x=>x.id==="kunai"));
  assert.ok(kit.tools.some(x=>x.id==="shuriken"));
  assert.ok(kit.jutsus.some(x=>x.id==="elemental"&&x.element==="Fogo"));
  assert.equal(TEST_KIT.tools.find(x=>x.id==="wire").consumable,false);
});

test("distâncias são classificadas nas faixas corretas", () => {
  assert.equal(distanceCategory(2),"Corpo a corpo");
  assert.equal(distanceCategory(10),"Curta");
  assert.equal(distanceCategory(20),"Média");
  assert.equal(distanceCategory(60),"Longa");
  assert.equal(distanceCategory(61),"Muito longa");
});

function fakePool(players, oldSheets={}) {
  const writes=[];
  return {
    writes,
    async query(sql,params=[]) {
      if(sql.includes("SELECT data FROM shinobi_players")) {
        const p=players[params[0]];
        return {rowCount:p?1:0,rows:p?[{data:structuredClone(p)}]:[]};
      }
      if(sql.includes("SELECT data FROM mestre_combat_sheets")) {
        const data=oldSheets[params[1]];
        return {rowCount:data?1:0,rows:data?[{data:structuredClone(data)}]:[]};
      }
      writes.push({sql,params});
      return {rowCount:1,rows:[]};
    }
  };
}

test("sincronização converte legado, preserva PV/CHK e completa o kit", async () => {
  const players={"discord:1":{name:"Sakura",clan:"Uchiha",style:"Ninjutsu",level:1,attributes:{forca:2,inteligencia:4,controleChakra:3,vitalidade:2,agilidade:3,percepcao:4}}};
  const old={"1":{current_pv:20,current_chk:15,inventory:{weapons:[{id:"katana",name:"Katana antiga",quantity:1}],tools:[{id:"kunai",name:"Kunai",quantity:2}]}}};
  const pool=fakePool(players,old);
  const sheet=await syncCombatSheet(pool,"guild","1");
  assert.deepEqual(sheet.attributes,{tai:2,nin:1,gen:1,con:3,vel:3,per:4});
  assert.equal(sheet.current_pv,20);
  assert.equal(sheet.current_chk,15);
  assert.ok(sheet.inventory.tools.some(x=>x.id==="explosive-tag"));
  assert.ok(sheet.known_jutsus.some(x=>x.id==="bunshin"));
  assert.equal(sheet.primary_style,"Ninjutsu");
});

test("sessão exige 2 a 4 fichas prontas e inicia a 20 metros", async () => {
  const base={clan:"Hyūga",style:"Taijutsu",element:"Fogo",level:1,attributes:{tai:2,nin:1,gen:1,con:1,vel:2,per:3}};
  const pool=fakePool({"discord:1":{...base,name:"A"},"discord:2":{...base,name:"B"}});
  await createSession(pool,{channelId:"channel",guildId:"guild",title:"Teste",scenario:"Treino",ownerId:"1",playerIds:["1","2"]});
  const insert=pool.writes.find(x=>x.sql.includes("INSERT INTO mestre_sessions"));
  const state=JSON.parse(insert.params[5]);
  assert.equal(state.round,1);
  assert.equal(state.actions["1"],3);
  assert.equal(state.actions["2"],3);
  assert.equal(state.turnIndex,0);
  assert.deepEqual(new Set(state.turnOrder),new Set(["1","2"]));
  assert.ok(state.initiative[0].total>=state.initiative[1].total);
  assert.equal(Object.values(state.distances)[0],20);
  await assert.rejects(()=>createSession(pool,{channelId:"x",guildId:"g",title:"x",scenario:"x",ownerId:"1",playerIds:["1"]}),/2 a 4 jogadores/);
});

test("sessão não começa sem clã e especialização sorteados", async () => {
  const pool=fakePool({"discord:1":{name:"A",clan:"Sem clã",style:null,attributes:{}},"discord:2":{name:"B",clan:"Uchiha",style:"Ninjutsu",attributes:{}}});
  await assert.rejects(()=>createSession(pool,{channelId:"x",guildId:"g",title:"x",scenario:"x",ownerId:"1",playerIds:["1","2"]}),/sortear o clã e a especialização/);
});


test("sessão bloqueia fichas com pontos iniciais ainda não distribuídos", async () => {
  const base={clan:"Hyūga",style:"Taijutsu",element:"Fogo",level:1,attributePoints:6,initialAttributePointsRemaining:6,attributes:{tai:1,nin:1,gen:1,con:1,vel:1,per:1}};
  const pool=fakePool({"discord:1":{...base,name:"A"},"discord:2":{...base,name:"B",attributePoints:0,initialAttributePointsRemaining:0}});
  await assert.rejects(()=>createSession(pool,{channelId:"x",guildId:"g",title:"x",scenario:"x",ownerId:"1",playerIds:["1","2"]}),/distribuir os pontos de atributo/);
});


test("sessão exige elemento sorteado", async () => {
  const pool=fakePool({
    "discord:1":{name:"A",clan:"Hyūga",style:"Taijutsu",attributes:{tai:1,nin:1,gen:1,con:1,vel:1,per:1}},
    "discord:2":{name:"B",clan:"Uchiha",style:"Ninjutsu",element:"Fogo",attributes:{tai:1,nin:1,gen:1,con:1,vel:1,per:1}}
  });
  await assert.rejects(()=>createSession(pool,{channelId:"x",guildId:"g",title:"x",scenario:"x",ownerId:"1",playerIds:["1","2"]}),/sortear o elemento/);
});
