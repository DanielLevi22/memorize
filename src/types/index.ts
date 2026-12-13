export interface Deck {
  id: string; // UUID
  name: string;
  description: string;
  presetId?: string; // ID do preset de configurações associado
  createdAt: number; // timestamp MS
  updatedAt: number; // timestamp MS

  // Overrides de Novos Cartões
  newCardsLimitType?: 'preset' | 'deck' | 'today';
  newCardsLimitValue?: number; // Usado quando limitType === 'deck'
  newCardsLimitToday?: number; // Usado quando limitType === 'today'
  newCardsLimitTodayDate?: string; // YYYY-MM-DD em que o limite de hoje foi definido

  // Overrides de Revisões Máximas
  reviewsLimitType?: 'preset' | 'deck' | 'today';
  reviewsLimitValue?: number; // Usado quando limitType === 'deck'
  reviewsLimitToday?: number; // Usado quando limitType === 'today'
  reviewsLimitTodayDate?: string; // YYYY-MM-DD em que o limite de hoje foi definido

  // Overrides de Algoritmo
  algoLimitType?: 'preset' | 'deck' | 'today';
  algoLimitValue?: 'SM-2' | 'FSRS'; // Usado quando algoLimitType === 'deck'
  algoLimitToday?: 'SM-2' | 'FSRS'; // Usado quando algoLimitType === 'today'
  algoLimitTodayDate?: string; // YYYY-MM-DD em que o limite de hoje foi definido

}

export interface Note {
  id: string; // UUID
  deckId: string;
  type: 'basic' | 'reversed' | 'optional_reversed' | 'typing' | 'cloze' | 'listening';
  fields: string[]; // [0] = Frente/Texto, [1] = Verso/Extra, [2] = Adicionar Invertido (se optional_reversed)
  tags: string[];
  audio?: Blob; // Áudio de pronúncia opcional da nota
  context: string; // Exemplo em contexto
  explanation?: string; // Dica ou explicação gramatical do card
  createdAt: number;
  updatedAt: number;
}

export interface Card {
  id: string; // UUID
  deckId: string; // ID do Deck correspondente
  front: string; // Termo/Pergunta em inglês
  back: string; // Tradução/Resposta
  context: string; // Exemplo em contexto
  explanation?: string; // Dica ou explicação gramatical do card
  audio?: Blob; // Áudio de pronúncia opcional
  // SRS (Spaced Repetition System) Fields
  interval: number; // Intervalo atual em dias (0 = novo/não estudado)
  ease: number; // Fator de facilidade (Ease Factor, padrão = 2.5)
  repetitions: number; // Contagem de repetições acertadas consecutivas
  lapses: number; // Contagem de falhas (Erros)
  dueDate: string; // Data da próxima revisão no formato "YYYY-MM-DD"

  // FSRS (Free Spaced Repetition Scheduler) Fields
  difficulty?: number; // D (dificuldade) no FSRS, de 1 a 10
  stability?: number;  // S (estabilidade) no FSRS, em dias
  lastReview?: number; // timestamp MS da última revisão realizada
  
  // Organização e Categorização
  tags?: string[]; // Etiquetas/Tags do cartão
  suspended?: boolean; // Status de suspensão do cartão
  
  // Controle de passos de aprendizado (Anki)
  learningStep?: number; // Índice do passo de aprendizado atual (0-indexed)
  lapseInterval?: number; // Intervalo de lapso pré-calculado

  noteId?: string; // ID da Nota de origem
  clozeIndex?: number; // Índice c1, c2, etc (se Cloze)
  cardType?: 'forward' | 'reversed' | 'listening'; // Identificador de direção
  cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

  createdAt: number;
  updatedAt: number;
}

export interface Revision {
  id: string;
  cardId: string;
  timestamp: number; // quando a revisão ocorreu
  rating: number; // Nota dada pelo usuário (1 = Errei, 2 = Difícil, 3 = Fácil)
  ease: number; // Fator de facilidade do cartão após essa revisão
  interval: number; // Novo intervalo do cartão após essa revisão
  wasNew?: boolean; // Se o cartão era novo antes desta revisão
  duration?: number; // tempo gasto em segundos para responder
}

export interface Streak {
  currentStreak: number;
  lastStudyDate: string; // "YYYY-MM-DD"
  history: string[]; // lista de datas estudadas ["2026-05-23", "2026-05-24"]
}

export interface DeckPreset {
  id: string; // UUID
  name: string; // Nome da configuração
  
  // Limites Diários
  newCardsPerDay: number;
  maxReviewsPerDay: number;
  newCardsIgnoreReviewLimit: boolean;
  limitsStartFromParent: boolean;

  // Novos Cartões
  learningSteps: string; // ex: "1m 10m"
  graduatingInterval: number;
  easyInterval: number;
  insertionOrder: 'sequential' | 'random';

  // Falhas
  relearningSteps: string; // ex: "10m"
  minimumInterval: number;
  leechThreshold: number;
  leechAction: 'tag' | 'suspend';

  // Ordem de Exibição
  newCardGrouping: 'deck' | 'deckThenRandom' | 'ascending' | 'descending' | 'randomNote' | 'randomCard';
  newCardSorting: 'template' | 'gather' | 'templateThenRandom' | 'randomNoteThenTemplate' | 'random';
  newVsReviewOrder: 'mix' | 'newFirst' | 'reviewFirst';
  interdayLearningVsReviewOrder: 'mix' | 'learningFirst' | 'reviewFirst';
  reviewSorting: 'dateThenRandom' | 'dateThenDeck' | 'deckThenDate' | 'intervalsAscending' | 'intervalsDescending' | 'easeAscending' | 'easeDescending' | 'retrievabilityAscending' | 'retrievabilityDescending' | 'random' | 'oldest' | 'newest';

  // Ocultar
  buryNewSiblings: boolean;
  buryReviewSiblings: boolean;
  buryLearningSiblings: boolean;

  // Áudio
  disableAutoplay: boolean;
  skipQuestionOnReplay: boolean;

  // Cronômetro
  maxAnswerSeconds: number;
  showTimer: boolean;
  stopTimerOnAnswer: boolean;

  // Avanço Automático
  autoShowAnswerSeconds: number; // 0 = desabilitado
  autoShowQuestionSeconds: number; // 0 = desabilitado
  waitForAudio: boolean;
  questionAction: 'showAnswer' | 'bury';
  answerAction: 'again' | 'hard' | 'good' | 'easy' | 'bury' | 'skip';

  // Dias de Descanso
  daysOffMultiplier: number[]; // 7 multiplicadores (seg a dom) entre 0.0 e 1.0

  // FSRS
  fsrsEnabled: boolean;
  fsrsWeights?: number[]; // Pesos calibrados com o histórico do usuário (ausente = padrão)

  // Avançado
  maxInterval: number;
  startingEase: number;
  easyBonus: number;
  intervalModifier: number;
  hardInterval: number;
  lapseMultiplier: number;

  updatedAt?: number; // Ausente em presets antigos; usado para resolver conflitos na sincronização
}

/** Um texto/lição de leitura importado ou transcrição */
export interface TextResource {
  id: string;                   // UUID
  title: string;                // Título do texto
  description?: string;         // Descrição opcional do texto
  type: 'reading' | 'transcription'; // Tipo de recurso de texto
  showInReadings: boolean;      // Determina visibilidade na aba de Leitura
  fullTextOriginal: string;     // Texto completo no idioma original
  fullTextTranslated: string;   // Texto completo traduzido
  rawPdfText?: string;          // Texto bruto original do PDF (inclui notas, explicações e formatação original)
  pdfFile?: Blob;               // O arquivo PDF bruto salvo no IndexedDB
  lines: TextLine[];            // Frases separadas (array inline)
  lastLineIndex?: number;       // Última linha lida/ativa (para auto-bookmark)
  collectionId?: string;        // ID da coleção/pasta à qual o texto pertence
  cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'; // Nível CEFR associado ao texto
  category?: 'movie' | 'series' | 'music' | 'random';
  theme?: string;
  createdAt: number;            // timestamp MS
  updatedAt: number;            // timestamp MS
}

export type ReadingText = TextResource;

/** Coleção / Pasta de leituras agrupadas */
export interface ReadingCollection {
  id: string;                   // UUID
  title: string;                // Título da coleção (ex: Livro Jack Hannaford)
  description?: string;         // Descrição opcional
  createdAt: number;            // timestamp MS
  updatedAt: number;            // timestamp MS
}

/** Uma linha/frase individual dentro de um TextResource */
export interface TextLine {
  id?: string;                  // Opcional ID único para animações e chaves React
  original: string;             // Frase no idioma original
  translated: string;           // Tradução da frase
  highlights: string[];         // Palavras-chave para destacar (no texto original)
  mastered: boolean;            // Se o usuário marcou como dominada ✅
  startTime?: number;           // Tempo de início em segundos (opcional para áudio)
  endTime?: number;             // Tempo de término em segundos (opcional para áudio)
  context?: string;             // Explicação gramatical / contexto opcional
  words?: WordTiming[];         // Tempos por palavra para o destaque do karaokê
}

export type ReadingLine = TextLine;

/** Uma sessão de leitura de texto para telemetria e estatísticas */
export interface ReadingSession {
  id: string;                   // UUID
  readingId: string;            // ID do texto lido
  timestamp: number;            // Quando a sessão encerrou (timestamp MS)
  duration: number;             // Tempo lido em segundos
  wordsRead: number;            // Quantidade de palavras lidas
  sentencesMastered: number;     // Saldo de frases dominadas (+1 ou -1)
}

/** Um parceiro de conversação por voz */
export interface ChatPartner {
  id: string;
  name: string;
  role: string;
  description: string;
  systemPrompt: string;
  avatar: string;               // Emoji
  initialMessage: string;
  gender: 'male' | 'female';
}

/** Uma mensagem individual do chat de conversação */
export interface ChatMessage {
  id: string;
  partnerId: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: number;
  grammarCorrection?: string | null;
}

/** Uma playlist ou álbum de áudio completo */
export interface Playlist {
  id: string; // UUID
  name: string; // Nome do álbum/playlist
  description?: string; // Descrição opcional
  coverImage?: Blob; // Imagem de capa do álbum (Blob)
  createdAt: number;
  updatedAt: number;
}

/**
 * Tempo de uma palavra individual dentro de uma linha.
 *
 * Sem isso o karaokê precisa estimar quando cada palavra acende dividindo a duração da
 * linha proporcionalmente à contagem de caracteres — o que assume ritmo uniforme e erra
 * bastante em canto (notas longas, melismas, pausas).
 */
export interface WordTiming {
  text: string;
  startTime: number;
  endTime: number;
}

/** Uma faixa de áudio completa enviada pelo usuário para um álbum */
export interface TranscriptionLine {
  id: string;
  text: string;
  translation?: string; // Tradução opcional da frase/letra
  startTime: number;    // Tempo de início em segundos (ex: 12.5)
  endTime?: number;     // Tempo de término em segundos (opcional)
  difficulty?: 'none' | 'easy' | 'hard'; // Nível de dificuldade para foco visual
  words?: WordTiming[]; // Tempos por palavra, quando o motor de transcrição os fornece
}

export interface AiTranscriptionProgress {
  lastProcessedChunkIndex: number;
  splitPoints: number[];
  lines: TranscriptionLine[];
}

export type TrackMediaField = 'audioFile' | 'instrumentalFile' | 'vocalFile';

/** Descreve um arquivo de áudio sem carregar seu conteúdo. */
export interface MediaInfo {
  size: number;
  type: string;
}

/** Registro de exclusão, para que a sincronização não ressuscite o item. */
/** Importação de texto em andamento. Fica só neste aparelho. */
export interface ReadingImportJob {
  id: string;
  textId: string;
  textTitle: string;
  mode: 'gemini' | 'mymemory';
  chunks: string[][];                // Frases de cada bloco a processar
  nextChunk: number;                 // Próximo bloco; os anteriores já estão no texto
  addedLines: number;
  translations?: [string, string][]; // Traduções que já vieram no texto bilíngue
  contexts?: [string, string][];     // Explicações que acompanhavam cada frase no texto
  error?: string;                    // Motivo da última pausa
  createdAt: number;
}

export interface Deletion {
  key: string; // `${table}:${id}`
  deletedAt: number;
  revivedAt?: number; // Quando o item foi restaurado de um backup: anula exclusões anteriores
}

export interface AudioTrack {
  id: string; // UUID
  playlistId: string; // ID da playlist correspondente
  title: string; // Título da faixa/aula
  description?: string; // Descrição opcional (ex: Aula 1, Podcast, etc.)
  audioFile: Blob; // Arquivo de áudio (MP3/WAV/etc.)
  instrumentalFile?: Blob; // Arquivo de áudio sem a voz do cantor (gerado por IA)
  vocalFile?: Blob; // Vocal isolado (gerado por IA), usado para transcrever com mais precisão
  repeatTimes?: number; // Quantidade de repetições: 0 = infinito, 1 = 1x (padrão), 2+ = N vezes
  transcriptionLines?: TranscriptionLine[]; // Legado: Linhas sincronizadas de texto/transcrição
  textId?: string; // ID do recurso de texto correspondente na tabela 'texts'
  aiTranscriptionProgress?: AiTranscriptionProgress; // Progresso da transcrição por IA
  pendingMedia?: Partial<Record<TrackMediaField, MediaInfo>>; // Áudios que ainda faltam baixar da nuvem
  createdAt: number;
  updatedAt: number;
}

export interface CefrExam {
  id: string;
  level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  title: string;
  description: string;
  questions: {
    id: string;
    section: 'reading' | 'listening';
    audioText?: string; // Para leitura via TTS na seção de listening
    questionText: string;
    options: string[]; // Múltipla escolha
    correctAnswer: string;
    sourceTerm?: string; // Termo de vocabulário de origem (questões geradas): liga o erro ao card a revisar
  }[];
  writingPrompt: {
    topic: string;
    instructions: string;
    minWords: number;
    maxWords: number;
  };
}

export interface CefrExamAttempt {
  id: string;
  examId: string;
  level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  timestamp: number;
  readingScore: number; // Porcentagem
  listeningScore: number; // Porcentagem
  writingScore: number; // Porcentagem de 0 a 100 avaliada por IA
  overallScore: number; // Ponderado
  passed: boolean;
  aiFeedback?: string; // Retorno do Gemini sobre a redação
}

export interface MiningItem {
  id: string; // UUID
  originalText?: string;
  translation?: string;
  explanation?: string;
  imageUrl?: string; // Base64 jpeg (compressed)
  voiceUrl?: string; // Base64 audio/ogg
  source: 'photo' | 'voice' | 'text';
  status: 'pending' | 'approved' | 'ignored';
  category?: 'movie' | 'series' | 'random';
  theme?: string;
  /** De onde a frase saiu. Com ele, a frase vai sozinha para a Leitura e para o baralho do desafio. */
  media?: MediaRef;
  scene?: SceneRef;
  createdAt: number;
  updatedAt: number;
}

export interface MinedSentence {
  id: string; // UUID
  originalText?: string;
  translation?: string;
  category?: 'movie' | 'series' | 'random';
  theme?: string;
  source: 'photo' | 'voice' | 'text';
  timestamp: number; // Date.now() when exported
  /** Quando a frase foi guardada. É este dia que conta na meta, e não o da saída da fila. */
  capturedAt?: number;
  media?: MediaRef;
  scene?: SceneRef;
  /** Texto da Leitura que recebeu a frase. */
  textId?: string;
  /** O usuário apagou a frase do texto; ela não deve voltar quando o texto for completado. */
  removedFromText?: boolean;
  updatedAt?: number;
}

/** Onde a frase foi dita, para poder abrir a cena de novo. */
/** Voz original de uma frase guardada. O id é o da frase. */
export interface SceneAudio {
  id: string;
  audio: Blob;
}

export interface SceneRef {
  url: string;
  positionMs: number;
}

/** Filme ou episódio. */
export interface MediaRef {
  title: string;
  kind: 'series' | 'movie';
  season?: number;
  episode?: number;
}

/** Metas diárias em vigor a partir de uma data. Editar acrescenta uma regra e preserva os dias já contados. */
export interface ChallengeRules {
  from: string; // YYYY-MM-DD
  /** Minutos assistidos para o dia valer. */
  minMinutes: number;
  /** Minutos que mantêm a sequência em um dia ruim; 0 desliga. */
  minimumDayMinutes: number;
  phrasesPerDay: number;
  /** Metas de outras funções do app. Nenhuma delas impede o dia de contar. */
  goals?: ChallengeGoal[];
}

/** Práticas anotadas em `practiceLogs`. Minutos para `playlist` e `reading`; nas outras, quantidade. */
export type PracticeKind =
  | 'playlist' | 'karaoke' | 'reading' | 'trail' | 'mastered' | 'shadowing' | 'pronunciation' | 'conversation'
  | 'spokenCards' | 'writing' | 'writtenCards';

/** `newCards` e `exams` saem das revisões e das tentativas de exame, que já ficam guardadas. */
export type GoalKind = PracticeKind | 'newCards' | 'exams';

export interface ChallengeGoal {
  kind: GoalKind;
  amount: number;
  /** A semana vai de domingo a sábado. */
  period: 'day' | 'week' | 'total';
}

/** Prática feita no app. Vários acontecimentos próximos somam em um registro. */
export interface PracticeLog {
  id: string;
  kind: PracticeKind;
  amount: number;
  timestamp: number;
  updatedAt: number;
}

export interface ChallengeAlerts {
  /** Avisa quando os cartões pendentes passam deste número; 0 desliga. */
  reviewsOver: number;
  /** Avisa quando dias, horas ou frases ficam abaixo do planejado. */
  pace: boolean;
  weekly: boolean;
}

/** Desafio com metas. O progresso nunca é guardado aqui: sai sempre dos registros. */
export interface Challenge {
  id: string;
  name: string;
  status: 'active' | 'completed' | 'ended';
  startDate: string; // YYYY-MM-DD
  /** Só conta o que aconteceu depois disto. Ao recomeçar do zero no meio do dia, é a hora do recomeço. */
  startAt: number;
  days: number;
  totalHours: number;
  /** 0 = sem meta de frases. */
  totalPhrases: number;
  rules: ChallengeRules[];
  /** Dias da semana planejados (0 = domingo). Fora deles nada é cobrado, mas o que for feito conta. */
  weekdays: number[];
  /** Exige dias seguidos: falhar um dia zera a contagem de dias. */
  consecutive: boolean;
  trackReviews: boolean;
  /** Baralho que recebe todas as frases. */
  deckId?: string;
  /** O que já tinha sido feito antes de criar o desafio no app. */
  initial?: { days: number; hours: number; phrases: number };
  pauses: { from: number; to?: number }[];
  /** Ausente nos desafios criados antes dos avisos: valem os padrões. */
  alerts?: ChallengeAlerts;
  /** Recompensas em 25%, 50%, 75% e 100% dos dias. Ausente = sem marcos. */
  milestones?: string[];
  endedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** Tempo assistindo a um filme ou série. */
export interface WatchSession extends MediaRef {
  id: string;
  place: 'tv' | 'computer' | 'phone';
  source: 'timer' | 'manual' | 'extension';
  /** Períodos em que o vídeo tocou. Ausente no registro manual. */
  segments?: { start: number; end: number }[];
  /** Só no registro manual: dia e duração informados. */
  date?: string;
  minutes?: number;
  createdAt: number;
  updatedAt: number;
}

/** Dia em que as revisões pendentes foram zeradas. Não dá para descobrir isso depois. */
export interface ReviewDay {
  id: string; // YYYY-MM-DD
  timestamp: number;
}

/** Abas principais do aplicativo. */
export type AppTab =
  | 'today' | 'dashboard' | 'stats' | 'cards' | 'profile' | 'settings' | 'history' | 'reading' | 'guide'
  | 'conversation' | 'playlist' | 'cefr' | 'exams' | 'karaoke' | 'library' | 'mining' | 'goals';
