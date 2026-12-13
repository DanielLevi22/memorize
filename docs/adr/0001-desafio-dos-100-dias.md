---
status: accepted
date: 2026-12-13
---

# 0001. Desafio com metas: o app observa, avisa e sugere, mas nunca muda o plano

## Contexto

Hoje o Memorize mostra o que estudar no dia, mas não acompanha um objetivo longo. O caso que motivou esta decisão é o Desafio dos 100 dias:

- 100 dias assistindo a filmes e séries em inglês, pelo menos 1 hora por dia, e 100 horas no total;
- 1000 frases mineradas, 10 por dia;
- revisões sempre em dia.

Boa parte disso acontece fora do app, na Netflix do computador e na TV, e a Netflix não oferece uma API pública para consultar o que foi assistido. Ao mesmo tempo, o que acontece dentro do app só é registrado em parte.

As etapas 1, 2 e 3 da ordem sugerida estão implementadas na aba Objetivos, e a 4 na pasta [extensao](../../extensao/README.md). Os sete fluxos, com todas as telas e variações, estão no [mockup](https://claude.ai/artifact/5VGzQ76qqdtke8cmop5yU5) (privado).

## Termos

- **Desafio**: plano com data de início, quantidade de dias e uma ou mais metas.
- **Tempo assistido**: tempo vendo filmes e séries em inglês.
- **Dia completo**: dia com pelo menos 1 hora de tempo assistido. O mínimo é definido na criação do desafio.
- **Dia mínimo**: dia ruim em que se fez pouco, por exemplo 10 minutos. Mantém a sequência, mas não é um dia completo.
- **Sequência**: dias seguidos com pelo menos o dia mínimo.
- **Ritmo**: o que o plano previa até hoje, comparado com o que foi feito.
- **Ponto de atenção**: aviso de que algo saiu do esperado, com estratégias para melhorar.

## Decisão

### 1. Só o usuário muda o plano

O app pode detectar um problema, avisar e sugerir estratégias. Ele não altera metas, prazos, limite de cartões novos nem qualquer configuração. Também não redistribui o que ficou atrasado: a meta de 10 frases por dia continua sendo 10.

Uma estratégia é sempre texto. Ela pode levar à tela de edição, mas não tem botão que aplique a mudança.

### 2. Dias e horas são contados separadamente

A meta de assistir só termina com 100 dias completos **e** 100 horas. Assistir 3 horas em um dia soma 3 horas, mas continua valendo um dia. Perder um dia não apaga nada, só adia o final. Exigir dias seguidos é uma opção, desligada por padrão.

Revisões atrasadas não impedem o dia de contar. Cada meta tem seu próprio progresso.

As revisões são feitas no Memorize, então o app marca sozinho os dias em que elas foram zeradas.

### 3. O progresso é calculado a partir dos registros

Gravamos o que aconteceu (sessão assistida, frase minerada, revisão feita) e calculamos dias, horas, sequência e ritmo a partir disso. Não guardamos contadores prontos, porque dois aparelhos sincronizando um mesmo contador perderiam progresso.

Cada edição do plano vale da data em diante. Se o mínimo passar de 60 para 90 minutos, os dias já conquistados com 60 continuam valendo.

### 4. O tempo assistido entra por três caminhos

| Caminho | Onde | Como conta |
|---|---|---|
| Cronômetro | TV, usando o celular | O usuário inicia, pausa e encerra |
| Registro manual | Qualquer lugar | O usuário informa título e duração |
| Extensão de navegador | Streaming no computador | Conta só enquanto o vídeo está tocando |

Os três geram o mesmo tipo de registro, com a origem indicada. O app confia no que o usuário informa.

### 5. A extensão acompanha as metas do dia

A extensão tem dois objetivos: registrar o tempo do desafio e minerar as frases do dia, sem sair do filme.

As metas vêm da configuração feita no Memorize. A extensão só as lê; para mudar, o usuário edita o desafio no app.

- **Tempo:** com meta de 1 hora, ela mostra quanto falta e marca "1 hora concluída" ao chegar lá. Depois disso, continua somando horas.
- **Frases:** com meta de 20 frases, ela mostra 20 para minerar e quantas já foram, por exemplo "12 de 20". Cada frase guardada leva a série, o episódio e o minuto, e segue o caminho da decisão 6.

O que já foi feito no app ou na TV entra na conta, para a extensão e o Memorize mostrarem o mesmo número.

Regras da contagem:

- Uma frase conta no dia em que é **guardada**, tanto na meta do dia quanto no total de 1000.
- Desfazer na hora desconta a frase e a tira do texto e do baralho.
- Frase repetida não conta de novo, mesmo que apareça em outro episódio.
- O tempo contado é o real, mesmo com o vídeo acelerado.
- Com o Memorize fechado, a extensão usa as últimas metas recebidas e envia tudo quando o app abrir.
- Com o desafio pausado, a extensão não conta nada para ele.

**Frases separadas.** Quem não quer clicar durante o episódio pode pedir que a extensão separe as melhores falas e pergunte no fim, ou que guarde sozinha até completar a meta do dia. Fica desligado até o usuário ligar no painel da extensão, porque é um jeito de assistir naquele computador, e não parte do plano. O clique vale sempre e conta primeiro. A escolha usa regras, sem IA paga, e guardar tudo foi descartado: centenas de falas por episódio encheriam o baralho de cartões fracos.

### 6. Toda frase minerada vira cartão e entra na Leitura

Uma série é uma pasta, e cada episódio é um texto dentro dela:

```
Leitura
└── The Blacklist                  pasta
    ├── T1 E1 - Pilot              texto
    ├── T1 E2 - The Freelancer     texto
    └── T1 E3 - Wujing             texto
```

Ao receber uma frase, o app traduz, encontra ou cria a pasta e o texto, coloca a frase na ordem da cena e cria o cartão. O usuário só toca em Guardar.

- **Filme:** a pasta tem o nome do filme e um texto só.
- **Baralho:** um só para o desafio inteiro, escolhido na criação. Cada cartão leva a série e o episódio como etiqueta. Um baralho por série foi descartado porque cada um teria seu próprio limite de cartões novos, e a carga diária cresceria a cada série.
- **Frase repetida em outro episódio:** aparece nos dois textos, com um cartão só.
- **Sem tradução:** espera na Mineração, que passa a servir para o que ainda precisa de atenção.
- **Frases da TV:** seguem o mesmo caminho, com a série e o episódio escolhidos no celular.
- **Renomear:** o vínculo usa um identificador da série e do episódio, não o título. Pastas e textos podem ser renomeados.

O limite diário de cartões novos não muda. Se os cartões acumularem, o app avisa.

### 7. O filme e o cartão se ligam nos dois sentidos

**Você já conhece essa.** Quando uma expressão que o usuário estuda aparece na legenda, a extensão mostra um sinal discreto, sem pausar o vídeo. Tocar nele mostra a tradução e onde a expressão foi guardada.

- Ao guardar uma frase, o usuário pode marcar a expressão que importa, por exemplo "running out of time". Sem essa marca, a extensão procura a frase inteira, que raramente se repete igual.
- O sinal aparece uma vez por episódio para cada expressão e pode ser desligado.
- O reencontro fica anotado, mas não é revisão: não muda a data do cartão nem conta na meta de frases.

**Rever a cena.** O cartão tem um botão que abre o episódio no streaming, um pouco antes da fala. Se faltar o endereço ou o minuto, como nas frases anotadas pela TV, o botão abre o texto do episódio na Leitura.

### 8. Qualquer função do app pode virar meta

Leitura, Trilha, Shadowing, pronúncia, conversação, Playlist, Karaokê, escrita, cartões novos e exame de nível podem entrar no desafio, por dia, por semana ou no total. Uma meta só aparece na criação quando o app já consegue contá-la sozinho.

- Nenhuma delas impede o dia de contar. As metas "no desafio" precisam ser cumpridas para ele terminar, como as frases. As diárias e semanais não seguram a conclusão.
- A semana vai de domingo a sábado.
- As práticas ficam em `practiceLogs`. As próximas no tempo somam em um registro, para o banco não crescer a cada frase, e cada registro é de um aparelho só. A contagem existe a partir da versão que criou essa tabela.
- Cartões novos e exames saem das revisões e tentativas, que já eram guardadas.
- Repetir a mesma frase em seguida conta uma vez. O tempo de leitura para quando a aba fica escondida, a não ser que o texto esteja tocando.

### 9. O desafio também inclui

- **Origem da frase**: série, episódio e minuto em que ela apareceu.
- **Avisos**: revisões acima do limite escolhido e atraso no ritmo.
- **Resumo da semana**, aos domingos.
- **Marcos** em 25%, 50%, 75% e 100% dos dias, com recompensa escolhida pelo usuário.
- **Legenda por fase**, apenas como lembrete.
- **Teste de escuta** no início, no meio e no fim, por autoavaliação.

O teste de escuta fica no próprio app, com 30 trechos curtos de uso livre, 10 diferentes em cada etapa e de dificuldade parecida. Assim ele funciona offline, no celular e sem a extensão.

A extensão oferece um treino extra: volta a cenas que o usuário já assistiu e as toca sem legenda no próprio streaming. O resultado não entra na medida de evolução, porque a cena já é conhecida.

### 10. Um desafio por vez, na aba Objetivos

Só pode haver um desafio ativo. Para começar outro, é preciso concluir ou encerrar o atual. Ele fica em uma aba própria, "Objetivos", separada do Plano de Hoje.

### 11. Sem custo por uso

Nada aqui depende de API paga ou de servidor próprio. Os dados ficam no aparelho e vão para o Google Drive pela sincronização criptografada que já existe.

## Alternativas descartadas

- **Ajustar a meta automaticamente** (passar para 11 frases por dia quando atrasar, ou frear cartões novos quando as revisões acumulam). Tira do usuário o controle do compromisso que ele assumiu.
- **Contar só as horas.** Permitiria concluir o desafio com poucas maratonas, sem criar o hábito diário.
- **Importar o histórico da Netflix.** Exige exportar e importar à mão, e não serve para contar minutos no mesmo dia.
- **Só registro manual.** É o mais simples, mas depende de lembrar todo dia. Continua existindo como reserva.

## Áudio original da frase

Ao guardar uma frase, a extensão grava também o áudio original, para o cartão e a Leitura terem a voz do personagem. O texto continua visível: o cartão não vira exercício de escuta. Regras:

- só áudio e só alguns segundos, quando o usuário guardar a frase ou ligar as frases separadas. Nesse caso, os trechos das candidatas ficam no navegador até a escolha, no máximo 7 dias, e os recusados são apagados;
- fica no aparelho e no Drive do próprio usuário, criptografado;
- não acompanha baralhos exportados ou compartilhados;
- capta apenas o som que a aba está tocando, sem contornar a proteção do vídeo.

O uso é pessoal e para estudo, sem venda. Ainda assim, os termos do streaming podem proibir a cópia, e esse risco recai sobre a conta do usuário. No teste, uma fala de 2 segundos ocupou cerca de 33 KB. Nessa proporção, 1000 frases de 5 segundos passam de 60 MB, por isso cada áudio sobe e desce uma única vez, em um arquivo próprio, e fica fora do backup em arquivo.

O Chrome só permite ouvir a aba depois de um clique no ícone da extensão. Sem esse clique, a frase é guardada do mesmo jeito, com a voz sintética.

Testado com uma página simulada. Falta conferir em um episódio real.

## Consequências

**O que precisa ser criado**

- Tabelas novas para desafios, sessões assistidas e testes de escuta, em uma nova versão do banco. Elas precisam entrar em `SYNCED_TABLES` ([db.ts](../../src/db/db.ts)) desde a primeira versão, já que celular e computador vão alimentar o mesmo desafio.
- Registro do dia em que as revisões foram zeradas. Hoje isso não é guardado e não dá para reconstruir com segurança depois.
- Contadores de fala, Playlist, Karaokê e escrita. Hoje a fala só marca "praticou hoje" ([todayPlan.ts](../../src/utils/todayPlan.ts)), sem quantidade.

- Identificador da série e do episódio em pastas e textos, e o minuto da cena, o endereço do vídeo e a expressão marcada em cada frase. `TextLine` já tem `highlights`, que pode guardar a expressão.
- Registro dos reencontros de cada expressão.
- Data em que a frase foi guardada. Hoje o histórico só nasce quando ela sai da fila de Mineração, com a data dessa saída, o que faria a frase contar no dia errado.
- Criação automática de pasta, texto e cartão. Hoje são dois passos manuais: da Mineração para a Leitura e da Leitura para o baralho.

**O que já dá para aproveitar**

A Leitura já tem pastas com textos, e a Mineração já cria pasta e texto ou acrescenta frases a um texto existente. A criação de cartões já ignora frases repetidas no mesmo baralho, e a tradução gratuita já funciona em segundo plano.

Frases mineradas, revisões, sessões de leitura, mensagens da conversação e exames de nível já são salvos.

**Riscos**

- A extensão depende da página do streaming e pode parar de funcionar quando o site mudar. Por isso o desafio precisa funcionar inteiro sem ela.
- A extensão é um segundo projeto para manter, e ainda falta definir como ela troca dados com o app.
- Cronômetro e extensão ligados ao mesmo tempo contariam em dobro. O cálculo deve considerar uma vez só os períodos que se sobrepõem.
- A sincronização mantém só a versão mais recente de cada texto. Se dois aparelhos acrescentarem frases ao mesmo episódio antes de sincronizar, um deles perderia as suas. O texto deve ser completado a partir dos registros das frases, que são unidos e não substituídos.
- Pelo mesmo motivo, dois aparelhos podem criar a mesma pasta. O identificador precisa sair igual nos dois.
- Uma sessão que passa da meia-noite precisa ser dividida entre os dois dias, no horário local.

## Ordem sugerida

1. Criar e editar o desafio, cronômetro, registro manual, frases e revisões em dia, já sincronizando.
2. Avisos, resumo da semana, dia mínimo e marcos.
3. Metas das outras funções, conforme cada contador passar a existir.
4. Extensão de navegador: tempo e frases do dia, com a origem da frase preenchida automaticamente.
5. Sinal de expressão conhecida e botão para rever a cena.
6. Legenda por fase, teste de escuta no app e treino extra na extensão.

## Investigação da extensão

Em 13/12/2026, uma extensão de teste mostrou o que dá para ler da Netflix, com um episódio real no Chrome do computador. A troca de dados com o app foi testada em páginas simuladas (`e2e/extension.spec.ts`).

| Pergunta | Resultado |
|---|---|
| Série, temporada e episódio | Funciona. O player informa o id do vídeo, e a própria Netflix devolve o resto. O título do episódio veio em português, então a extensão guarda o primeiro nome visto para cada id, e a série não se divide em duas pastas quando o idioma muda |
| Legenda | Funciona, com a frase que está na tela |
| Tempo | Funciona, contando só enquanto toca |
| Voltar a uma cena | Funciona |
| Abrir no minuto pelo link | Funciona no computador, com `?t=` em segundos. Falta testar no celular |
| Trocar dados com o app | Funciona nos dois sentidos, sem servidor. Precisa ser no mesmo navegador |

Nada disso é documentado pela Netflix, que já mudou o endereço dos dados neste ano. Se a leitura falhar, a extensão pede o nome da série e continua contando o tempo.

## A verificar antes de construir

- Licença de cada áudio do teste de escuta. Uma fonte a avaliar é a VOA Learning English.
- Se o link com `?t=` abre o episódio no minuto também no aplicativo da Netflix no celular.
