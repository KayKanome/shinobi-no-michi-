import { randomUUID } from "node:crypto";
import { setupMomokaChat } from "./momoka-ai.js";
import { familyCommands, handleFamilyCommand } from "./family.js";
import { renderFamilyTree } from "./family-tree.js";
import { buildGamesPanel, gameSlashCommands, handleGamesCommand, handleGamesInteraction } from "./games.js";
import { communitySlashCommands, handleCommunityCommand, handleCommunityInteraction, startCommunityAutomation } from "./community.js";
import { newspaperSlashCommands, handleNewspaperCommand, recordNewspaperMoment } from "./newspaper.js";

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
  UserSelectMenuBuilder,
  AttachmentBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  StringSelectMenuBuilder,
  PermissionFlagsBits,
  ChannelType
} from "discord.js";

export const SOCIAL_ACTIONS = {
  hug: { label: "Abraçar", verb: "deu um abraço em" },
  pat: { label: "Fazer carinho", verb: "fez carinho na cabeça de" },
  wave: { label: "Cumprimentar", verb: "acenou para" },
  facepalm: { label: "Face Palm", verb: "fez um facepalm por causa de" },
  attack: { label: "Atacar", verb: "lançou um ataque contra" }
};

const SOCIAL_GIFS = {
  hug: [
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320797848010873/icon-goal-xd.webp?ex=6b08db52&is=6b0789d2&hm=f07904f28608bcda7a2e6e8870967dc38431d163d6dad94054621c78666ba8f5&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320798137155655/hug-anime.webp?ex=6b08db52&is=6b0789d2&hm=88e20bf55d7a47c66748ea8e1f3098bfa208efa80d38662bb910a0b9b3721415&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320798439153724/hug-big-hug.webp?ex=6b08db52&is=6b0789d2&hm=9f66c29b9a281918136a7cd788f479215295c13c1601d7fb506c791493b39a0e&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320798854385695/hug-k-on.webp?ex=6b08db52&is=6b0789d2&hm=5c02e7d6645948912b421b2d86df2b10503d51dda6a67b63c48c6dff6a71ab2f&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320799173414983/yukon-child-form-embracing-ulquiorra.webp?ex=6b08db52&is=6b0789d2&hm=01b2b467a9e8df76ad22b5968f801089a0e2eaf0b153b88b2bd097164ffadf84&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320799450112110/pjsk-airi.webp?ex=6b08db52&is=6b0789d2&hm=2998103459a29eadf6e25afc4a067e9672ab916d5441aa44a94222d3643850e2&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320799773065216/anime-comfort-hug-anime-hug.webp?ex=6b08db52&is=6b0789d2&hm=5bf45062a0ecda55a07f361897d47a3c9bff871b32aae8339edb302fba87d756&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320800154619924/hugs-cute-hugs-gif.webp?ex=6b08db52&is=6b0789d2&hm=1b5f9a08c26d84c6e665857f88c8b00d0a1bca8cef9bb16bd60494c29c31bbe7&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320800465256578/anime-hug.webp?ex=6b08db52&is=6b0789d2&hm=7c61600cedd011e1cf266723aaa59a968ea46addf596bece91793d9d7d3b2fdb&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575320800783900752/hug-anime.gif?ex=6b08db52&is=6b0789d2&hm=d3a2217b7d984a37b41c4bc68cbd8c40df292827b6bd7bfbbe42db0b0329a5ac&"
  ],
  pat: [
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323045436858480/raphtalia-pat.webp?ex=6b08dd6a&is=6b078bea&hm=b270f8e3d85ec6b24ab3cb580cc6cadb81323fbb4609d406aaa45c3642a8b266&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323045868994661/anime-good-girl.webp?ex=6b08dd6a&is=6b078bea&hm=295559f3fd90ac91aa67c6aa409d66567678422a877182674f1556e295900101&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323046212796507/hlop.webp?ex=6b08dd6a&is=6b078bea&hm=ffb2fb1f6af4cef9d23c823c30e100f6c30e85ef4c5609668badd9b18e4fdd5d&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323046523310180/pat-anime.webp?ex=6b08dd6a&is=6b078bea&hm=7064352fb0a4c6c189522348d40de2b2a4e685717b00439fd89f15ce3ac36ad7&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323047194267728/pat-pat.webp?ex=6b08dd6a&is=6b078bea&hm=e03b900dd506748872794a7c62a8ad65cd38883357d72b4047c2fab1b3551a32&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323047517224990/aharen-san-wa-hakarenai-aharen-is-indecipherable.webp?ex=6b08dd6a&is=6b078bea&hm=16aa0a037cef1ce3e0b32672cd6dfbd226c149cc36d836ef5431cdd4a7590099&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323047857225788/anime.webp?ex=6b08dd6a&is=6b078bea&hm=bfbbc66444ea0f50f4129d61fd8baed0884f7082c52915d5353797b71f465d41&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323048163414237/hugtrip.webp?ex=6b08dd6a&is=6b078bea&hm=2397bab810cc79d0c637da3a38671ed7a265236a3c2ca9c303440964bc1d8513&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323048498700388/ao-haru-ride-anime-boy.webp?ex=6b08dd6a&is=6b078bea&hm=7f19044d61ca45193a2179d9d7eb9dd4ed078d919b2b7fd38642d31b0a81506c&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575323776038473738/head-pat-anime-anime-girl-blush.webp?ex=6b08de18&is=6b078c98&hm=eb7467bfe0bcc0f2ff065655e4469873068c371cfa2cb4c2ea7871d554074236&"
  ],
  wave: [
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575325360596320446/my-man-anime.webp?ex=6b08df92&is=6b078e12&hm=d461dba98e135ece4c0689f141db8d4ae39c406cd46adb53c9bd623f2f96b244&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575325360873279559/hello-azumanga.webp?ex=6b08df92&is=6b078e12&hm=c469b39437c24893fd1a1b5df8f2b5050575dc8c322877a63b136f4da020af13&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575325361124806776/sailor-moon-rei.webp?ex=6b08df92&is=6b078e12&hm=732cf4fa0a6353ea96d781cd2ea172854bfce3558fc81b5df983ecfa6e8f9bd7&",
    "https://c.tenor.com/Ch4VFEjuI7IAAAAC/anime-boy.gif",
    "https://media4.giphy.com/media/v1.Y2lkPTZjMDliOTUyZjNsazlldGw1MWVwYnF2a3AwbGtuZzh3OHdzOXprMW0yY2pjNmFncSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/JmHlOSGpcuBBL74yjc/giphy.gif"
  ],
  facepalm: [
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575328635080941629/zukkan-the-ones-within.webp?ex=6b08e29e&is=6b07911e&hm=ef4c4f1d98dddca4f3b997cca6a276083e947cb2499278777cf5f02943e9ec90&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575328635374538752/kuroko-anime.webp?ex=6b08e29e&is=6b07911e&hm=ba160895477529174f38edcdcf79f31e1fcdfb61ad3c5ca33727400e89e9d808&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575328635697758418/case-study-of-vanitas-vanitas-no-carte.webp?ex=6b08e29e&is=6b07911e&hm=27268dd8a21114c055bc0f4c3680031920060b9094328bd886197eccc56f59ba&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575328636008013824/higuruma-hiromi-higuruma.webp?ex=6b08e29f&is=6b07911f&hm=64cd0014e811f6ac09635aa7231e7d04302aadfc4c03622d8079b01f21eed6ff&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575328636544753816/facepalm-anime.webp?ex=6b08e29f&is=6b07911f&hm=6626b086af6103f86f900986a4acc1347d039845950a42c3cb0546ab388a229e&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575328636968370206/facepalm-obonai-obonai-facepalm.webp?ex=6b08e29f&is=6b07911f&hm=fd69ce837933c924896cae43cbb6e709103e86a5d5ad6767c6041686a794137d&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575328637308371004/mermaid-melody-rina.webp?ex=6b08e29f&is=6b07911f&hm=049fa090429c40f9ceae08842302628597599fbaa15dd2a1349af1dae47f3615&"
  ],
  attack: [
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575330400052715620/anime-purple.webp?ex=6b08e443&is=6b0792c3&hm=59bec58a738c2b3df258ce65a56386cbe095c9f8d1ea4d2b74836a1b35f56e72&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575330400509886614/bleach-anime.webp?ex=6b08e443&is=6b0792c3&hm=03ec13bba45c07a2c63494432393a1e4dd1bf670c260c77010282031c9b745af&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575330401138774033/anime-fight.webp?ex=6b08e443&is=6b0792c3&hm=1fb7198399203823addabfa26eeb41a229cf641d2ff1d77d9c7d27027c2b638b&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575330401587691763/anime-sword-art-online.webp?ex=6b08e443&is=6b0792c3&hm=a39d3bd662989042c24f9c9f6904c3fbdfbfaa2eb9e3cc44b63a5e10dfefeed2&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575330401990221904/magia-de-fuego-anime-ataque-de-fuego.webp?ex=6b08e444&is=6b0792c4&hm=c167474824e38ffc80793b32a0705cab782cd3ed9e9d3ff7179fb40153f26eea&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575330402326020157/kagura-fairy-tail.webp?ex=6b08e444&is=6b0792c4&hm=a11c36c05c531726d551f10b84d538723440c296a4afcd2690126c6cf66a694e&",
    "https://cdn.discordapp.com/attachments/1440733156008399080/1575330402720022578/kirima-nagi-kick.webp?ex=6b08e444&is=6b0792c4&hm=16a37a4ca12307e1f5fbe6a3cf0965c1402cd72b61e57faaa02aa94ed3d39360&"
  ]
};

const SOCIAL_COMMANDS = {
  abracar: "hug",
  carinho: "pat",
  cumprimentar: "wave",
  facepalm: "facepalm",
  atacar: "attack"
};

export function formatSocialAction(actorName, targetName, action) {
  const config = SOCIAL_ACTIONS[action];
  if (!config) throw new Error("Interação social desconhecida.");
  return actorName + " " + config.verb + " " + targetName;
}

export function isSocialPanelOwner(customId, userId) {
  const ownerId = String(customId || "").split(":").at(-1);
  return Boolean(ownerId && ownerId === String(userId));
}

const SHIP_TYPES = [
  { min: 1, max: 12, label: "Inimigos jurados", emoji: "🌑", color: 0x80536B, description: "Os registros apontam uma relação marcada por desconfiança e conflitos. É melhor manter os olhos abertos." },
  { min: 13, max: 25, label: "Rivais declarados", emoji: "⚔️", color: 0xE6A23C, description: "Competição acirrada e uma vontade constante de provar quem é o melhor. Nenhum dos dois costuma recuar." },
  { min: 26, max: 38, label: "Caos em dobro", emoji: "🎭", color: 0xA58AD2, description: "Quando estão juntos, a tranquilidade vai embora. Imprevisíveis, barulhentos e difíceis de esquecer." },
  { min: 39, max: 51, label: "Parceiros de missão", emoji: "🥷", color: 0x6798C9, description: "Uma parceria promissora, com espaço para confiança, estratégia e grandes missões lado a lado." },
  { min: 52, max: 64, label: "Amizade lendária", emoji: "🤝", color: 0x62B6A5, description: "Um laço de companheirismo que pode resistir a desafios e render histórias memoráveis." },
  { min: 65, max: 77, label: "Afinidade especial", emoji: "🌸", color: 0xD98BB8, description: "Há uma sintonia marcante entre os dois, com compreensão e proximidade que chamam a atenção." },
  { min: 78, max: 89, label: "Ship de novela", emoji: "💞", color: 0xE879A8, description: "Uma conexão cheia de emoção e reviravoltas. A vila certamente teria muito o que comentar!" },
  { min: 90, max: 100, label: "Amor destinado", emoji: "❤️", color: 0xD94F78, description: "Um laço extraordinário, digno de uma história marcante. A Momoka encontrou uma conexão no nível máximo." }
];

function stableHash(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function calculateShipResult(firstId, secondId) {
  if (!firstId || !secondId || String(firstId) === String(secondId)) {
    throw new Error("Escolha duas pessoas diferentes para analisar o ship.");
  }
  const pair = [String(firstId), String(secondId)].sort().join(":");
  const percentage = (stableHash(pair + "|momoka-score") % 100) + 1;
  const type = SHIP_TYPES.find(item => percentage >= item.min && percentage <= item.max);
  return { percentage, ...type };
}

export function buildShipEmbed(first, second) {
  const result = calculateShipResult(first.id, second.id);
  const firstName = first.globalName || first.username;
  const secondName = second.globalName || second.username;
  const filled = Math.round(result.percentage / 10);
  const meter = "🩷".repeat(filled) + "🤍".repeat(10 - filled);
  return new EmbedBuilder()
    .setColor(result.color)
    .setTitle("💞 Laços do Destino")
    .setDescription("A Momoka consultou os arquivos secretos da vila e analisou a energia desta dupla...")
    .setAuthor({ name: firstName, iconURL: first.displayAvatarURL({ extension: "png", size: 128 }) })
    .setThumbnail(second.displayAvatarURL({ extension: "png", size: 256 }))
    .addFields(
      { name: "🌸 Dupla analisada", value: "**" + firstName + "**  ×  **" + secondName + "**" },
      { name: "💗 Intensidade do laço", value: "**" + result.percentage + "%**\n" + meter, inline: true },
      { name: "🔮 Veredito da Momoka", value: result.emoji + " **" + result.label + "**\n" + result.description },
    )
    .setFooter({ text: "Shinobi no Michi • Resultado fictício para diversão" })
    .setTimestamp();
}



function mainPanel(ownerId, avatarUrl) {
  const embed = new EmbedBuilder()
    .setColor(0xE89BB5)
    .setTitle("🌸 Cantinho Social da Momoka")
    .setDescription(
      "Seu espaço para interagir, cuidar da família, jogar e participar dos eventos. Este painel é privado e só você pode controlá-lo."
    );

  const rowOne = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("social:cat:interacoes:" + ownerId).setLabel("Interações").setEmoji("🤗").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("social:cat:familia:" + ownerId).setLabel("Família").setEmoji("🌳").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("social:cat:jogos:" + ownerId).setLabel("Jogos").setEmoji("🎮").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("social:cat:eventos:" + ownerId).setLabel("Eventos").setEmoji("🏮").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("social:cat:shipp:" + ownerId).setLabel("Shipp").setEmoji("💘").setStyle(ButtonStyle.Secondary)
  );
  const rowTwo = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("social:cat:personagem:" + ownerId).setLabel("Personagem").setEmoji("🥷").setStyle(ButtonStyle.Success)
  );
  return { embeds: [embed], components: [rowOne, rowTwo] };
}

const SHINOBI_GAMES = {
  quiz: {
    title: "🧠 Quiz Shinobi",
    prompt: "Qual destes NÃO faz parte dos cinco elementos básicos de transformação da natureza?",
    choices: ["Fogo", "Água", "Metal", "Vento"], answer: 2,
    explanation: "Os cinco elementos básicos são Fogo, Vento, Relâmpago, Terra e Água."
  },
  who: {
    title: "🔎 Quem sou eu?",
    prompt: "Sou conhecido como o Ninja Copiador e fiquei famoso pelo Sharingan. Quem sou eu?",
    choices: ["Kakashi Hatake", "Shikamaru Nara", "Might Guy", "Jiraiya"], answer: 0,
    explanation: "É Kakashi Hatake, conhecido como o Ninja Copiador."
  },
  word: {
    title: "📜 Palavra Shinobi",
    prompt: "Desembaralhe as letras: **R A H S I N G A**. Qual palavra aparece?",
    choices: ["Rasengan", "Sharingan", "Hokage", "Chakra"], answer: 1,
    explanation: "SHARINGAN — uma habilidade ocular do clã Uchiha."
  }
};

function gamesPanel(ownerId) {
  const embed = new EmbedBuilder().setColor(0xE89BB5).setTitle("🎮 Jogos Shinobi")
    .setDescription("Escolha uma atividade para jogar! Nesta primeira versão, os jogos são apenas para diversão. Ryō e XP serão conectados quando o sistema de economia e progressão for desenvolvido.");
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("social:game:quiz:" + ownerId).setLabel("Quiz Shinobi").setEmoji("🧠").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("social:game:who:" + ownerId).setLabel("Quem sou eu?").setEmoji("🔎").setStyle(ButtonStyle.Primary)
  );
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("social:game:dice:" + ownerId).setLabel("Desafio dos dados").setEmoji("🎲").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("social:game:word:" + ownerId).setLabel("Palavra Shinobi").setEmoji("📜").setStyle(ButtonStyle.Primary)
  );
  const back = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("social:back:" + ownerId).setLabel("Voltar").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
  );
  return { embeds: [embed], components: [row1, row2, back] };
}

function questionGame(kind, ownerId) {
  const game = SHINOBI_GAMES[kind];
  const embed = new EmbedBuilder().setColor(0xE89BB5).setTitle(game.title).setDescription(game.prompt);
  const choices = new ActionRowBuilder().addComponents(game.choices.map((choice, index) =>
    new ButtonBuilder().setCustomId("social:gameanswer:" + kind + ":" + index + ":" + ownerId)
      .setLabel(choice).setStyle(ButtonStyle.Secondary)
  ));
  const back = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("social:cat:jogos:" + ownerId).setLabel("Voltar aos jogos").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
  );
  return { embeds: [embed], components: [choices, back] };
}

function categoryPanel(category, ownerId, avatarUrl) {
  const back = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("social:back:" + ownerId).setLabel("Voltar").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
  );
  if (category === "interacoes") {
    const embed = new EmbedBuilder()
      .setColor(0xE89BB5)
      .setTitle("🤗 Interações")
      .setDescription("Toda grande história começa com um pequeno gesto. Escolha uma ação, selecione outro morador e deixe a Momoka registrar o momento com uma cena animada! 🌸\n\n**Ações disponíveis:** abraço, carinho, cumprimento, facepalm e desafio.");
    const actions = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("social:act:hug:" + ownerId).setLabel("Abraçar").setEmoji("🫂").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("social:act:pat:" + ownerId).setLabel("Carinho").setEmoji("🐾").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("social:act:wave:" + ownerId).setLabel("Cumprimentar").setEmoji("👋").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("social:act:facepalm:" + ownerId).setLabel("Face Palm").setEmoji("🤦").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("social:act:attack:" + ownerId).setLabel("Atacar").setEmoji("⚔️").setStyle(ButtonStyle.Danger)
    );
    return { embeds: [embed], components: [actions, back] };
  }

  if (category === "familia") {
    const embed=new EmbedBuilder().setColor(0x8DBB83).setTitle("🌳 Família & Laços").setDescription("Construa sua própria história no Shinobi no Michi. A família nasce da adoção, sem limite de filhos e sem exigir casamento.\n\n**Comandos**\n/familia — árvore genealógica\n/adotar jogador — convite de adoção\n/desertar jogador — deserdar um vínculo de adoção\n/casar jogador — pedido de casamento\n/cancelar_casamento pessoa — pedir divórcio\n/papel — escolher Masculino, Feminino ou Prefiro não dizer\n\nOs convites aparecem no canal e só são concluídos com consentimento.");
    const row1=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("social:family:tree:"+ownerId).setLabel("Minha família").setEmoji("🌳").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId("social:family:adopt:"+ownerId).setLabel("Adotar").setEmoji("🌱").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("social:family:marry:"+ownerId).setLabel("Casamento").setEmoji("💍").setStyle(ButtonStyle.Primary));
    const row2=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("social:family:unlink:"+ownerId).setLabel("Deserdar").setEmoji("🍃").setStyle(ButtonStyle.Secondary),new ButtonBuilder().setCustomId("social:family:divorce:"+ownerId).setLabel("Divórcio").setEmoji("💔").setStyle(ButtonStyle.Secondary),back.components[0]);
    return {embeds:[embed],components:[row1,row2]};
  }

  if (category === "shipp" || category === "relacionamentos") {
    const embed = new EmbedBuilder()
      .setColor(0xD98BB8)
      .setTitle("💘 Central de Shipp")
      .setThumbnail(avatarUrl)
      .setDescription("Escolha duas pessoas do servidor para descobrir qual combinação fictícia a Momoka encontra entre elas.\n\n**Selecione exatamente dois jogadores abaixo.** O resultado é uma brincadeira do RPG: não representa sentimentos reais nem altera relacionamentos ou fichas.");
    const picker = new UserSelectMenuBuilder()
      .setCustomId("social:shiptarget:" + ownerId)
      .setPlaceholder("Selecione os dois jogadores")
      .setMinValues(2)
      .setMaxValues(2);
    return { embeds: [embed], components: [new ActionRowBuilder().addComponents(picker), back] };
  }

  if (category === "jogos") return buildGamesPanel(ownerId);
  const sections = {
    eventos: ["🏮 Eventos", "Os eventos da comunidade serão desenvolvidos em uma próxima etapa."]
  };
  const section = sections[category] || ["Categoria", "Esta área ainda está sendo preparada."];
  const embed = new EmbedBuilder().setColor(0xE89BB5).setTitle(section[0]).setDescription(section[1]);
  return { embeds: [embed], components: [back] };
}

async function publishAction(channel, actor, target, action, repository) {
  const actorName = actor.globalName || actor.username;
  const targetName = target.globalName || target.username;
  const stories = {
    hug: ["Um abraço inesperado!", actorName + " deu um abraço em " + targetName + "!\n\nÀs vezes, um abraço vale mais que mil palavras. 🌸"],
    pat: ["Um carinho especial!", actorName + " fez carinho na cabeça de " + targetName + ".\n\nPequenos gestos também deixam grandes lembranças. 🌸"],
    wave: ["Um cumprimento pela vila!", actorName + " acenou para " + targetName + ".\n\nUm simples olá pode começar uma boa história! 🌸"],
    facepalm: ["Momento de vergonha alheia!", actorName + " não acreditou no que " + targetName + " acabou de fazer."],
    attack: ["Um desafio inesperado!", actorName + " desafiou " + targetName + " para um confronto!\n\nA vila inteira ficou curiosa para saber quem leva a melhor. ⚔️"]
  };
  const [headline, story] = stories[action] || ["Um momento na vila!", formatSocialAction(actorName, targetName, action)];
  const colors = { hug: 0xE88DB8, pat: 0xE7A5C3, wave: 0x78B7D8, facepalm: 0xA69BCB, attack: 0xD97878 };
  const embed = new EmbedBuilder()
    .setColor(colors[action] || 0xE879B5)
    .setAuthor({ name: actorName + " iniciou uma interação", iconURL: actor.displayAvatarURL({ extension: "png", size: 128 }) })
    .setTitle(headline)
    .setDescription(story)
    .setThumbnail(target.displayAvatarURL({ extension: "png", size: 256 }))
    .setImage(SOCIAL_GIFS[action]?.[Math.floor(Math.random() * SOCIAL_GIFS[action].length)] || null)
    .setFooter({ text: "Shinobi no Michi • Uma cena da vida na vila" })
    .setTimestamp();
  await channel.send({ content: `<@${actor.id}>  <@${target.id}>`, embeds: [embed], allowedMentions: { users: [actor.id, target.id] } });
  if (channel.guild?.id) await recordNewspaperMoment(repository, channel.guild.id, {
    category: "Interação social", text: actorName + " e " + targetName + ": " + headline,
    channelId: channel.id
  });
}

function rpHomePanel(ownerId, characters) {
  const embed = new EmbedBuilder().setColor(0xD98BB8).setTitle("🎭 Central de Personagens").setDescription(characters.length ? "Escolha um personagem para interpretar ou cadastre um novo. Este painel é privado." : "Você ainda não cadastrou personagens. Crie o primeiro para começar a interpretar!");
  if (characters.length) embed.addFields({ name: "Seus personagens", value: characters.map((item, i) => `${i + 1}. **${item.name}**`).join("\n").slice(0, 1000) });
  const rows = [];
  if (characters.length) rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`rp:choose:${ownerId}`).setPlaceholder("Selecione seu personagem").setMinValues(1).setMaxValues(1).addOptions(characters.slice(0, 25).map(item => ({ label: item.name.slice(0, 100), value: item.id, description: (item.description || "Personagem de RP").slice(0, 100) })))));
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`rp:create:${ownerId}`).setLabel("Criar personagem de RP").setEmoji("✨").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`rp:shinobi:${ownerId}`).setLabel("Ficha Shinobi").setEmoji("🥷").setStyle(ButtonStyle.Primary)
  ));
  return { embeds: [embed], components: rows };
}

const SHINOBI_CLANS = ["Kazekage","Kaguya","Inuzuka","Nara","Hyūga","Uzumaki","Uchiha","Senju","Ōtsutsuki","Hatake","Akimichi","Yamanaka","Yuki","Aburame","Hoshikage"];
const CHAKRA_ELEMENTS = ["Fogo","Água","Vento","Relâmpago","Terra"];
const CLAN_INFO = {
  "Hyūga": {
    rank: "LENDÁRIO", color: 0xD6A928,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136066445639710/b503845896402636ce0c38809e69f15e.jpg?ex=6b16bc91&is=6b156b11&hm=d8ade456dd997f487f30ed2a3fbf594b24f34ea5091cdddbe67aee9bc4fe1ad2",
    quote: "Nada escapa aos olhos que tudo veem; a honra e a disciplina da família são absolutas.",
    lore: "**A Nobreza dos Olhos Brancos**\nA nobreza mais antiga de Konohagakure e descendentes diretos de **Hamura Ōtsutsuki**. Portadores do lendário **Byakugan (Olho Branco)** — um dos Três Grandes Dōjutsus —, os Hyūga enxergam através de obstáculos sólidos, alcançam grandes distâncias e dominam o combate corpo a corpo com precisão extraordinária.",
    powers: "🔮 **Visão de 360° & Raio-X:** Visualização dos 361 pontos de chakra (*Tenketsu*) do corpo humano, tornando muito difícil surpreendê-los.\n☯️ **Punho Gentil (*Jūken*):** Injeta chakra diretamente na rede interna do adversário para interromper seu fluxo de energia. Técnicas conhecidas incluem *Hakkeshō Kaiten* e *64 Palmas*."
  },
  "Uchiha": {
    rank: "LENDÁRIO", color: 0xD6A928,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136067095760936/2da653f2a3c1c7459fa081ed9dcede8b.jpg?ex=6b16bc91&is=6b156b11&hm=844b5e1c774062ee3c5c25c4fe9e6827bc72e14e076602cf0f7529daa827575e&",
    quote: "O amor profundo gera o ódio mais sombrio; nossos olhos carregam o peso da verdade.",
    lore: "**A Linhagem Amaldiçoada**\nDescendentes diretos de **Indra Ōtsutsuki** e cofundadores de Konoha. Um clã cheio de mistério e orgulho, marcado por emoções intensas que podem despertar o lendário **Sharingan**, concedendo leitura de movimentos, reflexos extraordinários, genjutsu e grande aptidão para técnicas de fogo.",
    powers: "👁️‍🗨️ **Sharingan & Mangekyō:** Percepção ampliada, leitura de movimentos e poderosas técnicas oculares; em estágios avançados, pode despertar o avatar **Susano'o**.\n🔥 **Chamas Supremas:** Grande afinidade com *Katon* (Estilo Fogo) e técnicas lendárias como *Amaterasu*."
  },
  "Yamanaka": {
    rank: "COMUM", color: 0xE7E7E7,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136067653607494/fbeff12e30cb2d54474da5ce6d3100ad.jpg?ex=6b16bc91&is=6b156b11&hm=ecd31ccaa1404b7bc9477c0dbc540e812dda8c1d0a1297e69a2e03983e5bee94&",
    quote: "Sua mente é um livro aberto... E eu já decidi o seu próximo passo!",
    lore: "**O Domínio Psíquico**\nPeça fundamental da formação **Ino-Shika-Chō** e conhecidos por sua atuação na inteligência de Konoha. Enquanto mantêm sua tradição familiar ligada à floricultura, os Yamanaka se destacam em espionagem, leitura de memórias e comunicação telepática.",
    powers: "🧠 **Controle Mental:** Técnicas que projetam a consciência do usuário para assumir o controle do corpo de um alvo ou interferir em seus movimentos, como *Shintenshin no Jutsu*.\n📡 **Radar Sensorial:** Detecção de assinaturas de chakra e comunicação telepática entre aliados."
  },
  "Aburame": {
    rank: "COMUM", color: 0xE7E7E7,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136068115103944/53c463d92c536ebb397ded5f0e670497.jpg?ex=6b16bc91&is=6b156b11&hm=978723bf497f5de6e5c3897900176c38cb7a3229b783d4df7480eaf642ff74fd&",
    quote: "Nunca subestime o silêncio... Milhares de olhos observam cada movimento seu.",
    lore: "**A Simbiose Silenciosa**\nUm dos clãs tradicionais de Konohagakure. Misteriosos, calmos e analíticos, os Aburame realizam um pacto desde o nascimento: seus corpos abrigam os *Kikaichū*, insetos que se alimentam de chakra em troca de obediência.",
    powers: "🕸️ **Colmeia Viva:** Enxames podem rastrear alvos, formar padrões de ataque, criar distrações e prender adversários com técnicas como *Mushidama*.\n🔋 **Drenagem de Chakra:** Os insetos podem consumir o chakra de um oponente ao entrar em contato com ele."
  },
  "Nara": {
    rank: "INCOMUM", color: 0x55B96B,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136068756967515/fbd4a026de28ce7e716ab7550b970f0d.jpg?ex=6b16bc91&is=6b156b11&hm=4d776c5ff834216f77a6e60cd40a5acbf1aa39d81eafbb7d324ff02f669eb983&",
    quote: "Que saco... Mas já calculei duzentas formas diferentes de acabar com você.",
    lore: "**O Intelecto de Gênio**\nGuardiões das florestas de cervos de Konoha e parte da formação **Ino-Shika-Chō**. Podem parecer despreocupados, mas os Nara são estrategistas brilhantes, conhecidos por analisar padrões e transformar o ambiente em vantagem.",
    powers: "♟️ **Estrategista Supremo:** Capacidade analítica para ler padrões de combate e preparar respostas usando o ambiente.\n🌑 **Manipulação das Sombras:** Podem estender, dividir e controlar sombras para imobilizar ou atingir adversários, com técnicas como *Kagemane* e *Kage Nui*."
  },
  "Akimichi": {
    rank: "COMUM", color: 0xE7E7E7,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136069406818444/67818dbae27bc5b4a6cc44951fe0d39a.jpg?ex=6b16bc91&is=6b156b11&hm=ea469cc0061be0dd82c30d731fe72afc7e9558d1d7548544cdca97e4ed0ae338&",
    quote: "Cada grama do meu corpo é chakra puro forjado para proteger meus companheiros!",
    lore: "**A Força Titânica**\nUm dos clãs tradicionais de Konoha e pilar físico da formação **Ino-Shika-Chō**. Conhecidos pela lealdade e pelo grande apetite, os Akimichi convertem energia corporal em reservas de chakra para ampliar suas capacidades físicas.",
    powers: "💪 **Expansão Corporal:** Técnicas que aumentam o tamanho e a força do corpo, como *Baika no Jutsu* e *Nikudan Sensha*.\n🦋 **Modo Borboleta:** Libera uma grande quantidade de energia para ampliar drasticamente a força do usuário."
  },
  "Uzumaki": {
    rank: "LENDÁRIO", color: 0xD6A928,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136069843034214/dad45cf03f0da32eac44fd60f282b174.jpg?ex=6b16bc91&is=6b156b11&hm=1c64b2328540e031fae12cadbba2bc80e7dbe7b5bf7ef49b9f54488415c20e77&",
    quote: "Mesmo caídos, nós sempre nos levantamos. Nossa vontade é mais forte que qualquer selo!",
    lore: "**A Chama Indomável**\nMarcados pelos cabelos vermelhos e por uma força vital extraordinária, os Uzumaki descendem de **Uzushiogakure** e possuem laços distantes com os Senju. São conhecidos por suas grandes reservas de chakra e pelo domínio do **Fūinjutsu**.",
    powers: "🔋 **Vitalidade & Reservas de Chakra:** Resistência extraordinária, grande capacidade de recuperação e aptidão para técnicas de selamento.\n⛓️ **Correntes Adamantinas (*Kongō Fūsa*):** Correntes de chakra capazes de restringir alvos poderosos e conter seu fluxo de energia."
  },
  "Senju": {
    rank: "LENDÁRIO", color: 0xD6A928,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136070631686255/a95ffd6e8fa57d92614baed9da61a8b0.jpg?ex=6b16bc92&is=6b156b12&hm=51fd92e468c09b96e633773cedb75276f292d9b6bf56737f1253dfb468baaff5&",
    quote: "A verdadeira força nasce da vontade de proteger aqueles que amamos.",
    lore: "**Os Fundadores da Paz**\nDescendentes de **Asura Ōtsutsuki** e fundadores de Konohagakure. Rivais históricos dos Uchiha, os Senju são conhecidos por sua energia física, versatilidade e capacidade de dominar diferentes artes shinobi.",
    powers: "🌳 **Liberação de Madeira (*Mokuton*):** Aptidão rara para criar estruturas e florestas de madeira com chakra.\n⚡ **Maestria Versátil:** Tradição de excelência em diferentes áreas ninja, incluindo ninjutsu, taijutsu e técnicas de suporte."
  },
  "Kazekage": {
    rank: "RARO", color: 0x3689D6,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136071617351774/68192d37d7dbd6754577b4d77d54f92b.jpg?ex=6b16bc92&is=6b156b12&hm=8a0708b70747ea45e1e8da73348210b699d55bb768b906009a28f88569c0cb8f&",
    quote: "A areia não conhece piedade; ela esmaga aqueles que ousam desafiar o deserto!",
    lore: "**Os Soberanos do Deserto**\nLinhagem associada à liderança de Sunagakure e ao País do Vento. Seus membros são conhecidos pela resistência em ambientes extremos e pela afinidade hereditária com o **Jiton (Liberação de Magnetismo)**.",
    powers: "🛡️ **Defesa de Areia:** Controle de areia que pode reagir a ameaças e formar proteções.\n🧲 **Controle Mineral:** Manipulação de areia, poeira dourada (*Sakin*) ou areia de ferro (*Satetsu*) em técnicas de combate."
  },
  "Kaguya": {
    rank: "RARO", color: 0x3689D6,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136081574760599/209ea5d8092a304284d081584a21acb6.jpg?ex=6b16bc94&is=6b156b14&hm=fb3dac6aefe553ca0739fd22c04750889cdbf5d3f2f2551bc14a2b7b21791761&",
    quote: "Nosso próprio corpo é a arma definitiva; a batalha é a nossa dança!",
    lore: "**A Fúria Ancestral**\nDescendentes de uma linhagem antiga do País da Água, os Kaguya são conhecidos por sua natureza combativa e pela rara Kekkei Genkai **Shikotsumyaku**, que permite transformar os próprios ossos em armas.",
    powers: "💀 **Armadura Óssea:** Manipulação e fortalecimento dos próprios ossos para defesa e combate.\n⚔️ **As Cinco Danças:** Técnicas que criam lâminas, lanças e estruturas ósseas, como *Tsubaki no Mai* e *Sawarabi no Mai*."
  },
  "Hatake": {
    rank: "INCOMUM", color: 0x55B96B,
    image: "https://cdn.discordapp.com/attachments/1440733156008399080/1579136616755372132/IMG_20261206_110416.jpg?ex=6b16bd14&is=6b156b94&hm=b56cddd78c5c0e156fb8e257d75a59d0f0b87306933385ddb5ff98d667e92d08&",
    quote: "Aqueles que abandonam seus companheiros são piores que lixo!",
    lore: "**O Prodígio da Presa Branca**\nUma linhagem pequena e lendária de Konohagakure, conhecida por produzir shinobi completos, velozes e precisos, com grande domínio de armas e instinto de sobrevivência.",
    powers: "⚔️ **Versatilidade de Elite:** Aptidão para armas brancas e técnicas de chakra, incluindo técnicas elétricas como *Raikiri* e *Shiden*.\n🐺 **Pacto Canino:** Tradição de parceria e invocação de cães ninjas rastreadores (*Ninken*)."
  },
  "Ōtsutsuki": { rank: "CLÃ SHINOBI", color: 0xB85C38, quote: "Uma linhagem cuja origem atravessa eras.", lore: "**A Origem do Chakra**\nUma linhagem ancestral ligada a histórias antigas sobre a origem do chakra.", powers: "✨ **Chakra Ancestral:** Técnicas e capacidades incomuns associadas à herança Ōtsutsuki." },
  "Yuki": { rank: "CLÃ SHINOBI", color: 0x78BDE8, quote: "A serenidade do gelo esconde uma força implacável.", lore: "**A Linhagem do Gelo**\nConhecidos pela afinidade com água e vento, os Yuki são associados à rara Liberação de Gelo.", powers: "❄️ **Hyōton:** Combinação de água e vento para criar e controlar gelo em técnicas defensivas e ofensivas." },
  "Hoshikage": { rank: "CLÃ SHINOBI", color: 0x8B72C9, quote: "Até a estrela mais distante pode guiar o caminho.", lore: "**A Tradição Estelar**\nUma linhagem de tradição incomum, associada a técnicas que envolvem energia e treinamento ligados às estrelas.", powers: "⭐ **Técnicas Estelares:** Estilo de combate próprio, ligado à tradição da estrela." },
  "Inuzuka": {
    rank: "COMUM", color: 0xE7E7E7,
    image: "https://cdn.discordapp.com/attachments/1502452909361725540/1579143101778235552/1796390706824.jpg?ex=6b16c31e&is=6b15719e&hm=54d0681ad39b7ffbef8cc425b6b5c81d7f4fda947e6554c0e302b9eb5ff664b9&",
    quote: "Onde um vai, a matilha inteira avança. Nossas presas nunca erram o alvo!",
    lore: "**O Sangue Selvagem**\nOriginários de Konohagakure, os Inuzuka são uma família feroz e leal, reconhecida pelas marcas em forma de presas. Desde a infância, cada membro pode formar uma parceria com um companheiro canino (*Ninken*) para lutar lado a lado.",
    powers: "👃 **Sentidos Animalescos:** Olfato e audição extremamente apurados, úteis para rastreamento e percepção.\n🐾 **Combate Bestial:** Velocidade e ataques sincronizados com o parceiro, incluindo técnicas como *Gatsūga* e *Sōtōrō*."
  }
};

function clanEmojiUrl(emoji) {
  const codepoints = Array.from(emoji)
    .map(char => char.codePointAt(0).toString(16))
    .filter(code => code !== "fe0f")
    .join("-");
  return "https://cdn.jsdelivr.net/gh/twitter/twemoji@latest/assets/72x72/" + codepoints + ".png";
}

function clanRollPanel(player, ownerId) {
  const draft = player.clanDraft;
  const clan = draft.options[0];
  const info = CLAN_INFO[clan];
  const remaining = 2 - draft.rerolls;
  const rank = info?.rank || "TRADIÇÃO SHINOBI";
  const color = info?.color || 0xB85C38;
  const lore = String(info?.lore || CLAN_INFO_FALLBACK[clan] || "Uma tradição shinobi com técnicas e costumes próprios.").replace(/\*\*/g, "").replace(/\n/g, " ").slice(0, 210);
  const power = String(info?.powers || "").replace(/\*\*/g, "").replace(/\n/g, " ").slice(0, 150);
  const description = info ? "*“" + info.quote + "”*\n\n" + lore + (power ? "\n\n⚡ " + power : "") : lore;
  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle((rank === "LENDÁRIO" ? "👑" : rank === "RARO" ? "💎" : rank === "INCOMUM" ? "✨" : "🎉") + " ROLL " + rank + ": CLÃ " + clan.toLocaleUpperCase("pt-BR"))
    .setDescription("🎴 **Roleta de linhagens**\n\n" + description)
    .addFields(
      { name: "Sorteio", value: "**" + (draft.rerolls + 1) + " de 3**", inline: true },
      { name: "Novas tentativas", value: "**" + remaining + "**", inline: true }
    )
    .setFooter({ text: "Escolha seu clã ou sorteie novamente" });
  if (info?.image) embed.setImage(info.image);
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("rp:clanchoose:0:" + ownerId)
      .setLabel("Escolher este clã")
      .setEmoji("✅")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("rp:clanreroll:" + ownerId)
      .setLabel("Sortear outro")
      .setEmoji("🎲")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(draft.rerolls >= 2)
  );
  return { embeds: [embed], components: [row] };
}

const ELEMENT_INFO = {
  Fogo:{advantage:"Grande potencial ofensivo.",disadvantage:"Exige controle para não desperdiçar chakra.",style:"Ataques intensos e técnicas de calor."},
  Água:{advantage:"Versatilidade e controle do campo.",disadvantage:"Algumas técnicas dependem de água disponível.",style:"Defesa fluida e contenção."},
  Vento:{advantage:"Alcance e precisão.",disadvantage:"Exige boa mira e posicionamento.",style:"Ataques rápidos e controle de distância."},
  Relâmpago:{advantage:"Velocidade e impacto.",disadvantage:"Pode exigir proximidade e alto controle.",style:"Investidas velozes e golpes concentrados."},
  Terra:{advantage:"Resistência e proteção.",disadvantage:"Algumas técnicas exigem preparação.",style:"Barreiras, armadilhas e defesa."}
};
function elementRollPanel(ownerId) {
  const embed=new EmbedBuilder().setColor(0x78A9D8).setTitle("🌪️ Natureza de Chakra").setDescription("Sua natureza elemental será definida por um único sorteio. Depois disso, ficará registrada na sua ficha.").addFields({name:"Elementos possíveis",value:"🔥 Fogo • 💧 Água • 🌬️ Vento • ⚡ Relâmpago • 🪨 Terra"}).setFooter({text:"Você terá uma única natureza elemental inicial"});
  return {embeds:[embed],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:elementroll:"+ownerId).setLabel("Sortear elemento").setEmoji("🎲").setStyle(ButtonStyle.Success))]};
}
function elementResultPanel(player,ownerId) {
  const info=ELEMENT_INFO[player.element]||{};
  const embed=new EmbedBuilder().setColor(0x78A9D8).setTitle("🌪️ Natureza definida: "+player.element).setDescription("Sua afinidade elemental foi registrada.").addFields({name:"Vantagem",value:info.advantage},{name:"Limitação",value:info.disadvantage},{name:"Estilo",value:info.style}).setFooter({text:"Próxima etapa: criação do personagem"});
  return {embeds:[embed],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:characterstart:"+ownerId).setLabel("Continuar criação").setEmoji("➡️").setStyle(ButtonStyle.Success))]};
}
function newShinobiDraft(id) {
  return {id,name:"",village:"Dawnagakure",clan:"Sem clã",rank:"Estudante",level:1,xp:0,ryos:100,chakra:100,maxChakra:100,style:null,attributes:{tai:1,nin:1,gen:1,con:1,vel:1,per:1},attributeSchemaVersion:2,attributePoints:6,initialAttributePointsRemaining:6,element:null,knownJutsus:[],masteries:{ninjutsu:0,genjutsu:0,armas:0,ferramentas:0,armadilhas:0,marionetes:0},inventory:{weapons:[],tools:[]},puppets:[],activePuppetId:null,companion:null,missionsCompleted:0,lastTrainingAt:null,lastMissionAt:null,characterComplete:false};
}
function characterCreationModal(ownerId,draft={}) {
  const modal=new ModalBuilder().setCustomId("rp:charactersave:"+ownerId).setTitle("Criar personagem");
  const name=new TextInputBuilder().setCustomId("name").setLabel("Nome").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(32).setPlaceholder("Nome do personagem");
  const image=new TextInputBuilder().setCustomId("image").setLabel("Imagem (link direto)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(400).setPlaceholder("https://...");
  const desc=new TextInputBuilder().setCustomId("description").setLabel("Descrição").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(900).setPlaceholder("Aparência e personalidade");
  const gender=new TextInputBuilder().setCustomId("gender").setLabel("Gênero").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(30).setPlaceholder("Feminino, Masculino ou Prefiro não dizer");
  if(draft.name)name.setValue(draft.name);if(draft.imageUrl)image.setValue(draft.imageUrl);if(draft.description)desc.setValue(draft.description);if(draft.gender)gender.setValue(draft.gender);
  modal.addComponents(new ActionRowBuilder().addComponents(name),new ActionRowBuilder().addComponents(image),new ActionRowBuilder().addComponents(desc),new ActionRowBuilder().addComponents(gender));return modal;
}
function genderChoicePanel(ownerId) {
  const menu=new StringSelectMenuBuilder().setCustomId("rp:genderselect:"+ownerId).setPlaceholder("Gênero").setMinValues(1).setMaxValues(1).addOptions({label:"Feminino",value:"Feminino"},{label:"Masculino",value:"Masculino"},{label:"Prefiro não dizer",value:"Prefiro não dizer"});
  return {content:"**Criação do personagem**\nNome e descrição preenchidos. Imagem anexada pelo comando /personagem.\n\n**Gênero:**",components:[new ActionRowBuilder().addComponents(menu)]};
}
function characterSetupPanel(ownerId,player) {
  const embed=new EmbedBuilder().setColor(0xD98BB8).setTitle("✨ Criação do personagem").setDescription("Clã e natureza elemental definidos. Preencha os dados para concluir sua ficha. A imagem pode ser anexada no comando /personagem.").addFields({name:"Clã",value:player.clan,inline:true},{name:"Natureza",value:player.element,inline:true},{name:"Imagem",value:player.imageUrl?"Anexada":"Ainda não enviada",inline:true});
  return {embeds:[embed],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:characterstart:"+ownerId).setLabel("Preencher personagem").setEmoji("✏️").setStyle(ButtonStyle.Success))]};
}

function drawClanOptions(history = []) {
  const pool = SHINOBI_CLANS.filter(name => !history.includes(name));
  if (!pool.length) return [];
  return [pool[Math.floor(Math.random() * pool.length)]];
}
function shinobiPlayerEmbed(player, portraitUrl = null) {
  const attrs = player.attributes || {};
  const masters = player.masteries || {};
  const masteryLabels = {
    ninjutsu: "Ninjutsu",
    genjutsu: "Genjutsu",
    armas: "Armas",
    ferramentas: "Ferramentas",
    armadilhas: "Armadilhas",
    marionetes: "Marionetes"
  };
  const bar = (value, max, width = 12) => {
    const current = Math.max(0, Math.min(max, Number(value) || 0));
    const filled = Math.round((current / max) * width);
    return "▰".repeat(filled) + "▱".repeat(width - filled);
  };
  const masteryBar = value => {
    const points = Math.max(0, Math.min(50, Number(value) || 0));
    return bar(points, 50, 8) + "  **" + points + "/50**";
  };
  const activePuppet = (player.puppets || []).find(p => p.id === player.activePuppetId);
  const level = Math.max(1, Number(player.level) || 1);
  const xp = Math.max(0, Number(player.xp) || 0);
  const xpGoal = level * 100;
  const hpMax = 30 + (5 * level) + (5 * (Number(attrs.tai) || 1));
  const chakraMax = 20 + (5 * level) + (5 * (Number(attrs.con) || 1));
  const jutsus = (player.knownJutsus || [])
    .map(j => typeof j === "string" ? j : j.name)
    .filter(Boolean);
  const embed = new EmbedBuilder()
    .setColor(0x344B63)
    .setAuthor({ name: "DAWNAGAKURE  •  REGISTRO SHINOBI" })
    .setTitle("⚔️ " + player.name)
    .setDescription(
      "**" + (player.clan || "Sem clã") + "**" +
      "\n*Ficha de personagem • Shinobi no Michi*"
    )
    .addFields(
      { name: "✦ PROGRESSÃO", value: "**NÍVEL " + level + "**\\n" + bar(xp, xpGoal) + "  " + xp + "/" + xpGoal + " XP\\nPontos livres: **" + (player.attributePoints ?? 0) + "**\\nAtributos iniciais: " + (6 - Number(player.initialAttributePointsRemaining ?? 0)) + "/6 distribuídos", inline: false },
      { name: "IDENTIFICAÇÃO", value: "**Gênero:** " + (player.gender || "Não definido") + "\\n**Origem:** " + (player.origin || "Não informada"), inline: true },
      { name: "🏯 CLÃ", value: "**" + (player.clan || "Não definido") + "**", inline: true },
      { name: "🌪️ NATUREZA", value: "**" + (player.element || "Pendente") + "**", inline: true },
      { name: "⚔️ ATRIBUTOS", value: "\`\`\`\nTAI  " + (attrs.tai ?? 1) + "       NIN  " + (attrs.nin ?? 1) + "\nGEN  " + (attrs.gen ?? 1) + "       CON  " + (attrs.con ?? 1) + "\nVEL  " + (attrs.vel ?? 1) + "       PER  " + (attrs.per ?? 1) + "\n\`\`\`", inline: false },
      { name: "❤️ VITALIDADE", value: "**" + hpMax + " PV**\n" + bar(hpMax, hpMax), inline: true },
      { name: "🔹 CHAKRA", value: "**" + chakraMax + " CHK**\n" + bar(chakraMax, chakraMax), inline: true },
      { name: "🪆 MARIONETE", value: activePuppet ? "**" + activePuppet.name + "**\nIntegridade: " + (activePuppet.integrity ?? 100) + "/100\nCompartimentos: " + (activePuppet.equipped || []).length + "/" + (activePuppet.slots || 2) : "Nenhuma marionete ativa.", inline: true }
    )
    .setFooter({ text: "SHINOBI NO MICHI  •  Ficha pública | Combate permanece privado" });
  if (portraitUrl) embed.setImage(portraitUrl);
  return embed;
}
function shinobiSheetControls(ownerId,player) {
  const attrs={tai:"TAI — Taijutsu",nin:"NIN — Ninjutsu",gen:"GEN — Genjutsu",con:"CON — Controle de Chakra",vel:"VEL — Velocidade",per:"PER — Percepção"};
  const rows=[];
  const rollButtons=[];
  if(!player.clan || player.clan==="Sem clã") rollButtons.push(new ButtonBuilder().setCustomId("rp:clanroll:"+ownerId).setLabel("Sortear clã").setEmoji("🎲").setStyle(ButtonStyle.Primary));
  if(!player.element) rollButtons.push(new ButtonBuilder().setCustomId("rp:elementroll:"+ownerId).setLabel("Sortear elemento").setEmoji("🌪️").setStyle(ButtonStyle.Success));
  if(rollButtons.length) rows.push(new ActionRowBuilder().addComponents(rollButtons));
  const select=new StringSelectMenuBuilder().setCustomId("rp:attrselect:"+ownerId).setPlaceholder("Escolha um atributo para distribuir pontos")
    .addOptions(Object.entries(attrs).map(([value,label])=>({label,value,description:"Pontos disponíveis: "+(player.attributePoints??0)})));
  rows.push(new ActionRowBuilder().addComponents(select));
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("rp:jutsus:"+ownerId).setLabel("Jutsus").setEmoji("📜").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("rp:masteries:"+ownerId).setLabel("Maestrias").setEmoji("📚").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("rp:editprofile:"+ownerId).setLabel("Editar").setEmoji("✏️").setStyle(ButtonStyle.Secondary)
  ));
  return rows;
}
function shinobiMasteryEmbed(player) {
  const labels={ninjutsu:"Ninjutsu",genjutsu:"Genjutsu",armas:"Armas",ferramentas:"Ferramentas",armadilhas:"Armadilhas",marionetes:"Marionetes"};
  const masters=player.masteries||{};
  const bar=value=>{const n=Math.max(0,Math.min(50,Number(value)||0));const filled=Math.round(n/50*12);return "▰".repeat(filled)+"▱".repeat(12-filled)+"  **"+n+"/50**";};
  const embed=new EmbedBuilder().setColor(0x344B63).setTitle("📚 Maestrias Shinobi")
    .setDescription("Acompanhe seu domínio em cada área. A evolução é registrada durante treinos, missões e combates.")
    .addFields(Object.entries(labels).map(([key,label])=>({name:label,value:bar(masters[key]),inline:false})))
    .setFooter({text:"SHINOBI NO MICHI • Progressão de maestria"});
  return embed;
}
function shinobiJutsusEmbed(player) {
  const list=player.knownJutsus||[];
  const embed=new EmbedBuilder().setColor(0x344B63).setTitle("📜 Biblioteca de Jutsus")
    .setDescription(list.length?"Técnicas conhecidas por **"+player.name+"**. Selecione uma técnica na ficha de combate para utilizá-la.":"Nenhum jutsu registrado.")
    .setFooter({text:"SHINOBI NO MICHI • Detalhes das técnicas"});
  for(const raw of list.slice(0,20)){
    const j=typeof raw==="string"?{name:raw}:raw;
    const seals=Array.isArray(j.seals)&&j.seals.length?j.seals.join(" → "):"Não especificados";
    const damage=j.baseDamage??j.damage??0;
    const rank=j.rank||"Não definido";
    const element=j.element||"Não definido";
    const cost=j.cost??"—";
    const range=j.range!=null?j.range+" m":"Não definido";
    const effect=j.effect||j.description||"Sem descrição cadastrada.";
    embed.addFields({name:"✨ "+(j.name||"Jutsu sem nome"),value:
      "**Rank:** "+rank+"  •  **Elemento:** "+element+
      "\n**Dano:** "+damage+"  •  **Custo:** "+cost+" CHK"+
      "\n**Alcance:** "+range+
      "\n**Selos:** "+seals+
      "\n"+effect,inline:false});
  }
  if(list.length>20) embed.setFooter({text:"Exibindo 20 de "+list.length+" técnicas • SHINOBI NO MICHI"});
  return embed;
}
function rpCharacterPanel(ownerId, character) {
  const embed = new EmbedBuilder().setColor(0xD98BB8).setTitle(`🎭 ${character.name}`).setDescription((character.description || "Sem descrição cadastrada.") + "\n\n**Personagem ativo para RP.** Para interpretar, escreva `RP:` seguido da sua mensagem no canal.").addFields({ name: "Apresentação", value: character.introduction || "Nenhuma apresentação cadastrada." }).setFooter({ text: "Personagem ativo • Painel privado" });
  if (character.imageUrl) embed.setThumbnail(character.imageUrl);
  const manage = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`rp:edit:${character.id}:${ownerId}`).setLabel("Editar").setEmoji("✏️").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`rp:delete:${character.id}:${ownerId}`).setLabel("Excluir").setEmoji("🗑️").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`rp:home:${ownerId}`).setLabel("Trocar personagem").setEmoji("🔄").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`rp:shinobi:${ownerId}`).setLabel("Ficha Shinobi").setEmoji("🥷").setStyle(ButtonStyle.Primary));
  return { embeds: [embed], components: [manage] };
}

function rpCharacterModal(ownerId, character = null) {
  const modal = new ModalBuilder().setCustomId(character ? `rp:saveedit:${character.id}:${ownerId}` : `rp:savecreate:${ownerId}`).setTitle(character ? "Editar personagem" : "Criar personagem");
  const field = (id, label, style, required, value, placeholder, maxLength) => { const input = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(maxLength).setPlaceholder(placeholder); if (value) input.setValue(value); return input; };
  modal.addComponents(
    new ActionRowBuilder().addComponents(field("name", "Nome do personagem", TextInputStyle.Short, true, character?.name, "Ex.: Kanome", 32)),
    new ActionRowBuilder().addComponents(field("image", "URL da imagem (opcional)", TextInputStyle.Short, false, character?.imageUrl, "https://...", 500)),
    new ActionRowBuilder().addComponents(field("description", "Descrição", TextInputStyle.Paragraph, false, character?.description, "Aparência, personalidade e características", 1000)),
    new ActionRowBuilder().addComponents(field("intro", "Pequena apresentação", TextInputStyle.Paragraph, false, character?.introduction, "Como o personagem se apresenta", 700)));
  return modal;
}

function rpComposeModal(ownerId, character) {
  const modal = new ModalBuilder().setCustomId(`rp:publish:${character.id}:${ownerId}`).setTitle(`Interpretar • ${character.name}`);
  const input = new TextInputBuilder().setCustomId("text").setLabel("Sua interpretação").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1800).setPlaceholder('*Ação em itálico* • "Fala do personagem" • 💭 *Pensamento*');
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return modal;
}

async function publishAsRpCharacter(channel, client, character, ownerId, text) {
  if (!channel?.isTextBased?.() || !channel.guild) throw new Error("Este canal não permite publicação de RP.");
  const permissions = channel.permissionsFor(client.user);
  if (!permissions?.has(PermissionFlagsBits.ManageWebhooks)) throw new Error("A Momoka precisa da permissão Gerenciar Webhooks neste canal para publicar com o nome e avatar do personagem.");
  if (!permissions.has(PermissionFlagsBits.ManageMessages)) throw new Error("A Momoka também precisa da permissão Gerenciar Mensagens para apagar a mensagem original sem deixar duplicatas.");
  // Cada publicação usa um webhook próprio para o Discord não agrupar falas
  // consecutivas do mesmo personagem e ocultar o avatar nas mensagens seguintes.
  const webhook = await channel.createWebhook({
    name: "Momoka RP",
    reason: "Publicação individual de uma fala de personagem"
  });
  const content = `<@${ownerId}> ${text}`;
  try {
    await webhook.send({
      username: character.name,
      avatarURL: character.imageUrl || client.user.displayAvatarURL({ extension: "png", size: 256 }),
      content,
      allowedMentions: { parse: [] }
    });
  } finally {
    // Apagar o webhook não apaga a mensagem já publicada.
    await webhook.delete("Webhook temporário de publicação RP").catch(error => {
      console.warn("Não foi possível remover o webhook temporário de RP:", error.message);
    });
  }
}

export async function handleRpMessage(message, client, repository) {
  const match = String(message.content ?? "").trimStart().match(/^RP(?:zinho|zão|zao)?\s*:\s*([\s\S]*)$/i);
  if (!match) return false;
  const text = match[1].trim();
  if (!text) {
    await message.reply({ content: "Depois de `RP:` escreva a interpretação que deseja publicar.", allowedMentions: { repliedUser: false } });
    return true;
  }
  const character = await repository.getActiveRpCharacter(message.author.id);
  if (!character) {
    await message.reply({ content: "Você ainda não escolheu um personagem ativo. Use `/personagem` e selecione um personagem antes de enviar `RP:`.", allowedMentions: { repliedUser: false } });
    return true;
  }
  try {
    await publishAsRpCharacter(message.channel, client, character, message.author.id, text);
    await recordNewspaperMoment(repository, message.guild.id, { category: "Cena de RP", text: "Uma nova cena de RP foi interpretada por " + character.name + ".", channelId: message.channelId });
    await message.delete();
  } catch (error) {
    console.error("Falha ao publicar interpretação RP:", error.message);
    await message.reply({ content: error.message || "Não consegui publicar sua interpretação. Verifique as permissões do canal.", allowedMentions: { repliedUser: false } }).catch(() => {});
  }
  return true;
}

export async function setupSocialInteractions(client, repository) {
  setupMomokaChat(client, repository);
  startCommunityAutomation(client, repository);
  const commands = [
    new SlashCommandBuilder().setName("social").setDescription("Abre seu painel social privado."),
    new SlashCommandBuilder().setName("personagem").setDescription("Cria ou consulta sua ficha shinobi."),
    new SlashCommandBuilder().setName("ficha-shinobi").setDescription("Publica sua ficha shinobi para consulta.")
      .addUserOption(option=>option.setName("jogador").setDescription("Administração pode consultar outro jogador.").setRequired(false)),
    new SlashCommandBuilder().setName("mural").setDescription("Configura o canal do Mural da Vila.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addSubcommand(sub => sub.setName("configurar").setDescription("Define onde a Momoka publicará recordes pessoais.")
        .addChannelOption(option => option.setName("canal").setDescription("Canal do Mural da Vila.").addChannelTypes(ChannelType.GuildText).setRequired(true))),
    new SlashCommandBuilder().setName("momoka-configurar").setDescription("Define o canal de convivência da Momoka.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(option => option.setName("canal").setDescription("Canal onde a Momoka poderá conversar livremente.").addChannelTypes(ChannelType.GuildText).setRequired(true)),
    ...familyCommands(),
    ...communitySlashCommands,
    ...newspaperSlashCommands,
    ...gameSlashCommands,
    new SlashCommandBuilder().setName("ship").setDescription("Descubra a combinação fictícia entre dois personagens.")
      .addUserOption(option => option.setName("jogador1").setDescription("Primeira pessoa").setRequired(true))
      .addUserOption(option => option.setName("jogador2").setDescription("Segunda pessoa").setRequired(true)),
    ...Object.entries(SOCIAL_COMMANDS).map(([commandName, action]) =>
      new SlashCommandBuilder()
        .setName(commandName)
        .setDescription(SOCIAL_ACTIONS[action].label)
        .addUserOption(option => option.setName("jogador").setDescription("Escolha outra pessoa do servidor.").setRequired(true))
    )
  ];

  client.once("ready", async () => {
    try {
      await client.application.commands.set(commands.map(command => command.toJSON()));
      console.log("Comandos sociais do Discord registrados.");
    } catch (error) {
      console.error("Não foi possível registrar os comandos sociais:", error.message);
    }
  });

  client.on("interactionCreate", async interaction => {
    console.log("Interação Discord recebida:", interaction.commandName || interaction.customId || "outro");
    try {
      if (interaction.isChatInputCommand()) {
        if (interaction.commandName === "mural") {
          if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return interaction.reply({ content: "Somente a staff com permissão de gerenciar o servidor pode configurar o Mural da Vila. 🌸", ephemeral: true });
          }
          const channel = interaction.options.getChannel("canal");
          if (!channel?.isTextBased?.() || !channel.guild || channel.guild.id !== interaction.guildId) {
            return interaction.reply({ content: "Escolha um canal de texto deste servidor.", ephemeral: true });
          }
          await repository.setMuralChannel(interaction.guildId, channel.id);
          return interaction.reply({ content: `Mural da Vila configurado em ${channel}! A Momoka publicará ali os avisos de novos recordes pessoais. 🏅`, ephemeral: true });
        }
        if (interaction.commandName === "jornal") return await handleNewspaperCommand(interaction, client, repository);
        if (["missao", "evento", "atividade"].includes(interaction.commandName)) {
          return await handleCommunityCommand(interaction, client, repository);
        }
        if (interaction.commandName === "momoka-configurar") {
          if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return interaction.reply({ content: "Somente administradores do servidor podem configurar o canal da Momoka. 🌸", ephemeral: true });
          }
          const channel = interaction.options.getChannel("canal");
          if (!channel?.isTextBased?.() || !channel.guild) {
            return interaction.reply({ content: "Escolha um canal de texto deste servidor.", ephemeral: true });
          }
          await repository.setMomokaChatChannel(interaction.guildId, channel.id);
          return interaction.reply({
            content: `Prontinho! ${channel} agora é meu cantinho de conversa. Nos outros canais, só vou falar quando alguém me mencionar. 🌸`,
            ephemeral: true
          });
        }
        if (["familia", "adotar", "aceitar_adocao", "recusar_adocao", "cancelar_adocao", "desertar", "casar", "aceitar_casamento", "recusar_casamento", "cancelar_casamento", "papel"].includes(interaction.commandName)) {
          return await handleFamilyCommand(interaction, repository);
        }
        if (["jogo", "ranking_jogos"].includes(interaction.commandName)) {
          return await handleGamesCommand(interaction, repository);
        }
        if (interaction.commandName === "ship") {
          const first = interaction.options.getUser("jogador1");
          const second = interaction.options.getUser("jogador2");
          if (!first || !second || first.id === second.id || first.bot || second.bot) {
            return interaction.reply({ content: "Escolha duas pessoas diferentes — e não bots — para o ship. 🌸", ephemeral: true });
          }
          return interaction.reply({ embeds: [buildShipEmbed(first, second)] });
        }

        if (interaction.commandName === "social") {
          await interaction.deferReply({ ephemeral: true });
          const avatar = client.user.displayAvatarURL({ extension: "png", size: 256 });
          return interaction.editReply(mainPanel(interaction.user.id, avatar));
        }
        if (interaction.commandName === "personagem") {
          await interaction.deferReply({ ephemeral: true });
          const ownerId=interaction.user.id, playerId="discord:"+interaction.user.id;
          let player=await repository.getPlayer(playerId);
          if(!player)player=newShinobiDraft(playerId);
          await repository.savePlayer(player);
          const chars=await repository.getRpCharacters(ownerId);
          if(player.characterComplete&&chars.length)return interaction.editReply({embeds:[shinobiPlayerEmbed(player,player.imageUrl||chars[0].imageUrl||null)],components:shinobiSheetControls(ownerId,player)});
          if(!player.clan||player.clan==="Sem clã"){if(!player.clanDraft){const options=drawClanOptions([]);player.clanDraft={options,history:options,rerolls:0};await repository.savePlayer(player);}return interaction.editReply(clanRollPanel(player,ownerId));}
          if(!player.element)return interaction.editReply(elementRollPanel(ownerId));
          return interaction.editReply(characterSetupPanel(ownerId,player));
        }
        if (interaction.commandName === "ficha-shinobi") {
          const requested=interaction.options.getUser("jogador")||interaction.user;
          const isAdmin=interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)||interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
          if(requested.id!==interaction.user.id&&!isAdmin)return interaction.reply({content:"Somente a administração pode consultar a ficha de outra pessoa.",ephemeral:true});
          const player=await repository.getPlayer("discord:"+requested.id);
          if(!player)return interaction.reply({content:"Esse jogador ainda não possui uma ficha shinobi.",ephemeral:true});
          const activeCharacter = await repository.getActiveRpCharacter(requested.id);
          return interaction.reply({embeds:[shinobiPlayerEmbed(player, activeCharacter?.imageUrl || null)]});
        }

        if (Object.hasOwn(SOCIAL_COMMANDS, interaction.commandName)) {
          const action = SOCIAL_COMMANDS[interaction.commandName];
          const target = interaction.options.getUser("jogador");
          if (!target || target.id === interaction.user.id) {
            return interaction.reply({ content: "Escolha outra pessoa para essa interação. 💗", ephemeral: true });
          }
          if (target.bot) {
            return interaction.reply({ content: "Escolha uma pessoa, não outro bot. 🌸", ephemeral: true });
          }
          await interaction.deferReply({ ephemeral: true });
          await publishAction(interaction.channel, interaction.user, target, action, repository);
          return interaction.editReply({ content: "Interação enviada para " + target + "! 🌸" });
        }
      }

      if (interaction.isButton() && interaction.customId.startsWith("community:")) {
        return await handleCommunityInteraction(interaction, repository);
      }
      if ((interaction.isButton() || interaction.isStringSelectMenu() || interaction.isModalSubmit()) && interaction.customId.startsWith("rp:")) {
        const parts = interaction.customId.split(":");
        const ownerId = parts.at(-1);
        if (interaction.isButton() && ["deleteapprove","deletereject"].includes(parts[1])) {
          if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return interaction.reply({content:"Somente a administração pode decidir essa solicitação.",ephemeral:true});
          const targetId=parts[2], target=await repository.getPlayer("discord:"+targetId);
          if (!target?.pendingCharacterDeletion) return interaction.reply({content:"Essa solicitação não está mais pendente.",ephemeral:true});
          if (parts[1] === "deletereject") { delete target.pendingCharacterDeletion; await repository.savePlayer(target); return interaction.update({content:"Solicitação recusada. A ficha foi mantida.",components:[]}); }
          const chars=await repository.getRpCharacters(targetId);
          for (const character of chars) await repository.deleteRpCharacter(targetId,character.id);
          await repository.resetShinobiPlayer("discord:"+targetId);
          return interaction.update({content:"Exclusão aprovada. A ficha foi reiniciada; o jogador precisará refazer os sorteios e a criação.",components:[]});
        }
        if (interaction.user.id !== ownerId) return interaction.reply({ content: "Este painel pertence a outra pessoa. Use /personagem para abrir o seu. 🌸", ephemeral: true });
        if (interaction.isButton() && parts[1] === "editprofile") {
          const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:profilemodal:"+ownerId).setLabel("Editar dados").setEmoji("✏️").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("rp:deleteprofile:"+ownerId).setLabel("Excluir personagem").setEmoji("🗑️").setStyle(ButtonStyle.Danger));
          return interaction.reply({content:"**Editar personagem**\nEscolha o que deseja alterar.",components:[row],ephemeral:true});
        }
        if (interaction.isButton() && parts[1] === "profilemodal") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player?.characterComplete)return interaction.reply({content:"Sua ficha não foi encontrada.",ephemeral:true});
          const modal=new ModalBuilder().setCustomId("rp:profileedit:"+ownerId).setTitle("Editar personagem");
          const name=new TextInputBuilder().setCustomId("name").setLabel("Nome").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(32).setValue(player.name||"");
          const origin=new TextInputBuilder().setCustomId("origin").setLabel("Origem (opcional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(60).setValue(player.origin||"");
          const desc=new TextInputBuilder().setCustomId("description").setLabel("Descrição (opcional)").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(900);
          if(player.description)desc.setValue(player.description);
          modal.addComponents(new ActionRowBuilder().addComponents(name),new ActionRowBuilder().addComponents(origin),new ActionRowBuilder().addComponents(desc));
          return interaction.showModal(modal);
        }
        if (interaction.isModalSubmit() && parts[1] === "profileedit") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player?.characterComplete)return interaction.reply({content:"Sua ficha não foi encontrada.",ephemeral:true});
          player.name=interaction.fields.getTextInputValue("name").trim();player.origin=interaction.fields.getTextInputValue("origin").trim();player.description=interaction.fields.getTextInputValue("description").trim();
          const chars=await repository.getRpCharacters(ownerId);
          if(chars[0]){chars[0].name=player.name;chars[0].origin=player.origin;chars[0].description=player.description;await repository.saveRpCharacter(ownerId,chars[0]);}
          await repository.savePlayer(player);
          return interaction.reply({embeds:[shinobiPlayerEmbed(player,player.imageUrl||null)],components:shinobiSheetControls(ownerId,player),ephemeral:true});
        }
        if (interaction.isButton() && parts[1] === "deleteprofile") {
          return interaction.reply({content:"Você só pode excluir com permissão de algum ADM caso o contrário pode gerar punições tem certeza que quer continuar?",components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:deleterequest:"+ownerId).setLabel("Solicitar exclusão").setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId("rp:sheetback:"+ownerId).setLabel("Cancelar").setStyle(ButtonStyle.Secondary))],ephemeral:true});
        }
        if (interaction.isButton() && parts[1] === "deleterequest") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player?.characterComplete)return interaction.reply({content:"Sua ficha não foi encontrada.",ephemeral:true});
          player.pendingCharacterDeletion=true;await repository.savePlayer(player);
          const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:deleteapprove:"+ownerId).setLabel("Aprovar exclusão").setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId("rp:deletereject:"+ownerId).setLabel("Recusar").setStyle(ButtonStyle.Secondary));
          await interaction.channel.send({content:"Solicitação de exclusão de personagem de <@"+ownerId+">. Apenas a administração pode decidir.",components:[row],allowedMentions:{users:[]}});
          return interaction.update({content:"Solicitação enviada à administração. Sua ficha continua ativa até a aprovação.",components:[]});
        }
        if (interaction.isButton() && parts[1] === "masteries") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player) return interaction.reply({content:"Sua ficha shinobi não foi encontrada.",ephemeral:true});
          const back=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:sheetback:"+ownerId).setLabel("Voltar à ficha").setEmoji("↩️").setStyle(ButtonStyle.Secondary));
          return interaction.update({embeds:[shinobiMasteryEmbed(player)],components:[back]});
        }
        if (interaction.isButton() && parts[1] === "jutsus") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player) return interaction.reply({content:"Sua ficha shinobi não foi encontrada.",ephemeral:true});
          const back=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:sheetback:"+ownerId).setLabel("Voltar à ficha").setEmoji("↩️").setStyle(ButtonStyle.Secondary));
          return interaction.update({embeds:[shinobiJutsusEmbed(player)],components:[back]});
        }
        if (interaction.isButton() && parts[1] === "sheetback") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player) return interaction.reply({content:"Sua ficha shinobi não foi encontrada.",ephemeral:true});
          const activeCharacter=await repository.getActiveRpCharacter(ownerId);
          return interaction.update({embeds:[shinobiPlayerEmbed(player,activeCharacter?.imageUrl||null)],components:shinobiSheetControls(ownerId,player)});
        }
        if (interaction.isButton() && parts[1] === "shinobi") {
          const player = await repository.getPlayer("discord:" + ownerId);
          if (!player) return interaction.reply({ content: "Você ainda não tem uma ficha shinobi. Registre-se com !registrar SeuNome e volte aqui.", ephemeral: true });
          const activeCharacter = await repository.getActiveRpCharacter(ownerId);
          return interaction.reply({embeds:[shinobiPlayerEmbed(player, activeCharacter?.imageUrl || null)],components:shinobiSheetControls(ownerId,player),ephemeral:true});
        }
        if (interaction.isStringSelectMenu() && parts[1] === "attrselect") {
          const attribute=interaction.values[0];
          const modal=new ModalBuilder().setCustomId("rp:attrmodal:"+attribute+":"+ownerId).setTitle("Distribuir atributo");
          const amount=new TextInputBuilder().setCustomId("amount").setLabel("Quantos pontos deseja distribuir?").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2).setPlaceholder("Ex.: 2");
          modal.addComponents(new ActionRowBuilder().addComponents(amount));
          return interaction.showModal(modal);
        }
        if (interaction.isModalSubmit() && parts[1] === "attrmodal") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player) return interaction.reply({content:"Sua ficha shinobi não foi encontrada.",ephemeral:true});
          const attribute=parts[2], amount=Number(interaction.fields.getTextInputValue("amount"));
          const keys=["tai","nin","gen","con","vel","per"];
          if(!keys.includes(attribute)||!Number.isInteger(amount)||amount<1||amount>Number(player.attributePoints||0)) return interaction.reply({content:"Quantidade ou atributo inválido. Confira seus pontos disponíveis na ficha.",ephemeral:true});
          const current=Number(player.attributes?.[attribute]??1);
          const initialRemaining=Number(player.initialAttributePointsRemaining??0);
          const cap=initialRemaining>0?4:10;
          if(current+amount>cap) return interaction.reply({content:initialRemaining>0?"Na criação, cada atributo pode chegar no máximo a 4.":"O limite de cada atributo é 10.",ephemeral:true});
          player.attributes={...(player.attributes||{}),[attribute]:current+amount};
          player.attributePoints=Number(player.attributePoints||0)-amount;
          player.initialAttributePointsRemaining=Math.max(0,initialRemaining-amount);
          await repository.savePlayer(player);
          const activeCharacter = await repository.getActiveRpCharacter(ownerId);
          return interaction.reply({embeds:[shinobiPlayerEmbed(player, activeCharacter?.imageUrl || null)],components:shinobiSheetControls(ownerId,player),ephemeral:true});
        }
        if (interaction.isButton() && parts[1] === "clanroll") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player) return interaction.reply({content:"Crie primeiro seu personagem na central de Personagem.",ephemeral:true});
          if(player.clan && player.clan!=="Sem clã") return interaction.reply({content:"Seu clã já foi escolhido: **"+player.clan+"**. O sorteio não pode ser repetido depois da escolha.",ephemeral:true});
          if(player.clanDraft) return interaction.update(clanRollPanel(player,ownerId));
          const options=drawClanOptions([]);
          if(!options.length) return interaction.reply({content:"Não há clãs disponíveis para sortear.",ephemeral:true});
          player.clanDraft={options,history:options,rerolls:0};
          await repository.savePlayer(player);
          return interaction.update(clanRollPanel(player,ownerId));
        }
        if (interaction.isButton() && parts[1] === "clanreroll") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player?.clanDraft) return interaction.reply({content:"Não há sorteio de clã em andamento. Comece um novo sorteio.",ephemeral:true});
          if(player.clanDraft.rerolls>=2) return interaction.reply({content:"Este foi seu terceiro sorteio. Agora você precisa escolher um dos clãs apresentados.",ephemeral:true});
          const history=player.clanDraft.history||player.clanDraft.options;
          const options=drawClanOptions(history);
          if(!options.length) return interaction.reply({content:"Não há mais clãs disponíveis para um novo sorteio.",ephemeral:true});
          player.clanDraft={options,history:[...history,...options],rerolls:player.clanDraft.rerolls+1};
          await repository.savePlayer(player);
          return interaction.update(clanRollPanel(player,ownerId));
        }
        if (interaction.isButton() && parts[1] === "clanchoose") {
          const player=await repository.getPlayer("discord:"+ownerId),index=Number(parts[2]);
          if(!player?.clanDraft||!Number.isInteger(index)||!player.clanDraft.options[index])return interaction.reply({content:"Esse sorteio expirou. Abra /personagem para continuar.",ephemeral:true});
          player.clan=player.clanDraft.options[index];delete player.clanDraft;await repository.savePlayer(player);
          return interaction.update(elementRollPanel(ownerId));
        }
        if (interaction.isButton() && parts[1] === "styleroll") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player) return interaction.reply({content:"Crie primeiro sua ficha shinobi.",ephemeral:true});
          if(player.style) return interaction.reply({content:"Sua especialização já foi definida: **"+player.style+"**.",ephemeral:true});
          const styles=["Ninjutsu","Genjutsu","Taijutsu","Médico","Marionetista","Especialista em Armamentos"];
          player.style=styles[Math.floor(Math.random()*styles.length)];
          await repository.savePlayer(player);
          const activeCharacter = await repository.getActiveRpCharacter(ownerId);
          return interaction.update({embeds:[shinobiPlayerEmbed(player, activeCharacter?.imageUrl || null)],components:shinobiSheetControls(ownerId,player)});
        }
        if (interaction.isButton() && parts[1] === "elementroll") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player)return interaction.reply({content:"Abra /personagem para iniciar sua ficha.",ephemeral:true});
          if(player.element)return interaction.reply({content:"Sua natureza já foi definida: **"+player.element+"**.",ephemeral:true});
          player.element=CHAKRA_ELEMENTS[Math.floor(Math.random()*CHAKRA_ELEMENTS.length)];await repository.savePlayer(player);
          return interaction.update(elementResultPanel(player,ownerId));
        }
        if (interaction.isButton() && parts[1] === "characterstart") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player?.clan||!player.element)return interaction.reply({content:"Conclua os sorteios primeiro.",ephemeral:true});
          return interaction.showModal(characterCreationModal(ownerId,player.characterDraft||{}));
        }
        if (interaction.isModalSubmit() && parts[1] === "charactersave") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player?.clan||!player.element)return interaction.reply({content:"Conclua os sorteios primeiro.",ephemeral:true});
          const name=interaction.fields.getTextInputValue("name").trim();
          if(name.length<2)return interaction.reply({content:"O nome precisa ter pelo menos 2 caracteres.",ephemeral:true});
          const imageUrl=interaction.fields.getTextInputValue("image").trim();
          const description=interaction.fields.getTextInputValue("description").trim();
          const gender=interaction.fields.getTextInputValue("gender").trim();
          let parsedImage;
          try { parsedImage=new URL(imageUrl); } catch { return interaction.reply({content:"O link da imagem não é válido. Envie um endereço completo começando com https://",ephemeral:true}); }
          if(!["http:","https:"].includes(parsedImage.protocol))return interaction.reply({content:"O link da imagem precisa começar com http:// ou https://",ephemeral:true});
          if(!["Feminino","Masculino","Prefiro não dizer"].includes(gender))return interaction.reply({content:"No campo Gênero, escreva: Feminino, Masculino ou Prefiro não dizer.",ephemeral:true});
          player.characterDraft={name,imageUrl,description,gender};
          player.imageUrl=imageUrl;
          player.name=name;player.gender=gender;player.description=description;player.characterComplete=true;
          const existing=await repository.getRpCharacters(ownerId);
          const character=existing[0]||{id:randomUUID(),introduction:""};
          Object.assign(character,{name,imageUrl,description,gender});
          for(const duplicate of existing.slice(1))await repository.deleteRpCharacter(ownerId,duplicate.id);
          await repository.saveRpCharacter(ownerId,character);
          await repository.setActiveRpCharacter(ownerId,character.id);
          delete player.characterDraft;
          await repository.savePlayer(player);
          return interaction.reply({content:"Ficha criada! Sua jornada shinobi começou. 🌸",embeds:[shinobiPlayerEmbed(player,imageUrl)],components:shinobiSheetControls(ownerId,player),ephemeral:true});
        }
        if (interaction.isStringSelectMenu() && parts[1] === "genderselect") {
          const player=await repository.getPlayer("discord:"+ownerId);
          if(!player?.characterDraft)return interaction.reply({content:"Etapa expirada. Use /personagem para continuar.",ephemeral:true});
          const gender=interaction.values[0];
          if(!["Feminino","Masculino","Prefiro não dizer"].includes(gender))return interaction.reply({content:"Opção inválida.",ephemeral:true});
          if(!player.imageUrl)return interaction.reply({content:"Falta a imagem. Use /personagem e anexe o arquivo no campo imagem; seu progresso está salvo.",ephemeral:true});
          const d=player.characterDraft;
          const existing=await repository.getRpCharacters(ownerId);
          const character=existing[0]||{id:randomUUID(),introduction:""};
          Object.assign(character,{name:d.name,imageUrl:player.imageUrl,description:d.description,gender});
          for(const duplicate of existing.slice(1)) await repository.deleteRpCharacter(ownerId,duplicate.id);
          player.name=d.name;player.gender=gender;player.description=d.description;player.characterComplete=true;
          await repository.saveRpCharacter(ownerId,character);
          await repository.setActiveRpCharacter(ownerId,character.id);
          delete player.characterDraft;
          await repository.savePlayer(player);
          return interaction.update({content:"Ficha criada! Sua jornada shinobi começou. 🌸",embeds:[shinobiPlayerEmbed(player,character.imageUrl)],components:shinobiSheetControls(ownerId,player)});
        }
        if (interaction.isButton() && parts[1] === "create") return interaction.reply({content:"Cada jogador pode ter apenas um personagem. Use /personagem para criar ou consultar sua ficha shinobi.",ephemeral:true});
        if (interaction.isButton() && parts[1] === "home") return interaction.update(rpHomePanel(ownerId, await repository.getRpCharacters(ownerId)));
        if (interaction.isStringSelectMenu() && parts[1] === "choose") {
          const character = (await repository.getRpCharacters(ownerId)).find(item => item.id === interaction.values[0]);
          if (!character) return interaction.reply({ content: "Não encontrei esse personagem. Abra /personagem novamente.", ephemeral: true });
          await repository.setActiveRpCharacter(ownerId, character.id);
          return interaction.update(rpCharacterPanel(ownerId, character));
        }
        if (interaction.isButton() && parts[1] === "edit") {
          const character = (await repository.getRpCharacters(ownerId)).find(item => item.id === parts[2]);
          if (!character) return interaction.reply({ content: "Esse personagem não foi encontrado.", ephemeral: true });
          return interaction.showModal(rpCharacterModal(ownerId, character));
        }
        if (interaction.isButton() && parts[1] === "delete") {
          return interaction.reply({content:"Você só pode excluir com permissão de algum ADM caso o contrário pode gerar punições tem certeza que quer continuar?",components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("rp:deleterequest:"+ownerId).setLabel("Solicitar exclusão").setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId("rp:home:"+ownerId).setLabel("Cancelar").setStyle(ButtonStyle.Secondary))],ephemeral:true});
        }
        if (interaction.isButton() && parts[1] === "compose") {
          const character = (await repository.getRpCharacters(ownerId)).find(item => item.id === parts[2]);
          if (!character) return interaction.reply({ content: "Esse personagem não foi encontrado.", ephemeral: true });
          return interaction.showModal(rpComposeModal(ownerId, character));
        }
        if (interaction.isModalSubmit() && (parts[1] === "savecreate" || parts[1] === "saveedit")) {
          const editing = parts[1] === "saveedit";
          const existing = editing ? (await repository.getRpCharacters(ownerId)).find(item => item.id === parts[2]) : null;
          if (!editing && (await repository.getRpCharacters(ownerId)).length) return interaction.reply({ content: "Você já possui um personagem. Cada jogador pode ter apenas um.", ephemeral: true });
          if (editing && !existing) return interaction.reply({ content: "Esse personagem não foi encontrado.", ephemeral: true });
          const name = interaction.fields.getTextInputValue("name").trim();
          const imageUrl = interaction.fields.getTextInputValue("image").trim();
          if (imageUrl && !/^https:\/\//i.test(imageUrl)) return interaction.reply({ content: "A imagem precisa ser um link HTTPS válido.", ephemeral: true });
          if (name.length < 2) return interaction.reply({ content: "O nome precisa ter pelo menos 2 caracteres.", ephemeral: true });
          const character = { id: existing?.id || randomUUID(), name, imageUrl, description: interaction.fields.getTextInputValue("description").trim(), introduction: interaction.fields.getTextInputValue("intro").trim() };
          await repository.saveRpCharacter(ownerId, character);
          await repository.setActiveRpCharacter(ownerId, character.id);
          const playerId="discord:"+ownerId;
          let shinobi=await repository.getPlayer(playerId);
          if(!shinobi){
            shinobi={id:playerId,name,village:"Dawnagakure",clan:"Sem clã",rank:"Estudante",level:1,xp:0,ryos:100,chakra:100,maxChakra:100,style:null,
              attributes:{tai:1,nin:1,gen:1,con:1,vel:1,per:1},attributeSchemaVersion:2,attributePoints:6,initialAttributePointsRemaining:6,
              element:null,knownJutsus:[
              {id:"bunshin",name:"Bunshin no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:10,actions:1,seals:["Bode","Carneiro"],effect:"Imagem ilusória simples."},
              {id:"henge",name:"Henge no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Cão","Javali","Carneiro"],effect:"Transformação de aparência."},
              {id:"kawarimi",name:"Kawarimi no Jutsu",rank:"E",element:"Neutro",cost:1,baseDamage:0,range:0,actions:1,seals:["Boi","Cão","Cobra"],effect:"Técnica defensiva."},
              {id:"elemental",name:"Projétil Elemental de Treino",rank:"D",element:"Variável",cost:3,baseDamage:4,range:20,actions:1,seals:["Cobra","Carneiro","Macaco"],effect:"Ataque elemental básico."}
            ],masteries:{ninjutsu:0,genjutsu:0,armas:0,ferramentas:0,armadilhas:0,marionetes:0},inventory:{
                weapons:[{id:"sword",name:"Espada de treino",baseDamage:3,quantity:1,consumable:false},{id:"katana",name:"Katana de treino",baseDamage:4,quantity:1,consumable:false},{id:"bo",name:"Bastão de treino",baseDamage:3,quantity:1,consumable:false}],
                tools:[{id:"kunai",name:"Kunai",baseDamage:2,range:30,quantity:5,consumable:true},{id:"shuriken",name:"Shuriken",baseDamage:2,range:30,quantity:5,consumable:true},{id:"smoke",name:"Bomba de fumaça",baseDamage:0,range:10,quantity:1,consumable:true},{id:"wire",name:"Rolo de fios",baseDamage:0,range:10,quantity:1,consumable:false},{id:"explosive-tag",name:"Selo explosivo",baseDamage:5,range:10,quantity:2,consumable:true}]
              },
              imageUrl,description:character.description,puppet:null,puppets:[],activePuppetId:null,companion:null,missionsCompleted:0,lastTrainingAt:null,lastMissionAt:null};
            await repository.savePlayer(shinobi);
          } else {
            shinobi.name=name;
            shinobi.imageUrl=imageUrl||shinobi.imageUrl||"";
            shinobi.description=character.description||shinobi.description||"";
            await repository.savePlayer(shinobi);
          }
          return interaction.reply({ ...rpCharacterPanel(ownerId, character), ephemeral: true });
        }
        if (interaction.isModalSubmit() && parts[1] === "publish") {
          const characterId = parts[2];
          const character = (await repository.getRpCharacters(ownerId)).find(item => item.id === characterId);
          if (!character) return interaction.reply({ content: "Esse personagem não foi encontrado.", ephemeral: true });
          const message = interaction.fields.getTextInputValue("text").trim();
          if (!message) return interaction.reply({ content: "Escreva algo antes de publicar.", ephemeral: true });
          await interaction.deferReply({ ephemeral: true });
          try { await publishAsRpCharacter(interaction.channel, client, character, ownerId, message); return interaction.editReply({ content: `Sua interpretação foi publicada como **${character.name}**, com sua identificação! 🌸` }); }
          catch (error) { return interaction.editReply({ content: error.message || "Não consegui publicar a interpretação. Verifique as permissões do canal." }); }
        }
      }
      if (interaction.isButton() && interaction.customId.startsWith("family:desertar:")) {
        const [, , action, ownerId, otherId] = interaction.customId.split(":");
        if (interaction.user.id !== ownerId) return interaction.reply({ content: "Somente quem iniciou esta confirmação pode usá-la.", ephemeral: true });
        if (action === "cancel") return interaction.update({ content: "Desvinculação cancelada. Nenhuma alteração foi feita.", components: [] });
        const ok = await repository.cancelAdoption(`discord:${ownerId}`, `discord:${otherId}`);
        return interaction.update({ content: ok ? "🌿 Vínculo de adoção encerrado. A árvore familiar será atualizada e o histórico foi preservado." : "Não encontrei pedido pendente ou adoção ativa entre vocês. Nenhuma alteração foi feita.", components: [] });
      }
      if ((interaction.isButton() || interaction.isUserSelectMenu()) && interaction.customId.startsWith("social:family")) {
        if(!isSocialPanelOwner(interaction.customId,interaction.user.id))return interaction.reply({content:"Este painel pertence a outra pessoa. Use /social para abrir o seu.",ephemeral:true});
        const p=interaction.customId.split(":"),owner=interaction.user.id;
        if(interaction.isButton()&&p[2]==="tree"){
          const player=await repository.getPlayer(`discord:${owner}`);
          if(!player)return interaction.reply({content:"Registre seu personagem primeiro com !registrar SeuNome.",ephemeral:true});
          await interaction.deferReply({ephemeral:true});
          const fam=await repository.getFamily(`discord:${owner}`);
          const png=await renderFamilyTree({player,family:fam,ownerId:owner,client,repository});
          const attachment=new AttachmentBuilder(png,{name:"arvore-genealogica.png"});
          const e=new EmbedBuilder().setColor(0xB68A45).setTitle(`🌳 Linhagem de ${player.name}`).setDescription("Uma história, muitos laços. Cada retrato representa alguém que faz parte da sua família.").setImage("attachment://arvore-genealogica.png").setFooter({text:"Shinobi no Michi • Árvore genealógica"});
          return interaction.editReply({embeds:[e],files:[attachment]});
        }
        if(interaction.isButton()&&["adopt","marry","unlink","divorce"].includes(p[2])){
          const act=p[2],menu=new UserSelectMenuBuilder().setCustomId(`social:familytarget:${act}:${owner}`).setPlaceholder("Escolha a pessoa").setMinValues(1).setMaxValues(1);
          const q={adopt:"Quem você deseja convidar para fazer parte da família?",marry:"Quem você deseja pedir em casamento?",unlink:"Quem você deseja deserdar?",divorce:"De quem você deseja se divorciar?"};
          return interaction.reply({content:q[act],components:[new ActionRowBuilder().addComponents(menu)],ephemeral:true});
        }
        if(interaction.isUserSelectMenu()&&p[1]==="familytarget"){
          const act=p[2],target=interaction.users.first(),actor=`discord:${owner}`,other=`discord:${target?.id}`;
          if(!target||target.bot||target.id===owner)return interaction.reply({content:"Escolha outra pessoa do servidor.",ephemeral:true});
          if(act==="adopt"||act==="marry"){
            if(!await repository.getPlayer(actor)||!await repository.getPlayer(other))return interaction.reply({content:"Os dois jogadores precisam ter personagens registrados.",ephemeral:true});
            const marriage=act==="marry",result=marriage?await repository.createMarriageRequest(actor,other):await repository.createAdoptionRequest(actor,other);
            if(result!=="created")return interaction.reply({content:result==="married"?"Uma das pessoas já possui casamento ativo. Encerre o vínculo atual antes de casar novamente.":result==="related"?"Não é possível casar com alguém que já faz parte da sua família.":"Já existe um pedido ou vínculo ativo entre vocês.",ephemeral:true});
            const e=new EmbedBuilder().setColor(marriage?0xE89BB5:0x8DBB83).setTitle(marriage?"💍 Um pedido especial":"🌱 Um novo laço pode nascer").setDescription(marriage?`${interaction.user} gostaria de construir uma história a dois com ${target}. ${target}, você aceita?`:`${interaction.user} deseja adotar ${target} e construir uma família. ${target}, você aceita?`).setFooter({text:marriage?"O registro começa neutro. Use /papel para escolher Masculino, Feminino ou Prefiro não dizer.":"A decisão é sua. O vínculo só começa com seu consentimento."});
            const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`family:${marriage?"marriage":"adoption"}:accept:${owner}:${target.id}`).setLabel("Aceitar").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId(`family:${marriage?"marriage":"adoption"}:decline:${owner}:${target.id}`).setLabel("Recusar").setStyle(ButtonStyle.Secondary));
            await interaction.channel.send({content:target.toString(),embeds:[e],components:[row],allowedMentions:{users:[target.id]}});
            return interaction.update({content:"Convite publicado neste canal. 🌸",components:[]});
          }
          if(act==="unlink")return interaction.reply({content:`Você confirma que deseja deserdar ${target}? A árvore familiar será atualizada e o histórico será preservado.`,components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`family:unlink-confirm:${owner}:${target.id}`).setLabel("Sim, confirmar").setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId("social:back:"+owner).setLabel("Cancelar").setStyle(ButtonStyle.Secondary))],ephemeral:true});
          if(act==="divorce"){const ok=await repository.cancelMarriage(actor,other);return interaction.update({content:ok?"💔 Divórcio concluído. O histórico foi preservado.":"Não encontrei casamento ativo entre vocês.",components:[]});}
        }
      }
      if(interaction.isButton()&&interaction.customId.startsWith("family:unlink-confirm:")){
        const [, ,owner,other]=interaction.customId.split(":");
        if(interaction.user.id!==owner)return interaction.reply({content:"Somente quem iniciou pode confirmar.",ephemeral:true});
        const ok=await repository.cancelAdoption(`discord:${owner}`,`discord:${other}`);
        return interaction.update({content:ok?"🌿 Vínculo encerrado. O histórico foi preservado.":"Não encontrei adoção ativa entre vocês.",components:[]});
      }
      if(interaction.isButton()&&(interaction.customId.startsWith("family:adoption:")||interaction.customId.startsWith("family:marriage:"))){
        const [,kind,action,requesterId,recipientId]=interaction.customId.split(":");
        if(interaction.user.id!==recipientId)return interaction.reply({content:"Este convite foi destinado a outra pessoa. 🌸",ephemeral:true});
        const requester=`discord:${requesterId}`,recipient=`discord:${recipientId}`;
        if(kind==="adoption"){
          const result=action==="accept"?await repository.acceptAdoptionRequest(requester,recipient):(await repository.declineAdoptionRequest(requester,recipient)?"declined":"missing");
          if(result==="missing")return interaction.reply({content:"Este convite não está mais disponível.",ephemeral:true});
          const ok=result==="accepted",e=EmbedBuilder.from(interaction.message.embeds[0]).setColor(ok?0x8DBB83:0x888888).setFooter({text:ok?"Adoção confirmada. Um novo laço familiar foi criado.":"Convite recusado."});
          return interaction.update({embeds:[e],components:[]});
        }
        if(kind==="marriage"){
          const result=action==="accept"?await repository.acceptMarriageRequest(requester,recipient):(await repository.declineMarriageRequest(requester,recipient)?"declined":"missing");
          if(result==="missing")return interaction.reply({content:"Este convite não está mais disponível.",ephemeral:true});
          if(result==="married")return interaction.reply({content:"Uma das pessoas já possui casamento ativo.",ephemeral:true});
          if(result==="related")return interaction.reply({content:"O casamento não pode ser confirmado porque existe parentesco registrado entre vocês.",ephemeral:true});
          const ok=result==="accepted",e=EmbedBuilder.from(interaction.message.embeds[0]).setColor(ok?0xE89BB5:0x888888).setFooter({text:ok?"Casamento confirmado! O vínculo começa neutro. Use /papel para escolher Masculino, Feminino ou Prefiro não dizer.":"Convite recusado."});
          return interaction.update({embeds:[e],components:[]});
        }
      }
      if (interaction.isButton() && interaction.customId.startsWith("games:")) {
        return await handleGamesInteraction(interaction, repository);
      }
      if (!interaction.isButton() && !interaction.isUserSelectMenu()) return;
      if (!interaction.customId.startsWith("social:")) return;

      if (!isSocialPanelOwner(interaction.customId, interaction.user.id)) {
        return interaction.reply({
          content: "Esse painel pertence a outra pessoa. Use /social para abrir o seu. 🌸",
          ephemeral: true
        });
      }

      const parts = interaction.customId.split(":");
      const ownerId = interaction.user.id;
      const avatar = client.user.displayAvatarURL({ extension: "png", size: 256 });

      if (interaction.isButton() && parts[1] === "back") {
        return interaction.update(mainPanel(ownerId, avatar));
      }

      if (interaction.isButton() && parts[1] === "cat" && parts[2] === "personagem") {
        const characters = await repository.getRpCharacters(ownerId);
        return interaction.update(rpHomePanel(ownerId, characters));
      }
      if (interaction.isButton() && parts[1] === "cat") {
        return interaction.update(categoryPanel(parts[2], ownerId, avatar));
      }

      if (interaction.isButton() && parts[1] === "game") {
        const kind = parts[2];
        if (kind === "dice") {
          const result = Math.floor(Math.random() * 6) + 1;
          const embed = new EmbedBuilder().setColor(0xE89BB5).setTitle("🎲 Desafio dos dados")
            .setDescription("Você lançou o dado e tirou **" + result + "**! " + (result === 6 ? "Um lançamento perfeito!" : "Tente novamente para buscar um 6."));
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("social:game:dice:" + ownerId).setLabel("Lançar novamente").setEmoji("🎲").setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId("social:cat:jogos:" + ownerId).setLabel("Voltar aos jogos").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
          );
          return interaction.update({ embeds: [embed], components: [row] });
        }
        if (Object.hasOwn(SHINOBI_GAMES, kind)) return interaction.update(questionGame(kind, ownerId));
      }

      if (interaction.isButton() && parts[1] === "gameanswer") {
        const kind = parts[2], selected = Number(parts[3]), game = SHINOBI_GAMES[kind];
        if (!game || !Number.isInteger(selected) || selected < 0 || selected >= game.choices.length) {
          return interaction.reply({ content: "Esta rodada não está mais disponível. Escolha outro jogo. 🌸", ephemeral: true });
        }
        const correct = selected === game.answer;
        const embed = new EmbedBuilder().setColor(correct ? 0x8DBB83 : 0xD97878)
          .setTitle(correct ? "🎉 Resposta correta!" : "🌸 Boa tentativa!")
          .setDescription((correct ? "Você acertou! " : "A resposta correta era **" + game.choices[game.answer] + "**. ") + game.explanation);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("social:game:" + kind + ":" + ownerId).setLabel("Jogar novamente").setEmoji("🔄").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("social:cat:jogos:" + ownerId).setLabel("Voltar aos jogos").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
        );
        return interaction.update({ embeds: [embed], components: [row] });
      }

      if (interaction.isButton() && parts[1] === "ship" && parts[2] === "select") {
        const picker = new UserSelectMenuBuilder()
          .setCustomId("social:shiptarget:" + ownerId)
          .setPlaceholder("Selecione exatamente duas pessoas")
          .setMinValues(2)
          .setMaxValues(2);
        const back = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("social:cat:shipp:" + ownerId).setLabel("Voltar").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
        );
        const embed = new EmbedBuilder().setColor(0xD98BB8).setTitle("💘 Escolha a dupla")
          .setDescription("Selecione duas pessoas do servidor. A Momoka vai preparar um cartão especial para essa dupla!");
        return interaction.update({ embeds: [embed], components: [new ActionRowBuilder().addComponents(picker), back] });
      }

      if (interaction.isUserSelectMenu() && parts[1] === "shiptarget") {
        const selected = Array.from(interaction.users.values());
        if (selected.length !== 2 || selected[0].id === selected[1].id || selected.some(user => user.bot)) {
          return interaction.reply({ content: "Selecione exatamente duas pessoas diferentes que não sejam bots. 🌸", ephemeral: true });
        }
        await interaction.channel.send({ embeds: [buildShipEmbed(selected[0], selected[1])] });
        const buttons = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("social:cat:shipp:" + ownerId).setLabel("Analisar outra dupla").setEmoji("💘").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("social:cat:relacionamentos:" + ownerId).setLabel("Voltar").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
        );
        return interaction.update({ content: "O veredito da Momoka foi publicado no canal! 💞", embeds: [], components: [buttons] });
      }

      if (interaction.isButton() && parts[1] === "act") {
        const action = parts[2];
        if (!Object.hasOwn(SOCIAL_ACTIONS, action)) {
          return interaction.reply({ content: "Essa interação não está disponível.", ephemeral: true });
        }
        const picker = new UserSelectMenuBuilder()
          .setCustomId("social:target:" + action + ":" + ownerId)
          .setPlaceholder("Selecione quem receberá a interação")
          .setMinValues(1)
          .setMaxValues(1);
        const back = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("social:cat:interacoes:" + ownerId).setLabel("Voltar").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
        );
        const embed = new EmbedBuilder().setColor(0xE89BB5).setTitle(SOCIAL_ACTIONS[action].label + " 💗").setDescription("Escolha uma pessoa do servidor. A publicação aparecerá no canal.");
        return interaction.update({ embeds: [embed], components: [new ActionRowBuilder().addComponents(picker), back] });
      }

      if (interaction.isUserSelectMenu() && parts[1] === "target") {
        const action = parts[2];
        const target = interaction.users.first();
        if (!Object.hasOwn(SOCIAL_ACTIONS, action) || !target) {
          return interaction.reply({ content: "Não consegui identificar essa interação.", ephemeral: true });
        }
        if (target.id === interaction.user.id) {
          return interaction.reply({ content: "Escolha outra pessoa para essa interação. 💗", ephemeral: true });
        }
        if (target.bot) {
          return interaction.reply({ content: "Escolha uma pessoa, não outro bot. 🌸", ephemeral: true });
        }
        await publishAction(interaction.channel, interaction.user, target, action, repository);
        const buttons = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("social:cat:interacoes:" + ownerId).setLabel("Mais interações").setEmoji("🤗").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("social:back:" + ownerId).setLabel("Voltar ao painel").setEmoji("⬅️").setStyle(ButtonStyle.Secondary)
        );
        return interaction.update({
          content: "Prontinho! Sua interação com " + target + " foi publicada no canal. 🌸",
          embeds: [],
          components: [buttons]
        });
      }
    } catch (error) {
      console.error("Falha ao processar interação social:", error.message);
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: "A Momoka encontrou um problema. Tente novamente em instantes.", ephemeral: true }).catch(() => {});
      }
    }
  });
}