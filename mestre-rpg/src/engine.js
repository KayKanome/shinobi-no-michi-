export const ATTRIBUTE_LABELS = {
  tai: "TAI — Taijutsu", nin: "NIN — Ninjutsu", gen: "GEN — Genjutsu",
  con: "CON — Controle de Chakra", vel: "VEL — Velocidade", per: "PER — Percepção"
};
export const STYLES = ["Ninjutsu", "Genjutsu", "Taijutsu", "Médico", "Marionetista", "Especialista em Armamentos"];
export const CLANS = ["Kazekage", "Kaguya", "Inuzuka", "Nara", "Hyūga", "Uzumaki", "Uchiha", "Senju", "Ōtsutsuki", "Hatake", "Akimichi", "Yamanaka", "Yuki", "Aburame", "Hoshikage"];
export const SKILLS = {
  ninjutsu: { label: "Ninjutsu", attribute: "nin", style: "Ninjutsu" },
  genjutsu: { label: "Genjutsu", attribute: "gen", style: "Genjutsu" },
  taijutsu: { label: "Taijutsu", attribute: "tai", style: "Taijutsu" },
  furtividade: { label: "Furtividade", attribute: "vel" },
  investigacao: { label: "Investigação", attribute: "per" },
  percepcao: { label: "Percepção", attribute: "per" },
  sobrevivencia: { label: "Sobrevivência", attribute: "con" },
  medicina: { label: "Medicina", attribute: "con", style: "Médico" },
  resistenciaMental: { label: "Resistência Mental", attribute: "per" },
  controleChakra: { label: "Controle de Chakra", attribute: "con" },
  armamentos: { label: "Armamentos", attribute: "tai", style: "Especialista em Armamentos" },
  marionetes: { label: "Marionetes", attribute: "con", style: "Marionetista" },
  armadilhas: { label: "Armadilhas e Selos", attribute: "per" }
};
export function normalize(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}
export function rollDie(sides, random = Math.random) {
  if (!Number.isInteger(sides) || sides < 2) throw new Error("Dado inválido.");
  return Math.floor(random() * sides) + 1;
}
export function resolveCheck({ attributeValue = 0, skillBonus = 0, clanBonus = 0, difficulty = 15, random = Math.random }) {
  const die = rollDie(20, random);
  const total = die + Number(attributeValue) + Number(skillBonus) + Number(clanBonus);
  return { die, attributeValue: Number(attributeValue), skillBonus: Number(skillBonus), clanBonus: Number(clanBonus), total, difficulty, success: total >= difficulty, margin: total - difficulty };
}
export function resolveOpposed({ attackerAttribute = 0, defenderAttribute = 0, attackerBonus = 0, defenderBonus = 0, random = Math.random }) {
  const attackDie = rollDie(20, random);
  const defenseDie = rollDie(20, random);
  const attack = attackDie + Number(attackerAttribute) + Number(attackerBonus);
  const defense = defenseDie + Number(defenderAttribute) + Number(defenderBonus);
  return { attackDie, defenseDie, attack, defense, margin: attack - defense, success: attack > defense };
}
export function getSkillBonus(character, skillKey) {
  const skill = SKILLS[skillKey];
  if (!skill?.style) return 0;
  return normalize(character.primary_style) === normalize(skill.style) ? 3 : 0;
}
export const CLAN_BONUSES = {
  kazekage: { ninjutsu: 1, armadilhas: 1 },
  kaguya: { taijutsu: 1, armamentos: 1 },
  inuzuka: { sobrevivencia: 1, percepcao: 1 },
  nara: { investigacao: 1, furtividade: 1 },
  hyuga: { percepcao: 1, controleChakra: 1 },
  uzumaki: { controleChakra: 1, resistenciaMental: 1 },
  uchiha: { genjutsu: 1, ninjutsu: 1 },
  senju: { medicina: 1, sobrevivencia: 1 },
  otsutsuki: { ninjutsu: 1, genjutsu: 1 },
  hatake: { taijutsu: 1, furtividade: 1 },
  akimichi: { taijutsu: 1, sobrevivencia: 1 },
  yamanaka: { genjutsu: 1, investigacao: 1 },
  yuki: { ninjutsu: 1, controleChakra: 1 },
  aburame: { furtividade: 1, armadilhas: 1 },
  hoshikage: { ninjutsu: 1, percepcao: 1 }
};
export function getClanBonus(character, skillKey) {
  return CLAN_BONUSES[normalize(character.clan)]?.[skillKey] ?? 0;
}
export function formatCheck(result, skillName = "Teste") {
  const outcome = result.success ? "SUCESSO" : "FALHA";
  const parts = ["1d20 (" + result.die + ")", "atributo +" + result.attributeValue];
  if (result.skillBonus) parts.push("especialização +" + result.skillBonus);
  if (result.clanBonus) parts.push("clã +" + result.clanBonus);
  return "🎲 **" + skillName + ": " + outcome + "**\nRolagem: " + parts.join(" · ") + " = **" + result.total + "**\nDificuldade: **" + result.difficulty + "**";
}
