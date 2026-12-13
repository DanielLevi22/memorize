# Extensão do Memorize

Conta o tempo do desafio e guarda frases enquanto você assiste à Netflix no computador.

## Instalar

1. Abra `chrome://extensions` (ou `edge://extensions`) e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha esta pasta.
3. Abra o Memorize no mesmo navegador uma vez, para a extensão receber suas metas.

Depois de mudar ou atualizar os arquivos, clique em recarregar em `chrome://extensions` e recarregue as abas da Netflix e do Memorize.

## Como funciona

| Arquivo | Papel |
|---|---|
| `pagina.js` | Lê o player da Netflix: vídeo, posição, idioma da legenda, série e episódio |
| `painel.js` | Conta o tempo, guarda frases e mostra as metas sobre o vídeo |
| `nucleo.js` | As contas, testadas em `src/utils/extensionBridge.test.ts` |
| `memorize.js` | Na página do Memorize, entrega tempo e frases e recebe as metas |
| `fundo.js` | Botão da barra do navegador |

Nada passa por servidor. O que ainda não foi entregue espera no navegador até o Memorize abrir. Do lado do app, quem recebe é `src/utils/extensionBridge.ts`.

A Netflix não documenta o que `pagina.js` lê, então isso pode parar quando o site mudar. Sem o nome do vídeo, o painel pergunta; sem a legenda, dá para escrever a frase.
