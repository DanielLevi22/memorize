# Extensão do Memorize

Conta o tempo do desafio e guarda frases enquanto você assiste à Netflix no computador.

## Instalar

1. Abra `chrome://extensions` (ou `edge://extensions`) e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha esta pasta.
3. Abra o Memorize no mesmo navegador uma vez, para a extensão receber suas metas.

Depois de mudar ou atualizar os arquivos, clique em recarregar em `chrome://extensions` e recarregue as abas da Netflix e do Memorize.

## Sobre o vídeo

O círculo maior mostra os minutos de hoje, e clicar nele abre o painel. O menor guarda a frase da legenda. Os anéis fecham conforme as metas do dia. Sem legenda em inglês, o menor vira um lápis e abre o painel para você escrever.

## Frases separadas

No painel, ligue **Separar frases para mim**. Durante o episódio, a extensão escolhe até 12 falas, e no fim mostra as 8 melhores para você marcar, ou guarda sozinha as que faltam para a meta. O clique continua funcionando nos dois casos. As escolhidas vão para a Leitura e o baralho; as outras são apagadas. Sem resposta, esperam no painel por 7 dias.

A escolha usa só regras e listas (`escolha.js`): frase inteira, de 3 a 14 palavras, com uma expressão útil ou uma palavra nova, sem nomes próprios e fora do que você já estuda. Nada é enviado para fora.

## Som das metas

Ao bater a meta de tempo ou a de frases, a extensão toca um som curto, uma vez por dia para cada meta. Dá para desligar no painel.

## Áudio original das frases

Com um episódio aberto, clique no ícone do Memorize na barra do navegador. O Chrome só deixa uma extensão ouvir a aba depois desse clique, e ele precisa ser repetido quando a aba é fechada ou o Chrome reinicia. Funciona com ou sem desafio. O painel mostra se o áudio está ligado, e o aviso de cada frase diz se ela foi com ou sem o áudio. Se o ícone não aparecer na barra, abra o menu de extensões (a peça de quebra-cabeça) e fixe o Memorize.

A partir daí, cada frase guardada da legenda leva a voz do personagem, e o cartão e a Leitura a tocam no lugar da voz sintética. Frase escrita à mão, ou cuja fala começou antes de ligar, fica com a voz sintética.

Com o áudio ligado, o Chrome prende a tela cheia dentro da janela. Por isso a extensão coloca a janela em tela cheia junto com o vídeo e a devolve ao sair.

O som fica só na memória, no máximo o último minuto, e o que não vira frase é descartado.

## Como funciona

| Arquivo | Papel |
|---|---|
| `pagina.js` | Lê o player da Netflix: vídeo, posição, idioma da legenda, série e episódio |
| `painel.js` | Conta o tempo, guarda frases e mostra as metas sobre o vídeo |
| `nucleo.js` | As contas, testadas em `src/utils/extensionBridge.test.ts` |
| `escolha.js` | Regras que escolhem as falas, testadas em `src/utils/extensionPicker.test.ts` |
| `toque.js` | Som de meta concluída |
| `memorize.js` | Na página do Memorize, entrega tempo, frases e áudios e recebe as metas |
| `fundo.js` | Botão da barra do navegador, que também liga o áudio |
| `gravador.html`, `gravador.js`, `gravador-som.js` | Página invisível que ouve a aba e recorta a fala |

Nada passa por servidor. O que ainda não foi entregue espera no navegador até o Memorize abrir. Do lado do app, quem recebe é `src/utils/extensionBridge.ts`.

A Netflix não documenta o que `pagina.js` lê, então isso pode parar quando o site mudar. Sem o nome do vídeo, o painel pergunta; sem a legenda, dá para escrever a frase.
