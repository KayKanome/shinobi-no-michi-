import test from "node:test";
import assert from "node:assert/strict";
import { calculateResources, resourceBar, combatEmbed, privateCombatEmbed } from "./combat.js";

test("combat resources follow the approved PV and CHK formulas",()=>{
  assert.deepEqual(calculateResources({forca:4,controleChakra:2},1),{maxPv:55,maxChk:35});
});

test("resource bars always contain ten segments",()=>{
  assert.equal([...resourceBar(100,100)].length,20);
  assert.equal(resourceBar(0,100).split("⬛").length-1,10);
});

test("public session embed does not expose player sheets",()=>{
  const embed=combatEmbed({title:"Teste",scenario:"Arena de treino"}).toJSON();
  assert.equal(embed.fields.some(f=>f.name.includes("PV")||f.name.includes("CHK")),false);
  assert.match(embed.description,/Arena de treino/);
});

test("private combat embed contains the individual resources and remains a DM/ephemeral-ready embed",()=>{
  const embed=privateCombatEmbed({name:"Ninja",clan:"Uchiha",level:1,primary_style:"ninjutsu",current_pv:55,max_pv:55,current_chk:35,max_chk:35,attributes:{forca:4},element:"Fogo",masteries:{ninjutsu:5},known_jutsus:[{name:"Bunshin no Jutsu"}],inventory:{weapons:[]},conditions:[]}).toJSON();
  assert.ok(embed.fields.some(f=>f.name.includes("Pontos de vida")));
  assert.ok(embed.fields.some(f=>f.name.includes("Jutsus conhecidos")));
  assert.match(embed.description,/somente para você/);
});
