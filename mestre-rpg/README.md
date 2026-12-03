# Renkage — Shinobi no Michi

Renkage é o bot de RPG e mestre de sessões do Shinobi no Michi. A Momoka continua sendo a fonte oficial da ficha principal; o Renkage mantém a ficha de combate privada e o estado temporário das sessões.

## Preparar personagem na Momoka

1. Abra `/personagem` e crie ou selecione seu personagem.
2. Abra **Ficha Shinobi**.
3. Sorteie o clã: três opções por rodada, com até dois rerolls; no terceiro sorteio, escolha uma opção.
4. Sorteie uma única especialização principal.
5. Sorteie o elemento.
6. Distribua os seis pontos iniciais entre TAI, NIN, GEN, CON, VEL e PER. Cada atributo começa em 1 e pode chegar a 4 durante a criação.

O personagem pode usar outras especializações, mas recebe o bônus de especialização somente na área principal. A ficha principal fica na Momoka; PV, CHK, condições e demais estados de combate ficam privados no Renkage.

## Atributos e recursos

- **TAI:** Taijutsu, ataques físicos e armas.
- **NIN:** Ninjutsu.
- **GEN:** Genjutsu.
- **CON:** controle de chakra, ferramentas, selos e marionetes.
- **VEL:** velocidade, iniciativa, deslocamento e esquiva.
- **PER:** percepção, armadilhas e resistência a genjutsu.

Testes usam `1d20 + atributo + bônus aplicáveis`. A especialização principal concede +3 às perícias associadas; bônus de clã são somados quando aplicáveis.

- **PV:** `30 + 5 × nível + 5 × TAI`
- **CHK:** `20 + 5 × nível + 5 × CON`
- **Jutsus:** E 1 CHK, D 3, C 5, B 7, A 9, S 11; maestria pode reduzir o custo, com mínimo de 1 CHK.

## Sessões e combate

- `/sessao` inicia uma sessão no canal atual com 2 a 4 jogadores.
- `/solo` cria uma thread privada para você e um amigo.
- Todos os participantes precisam ter clã, especialização, elemento e pontos iniciais definidos.
- A distância inicial entre participantes é 20 metros.
- Cada turno oferece 3 ações; cada jogador tem uma reação defensiva por rodada.
- O Renkage só interpreta mensagens de participantes em sessão ativa que comecem com `RP:`.
- Fichas de combate são enviadas por DM e podem ser consultadas com `/ficha-combate`; o comando é privado.

## Kit de teste

Personagens recebem jutsus básicos de treino, espada, katana, bastão, kunai, shuriken, bomba de fumaça, fios e selo explosivo fictício. O kit é para testes do RPG e não representa instruções de uso real.

## Comandos principais

- `/ajuda` — instruções.
- `/ficha` — resumo privado da ficha.
- `/ficha-combate` — ficha de combate privada.
- `/teste` — teste de perícia.
- `/sessao` — iniciar sessão em grupo.
- `/solo` — criar aventura privada.
- `/encerrar` — encerrar a sessão no canal atual.

Variáveis de ambiente: `MESTRE_DISCORD_TOKEN`, `DATABASE_URL`, `OPENROUTER_API_KEY`, opcionalmente `MESTRE_AI_MODEL` e `PORT`.
