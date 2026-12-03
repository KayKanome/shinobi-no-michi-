const STYLES = {
  ninjutsu: "Ninjutsu",
  genjutsu: "Genjutsu",
  taijutsu: "Taijutsu",
  medico: "Médico",
  marionetista: "Marionetista",
  armamentos: "Especialista em Armamentos"
};
const CLANS = ["Kazekage","Kaguya","Inuzuka","Nara","Hyūga","Uzumaki","Uchiha","Senju","Ōtsutsuki","Hatake","Akimichi","Yamanaka","Yuki","Aburame","Hoshikage"];
const ATTRIBUTES = {
  tai: "TAI — Taijutsu",
  nin: "NIN — Ninjutsu",
  gen: "GEN — Genjutsu",
  con: "CON — Controle de Chakra",
  vel: "VEL — Velocidade",
  per: "PER — Percepção"
};
const normalize = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const ensureRpg = player => {
  player.attributes ??= { tai: 1, nin: 1, gen: 1, con: 1, vel: 1, per: 1 };
  player.attributePoints = Number(player.attributePoints ?? 6);
  player.initialAttributePointsRemaining = Number(player.initialAttributePointsRemaining ?? 0);
  player.style ??= null;
  player.clan ??= "Sem clã";
  player.puppet ??= null;
  player.puppets ??= player.puppet ? [{...player.puppet,id:"legacy-puppet",imageUrl:player.puppet.imageUrl||"",equipped:[]}] : [];
  player.activePuppetId ??= player.puppets[0]?.id ?? null;
  player.companion ??= null;
  player.element ??= null;
  player.knownJutsus ??= [];
  player.masteries ??= { ninjutsu: 0, genjutsu: 0, armas: 0, ferramentas: 0, armadilhas: 0, marionetes: 0 };
  player.inventory ??= {
    weapons:[{id:"sword",name:"Espada de treino",baseDamage:3,quantity:1,consumable:false},{id:"katana",name:"Katana de treino",baseDamage:4,quantity:1,consumable:false},{id:"bo",name:"Bastão de treino",baseDamage:3,quantity:1,consumable:false}],
    tools:[{id:"kunai",name:"Kunai",baseDamage:2,range:30,quantity:5,consumable:true},{id:"shuriken",name:"Shuriken",baseDamage:2,range:30,quantity:5,consumable:true},{id:"smoke",name:"Bomba de fumaça",baseDamage:0,range:10,quantity:1,consumable:true},{id:"wire",name:"Rolo de fios",baseDamage:0,range:10,quantity:1,consumable:false},{id:"explosive-tag",name:"Selo explosivo",baseDamage:5,range:10,quantity:2,consumable:true}]
  };
};
const attributeKey = input => Object.keys(ATTRIBUTES).find(key => normalize(key) === normalize(input) || normalize(ATTRIBUTES[key]) === normalize(input));

export async function handleRpgCommand({ from, text, repository, now = Date.now() }) {
  const raw = String(text ?? "").trim();
  if (!raw.startsWith("!")) return null;
  const [rawCommand, ...args] = raw.slice(1).split(/\s+/);
  const command = normalize(rawCommand);
  const player = await repository.getPlayer(from);
  const commands = ["rpg", "estilo", "clan", "cla", "atributos", "distribuir", "marionete", "companheiro", "batalha", "elemento", "jutsu", "maestria"];
  if (!commands.includes(command)) return null;
  if (!player) return "Você ainda não tem ficha. Crie uma com !registrar SeuNome.";
  ensureRpg(player);

  if (command === "rpg") return [
    "*SHINOBI NO MICHI — SISTEMA RPG (TESTE)*",
    "• !estilo — consultar especializações e sua escolha sorteada",
    "• !clan — consultar clãs e seu resultado sorteado",
    "• !atributos — consultar seus atributos e pontos",
    "• !distribuir atributo quantidade — gastar pontos",
    "• !marionete nome — criar sua marionete (estilo Marionetista)",
    "• !companheiro nome — criar companheiro (clã Inuzuka)",
    "• !batalha — regras e comandos de combate",
    "• !elemento — sortear natureza de chakra",
    "• !jutsu — consultar e aprender jutsus de teste",
    "• !maestria — consultar ou treinar especializações",
    "",
    "Clã e especialização são sorteados pela Ficha Shinobi da Momoka; atributos iniciais têm seis pontos para distribuir, com máximo 4 por atributo."
  ].join("\n");

  if (command === "estilo") {
    return ["*ESPECIALIZAÇÃO PRINCIPAL*",...Object.values(STYLES).map(label=>"• "+label),"","A especialização é sorteada uma única vez no botão Sortear especialização da Ficha Shinobi na Momoka.","Você pode usar outras áreas, mas recebe o bônus de +3 somente na especialização principal."].join("\n");
  }

  if (command === "clan" || command === "cla") {
    return ["*CLÃS DISPONÍVEIS*",...CLANS.map(name=>"• "+name),"","Seu clã atual: **"+player.clan+"**","Para sortear três opções e fazer até dois rerolls, use o botão Sortear clã na Ficha Shinobi da Momoka."].join("\n");
  }

  if (command === "atributos") {
    return ["*SEUS ATRIBUTOS*", ...Object.entries(ATTRIBUTES).map(([key, label]) => `${label}: **${player.attributes[key] ?? 1}**`), "", `Pontos disponíveis: **${player.attributePoints}**`, "Cada nível conquistado concede +1 ponto. Use !distribuir atributo quantidade."].join("\n");
  }

  if (command === "distribuir") {
    if (args.length !== 2 || !/^\d+$/.test(args[1])) return "Use: !distribuir atributo quantidade. Exemplo: !distribuir percepcao 2.";
    const key = attributeKey(args[0]);
    const amount = Number(args[1]);
    if (!key) return "Atributo inválido. Consulte !atributos.";
    if (amount < 1 || amount > player.attributePoints) return `Você tem apenas ${player.attributePoints} ponto(s) disponível(is).`;
    const storageKey = key;
    const current = Number(player.attributes[storageKey] ?? 1);
    const initialRemaining=Number(player.initialAttributePointsRemaining??0);
    const cap=initialRemaining>0?4:10;
    if (current + amount > cap) return initialRemaining>0?"Na criação, cada atributo pode chegar no máximo a 4.":"Durante o teste, cada atributo tem limite 10.";
    player.attributes[storageKey] = current + amount;
    player.attributePoints -= amount;
    player.initialAttributePointsRemaining=Math.max(0,initialRemaining-amount);
    await repository.savePlayer(player);
    return `**${ATTRIBUTES[key]}** aumentou de ${current} para ${current + amount}. Pontos restantes: ${player.attributePoints}.`;
  }

  if (command === "elemento") {
    const elements=["Fogo","Água","Vento","Relâmpago","Terra"];
    if(player.element) return "Sua natureza de chakra já foi definida: **"+player.element+"**. Para o teste, peça à administração para reiniciar a ficha se quiser sortear novamente.";
    player.element=elements[Math.floor(Math.random()*elements.length)];
    await repository.savePlayer(player);
    return "🌪️ Sua natureza de chakra sorteada foi **"+player.element+"**!";
  }

  if (command === "jutsu") {
    const catalog=[
      {id:"bunshin",name:"Bunshin no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:10,actions:1,seals:["Bode","Carneiro"],effect:"Imagem ilusória simples."},
      {id:"henge",name:"Henge no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Cão","Javali","Carneiro"],effect:"Transformação de aparência."},
      {id:"kawarimi",name:"Kawarimi no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Boi","Cão","Cobra"],effect:"Técnica defensiva."},
      {id:"elemental",name:"Projétil Elemental de Treino",rank:"D",element:player.element||"Neutro",cost:3,baseDamage:4,range:20,actions:1,seals:["Cobra","Carneiro","Macaco"],effect:"Ataque elemental básico.",type:"ninjutsu"},
      {id:"illusion",name:"Ilusão de Treino",rank:"D",element:"Neutro",cost:3,baseDamage:0,range:20,actions:1,seals:["Rato","Cobra","Carneiro"],effect:"Técnica de genjutsu de treino.",type:"genjutsu"}
    ];
    const sub=normalize(args[0]||"");
    if(sub==="aprender"){
      const key=normalize(args.slice(1).join(" "));
      const selected=catalog.find(j=>normalize(j.id)===key||normalize(j.name)===key);
      if(!selected) return "Jutsu de teste não encontrado. Opções: "+catalog.map(j=>j.id).join(", ")+". Use !jutsu aprender bunshin.";
      if(player.knownJutsus.some(j=>j.id===selected.id)) return "Você já conhece **"+selected.name+"**.";
      player.knownJutsus.push(selected);
      await repository.savePlayer(player);
      return "📜 Jutsu aprendido: **"+selected.name+"**. A ficha de combate será sincronizada na próxima atualização.";
    }
    return ["*JUTSUS CONHECIDOS*",...(player.knownJutsus||[]).map(j=>"• "+(j.name||j)), "", "Aprender um jutsu de teste: !jutsu aprender bunshin"].join("\n");
  }

  if (command === "maestria") {
    const labels={ninjutsu:"Ninjutsu",genjutsu:"Genjutsu",armas:"Armas",ferramentas:"Ferramentas",armadilhas:"Armadilhas e selos",marionetes:"Marionetes"};
    const thresholds=[["Iniciante",0],["Aprendiz",5],["Experiente",15],["Especialista",30],["Mestre",50]];
    const sub=normalize(args[0]||"");
    const key=Object.keys(labels).find(k=>normalize(k)===normalize(args[1]||args[0])||normalize(labels[k])===normalize(args[1]||args[0]));
    if(sub==="treinar"&&key){
      player.masteryTrainingAt ||= {};
      const last=Number(player.masteryTrainingAt[key]||0);
      if(last&&now-last<86400000)return "Você já treinou essa maestria hoje. Tente novamente após o intervalo de 24 horas.";
      player.masteries[key]=Math.min(50,Number(player.masteries[key]||0)+1);
      player.masteryTrainingAt[key]=now;
      await repository.savePlayer(player);
      const points=player.masteries[key];
      const stage=thresholds.filter(([,required])=>points>=required).at(-1)[0];
      return "📈 Maestria em **"+labels[key]+"**: "+points+"/50 — **"+stage+"**. A ficha de combate será sincronizada automaticamente na próxima consulta/ação.";
    }
    return ["*MAESTRIAS*",...Object.entries(labels).map(([k,label])=>{const points=Number(player.masteries[k]||0);const stage=thresholds.filter(([,required])=>points>=required).at(-1)[0];return "• "+label+": "+stage+" ("+points+"/50)";}),"", "Treino de teste: !maestria treinar ninjutsu"].join("\n");
  }

  if (command === "marionete") {
    if (normalize(player.style) !== "marionetista") return "A criação de marionetes exige a especialização principal Marionetista, sorteada na Ficha Shinobi da Momoka.";
    const sub=normalize(args[0]||"");
    const stage=Number(player.masteries?.marionetes||0);
    const slots=stage>=50?6:stage>=30?5:stage>=15?4:stage>=5?3:2;
    if(!args.length||sub==="listar"||sub==="status") {
      return ["*MARIONETES*",...(player.puppets||[]).map(p=>"• "+p.name+" — "+p.integrity+"/100 integridade — "+(p.equipped||[]).length+"/"+p.slots+" compartimentos"+(p.id===player.activePuppetId?" • ATIVA":"")),"","Compartimentos pela maestria: Iniciante 2 • Aprendiz 3 • Experiente 4 • Especialista 5 • Mestre 6.","Criar: !marionete criar Nome;https://imagem.png","Ativar: !marionete ativar Nome","Equipar: !marionete equipar Nome da Marionete;Nome do item"].join("\n");
    }
    if(sub==="criar") {
      const fields=args.slice(1).join(" ").split(";").map(x=>x.trim());
      const name=fields[0],imageUrl=fields[1]||"";
      if(!name||name.length<2||name.length>24)return "Informe um nome de 2 a 24 caracteres. Exemplo: !marionete criar Karasu;https://imagem.png";
      if(imageUrl&&!/^https:\/\//i.test(imageUrl))return "A imagem precisa ser um link HTTPS válido.";
      const puppet={id:"puppet-"+now+"-"+(player.puppets.length+1),name,imageUrl,level:1,integrity:100,maxIntegrity:100,slots,equipped:[],heat:0};
      player.puppets.push(puppet);
      player.activePuppetId ||= puppet.id;
      player.puppet=puppet;
      await repository.savePlayer(player);
      return "Marionete **"+name+"** criada! Integridade 100/100, "+slots+" compartimentos. Ela está "+(player.activePuppetId===puppet.id?"ativa":"guardada")+".";
    }
    if(sub==="ativar") {
      const name=args.slice(1).join(" ").trim();
      const puppet=player.puppets.find(p=>normalize(p.name)===normalize(name));
      if(!puppet)return "Não encontrei essa marionete. Use !marionete listar.";
      player.activePuppetId=puppet.id;player.puppet=puppet;
      await repository.savePlayer(player);
      return "Marionete **"+puppet.name+"** selecionada como ativa. Durante uma sessão, trocar de marionete consome 1 ação.";
    }
    if(sub==="imagem") {
      const fields=args.slice(1).join(" ").split(";").map(x=>x.trim());
      const puppet=player.puppets.find(p=>normalize(p.name)===normalize(fields[0]));
      if(!puppet)return "Informe uma marionete existente: !marionete imagem Nome;https://imagem.png";
      if(!/^https:\/\//i.test(fields[1]||""))return "Informe um link HTTPS válido para a imagem.";
      puppet.imageUrl=fields[1];await repository.savePlayer(player);
      return "Imagem da marionete **"+puppet.name+"** atualizada.";
    }
    if(sub==="equipar") {
      const fields=args.slice(1).join(" ").split(";").map(x=>x.trim());
      const puppet=player.puppets.find(p=>normalize(p.name)===normalize(fields[0]));
      if(!puppet)return "Informe uma marionete existente: !marionete equipar Nome;Item";
      const itemName=fields[1]||"";
      const item=[...(player.inventory.weapons||[]),...(player.inventory.tools||[])].find(x=>normalize(x.name)===normalize(itemName)&&Number(x.quantity)>0);
      if(!item)return "Esse item não está disponível no seu inventário.";
      if((puppet.equipped||[]).length>=Math.min(Number(puppet.slots||2),slots))return "Todos os compartimentos desta marionete estão ocupados.";
      item.quantity-=1;
      puppet.equipped||=[];puppet.equipped.push({...item,quantity:1,equipped:true});
      await repository.savePlayer(player);
      return item.name+" equipado em **"+puppet.name+"**. Compartimentos: "+puppet.equipped.length+"/"+puppet.slots+".";
    }
    return "Comandos: !marionete criar Nome;URL | listar | ativar Nome | imagem Nome;URL | equipar Nome;Item.";
  }

  if (command === "companheiro") {
    if (player.clan !== "Inuzuka") return "O companheiro canino inicial exige o clã Inuzuka.";
    const name = args.join(" ").trim();
    if (name.length < 2 || name.length > 24) return "Informe um nome de 2 a 24 caracteres. Exemplo: !companheiro Akamaru.";
    if (player.companion) return `Seu companheiro já se chama **${player.companion.name}**.`;
    player.companion = { name, level: 1, bond: 0, hunger: 50, mood: 100 };
    await repository.savePlayer(player);
    return `**${name}** agora é seu companheiro! Vínculo: 0, nível 1. Cuidados e atividades de vínculo serão desenvolvidos na próxima etapa.`;
  }

  if (command === "batalha") {
    const sub = normalize(args[0] ?? "");
    const mention = raw.match(/<@!?(\d+)>/);
    const targetId = mention ? "discord:" + mention[1] : null;
    const active = player.battle;
    const saveBoth = async (a, b, state) => {
      a.battle = structuredClone(state); b.battle = structuredClone(state);
      await repository.savePlayer(a); await repository.savePlayer(b);
    };
    if (!sub || sub === "ajuda") return [
      "*ARENA SHINOBI — BATALHA POR TURNOS*",
      "Desafiar: !batalha desafiar @jogador",
      "Aceitar/recusar: !batalha aceitar | !batalha recusar",
      "Ações: !batalha atacar | !batalha tecnica nome | !batalha defender | !batalha concentrar",
      "Consultar: !batalha status | Desistir: !batalha desistir",
      "A Momoka resolve os testes automaticamente; atributos e estilo influenciam os resultados."
    ].join("\n");
    if (sub === "desafiar") {
      if (!targetId) return "Marque o adversário: !batalha desafiar @jogador.";
      if (targetId === from) return "Você não pode desafiar a si mesmo.";
      const other = await repository.getPlayer(targetId);
      if (!other) return "Esse jogador ainda não criou uma ficha com !registrar Nome.";
      if (["active","pending"].includes(active?.status) || ["active","pending"].includes(other.battle?.status)) return "Um dos jogadores já está ocupado em outra batalha.";
      await saveBoth(player, other, {status:"pending", challenger:from, target:targetId});
      return "⚔️ " + player.name + " desafiou " + other.name + "! " + other.name + ", envie !batalha aceitar ou !batalha recusar.";
    }
    if (sub === "aceitar" || sub === "recusar") {
      if (!active || active.status !== "pending" || active.target !== from) return "Você não tem desafio pendente.";
      const other = await repository.getPlayer(active.challenger);
      if (!other) return "O desafiante não foi encontrado.";
      if (sub === "recusar") {
        player.battle = null; other.battle = null;
        await repository.savePlayer(player); await repository.savePlayer(other);
        return "Desafio recusado.";
      }
      const fighters = {};
      for (const p of [other, player]) fighters[p.id] = {
        hp: 100 + Number(p.attributes?.con ?? 1) * 10,
        maxHp: 100 + Number(p.attributes?.con ?? 1) * 10,
        chakra: Number(p.chakra ?? 100), maxChakra: Number(p.maxChakra ?? 100), guarding:false
      };
      const initiative = p => Number(p.attributes?.vel ?? 1) + Math.floor(Math.random()*20)+1;
      const first = initiative(other) >= initiative(player) ? other.id : player.id;
      const state = {status:"active", challenger:other.id, target:player.id, combat:{fighters,turn:first,round:1}};
      await saveBoth(other, player, state);
      return "⚔️ BATALHA INICIADA: " + other.name + " VS " + player.name + ". Primeiro turno: " + (first === other.id ? other.name : player.name) + ".";
    }
    if (sub === "status") {
      if (!active) return "Você não está em uma batalha.";
      if (active.status === "pending") return "Há um desafio pendente. Use !batalha aceitar ou !batalha recusar.";
      if (!active.combat) return "A batalha foi encerrada.";
      const c = active.combat;
      return ["*BATALHA — RODADA " + c.round + "*",
        "Você: HP " + c.fighters[from].hp + "/" + c.fighters[from].maxHp + " | Chakra " + c.fighters[from].chakra + "/" + c.fighters[from].maxChakra,
        "Adversário: HP " + c.fighters[active.challenger === from ? active.target : active.challenger].hp + "/" + c.fighters[active.challenger === from ? active.target : active.challenger].maxHp,
        "Turno: " + (c.turn === from ? "seu" : "adversário")].join("\n");
    }
    if (sub === "desistir") {
      if (!active || active.status !== "active") return "Você não está em batalha ativa.";
      const otherId = active.challenger === from ? active.target : active.challenger;
      const other = await repository.getPlayer(otherId);
      const ended = {...active,status:"finished",winner:otherId};
      player.battle = structuredClone(ended); await repository.savePlayer(player);
      if (other) {other.battle=structuredClone(ended); await repository.savePlayer(other);}
      return player.name + " desistiu. " + (other?.name ?? "O adversário") + " venceu.";
    }
    if (!active || active.status !== "active" || !active.combat) return "Você não está em batalha. Use !batalha desafiar @jogador.";
    const otherId = active.challenger === from ? active.target : active.challenger;
    const other = await repository.getPlayer(otherId);
    if (!other) return "Não consegui localizar o adversário.";
    const c = structuredClone(active.combat);
    if (c.turn !== from) return "Ainda não é seu turno. Consulte !batalha status.";
    const me = c.fighters[from], foe = c.fighters[otherId];
    const roll = () => Math.floor(Math.random()*20)+1;
    let result = "";
    if (sub === "atacar") {
      const hit = roll()+Number(player.attributes?.tai??1)+Number(player.attributes?.vel??1) >= roll()+Number(other.attributes?.vel??1)+Number(other.attributes?.per??1);
      if (hit) {
        let damage = 10+Number(player.attributes?.tai??1)*2+Math.floor(Math.random()*6);
        if (foe.guarding) damage=Math.ceil(damage/2);
        foe.hp=Math.max(0,foe.hp-damage); foe.guarding=false;
        result="Ataque acertou e causou "+damage+" de dano.";
      } else {foe.guarding=false; result="O adversário evitou seu ataque.";}
    } else if (sub === "defender") {
      me.guarding=true; result="Você se defendeu; o próximo dano recebido será reduzido pela metade.";
    } else if (sub === "concentrar") {
      const amount=Math.min(20,me.maxChakra-me.chakra); me.chakra+=amount;
      result="Você recuperou "+amount+" de Chakra.";
    } else if (sub === "tecnica") {
      const name=normalize(args.slice(1).join(" "));
      const catalog={
        ninjutsu:[["bola de fogo",20,25],["rajada de chakra",15,19]],
        genjutsu:[["ilusao",18,22],["confusao",15,18]],
        taijutsu:[["combo",12,24],["golpe preciso",10,18]],
        medico:[["bisturi de chakra",18,20],["pulso curativo",20,0]],
        marionetista:[["ataque da marionete",16,23],["manobra defensiva",14,0]],
        armamentos:[["chuva de ferramentas",16,23],["arremesso preciso",12,19]]
      };
      const list=catalog[player.style]??[];
      const technique=list.find(t=>normalize(t[0])===name);
      if (!technique) return "Técnicas disponíveis: "+(list.map(t=>t[0]).join(", ")||"escolha um estilo com !estilo")+".";
      if (me.chakra<technique[1]) return "Chakra insuficiente. Custo: "+technique[1]+".";
      me.chakra-=technique[1];
      if (player.style==="medico" && name==="pulso curativo") {
        const heal=Math.min(24,me.maxHp-me.hp); me.hp+=heal; result="Pulso Curativo recuperou "+heal+" HP.";
      } else if (player.style==="marionetista" && name==="manobra defensiva") {
        me.guarding=true; result="Sua marionete reforçou sua defesa.";
      } else {
        const mainAttribute=player.style==="genjutsu"?"gen":player.style==="taijutsu"?"tai":"nin";
        const supportAttribute=player.style==="genjutsu"?"per":player.style==="taijutsu"?"vel":"con";
        const bonus=Number(player.attributes?.[mainAttribute]??1)+Number(player.attributes?.[supportAttribute]??1);
        const hit=roll()+bonus>=roll()+Number(other.attributes?.vel??1)+Number(other.attributes?.per??1);
        if (hit) {
          let damage=technique[2]+Math.floor(bonus/2)+Math.floor(Math.random()*6);
          if (foe.guarding) damage=Math.ceil(damage/2);
          foe.hp=Math.max(0,foe.hp-damage); foe.guarding=false;
          result=technique[0]+" acertou e causou "+damage+" de dano.";
        } else {foe.guarding=false; result=technique[0]+" não acertou.";}
      }
    } else return "Ação inválida. Use atacar, tecnica nome, defender, concentrar, status ou desistir.";
    if (foe.hp<=0) {
      const ended={...active,status:"finished",winner:from,combat:c};
      player.chakra=me.chakra; other.chakra=foe.chakra;
      await saveBoth(player,other,ended);
      return "🏆 "+player.name+" venceu a batalha! "+result;
    }
    c.turn=otherId; if (otherId===active.challenger) c.round+=1;
    await saveBoth(player,other,{...active,combat:c});
    return result+" Agora é o turno de "+other.name+".";
  }

  return null;
}
