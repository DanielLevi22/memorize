import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, ArrowLeft, Languages, Music, Settings2, Save } from 'lucide-react';
import { db } from '../db/db';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Playlist, AudioTrack, TranscriptionLine, TextLine, TextResource, WordTiming } from '../types';
import { Card as ShadcnCard } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';
import { diffWords, type DiffWord } from '../utils/srs';
import { ShadowingDialog } from '../components/ShadowingDialog';
import { playSegment } from '../utils/shadowing';
import { findMissedWords, pronunciationSimilarity } from '../utils/phoneticScoring';
import { logPractice } from '../utils/practiceLog';
import { markSpeakingPractice } from '../utils/todayPlan';
import { computeWordHighlights } from '../utils/karaokeHighlight';
import { separateVocalsCloud } from '../utils/vocalSeparationCloud';
import { decodeAudioFile, adjustTimestampsSafeguard, bufferToMono16kWav, resampleToMono16k } from '../utils/audioChunker';
import { translateWithMyMemory } from '../utils/readingProcessor';
import { useAI } from '../services/ai/AIContext';
import { searchLyrics, parseLrcToLines, parsePlainLyricsToLines, formatLrc, type LyricsSearchResult } from '../utils/lyricsProvider';
import { cleanString } from '../utils/textClean';
import {
  normalizeWhisperModel, requestGeminiTranscription,
  requestOpenaiWhisperTranscription, requestGroqWhisperTranscription, requestAiTranslationOnly,
  alignAndCorrectLines, requestAiOriginalAlignmentAndTranslation, type TranscriptionControl
} from '../utils/transcription';
import { LYRICS_SOURCE_TABS, type LyricsSourceTab, type FeedbackBalloon } from '../components/karaoke/types';
import { AudioTranscriptionSource } from '../components/karaoke/AudioTranscriptionSource';
import { DeleteLyricsDialog } from '../components/karaoke/DeleteLyricsDialog';
import { KaraokeDashboard } from '../components/karaoke/KaraokeDashboard';
import { KaraokePlayerBar } from '../components/karaoke/KaraokePlayerBar';
import { LyricsAdjustPanel } from '../components/karaoke/LyricsAdjustPanel';
import { LyricsAdjustmentDialog } from '../components/karaoke/LyricsAdjustmentDialog';
import { LyricsSearchDialog } from '../components/karaoke/LyricsSearchDialog';
import { LyricsSyncPanel } from '../components/karaoke/LyricsSyncPanel';
import { ManualLyricsSource } from '../components/karaoke/ManualLyricsSource';
import { PlaybackOptions } from '../components/karaoke/PlaybackOptions';
import { PracticeModeBar } from '../components/karaoke/PracticeModeBar';
import { PronunciationPanel } from '../components/karaoke/PronunciationPanel';
import { ExportToReadingModal } from '../components/ExportToReadingModal';
import { appendLines, resolveCollection, translateInBackground, type ReadingDestination } from '../utils/readingExport';
import { RestartSyncDialog } from '../components/karaoke/RestartSyncDialog';
import { ReadingLyrics } from '../components/karaoke/ReadingLyrics';
import type { LyricsViewMode } from '../components/karaoke/types';
import { StudioActions } from '../components/karaoke/StudioActions';
import { StudioTabs } from '../components/karaoke/StudioTabs';
import { SyncInstructionsDialog } from '../components/karaoke/SyncInstructionsDialog';
import { TranscriptionProgressDialog } from '../components/karaoke/TranscriptionProgressDialog';
import { VinylPanel } from '../components/karaoke/VinylPanel';

interface KaraokePageProps {
  initialTrackId: string | null;
  onClearTrack: () => void;
  setActiveTab: (tab: 'dashboard' | 'stats' | 'cards' | 'profile' | 'settings' | 'history' | 'reading' | 'guide' | 'conversation' | 'playlist' | 'cefr' | 'exams' | 'karaoke' | 'library') => void;
  isFullscreenMode?: boolean;
  setIsFullscreenMode?: (fs: boolean) => void;
}

export const KaraokePage: React.FC<KaraokePageProps> = ({ 
  initialTrackId, 
  onClearTrack, 
  setActiveTab,
  isFullscreenMode = false,
  setIsFullscreenMode = () => {}
}) => {
  const { aiService, aiProvider, setAiProvider, geminiModel } = useAI();

  // DB States
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistCoverUrls, setPlaylistCoverUrls] = useState<Record<string, string>>({});
  // Espelho em ref: o cleanup do effect de montagem captura o valor do primeiro render
  // (sempre {}) e por isso nunca revogava as objectURLs das capas.
  const playlistCoverUrlsRef = useRef<Record<string, string>>({});
  const [allTracks, setAllTracks] = useState<AudioTrack[]>([]);

  // Selection state
  const [activeTrack, setActiveTrack] = useState<AudioTrack | null>(null);

  // Load active text resource reactively
  const activeReadingText = useLiveQuery(async () => {
    if (!activeTrack?.textId) return null;
    return await db.texts.get(activeTrack.textId);
  }, [activeTrack?.textId]);

  // Letra a exportar para a Leitura; o modal fica aberto enquanto houver uma
  const [linesToExport, setLinesToExport] = useState<TextLine[] | null>(null);

  // Player States
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [playCount, setPlayCount] = useState(1);
  const [isLooping, setIsLooping] = useState(false);

  // Transcription States
  const [showTranslation, setShowTranslation] = useState(true);
  const [isLoopingLine, setIsLoopingLine] = useState(false);
  const [isDictationMode, setIsDictationMode] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState(-1);
  const [isShadowingOpen, setIsShadowingOpen] = useState(false);
  const [transcriptionViewMode, setTranscriptionViewMode] = useState<LyricsViewMode>('normal');

  // Lyrics editor states
  const [isEditingLyrics, setIsEditingLyrics] = useState(false);
  const [transcriptionTab, setTranscriptionTab] = useState<'view' | 'sync' | 'adjust'>('view');
  const [isSyncInstructionsOpen, setIsSyncInstructionsOpen] = useState(false);
  const [transcriptionText, setTranscriptionText] = useState('');
  const [tempLines, setTempLines] = useState<TranscriptionLine[]>([]);
  const [syncingLineIdx, setSyncingLineIdx] = useState(0);
  const [isTranscribingAi, setIsTranscribingAi] = useState(false);
  const [transcribingProgress, setTranscribingProgress] = useState('');
  // Espelho em ref: os loops de retry precisam do texto atual, e o valor capturado no
  // closure de `fetchWithRetry` ficaria congelado no render em que a requisição começou.
  const transcribingProgressRef = useRef('');
  useEffect(() => {
    transcribingProgressRef.current = transcribingProgress;
  }, [transcribingProgress]);
  const [transcribingPercent, setTranscribingPercent] = useState(0);
  const isTranscribeCancelledRef = useRef(false);
  const whisperWorkerRef = useRef<Worker | null>(null);
  const [isConfirmRestartModalOpen, setIsConfirmRestartModalOpen] = useState(false);
  const [transcriptionProvider, setTranscriptionProvider] = useState<'gemini' | 'openai' | 'groq' | 'local'>(() => {
    return (localStorage.getItem('memorize_transcription_provider') as any) || 'local';
  });

  const [localModelSize, setLocalModelSize] = useState<string>(() => {
    // Migra automaticamente quem já tinha um modelo sem cross-attentions salvo
    return normalizeWhisperModel(localStorage.getItem('memorize_local_whisper_model_size') || '');
  });

  useEffect(() => {
    localStorage.setItem('memorize_transcription_provider', transcriptionProvider);
  }, [transcriptionProvider]);

  useEffect(() => {
    localStorage.setItem('memorize_local_whisper_model_size', localModelSize);
  }, [localModelSize]);

  // Idioma do áudio a transcrever. Inglês por padrão: o auto-detect do Whisper troca de
  // idioma no meio da música e produz linhas em idiomas diferentes na mesma faixa.
  const [audioLanguage, setAudioLanguage] = useState<string>(() => {
    return localStorage.getItem('memorize_transcription_audio_language') || 'en';
  });

  useEffect(() => {
    localStorage.setItem('memorize_transcription_audio_language', audioLanguage);
  }, [audioLanguage]);

  // Isolar o vocal antes de transcrever. Desligado por padrão: depende de fila pública
  // gratuita e acrescenta alguns minutos. Uma vez gerado, o stem fica salvo na faixa.
  const [useVocalStemForAsr, setUseVocalStemForAsr] = useState<boolean>(() => {
    return localStorage.getItem('memorize_transcription_use_vocal_stem') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('memorize_transcription_use_vocal_stem', String(useVocalStemForAsr));
  }, [useVocalStemForAsr]);

  // Aba ativa entre as formas de obter a letra
  const [lyricsSourceTab, setLyricsSourceTab] = useState<LyricsSourceTab>('buscar');

  // Busca de letra sincronizada (LRCLIB)
  const [isLyricsSearchOpen, setIsLyricsSearchOpen] = useState(false);
  const [lyricsQuery, setLyricsQuery] = useState('');
  const [lyricsResults, setLyricsResults] = useState<LyricsSearchResult[]>([]);
  const [isSearchingLyrics, setIsSearchingLyrics] = useState(false);
  const [lyricsSearchError, setLyricsSearchError] = useState('');
  const [hasSearchedLyrics, setHasSearchedLyrics] = useState(false);

  // Alignment & Custom Translation Modal States
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [transcribedLinesTemp, setTranscribedLinesTemp] = useState<TranscriptionLine[]>([]);
  const [pastedOriginalLyrics, setPastedOriginalLyrics] = useState('');

  // Speech Recognition States
  const [isListeningSpeech, setIsListeningSpeech] = useState(false);
  const [speechTranscript, setSpeechTranscript] = useState('');
  const [speechSimilarity, setSpeechSimilarity] = useState<number | null>(null);
  const [speechWordDiffs, setSpeechWordDiffs] = useState<DiffWord[]>([]);
  // Notas definitivas por linha (somente resultados finais do reconhecedor) — alimentam a média
  const [lineScores, setLineScores] = useState<Record<number, number>>({});
  const lineScoresRef = useRef<Record<number, number>>({});
  // Palavras erradas na melhor tentativa de cada linha, para virarem cards
  const [missedWordsByLine, setMissedWordsByLine] = useState<Record<number, { words: string[]; context: string }>>({});
  // Melhor nota observada em resultados interinos — usada apenas como fallback do balão,
  // nunca na média, porque um trecho parcial pode casar por acaso e inflar a pontuação.
  const provisionalScoresRef = useRef<Record<number, number>>({});
  useEffect(() => {
    lineScoresRef.current = lineScores;
  }, [lineScores]);

  // Audio Context and Visualizer Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);

  // Web Audio reduction node refs
  const vocalReductionSplitterRef = useRef<ChannelSplitterNode | null>(null);
  const vocalReductionInverterRef = useRef<GainNode | null>(null);
  const vocalReductionSumRef = useRef<GainNode | null>(null);
  const [isVocalReductionActive, setIsVocalReductionActive] = useState(false);

  // Um elemento <audio> só aceita UMA MediaElementAudioSourceNode durante toda a sua vida.
  // Guardamos a source criada e o elemento correspondente para reconstruir apenas o grafo.
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const mediaSourceElementRef = useRef<HTMLAudioElement | null>(null);

  // AI Separation states
  const [isIaInstrumentalActive, setIsIaInstrumentalActive] = useState(false);
  const [isProcessingCloudSeparation, setIsProcessingCloudSeparation] = useState(false);
  const [cloudSeparationProgress, setCloudSeparationProgress] = useState(0);
  const [cloudSeparationMessage, setCloudSeparationMessage] = useState('');

  // Speech API refs
  const recognitionRef = useRef<any>(null);
  const shouldReconnectSpeechRef = useRef(false);
  const activeLineIdxRef = useRef(-1);
  const activeLinesRef = useRef<TranscriptionLine[]>([]);
  const isLoopingRef = useRef(false);
  const lastPausedLineIdxRef = useRef<number>(-1);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Mic visualizer refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioContextRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micAnimationRef = useRef<number | null>(null);
  const micCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const triggeredBalloonsRef = useRef<Set<number>>(new Set());
  const prevActiveLineIdxRef = useRef<number>(-1);

  // Feedback balloons state
  const [feedbackBalloons, setFeedbackBalloons] = useState<FeedbackBalloon[]>([]);

  // Progressive count animation for pronunciation score similarity
  const [displayedSimilarity, setDisplayedSimilarity] = useState<number | null>(null);

  useEffect(() => {
    if (speechSimilarity === null) {
      setDisplayedSimilarity(null);
      return;
    }

    let start = 0;
    const end = speechSimilarity;
    if (start === end) {
      setDisplayedSimilarity(end);
      return;
    }

    const duration = 650; // ms duration
    const stepTime = Math.max(Math.floor(duration / Math.max(end, 1)), 15);
    const increment = Math.ceil(end / (duration / stepTime));

    const timer = setInterval(() => {
      start += increment;
      if (start >= end) {
        setDisplayedSimilarity(end);
        clearInterval(timer);
      } else {
        setDisplayedSimilarity(start);
      }
    }, stepTime);

    return () => clearInterval(timer);
  }, [speechSimilarity]);

  const [activeAudioUrl, setActiveAudioUrl] = useState<string>('');

  useEffect(() => {
    isLoopingRef.current = isLooping;
  }, [isLooping]);

  useEffect(() => {
    activeLineIdxRef.current = activeLineIdx;
  }, [activeLineIdx]);

  /**
   * Zera a sessão de pontuação (notas, balões já disparados e linha anterior).
   *
   * Precisa rodar tanto na troca de faixa quanto quando a MESMA faixa recomeça (loop ou
   * `repeatTimes`): sem isso a segunda passada não dispara balão nenhum, porque todos os
   * índices já constam em `triggeredBalloonsRef`, e a média continua presa à primeira tentativa.
   */
  const resetPronunciationSession = () => {
    setMissedWordsByLine({});
    triggeredBalloonsRef.current = new Set();
    provisionalScoresRef.current = {};
    prevActiveLineIdxRef.current = -1;
    setLineScores({});
  };

  // Clear scoring session when song changes
  useEffect(() => {
    resetPronunciationSession();
  }, [activeTrack?.id]);

  // Trigger feedback balloons on line transition using highest score reached
  useEffect(() => {
    const prevIdx = prevActiveLineIdxRef.current;
    if (prevIdx >= 0 && prevIdx !== activeLineIdx) {
      // Usa a nota final da linha; se o navegador não fechou nenhuma frase durante ela,
      // cai para a melhor nota provisória observada para não engolir o feedback.
      const score = lineScores[prevIdx] ?? provisionalScoresRef.current[prevIdx];
      if (score !== undefined && !triggeredBalloonsRef.current.has(prevIdx)) {
        triggeredBalloonsRef.current.add(prevIdx);
        triggerFeedbackBalloon(score);
      }
    }
    prevActiveLineIdxRef.current = activeLineIdx;
  }, [activeLineIdx, lineScores]);

  // Auto-start speech recognition when entering pronunciation challenge or changing tracks
  useEffect(() => {
    if (transcriptionViewMode === 'pronunciation') {
      const timer = setTimeout(() => {
        if (!isListeningSpeech) {
          startSpeechRecognition();
        }
      }, 300);
      return () => clearTimeout(timer);
    } else {
      if (isListeningSpeech) {
        stopSpeechRecognition();
      }
    }
  }, [transcriptionViewMode, activeTrack?.id]);

  // Memoized lines matching the TranscriptionLine structure, backed by either activeReadingText or activeTrack.transcriptionLines
  const displayedLines = React.useMemo(() => {
    if (activeReadingText?.lines) {
      return activeReadingText.lines.map((l: any) => ({
        id: l.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15)),
        text: l.original,
        translation: l.translated || '',
        startTime: l.startTime ?? 0,
        endTime: l.endTime,
        difficulty: l.difficulty || 'none',
        words: l.words
      }));
    }
    return activeTrack?.transcriptionLines || [];
  }, [activeReadingText, activeTrack]);

  useEffect(() => {
    activeLinesRef.current = displayedLines;
  }, [displayedLines]);

  /**
   * Há alguma letra associada à faixa — salva no banco, herdada do formato legado ou
   * ainda apenas no editor. Governa a exibição dos controles de exclusão.
   */
  const hasAnyTranscription = React.useMemo(() => {
    return !!activeTrack?.textId
      || displayedLines.length > 0
      || tempLines.length > 0
      || transcriptionText.trim().length > 0;
  }, [activeTrack?.textId, displayedLines, tempLines, transcriptionText]);

  // Load playlists and all tracks on mount
  useEffect(() => {
    const initPage = async () => {
      try {
        const pls = await db.playlists.orderBy('createdAt').toArray();
        setPlaylists(pls);
        
        const urls: Record<string, string> = {};
        pls.forEach(pl => {
          if (pl.coverImage) {
            urls[pl.id] = URL.createObjectURL(pl.coverImage);
          }
        });
        playlistCoverUrlsRef.current = urls;
        setPlaylistCoverUrls(urls);

        const tracks = await db.audioTracks.toArray();
        setAllTracks(tracks.sort((a, b) => b.createdAt - a.createdAt));

        // If an initialTrackId was passed from another page, auto-play it
        if (initialTrackId) {
          const track = tracks.find(t => t.id === initialTrackId);
          if (track) {
            handlePlayTrack(track);
          }
        }
      } catch (err) {
        console.error(err);
        toast.error('Erro ao inicializar o Estúdio de Karaokê.');
      }
    };
    initPage();

    return () => {
      cleanupAudio();
      Object.values(playlistCoverUrlsRef.current).forEach(url => URL.revokeObjectURL(url));
      playlistCoverUrlsRef.current = {};
    };
  }, [initialTrackId]);

  // Automatically switch toggle states when track changes
  useEffect(() => {
    if (activeTrack) {
      setIsIaInstrumentalActive(!!activeTrack.instrumentalFile);
    } else {
      setIsIaInstrumentalActive(false);
    }
  }, [activeTrack]);

  // Find active line index based on progress
  useEffect(() => {
    if (activeTrack && displayedLines && displayedLines.length > 0) {
      const lines = displayedLines;
      let activeIdx = -1;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].startTime <= progress) {
          activeIdx = i;
        } else {
          break;
        }
      }
      setActiveLineIdx(activeIdx);
    } else {
      setActiveLineIdx(-1);
    }
  }, [progress, activeTrack, displayedLines]);

  // Auto-scroll active line in view
  useEffect(() => {
    if (activeLineRef.current && scrollContainerRef.current) {
      const container = scrollContainerRef.current;
      const element = activeLineRef.current;
      const elementTop = element.offsetTop;
      const elementHeight = element.offsetHeight;
      const containerHeight = container.clientHeight;
      const targetScrollTop = elementTop - (containerHeight / 2) + (elementHeight / 2);
      
      container.scrollTo({
        top: targetScrollTop,
        behavior: 'smooth'
      });
    }
  }, [activeLineIdx, transcriptionViewMode]);

  // Reset speech states when active line changes
  useEffect(() => {
    setSpeechTranscript('');
    setSpeechSimilarity(null);
    setSpeechWordDiffs([]);
  }, [activeLineIdx]);

  // Whenever tempLines changes, keep transcriptionText updated
  useEffect(() => {
    if (tempLines.length > 0) {
      const text = tempLines.map(l => l.text).join('\n');
      setTranscriptionText(text);
    }
  }, [tempLines]);

  const handleLoadTextToTempLines = (): TranscriptionLine[] => {
    // Normaliza quebras de linha para evitar problemas no Windows (\r\n vs \n)
    const normalizedText = transcriptionText.replace(/\r\n/g, '\n');
    const rawLines = normalizedText.split('\n').map(l => l.trim()).filter(Boolean);
    
    const currentText = tempLines.map(l => l.text.trim()).join('\n');
    const newText = rawLines.join('\n');
    
    if (currentText !== newText || tempLines.length === 0) {
      let updated: TranscriptionLine[] = [];
      if (tempLines.length === 0) {
        updated = rawLines.map(text => ({
          id: crypto.randomUUID(),
          text,
          startTime: 0,
          endTime: undefined
        }));
      } else {
        // Se já temos linhas na memória, atualizamos os textos preservando ao máximo os tempos.
        if (rawLines.length === tempLines.length) {
          // Caso comum: edição simples de digitação ou correção ortográfica, mantendo a estrutura de frases.
          updated = tempLines.map((line, idx) => ({
            ...line,
            text: rawLines[idx],
            // Editar o texto invalida os tempos por palavra medidos no áudio
            words: line.text.trim() === rawLines[idx] ? line.words : undefined
          }));
        } else {
          // Caso estrutural: frases foram adicionadas ou removidas.
          updated = rawLines.map((text, idx) => {
            // Tenta encontrar uma linha existente com o exato mesmo texto
            const exactMatch = tempLines.find(l => l.text.trim() === text);
            if (exactMatch) {
              return {
                id: exactMatch.id,
                text,
                startTime: exactMatch.startTime,
                endTime: exactMatch.endTime,
                translation: exactMatch.translation
              };
            }
            
            // Caso contrário, herda os tempos do índice correspondente na lista anterior como fallback
            const fallback = tempLines[idx];
            return {
              id: fallback ? fallback.id : crypto.randomUUID(),
              text,
              startTime: fallback ? fallback.startTime : (idx > 0 && tempLines[idx - 1] ? tempLines[idx - 1].startTime + 2.0 : 0),
              endTime: fallback ? fallback.endTime : undefined,
              translation: fallback ? fallback.translation : undefined
            };
          });
        }
      }
      setTempLines(updated);
      return updated;
    }
    return tempLines;
  };

  const adjustLineTime = (idx: number, delta: number) => {
    setTempLines(prev => prev.map((line, i) => {
      if (i === idx) {
        const newTime = Math.max(0, parseFloat((line.startTime + delta).toFixed(2)));
        return { ...line, startTime: newTime };
      }
      return line;
    }));
  };

  const updateLineText = (idx: number, text: string) => {
    setTempLines(prev => prev.map((line, i) => {
      if (i === idx) return { ...line, text };
      return line;
    }));
  };

  const updateLineTranslation = (idx: number, translation: string) => {
    setTempLines(prev => prev.map((line, i) => {
      if (i === idx) return { ...line, translation };
      return line;
    }));
  };

  const updateLineStartTimeDirectly = (idx: number, val: string) => {
    const num = parseFloat(val);
    if (!isNaN(num)) {
      setTempLines(prev => prev.map((line, i) => {
        if (i === idx) return { ...line, startTime: Math.max(0, num) };
        return line;
      }));
    }
  };

  const deleteLine = (idx: number) => {
    setTempLines(prev => prev.filter((_, i) => i !== idx));
  };

  const insertLineAfter = (idx: number) => {
    setTempLines(prev => {
      const newLine: TranscriptionLine = {
        id: crypto.randomUUID(),
        text: '',
        startTime: prev[idx] ? parseFloat((prev[idx].startTime + 1.0).toFixed(2)) : 0,
        endTime: undefined
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, newLine);
      return copy;
    });
  };

  const insertLineAtStart = () => {
    setTempLines(prev => {
      const newLine: TranscriptionLine = {
        id: crypto.randomUUID(),
        text: '',
        startTime: 0,
        endTime: undefined
      };
      return [newLine, ...prev];
    });
  };

  const insertLineAtEnd = () => {
    setTempLines(prev => {
      const lastLine = prev[prev.length - 1];
      const newLine: TranscriptionLine = {
        id: crypto.randomUUID(),
        text: '',
        startTime: lastLine ? parseFloat((lastLine.startTime + 1.0).toFixed(2)) : 0,
        endTime: undefined
      };
      return [...prev, newLine];
    });
  };

  const handlePlayFromTime = (time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setProgress(time);
      if (!isPlaying) {
        audioRef.current.play().catch(e => console.warn(e));
        setIsPlaying(true);
      }
    }
  };

  // Loop active line logic if isLoopingLine is true
  useEffect(() => {
    if (isLoopingLine && activeLineIdx >= 0 && displayedLines.length > 0 && audioRef.current) {
      const lines = displayedLines;
      const currentLine = lines[activeLineIdx];
      const nextLine = lines[activeLineIdx + 1];
      const endOfLine = nextLine ? nextLine.startTime : duration;
      
      if (progress >= endOfLine) {
        audioRef.current.currentTime = currentLine.startTime;
        setProgress(currentLine.startTime);
        // Cada repetição da linha é uma nova tentativa: libera o balão de feedback de novo
        triggeredBalloonsRef.current.delete(activeLineIdx);
        delete provisionalScoresRef.current[activeLineIdx];
      }
    }
  }, [progress, isLoopingLine, activeLineIdx, displayedLines, duration]);

  // Dictation mode auto-pause logic
  useEffect(() => {
    if (isDictationMode && activeLineIdx >= 0 && displayedLines.length > 0 && audioRef.current && isPlaying) {
      const lines = displayedLines;
      const nextLine = lines[activeLineIdx + 1];
      const endOfLine = nextLine ? nextLine.startTime : duration;
      
      if (progress >= endOfLine && lastPausedLineIdxRef.current !== activeLineIdx) {
        audioRef.current.pause();
        setIsPlaying(false);
        lastPausedLineIdxRef.current = activeLineIdx;
      }
    }
  }, [progress, isDictationMode, activeLineIdx, displayedLines, duration, isPlaying]);

  useEffect(() => {
    lastPausedLineIdxRef.current = -1;
  }, [activeTrack]);

  // Start visualizer loop
  useEffect(() => {
    if (isPlaying && canvasRef.current && analyserRef.current) {
      startDrawing();
    } else {
      cleanupVisualizer();
    }
    return () => cleanupVisualizer();
  }, [isPlaying, canvasRef.current]);

  const cleanupVisualizer = () => {
    if (animationFrameIdRef.current) {
      cancelAnimationFrame(animationFrameIdRef.current);
      animationFrameIdRef.current = null;
    }
  };

  // Desconecta e descarta os nós da redução de voz (soma estéreo fora de fase)
  const disconnectVocalReductionNodes = () => {
    [vocalReductionSplitterRef, vocalReductionInverterRef, vocalReductionSumRef].forEach(ref => {
      try {
        ref.current?.disconnect();
      } catch (e) {
        // Nó já desconectado
      }
      ref.current = null;
    });
  };

  /**
   * (Re)monta o grafo de áudio: source -> analyser -> [redução de voz] -> destino.
   *
   * `vocalReductionEnabled` é recebido por parâmetro porque `toggleVocalReduction` precisa
   * aplicar o valor novo imediatamente — ler `isVocalReductionActive` aqui pegaria o estado
   * do render anterior e o toggle aplicaria sempre o valor defasado.
   */
  const setupVisualizer = (audioElement: HTMLAudioElement, vocalReductionEnabled = isVocalReductionActive) => {
    cleanupVisualizer();
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const audioContext = audioContextRef.current;

      if (!analyserRef.current) {
        analyserRef.current = audioContext.createAnalyser();
        analyserRef.current.fftSize = 128;
      }
      const analyser = analyserRef.current;

      // Só cria a source quando o elemento realmente mudou. Chamar createMediaElementSource
      // duas vezes no mesmo elemento lança InvalidStateError e deixava o grafo inconsistente.
      if (mediaSourceElementRef.current !== audioElement || !mediaSourceRef.current) {
        try {
          mediaSourceRef.current?.disconnect();
        } catch (e) {
          // Nó já desconectado
        }
        mediaSourceRef.current = audioContext.createMediaElementSource(audioElement);
        mediaSourceElementRef.current = audioElement;
      }
      const source = mediaSourceRef.current;

      // Reconstrói o grafo do zero para não acumular conexões duplicadas a cada toggle
      try {
        source.disconnect();
        analyser.disconnect();
      } catch (e) {
        // Nós já desconectados
      }
      disconnectVocalReductionNodes();

      source.connect(analyser);

      if (vocalReductionEnabled) {
        const splitter = audioContext.createChannelSplitter(2);
        const inverter = audioContext.createGain();
        inverter.gain.value = -1;
        const sumNode = audioContext.createGain();
        
        vocalReductionSplitterRef.current = splitter;
        vocalReductionInverterRef.current = inverter;
        vocalReductionSumRef.current = sumNode;
        
        analyser.connect(splitter);
        splitter.connect(sumNode, 0, 0);
        splitter.connect(inverter, 1, 0);
        inverter.connect(sumNode);
        sumNode.connect(audioContext.destination);
      } else {
        analyser.connect(audioContext.destination);
      }

      if (audioContext.state === 'suspended') {
        audioElement.addEventListener('play', () => {
          audioContext.resume();
        }, { once: true });
      }
    } catch (err) {
      console.warn("Visualizer setup failed:", err);
    }
  };

  const startDrawing = () => {
    if (!canvasRef.current || !analyserRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      if (!canvasRef.current || !analyserRef.current) return;
      animationFrameIdRef.current = requestAnimationFrame(draw);

      analyser.getByteFrequencyData(dataArray);

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const centerX = width / 2;
      const centerY = height / 2;
      const radius = 66;

      const numBars = 60;
      const barWidth = 2.5;

      for (let i = 0; i < numBars; i++) {
        const angle = (i / numBars) * Math.PI * 2;
        const dataIdx = Math.floor((i / numBars) * bufferLength * 0.7);
        const amplitude = dataArray[dataIdx] / 255;
        const barHeight = amplitude * 36;

        const x1 = centerX + Math.cos(angle) * radius;
        const y1 = centerY + Math.sin(angle) * radius;
        const x2 = centerX + Math.cos(angle) * (radius + barHeight);
        const y2 = centerY + Math.sin(angle) * (radius + barHeight);

        ctx.strokeStyle = `rgba(139, 92, 246, ${0.2 + amplitude * 0.8})`;
        ctx.lineWidth = barWidth;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    };
    draw();
  };

  // Toggle standard DSP vocal reduction (Stereo out-of-phase summing)
  const toggleVocalReduction = (active: boolean) => {
    setIsVocalReductionActive(active);
    if (!audioRef.current) return;
    // Passa `active` explicitamente: o estado só reflete o novo valor no próximo render
    setupVisualizer(audioRef.current, active);
  };

  /**
   * Instala os handlers de ciclo de vida do áudio (metadados, fim de faixa e polling de
   * progresso). Centralizado porque `handlePlayTrack` e `toggleIaInstrumental` montavam
   * blocos idênticos e divergiam com facilidade.
   */
  const attachPlaybackHandlers = (audio: HTMLAudioElement, track: AudioTrack) => {
    audio.onloadedmetadata = () => {
      setDuration(audio.duration);
    };

    audio.onended = () => {
      void logPractice('karaoke');
      // Recomeçar a faixa é uma nova tentativa de canto: notas e balões voltam do zero
      resetPronunciationSession();

      if (isLoopingRef.current) {
        audio.currentTime = 0;
        audio.play().catch(e => console.warn(e));
        return;
      }

      const trackRepeat = track.repeatTimes ?? 1;
      setPlayCount(prev => {
        const next = prev + 1;
        if (trackRepeat === 0 || next <= trackRepeat) {
          audio.currentTime = 0;
          audio.play().catch(e => console.warn(e));
          return next;
        } else {
          handleNextTrack();
          return 1;
        }
      });
    };

    if (progressIntervalRef.current) {
      window.clearInterval(progressIntervalRef.current);
    }
    progressIntervalRef.current = window.setInterval(() => {
      if (audioRef.current) {
        setProgress(audioRef.current.currentTime);
      }
    }, 100);
  };

  // Toggle AI separated voice
  const toggleIaInstrumental = (active: boolean) => {
    setIsIaInstrumentalActive(active);
    if (!activeTrack) return;
    
    const wasPlaying = isPlaying;
    const currentProgress = progress;

    cleanupAudio();

    try {
      const fileToPlay = activeTrack.instrumentalFile && active ? activeTrack.instrumentalFile : activeTrack.audioFile;
      const url = URL.createObjectURL(fileToPlay);
      setActiveAudioUrl(url);

      const audio = new Audio(url);
      audio.playbackRate = playbackSpeed;
      audioRef.current = audio;
      audio.currentTime = currentProgress;
      
      setupVisualizer(audio);

      if (wasPlaying) {
        setIsPlaying(true);
        audio.play().catch(e => console.warn(e));
      } else {
        setIsPlaying(false);
      }

      attachPlaybackHandlers(audio, activeTrack);
    } catch (e) {
      console.error(e);
      toast.error('Erro ao alternar canal de voz por IA.');
    }
  };

  // Cloud Separation triggers
  const handleStartCloudVocalSeparation = async () => {
    if (!activeTrack) return;
    try {
      setIsProcessingCloudSeparation(true);
      setCloudSeparationProgress(10);
      setCloudSeparationMessage('Conectando ao HuggingFace Gradio Space...');

      const result = await separateVocalsCloud(
        activeTrack.audioFile,
        (progress: number, msg: string) => {
          setCloudSeparationProgress(progress);
          setCloudSeparationMessage(msg);
        }
      );

      // Save to IndexedDB
      await db.audioTracks.update(activeTrack.id, {
        instrumentalFile: result.outputBlob,
        updatedAt: Date.now()
      });

      // Update local track state
      const updatedTrack = { ...activeTrack, instrumentalFile: result.outputBlob };
      setActiveTrack(updatedTrack);
      setAllTracks(prev => prev.map(t => t.id === activeTrack.id ? updatedTrack : t));

      toast.success('Separador Cloud: Instrumental WAV processado e salvo no banco com sucesso!');
      
      // Auto-toggle to AI separated track
      toggleIaInstrumental(true);
    } catch (err: any) {
      console.error("[CloudSeparation]", err);
      toast.error(err.message || 'Falha no processador cloud.');
    } finally {
      setIsProcessingCloudSeparation(false);
      setCloudSeparationProgress(0);
      setCloudSeparationMessage('');
    }
  };

  // Microphone Visualizer and Balloon Feedback Functions
  const cleanupMicVisualizer = () => {
    if (micAnimationRef.current) {
      cancelAnimationFrame(micAnimationRef.current);
      micAnimationRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (e) {
          console.error('Error stopping mic track:', e);
        }
      });
      micStreamRef.current = null;
    }
    if (micAudioContextRef.current) {
      try {
        if (micAudioContextRef.current.state !== 'closed') {
          micAudioContextRef.current.close();
        }
      } catch (e) {
        console.error('Error closing mic AudioContext:', e);
      }
      micAudioContextRef.current = null;
    }
    micAnalyserRef.current = null;
  };

  const drawMicWaveform = () => {
    if (!micCanvasRef.current || !micAnalyserRef.current) {
      micAnimationRef.current = requestAnimationFrame(drawMicWaveform);
      return;
    }

    const canvas = micCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      micAnimationRef.current = requestAnimationFrame(drawMicWaveform);
      return;
    }

    const analyser = micAnalyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteFrequencyData(dataArray);

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    }

    const width = rect.width;
    const height = rect.height;

    ctx.clearRect(0, 0, width, height);

    const barWidth = 4.5;
    const barGap = 3.5;
    const totalBarWidth = barWidth + barGap;
    const barCount = Math.floor(width / totalBarWidth);

    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, '#3b82f6');   // Blue
    gradient.addColorStop(0.4, '#6366f1'); // Indigo
    gradient.addColorStop(0.7, '#8b5cf6'); // Violet
    gradient.addColorStop(1, '#ec4899');   // Pink

    ctx.fillStyle = gradient;
    ctx.strokeStyle = gradient;
    ctx.lineWidth = barWidth;
    ctx.lineCap = 'round';

    ctx.shadowBlur = 4;
    ctx.shadowColor = 'rgba(99, 102, 241, 0.35)';

    const centerY = height / 2;
    const startX = (width - (barCount * totalBarWidth - barGap)) / 2;

    for (let i = 0; i < barCount; i++) {
      const dataIdx = Math.floor((i / barCount) * bufferLength * 0.55);
      const rawValue = dataArray[dataIdx] || 0;
      const percent = rawValue / 255;

      const edgeWindow = Math.sin((i / (barCount - 1)) * Math.PI);

      const minHeight = 4;
      const maxHeight = height * 0.85;
      const barHeight = minHeight + percent * maxHeight * edgeWindow;

      const x = startX + i * totalBarWidth + barWidth / 2;

      if (barHeight <= barWidth) {
        ctx.beginPath();
        ctx.arc(x, centerY, barWidth / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const topY = centerY - (barHeight - barWidth) / 2;
        const bottomY = centerY + (barHeight - barWidth) / 2;
        ctx.beginPath();
        ctx.moveTo(x, topY);
        ctx.lineTo(x, bottomY);
        ctx.stroke();
      }
    }

    ctx.shadowBlur = 0;

    micAnimationRef.current = requestAnimationFrame(drawMicWaveform);
  };

  const startMicVisualizer = async () => {
    cleanupMicVisualizer();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      micAudioContextRef.current = audioCtx;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      micAnalyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      drawMicWaveform();
    } catch (err) {
      console.error('Failed to start mic visualizer:', err);
    }
  };

  const triggerFeedbackBalloon = (score: number) => {
    let list: string[] = [];
    let color = '';

    if (score >= 90) {
      list = ['Excelente! 🌟', 'Perfeito! 🏆', 'Incrível! 🔥', 'Espetacular! ⚡'];
      color = 'from-emerald-500 to-teal-500 shadow-emerald-500/30';
    } else if (score >= 80) {
      list = ['Ótimo! ⭐', 'Arrasou! 🎉', 'Muito afinado! 🎵', 'Continue assim! 💪'];
      color = 'from-cyan-500 to-blue-500 shadow-cyan-500/30';
    } else if (score >= 65) {
      list = ['Muito bom! 👍', 'Mandou bem! 😎', 'No ritmo! 🥁', 'Continue assim! 💪'];
      color = 'from-indigo-500 to-purple-500 shadow-indigo-500/30';
    } else if (score >= 45) {
      list = ['Médio! 🙂', 'Bom começo! 👍', 'Quase lá! ✨', 'Vamos lá! 🎙️'];
      color = 'from-amber-500 to-orange-500 shadow-amber-500/30';
    } else {
      list = ['Ruim 😢', 'Tente de novo! 🎙️', 'Mais uma vez! 🔁', 'Não desista! ❤️'];
      color = 'from-rose-500 to-pink-500 shadow-rose-500/30';
    }

    const randomText = list[Math.floor(Math.random() * list.length)];
    const randomOffset = Math.floor(Math.random() * 120) - 60;
    const id = Math.random().toString(36).substring(2, 9);

    const newBalloon = {
      id,
      text: randomText,
      colorClass: color,
      xOffset: randomOffset
    };

    setFeedbackBalloons(prev => [...prev, newBalloon]);

    setTimeout(() => {
      setFeedbackBalloons(prev => prev.filter(b => b.id !== id));
    }, 2600);
  };

  useEffect(() => {
    return () => {
      cleanupMicVisualizer();
    };
  }, []);

  // Playback Control Functions
  const cleanupAudio = () => {
    cleanupVisualizer();
    stopSpeechRecognition();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    // A source acompanha o elemento descartado; sem soltá-la os nós antigos ficariam
    // pendurados no AudioContext a cada troca de faixa.
    try {
      mediaSourceRef.current?.disconnect();
    } catch (e) {
      // Nó já desconectado
    }
    mediaSourceRef.current = null;
    mediaSourceElementRef.current = null;
    disconnectVocalReductionNodes();
    if (progressIntervalRef.current) {
      window.clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    if (activeAudioUrl) {
      URL.revokeObjectURL(activeAudioUrl);
      setActiveAudioUrl('');
    }
  };

  const handlePlayTrack = (track: AudioTrack) => {
    cleanupAudio();
    if (!track.audioFile.size) {
      toast.error('O áudio desta faixa ainda não foi baixado. Sincronize com o Google Drive.');
      return;
    }
    try {
      const useInstrumental = isIaInstrumentalActive && track.instrumentalFile;
      const fileToPlay = useInstrumental && track.instrumentalFile ? track.instrumentalFile : track.audioFile;
      const url = URL.createObjectURL(fileToPlay);
      setActiveAudioUrl(url);
      setActiveTrack(track);

      const audio = new Audio(url);
      audio.playbackRate = playbackSpeed;
      audioRef.current = audio;
      setIsPlaying(true);
      setupVisualizer(audio);

      audio.play().catch((err) => {
        if (err?.name === 'AbortError') return;
        console.error('Play error:', err);
        toast.error('Não foi possível reproduzir este áudio.');
        setIsPlaying(false);
      });

      setPlayCount(1);

      attachPlaybackHandlers(audio, track);

      // Media Session API integration
      if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
        // Lê do ref: na inicialização da página o play dispara no mesmo tick do setState,
        // quando o objeto de estado ainda está vazio e a capa não apareceria.
        const coverSrc = playlistCoverUrlsRef.current[track.playlistId] || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 24 24" fill="none" stroke="%238b5cf6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>';
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: track.description || 'Karaokê Studio',
          album: 'Memorize Playlist',
          artwork: [{ src: coverSrc, sizes: '512x512', type: 'image/png' }]
        });
        navigator.mediaSession.setActionHandler('play', () => {
          audio.play().catch(e => console.warn(e));
          setIsPlaying(true);
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          audio.pause();
          setIsPlaying(false);
        });
      }
    } catch (e) {
      console.error(e);
      toast.error('Erro ao inicializar áudio.');
    }
  };

  const handleNextTrack = () => {
    if (!activeTrack) return;
    const albumTracks = allTracks.filter(t => t.playlistId === activeTrack.playlistId);
    const index = albumTracks.findIndex(t => t.id === activeTrack.id);
    if (index === -1) return;
    const nextIndex = (index + 1) % albumTracks.length;
    handlePlayTrack(albumTracks[nextIndex]);
  };

  const handlePrevTrack = () => {
    if (!activeTrack) return;
    const albumTracks = allTracks.filter(t => t.playlistId === activeTrack.playlistId);
    const index = albumTracks.findIndex(t => t.id === activeTrack.id);
    if (index === -1) return;
    const prevIndex = (index - 1 + albumTracks.length) % albumTracks.length;
    handlePlayTrack(albumTracks[prevIndex]);
  };

  const handleScrub = (value: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = value;
      setProgress(value);
    }
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  };

  // Speech Recognition Implementation
  const stopSpeechRecognition = () => {
    shouldReconnectSpeechRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (e) {
        // Ignora se não puder abortar
      }
      recognitionRef.current = null;
    }
    setIsListeningSpeech(false);
    cleanupMicVisualizer();
  };

  const startSpeechRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Reconhecimento de voz não é suportado neste navegador. Use o Chrome ou Edge.');
      return;
    }

    if (isListeningSpeech) {
      stopSpeechRecognition();
      return;
    }

    shouldReconnectSpeechRef.current = true;
    setIsListeningSpeech(true);
    setSpeechTranscript('');
    setSpeechSimilarity(null);
    setSpeechWordDiffs([]);

    try {
      startMicVisualizer();
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let interimTranscript = '';
        let finalTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        
        const spokenText = finalTranscript || interimTranscript;
        if (!spokenText.trim()) return;

        const currentIdx = activeLineIdxRef.current;
        const lines = activeLinesRef.current;
        
        if (currentIdx >= 0 && lines[currentIdx]) {
          const expectedText = lines[currentIdx].text;
          setSpeechTranscript(spokenText);

          const cleanSpoken = cleanString(spokenText);
          const cleanExpected = cleanString(expectedText);

          const spokenWords = cleanSpoken.split(/\s+/).filter(Boolean);
          const expectedWords = cleanExpected.split(/\s+/).filter(Boolean);

          // Pontuação com tolerância fonética: trocar "think" por "sink" é sotaque e
          // custa pouco; trocar por "elephant" é erro de conteúdo e custa integral.
          const roundedSimilarity = (spokenWords.length > 0 && expectedWords.length > 0)
            ? pronunciationSimilarity(spokenWords, expectedWords)
            : (cleanSpoken === cleanExpected ? 100 : 0);
          setSpeechSimilarity(roundedSimilarity);

          const diffResult = diffWords(spokenText, expectedText);
          setSpeechWordDiffs(diffResult);

          if (!finalTranscript) {
            // Interino: guarda apenas como provisório para o fallback do balão
            const currentProvisional = provisionalScoresRef.current[currentIdx] || 0;
            if (roundedSimilarity > currentProvisional) {
              provisionalScoresRef.current[currentIdx] = roundedSimilarity;
            }
          } else {
            markSpeakingPractice();
            const isBestAttempt = roundedSimilarity >= (lineScoresRef.current[currentIdx] ?? 0);
            if (isBestAttempt) {
              const words = findMissedWords(spokenWords, expectedWords);
              setMissedWordsByLine(prev => ({ ...prev, [currentIdx]: { words, context: expectedText } }));
            }

            // Só resultados finais viram nota oficial da linha (mantendo o melhor da janela)
            setLineScores(prev => {
              const currentScore = prev[currentIdx] || 0;
              if (roundedSimilarity > currentScore) {
                return {
                  ...prev,
                  [currentIdx]: roundedSimilarity
                };
              }
              return prev;
            });

            const finalScore = Math.max(roundedSimilarity, lineScoresRef.current[currentIdx] || 0);
            if (!triggeredBalloonsRef.current.has(currentIdx)) {
              triggeredBalloonsRef.current.add(currentIdx);
              triggerFeedbackBalloon(finalScore);
            }
            
            if (roundedSimilarity >= 80) {
              toast.success(`Excelente! Precisão de ${roundedSimilarity}%`);
            } else if (roundedSimilarity >= 50) {
              toast.info(`Muito bom! Precisão de ${roundedSimilarity}%`);
            } else {
              toast.error(`Precisão de ${roundedSimilarity}%. Tente novamente!`);
            }
          }
        }
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event);
        if (event.error === 'not-allowed') {
          toast.error('Acesso ao microfone negado.');
          stopSpeechRecognition();
        }
      };

      recognition.onend = () => {
        if (shouldReconnectSpeechRef.current) {
          try {
            recognitionRef.current?.start();
          } catch (e) {
            // Ignora se já estiver rodando
          }
        } else {
          setIsListeningSpeech(false);
          cleanupMicVisualizer();
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (error) {
      console.error('Failed to start speech recognition:', error);
      setIsListeningSpeech(false);
      cleanupMicVisualizer();
    }
  };

  const handleCloseStudio = () => {
    cleanupAudio();
    setActiveTrack(null);
    onClearTrack();
    setIsFullscreenMode(false);
  };

  const getGradientFromTitle = (title: string) => {
    const colors = [
      'from-rose-500 to-orange-500 shadow-rose-500/20',
      'from-emerald-500 to-teal-600 shadow-emerald-500/20',
      'from-blue-500 to-indigo-600 shadow-blue-500/20',
      'from-violet-500 to-purple-600 shadow-violet-500/20',
      'from-amber-500 to-orange-600 shadow-amber-500/20',
      'from-fuchsia-500 to-pink-600 shadow-fuchsia-500/20'
    ];
    let sum = 0;
    for (let i = 0; i < title.length; i++) {
      sum += title.charCodeAt(i);
    }
    return colors[sum % colors.length];
  };

  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || !isFinite(seconds)) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  // Sincronia de Letra & Editor
  const handleOpenTranscription = async (track: AudioTrack) => {
    cleanupAudio();
    setActiveTrack(track);
    setTranscriptionTab('view');
    setProgress(0);
    setDuration(0);

    let originalText = '';
    let initialLines: any[] = [];
    
    if (track.textId) {
      try {
        const textRes = await db.texts.get(track.textId);
        if (textRes) {
          originalText = textRes.lines.map(l => l.original).join('\n');
          initialLines = textRes.lines.map(l => ({
            id: l.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15)),
            text: l.original,
            translation: l.translated || '',
            startTime: l.startTime ?? 0,
            endTime: l.endTime,
            words: l.words
          }));
        }
      } catch (err) {
        console.error('Erro ao buscar texto unificado:', err);
      }
    } else if (track.transcriptionLines) {
      originalText = track.transcriptionLines.map(l => l.text).join('\n');
      initialLines = track.transcriptionLines;
    }

    setTranscriptionText(originalText);
    setTempLines(initialLines);
    setSyncingLineIdx(0);
    setIsEditingLyrics(true);
    handlePlayTrack(track);
  };

  /**
   * Persiste a letra da faixa.
   *
   * `linesOverride` permite salvar linhas recém-produzidas (busca no LRCLIB, importação de
   * LRC) sem depender do estado do React, que ainda não refletiu o `setTempLines` do mesmo
   * handler — antes disso, quem buscava a letra precisava passar pela aba de ajuste e salvar
   * na mão para não perder o resultado.
   */
  const handleSaveTranscription = async (linesOverride?: TranscriptionLine[]) => {
    if (!activeTrack) return;
    const linesToSave = linesOverride ?? handleLoadTextToTempLines();
    const sortedLines = [...linesToSave].sort((a, b) => a.startTime - b.startTime);

    try {
      let textId = activeTrack.textId;
      if (!textId) {
        textId = typeof crypto !== 'undefined' && crypto.randomUUID 
          ? crypto.randomUUID() 
          : Math.random().toString(36).substring(2, 15);
        
        await db.texts.add({
          id: textId,
          title: activeTrack.title,
          description: `Letra/Transcrição de: ${activeTrack.title}`,
          type: 'transcription',
          showInReadings: false,
          fullTextOriginal: sortedLines.map(l => l.text).join('\n'),
          fullTextTranslated: sortedLines.map(l => l.translation || '').join('\n'),
          lines: sortedLines.map(l => ({
            id: l.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15)),
            original: l.text,
            translated: l.translation || '',
            highlights: [],
            mastered: false,
            startTime: l.startTime,
            endTime: l.endTime,
            words: l.words
          })),
          createdAt: Date.now(),
          updatedAt: Date.now()
        });

        await db.audioTracks.update(activeTrack.id, {
          textId: textId,
          updatedAt: Date.now()
        });
        
        activeTrack.textId = textId;
      } else {
        const existingText = await db.texts.get(textId);
        await db.texts.update(textId, {
          // Na Leitura, vale o título escolhido ao importar
          title: existingText?.showInReadings ? existingText.title : activeTrack.title,
          fullTextOriginal: sortedLines.map(l => l.text).join('\n'),
          fullTextTranslated: sortedLines.map(l => l.translation || '').join('\n'),
          lines: sortedLines.map(l => {
            const existingLine = existingText?.lines?.find((el: any) => el.id === l.id);
            return {
              id: l.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15)),
              original: l.text,
              translated: l.translation || '',
              highlights: existingLine?.highlights || [],
              mastered: existingLine?.mastered || false,
              startTime: l.startTime,
              endTime: l.endTime,
              words: l.words
            };
          }),
          updatedAt: Date.now()
        });
      }

      toast.success('Transcrição e sincronização salvas com sucesso!');
      
      const updatedTrack = { ...activeTrack, textId };
      setActiveTrack(updatedTrack);
      setAllTracks(prev => prev.map(t => t.id === activeTrack.id ? updatedTrack : t));
      setIsEditingLyrics(false);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao salvar transcrição.');
    }
  };

  const [isConfirmDeleteLyricsModalOpen, setIsConfirmDeleteLyricsModalOpen] = useState(false);

  /**
   * Descarta a letra da faixa: o registro salvo no banco, a versão legada embutida na
   * faixa e o que ainda está só no editor.
   *
   * Exigir `textId` aqui deixava o usuário preso: uma transcrição recém-gerada vive apenas
   * em `tempLines` até ser salva, então não havia como descartá-la e recomeçar.
   */
  const handleDeleteLyrics = async () => {
    if (!activeTrack) return;

    try {
      const textId = activeTrack.textId;

      if (textId) {
        await db.texts.delete(textId);
      }

      // `transcriptionLines` é o formato legado; se sobrar, `displayedLines` faz fallback
      // para ele e a letra "excluída" reaparece no player.
      if (textId || activeTrack.transcriptionLines?.length) {
        await db.audioTracks.update(activeTrack.id, {
          textId: undefined,
          transcriptionLines: undefined,
          updatedAt: Date.now()
        });
      }

      // Limpa os estados locais do player/lyrics
      setTempLines([]);
      setTranscriptionText('');
      setTranscribedLinesTemp([]);
      setPastedOriginalLyrics('');
      setSyncingLineIdx(0);

      // Atualiza o objeto do track ativo
      const updatedTrack = { ...activeTrack, textId: undefined, transcriptionLines: undefined };
      setActiveTrack(updatedTrack);
      setAllTracks(prev => prev.map(t => t.id === activeTrack.id ? updatedTrack : t));

      setIsConfirmDeleteLyricsModalOpen(false);
      setIsEditingLyrics(false); // fecha o editor para que ele veja a tela vazia

      toast.success('Letra e sincronia excluídas com sucesso.');
    } catch (err) {
      console.error("[DeleteLyricsError]", err);
      toast.error('Erro ao excluir letra e sincronia.');
    }
  };

  /** A letra da faixa: a salva, ou a que está na tela ou no editor. */
  const getLyricLines = (): TextLine[] =>
    activeReadingText?.lines ?? (isEditingLyrics ? handleLoadTextToTempLines() : displayedLines)
      .map(l => ({
        id: l.id,
        original: l.text,
        translated: l.translation || '',
        highlights: [],
        mastered: false,
        startTime: l.startTime,
        endTime: l.endTime,
        words: l.words
      }))
      .sort((a, b) => a.startTime - b.startTime);

  /** Grava os dados do texto da faixa, criando-o com a letra se ainda não existir. */
  const saveLyricsText = async (
    track: AudioTrack,
    lines: TextLine[],
    details: Pick<TextResource, 'title' | 'showInReadings'> & Partial<TextResource>
  ): Promise<string> => {
    if (activeReadingText) {
      await db.texts.update(activeReadingText.id, { ...details, updatedAt: Date.now() });
      return activeReadingText.id;
    }
    const textId = crypto.randomUUID();
    await db.texts.add({
      ...details,
      id: textId,
      description: `Letra/Transcrição de: ${track.title}`,
      type: 'transcription',
      fullTextOriginal: lines.map(l => l.original).join('\n'),
      fullTextTranslated: lines.map(l => l.translated).join('\n'),
      lines,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    await db.audioTracks.update(track.id, { textId, updatedAt: Date.now() });
    const updatedTrack = { ...track, textId };
    setActiveTrack(updatedTrack);
    setAllTracks(prev => prev.map(t => t.id === track.id ? updatedTrack : t));
    return textId;
  };

  const translateLyrics = (textId: string, lines: TextLine[]) =>
    translateInBackground(textId, lines, (original, translated) => {
      // O editor guarda uma cópia da letra: sem isto, salvar depois apagaria a tradução
      setTempLines(prev => prev.map(l => l.text === original && !l.translation ? { ...l, translation: translated } : l));
    });

  const handleTranslateLyrics = async () => {
    if (!activeTrack) return;
    try {
      const lines = getLyricLines();
      const textId = activeReadingText?.id
        ?? await saveLyricsText(activeTrack, lines, { title: activeTrack.title, showInReadings: false });
      await translateLyrics(textId, lines);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao traduzir a letra.');
    }
  };

  const handleOpenReadingExport = () => {
    if (!activeTrack) return;
    const lines = getLyricLines();
    if (lines.length === 0) {
      toast.error('Adicione a letra da música antes de importar para a Leitura.');
      return;
    }
    setLinesToExport(lines);
  };

  const handleHideFromReadings = async () => {
    if (!activeTrack?.textId) return;
    await db.texts.update(activeTrack.textId, { showInReadings: false, updatedAt: Date.now() });
    setLinesToExport(null);
    toast.success('Esta letra agora está oculta nas Leituras 📖.');
  };

  const handleExportToReading = async (destination: ReadingDestination) => {
    if (!activeTrack || !linesToExport) return;

    try {
      let textId = destination.textId;
      if (textId) {
        // Cópia das frases: os tempos só fazem sentido com o áudio desta faixa
        await appendLines(textId, linesToExport.map(({ original, translated, highlights }) => ({
          id: crypto.randomUUID(), original, translated, highlights, mastered: false
        })));
      } else {
        textId = await saveLyricsText(activeTrack, linesToExport, {
          title: destination.title,
          collectionId: await resolveCollection(destination),
          category: destination.category,
          theme: destination.theme,
          showInReadings: true
        });
      }

      setLinesToExport(null);
      toast.success(`Letra enviada para "${destination.title}" na Leitura!`);

      void translateLyrics(textId, linesToExport);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao enviar a letra para a Leitura.');
    }
  };

  /**
   * Decide qual áudio alimenta a transcrição: o vocal isolado quando disponível, senão a mixagem.
   *
   * O stem já salvo é usado sempre (custo zero). A separação nova só roda se o usuário
   * tiver marcado a opção, porque depende de fila pública e leva alguns minutos.
   */
  const resolveTranscriptionSourceAudio = async (): Promise<Blob> => {
    if (!activeTrack) throw new Error('Nenhuma faixa ativa.');

    if (activeTrack.vocalFile) {
      setTranscribingProgress('Usando o vocal isolado já salvo desta faixa...');
      return activeTrack.vocalFile;
    }

    if (!useVocalStemForAsr) {
      return activeTrack.audioFile;
    }

    try {
      setTranscribingProgress('Isolando o vocal da faixa (Demucs)...');
      const result = await separateVocalsCloud(
        activeTrack.audioFile,
        (progress: number, msg: string) => {
          // A separação ocupa a primeira metade da barra; a transcrição usa a segunda
          setTranscribingPercent(Math.round(progress / 2));
          setTranscribingProgress(msg);
        },
        'vocals'
      );

      // Cacheia: as próximas transcrições desta faixa não pagam a fila de novo
      await db.audioTracks.update(activeTrack.id, {
        vocalFile: result.outputBlob,
        updatedAt: Date.now()
      });
      const updatedTrack = { ...activeTrack, vocalFile: result.outputBlob };
      setActiveTrack(updatedTrack);
      setAllTracks(prev => prev.map(t => t.id === activeTrack.id ? updatedTrack : t));

      return result.outputBlob;
    } catch (err: any) {
      // Separação é uma otimização, não um requisito: seguir com a mixagem é melhor que abortar.
      // A causa vai junto na mensagem — o toast genérico anterior tornava o problema impossível
      // de diagnosticar sem abrir o console.
      console.warn('[Transcription] Falha ao isolar vocal, seguindo com o áudio original.', err);
      const detail = (err?.message || '').replace(/\s+/g, ' ').trim().slice(0, 220);
      toast.warning(
        detail
          ? `Não foi possível isolar o vocal (${detail}). Transcrevendo o áudio original.`
          : 'Não foi possível isolar o vocal. Transcrevendo o áudio original.',
        { duration: 8000 }
      );
      return activeTrack.audioFile;
    }
  };

  /**
   * Abre a busca de letra já sincronizada, pré-preenchendo com o título da faixa.
   * É o caminho preferencial: quando a música está catalogada, a letra vem sincronizada
   * por pessoas — melhor em texto e em tempo do que qualquer transcrição automática.
   */
  const handleOpenLyricsSearch = () => {
    if (!activeTrack) return;
    const suggestion = [activeTrack.title, activeTrack.description]
      .filter(Boolean)
      .join(' ')
      .trim();
    setLyricsQuery(suggestion || activeTrack.title);
    setLyricsResults([]);
    setLyricsSearchError('');
    setHasSearchedLyrics(false);
    setIsLyricsSearchOpen(true);
  };

  const handleSearchLyrics = async () => {
    if (!lyricsQuery.trim()) {
      setLyricsSearchError('Digite o nome da música (e do artista, se souber).');
      return;
    }

    setIsSearchingLyrics(true);
    setLyricsSearchError('');
    try {
      const results = await searchLyrics(lyricsQuery);
      setLyricsResults(results);
      setHasSearchedLyrics(true);
    } catch (err: any) {
      console.error('[LyricsSearch]', err);
      setLyricsSearchError(
        err?.message
          ? `Não foi possível buscar: ${err.message}`
          : 'Não foi possível buscar as letras agora.'
      );
    } finally {
      setIsSearchingLyrics(false);
    }
  };

  /**
   * Aplica um resultado ao editor. Prefere a versão sincronizada; se só houver letra
   * simples, carrega o texto com tempos zerados para o usuário sincronizar na aba Sincronia.
   */
  const handleApplyLyricsResult = async (result: LyricsSearchResult) => {
    const trackDuration = audioRef.current?.duration || duration || undefined;

    const isSynced = !!result.syncedLyrics;
    const lines = isSynced
      ? parseLrcToLines(result.syncedLyrics!, trackDuration)
      : result.plainLyrics
        ? parsePlainLyricsToLines(result.plainLyrics)
        : [];

    if (lines.length === 0) {
      toast.error('Este resultado não tem letra utilizável. Tente outro.');
      return;
    }

    setTempLines(lines);
    setTranscriptionText(lines.map(l => l.text).join('\n'));
    setSyncingLineIdx(isSynced ? lines.length : 0);
    setTranscriptionTab('view');
    setIsLyricsSearchOpen(false);

    // Salva na hora: aplicar a letra e ainda exigir uma visita à aba de ajuste só para
    // clicar em salvar era um passo sem propósito, e perdia o resultado se o usuário saísse.
    await handleSaveTranscription(lines);

    if (!isSynced) {
      toast.info('Esta letra não tem marcações de tempo. Use a aba Sincronia para marcá-las.');
    }
  };

  const handleStartAiTranscription = async () => {
    if (!activeTrack) return;

    // Verificar chaves de API necessárias com base no motor selecionado
    if (transcriptionProvider === 'gemini') {
      const geminiApiKey = localStorage.getItem('memorize_gemini_api_key') || '';
      if (!geminiApiKey.trim()) {
        toast.error('Configuração Requerida: Adicione sua Chave de API do Gemini nas Configurações.');
        return;
      }
    } else if (transcriptionProvider === 'openai') {
      const openaiApiKey = localStorage.getItem('memorize_openai_api_key') || '';
      if (!openaiApiKey.trim()) {
        toast.error('Configuração Requerida: Adicione sua Chave de API da OpenAI nas Configurações.');
        return;
      }
    } else if (transcriptionProvider === 'groq') {
      const groqApiKey = localStorage.getItem('memorize_groq_api_key') || '';
      if (!groqApiKey.trim()) {
        toast.error('Configuração Requerida: Adicione sua Chave de API da Groq nas Configurações.');
        return;
      }
    }

    try {
      setIsTranscribingAi(true);
      isTranscribeCancelledRef.current = false;
      setTranscribingPercent(0);

      // Whisper foi treinado em fala: base instrumental é ruído fora da distribuição dele.
      // Transcrever o vocal isolado reduz muito o erro de reconhecimento em música.
      const sourceAudio = await resolveTranscriptionSourceAudio();

      setTranscribingProgress('Decodificando áudio...');
      const audioBuffer = await decodeAudioFile(sourceAudio);
      let finalLines: TranscriptionLine[] = [];

      // --- FLUXO DE TRANSCRIÇÃO DIRETA ---
      setTranscribingProgress('Preparando áudio para transcrição...');

      if (transcriptionProvider === 'local') {
        // Whisper Local: executa no navegador via Web Worker sem fatiamento.
        // A conversão para mono 16kHz acontece aqui (OfflineAudioContext, com anti-aliasing)
        // porque a Web Audio API não está disponível dentro de Workers.
        setTranscribingProgress('Preparando áudio (mono 16kHz)...');
        const monoAudio16k = await resampleToMono16k(audioBuffer);

        if (isTranscribeCancelledRef.current) throw new Error('CanceledByUser');

        setTranscribingProgress('Inicializando Whisper local no navegador...');
        finalLines = await requestLocalWhisperTranscription(monoAudio16k);
      } else {
        // Motores em Nuvem (Gemini, OpenAI, Groq): processamento do áudio completo em uma chamada única
        setTranscribingProgress('Convertendo áudio para mono 16kHz...');
        const wavBlob = bufferToMono16kWav(audioBuffer);

        if (isTranscribeCancelledRef.current) throw new Error('CanceledByUser');

        const control: TranscriptionControl = {
          isCancelled: () => isTranscribeCancelledRef.current,
          getProgress: () => transcribingProgressRef.current,
          setProgress: setTranscribingProgress
        };

        // WAV PCM mono 16kHz ≈ 1,9 MB por minuto. Sem esta checagem, faixas longas só
        // falhavam lá no servidor com um erro genérico depois de todo o upload.
        const sizeMb = wavBlob.size / (1024 * 1024);
        const minutes = Math.floor(audioBuffer.duration / 60);
        // Gemini: o áudio vai embutido em base64 (+33%) e o request inteiro precisa caber em ~20MB
        const maxMb = transcriptionProvider === 'gemini' ? 14 : 24;
        if (sizeMb > maxMb) {
          throw new Error(
            `Áudio muito longo para o motor selecionado (${minutes} min ≈ ${sizeMb.toFixed(1)} MB, limite ≈ ${maxMb} MB). ` +
            `Use o Whisper local, que não tem limite de tamanho, ou divida a faixa em partes menores.`
          );
        }

        if (transcriptionProvider === 'gemini') {
          const geminiApiKey = localStorage.getItem('memorize_gemini_api_key') || '';
          setTranscribingProgress('Transcrevendo com Gemini (Nuvem)...');
          finalLines = await requestGeminiTranscription(wavBlob, geminiApiKey, { audioLanguage, model: geminiModel, control });
        } else if (transcriptionProvider === 'openai') {
          const openaiApiKey = localStorage.getItem('memorize_openai_api_key') || '';
          setTranscribingProgress('Transcrevendo com OpenAI Whisper...');
          finalLines = await requestOpenaiWhisperTranscription(wavBlob, openaiApiKey, { audioLanguage, control });
        } else if (transcriptionProvider === 'groq') {
          const groqApiKey = localStorage.getItem('memorize_groq_api_key') || '';
          setTranscribingProgress('Transcrevendo com Groq Whisper...');
          finalLines = await requestGroqWhisperTranscription(wavBlob, groqApiKey, { audioLanguage, control });
        }
      }
      setTranscribingPercent(100);

      // Aplicar salvaguarda cronológica final nas linhas cruas transcritas
      const postProcessedLines = adjustTimestampsSafeguard(finalLines, 0.5, audioBuffer.duration);

      setTempLines(postProcessedLines);
      setTranscriptionText(postProcessedLines.map(l => l.text).join('\n'));
      setSyncingLineIdx(postProcessedLines.length);

      setTranscribedLinesTemp(postProcessedLines);
      setPastedOriginalLyrics('');
      // TEMPORÁRIO: o modal de colar a letra oficial não abre mais automaticamente, para
      // avaliar a transcrição crua do modelo sem a correção por cima. O modal em si segue
      // implementado — basta voltar a chamar setIsAdjustmentModalOpen(true) aqui.

      toast.success('Transcrição concluída! Revise a letra na aba de edição.');
      setTranscriptionTab('view');
    } catch (err: any) {
      if (err.message === 'CanceledByUser') {
        toast.info('Transcrição cancelada pelo usuário. O progresso parcial foi salvo.');
      } else {
        console.error("[TranscriptionError]", err);
        toast.error(err.message || 'Erro durante a transcrição.');
      }
    } finally {
      setIsTranscribingAi(false);
      setTranscribingProgress('');
    }
  };

  /**
   * Mantém um único Worker vivo entre transcrições: recriá-lo a cada execução descartava
   * o modelo Whisper já carregado em memória e forçava a reinicialização completa do pipeline.
   */
  const getWhisperWorker = (): Worker => {
    if (!whisperWorkerRef.current) {
      whisperWorkerRef.current = new Worker(
        new URL('../workers/whisper.worker.ts', import.meta.url),
        { type: 'module' }
      );
    }
    return whisperWorkerRef.current;
  };

  const terminateWhisperWorker = () => {
    if (whisperWorkerRef.current) {
      whisperWorkerRef.current.terminate();
      whisperWorkerRef.current = null;
    }
  };

  // Libera o worker (e o modelo carregado) ao sair da página
  useEffect(() => {
    return () => {
      terminateWhisperWorker();
    };
  }, []);

  const requestLocalWhisperTranscription = (monoAudio16k: Float32Array): Promise<TranscriptionLine[]> => {
    return new Promise((resolve, reject) => {
      const worker = getWhisperWorker();

      const checkCancellation = setInterval(() => {
        if (isTranscribeCancelledRef.current) {
          clearInterval(checkCancellation);
          // Cancelamento no meio da inferência deixa o worker em estado indefinido:
          // descartamos para a próxima execução começar limpa.
          terminateWhisperWorker();
          reject(new Error('CanceledByUser'));
        }
      }, 200);

      worker.onmessage = (e: MessageEvent) => {
        const { type, message, progress, lines, error } = e.data;

        if (type === 'status') {
          setTranscribingProgress(message);
        } else if (type === 'loading') {
          const pct = Math.min(100, Math.round(progress || 0));
          setTranscribingPercent(pct);
          
          let fileInfo = '';
          if (e.data.file) {
            const fileName = e.data.file.split('/').pop() || e.data.file;
            fileInfo = ` [${fileName}]`;
          }
          
          let sizeInfo = '';
          if (e.data.loadedBytes !== undefined && e.data.totalBytes !== undefined) {
            const loadedMb = (e.data.loadedBytes / (1024 * 1024)).toFixed(1);
            const totalMb = (e.data.totalBytes / (1024 * 1024)).toFixed(1);
            sizeInfo = ` (${loadedMb}MB de ${totalMb}MB)`;
          }
          
          setTranscribingProgress(`Baixando inteligência local${fileInfo}... ${pct}%${sizeInfo}`);
        } else if (type === 'success') {
          clearInterval(checkCancellation);
          if (e.data.hasWordTimestamps === false) {
            toast.warning('Este modelo não fornece tempo por palavra. O destaque da letra será aproximado.');
          }
          // Worker preservado de propósito: mantém o modelo quente para a próxima faixa
          resolve(lines);
        } else if (type === 'error') {
          clearInterval(checkCancellation);
          terminateWhisperWorker();
          reject(new Error(error));
        }
      };

      worker.onerror = (err) => {
        console.error("Web Worker error:", err);
        clearInterval(checkCancellation);
        terminateWhisperWorker();
        reject(new Error("Erro no processador local (Web Worker). Detalhes: " + (err.message || 'Erro de inicialização')));
      };

      // Áudio já chega mono e reamostrado para 16kHz pela thread principal
      worker.postMessage({
        type: 'start',
        audioData: monoAudio16k,
        sampleRate: 16000,
        modelName: localModelSize,
        // 'auto' vira null no worker, que é como o Whisper pede o auto-detect
        language: audioLanguage === 'auto' ? null : audioLanguage
      });
    });
  };


  const handleAlignOriginalLyricsWithAi = async () => {
    if (!pastedOriginalLyrics.trim()) {
      toast.error('Por favor, cole a letra original antes de alinhar!');
      return;
    }
    if (aiProvider === 'gemini') {
      const geminiApiKey = localStorage.getItem('memorize_gemini_api_key') || '';
      if (!geminiApiKey.trim()) {
        toast.error('Configuração Requerida: Adicione sua Chave de API do Gemini nas Configurações.');
        return;
      }
    }

    // Fecha o modal de ajuste e abre o modal de processamento imediatamente
    setIsAdjustmentModalOpen(false);
    setIsTranscribingAi(true);
    setTranscribingPercent(50);
    setTranscribingProgress(`Alinhando e traduzindo letra com ${aiProvider === 'ollama' ? 'Ollama' : 'Gemini'}...`);

    try {
      const result = await requestAiOriginalAlignmentAndTranslation(aiService, transcribedLinesTemp, pastedOriginalLyrics);
      
      const alignedLines = transcribedLinesTemp.map((line, idx) => ({
        ...line,
        text: result.alignedLyrics[idx]?.trim() || line.text,
        translation: result.translations[idx]?.trim() || ''
      }));
      
      setTempLines(alignedLines);
      setTranscribedLinesTemp(alignedLines);
      setTranscriptionText(alignedLines.map(l => l.text).join('\n'));
      toast.success(`Letra alinhada e traduzida com ${aiProvider === 'ollama' ? 'Ollama' : 'IA'} com sucesso!`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || `Erro ao sincronizar letra com ${aiProvider === 'ollama' ? 'Ollama' : 'Gemini'}.`);
    } finally {
      setIsTranscribingAi(false);
      setTranscribingProgress('');
    }
  };

  const handleAlignOriginalLyricsOffline = async () => {
    if (!pastedOriginalLyrics.trim()) {
      toast.error('Por favor, cole a letra original antes de alinhar!');
      return;
    }

    // Fecha o modal de ajuste e abre o modal de processamento imediatamente
    setIsAdjustmentModalOpen(false);
    setIsTranscribingAi(true);
    setTranscribingPercent(20);
    setTranscribingProgress('Alinhando letra original offline...');

    try {
      const correctedLines = pastedOriginalLyrics.split('\n').map(l => l.trim()).filter(Boolean);
      const alignedLines = alignAndCorrectLines(transcribedLinesTemp, correctedLines);
      
      setTranscribingPercent(60);
      setTranscribingProgress('Traduzindo frases...');
      
      // Traduzir automaticamente as linhas alinhadas
      const hasAi = aiProvider === 'ollama' || (localStorage.getItem('memorize_gemini_api_key') || '').trim().length > 0;
      let translatedLines = [...alignedLines];
      
      if (hasAi) {
        try {
          const translations = await requestAiTranslationOnly(aiService, alignedLines);
          translatedLines = alignedLines.map((line, idx) => ({
            ...line,
            translation: translations[idx] || ''
          }));
          toast.success(`Letra alinhada e tradução com ${aiProvider === 'ollama' ? 'Ollama' : 'IA'} concluída!`);
        } catch (e) {
          console.warn(`Falha na tradução automática com ${aiProvider === 'ollama' ? 'Ollama' : 'Gemini'}, tentando MyMemory...`, e);
          translatedLines = await translateLinesWithMyMemoryFallbackForProgress(alignedLines);
        }
      } else {
        translatedLines = await translateLinesWithMyMemoryFallbackForProgress(alignedLines);
      }
      
      setTempLines(translatedLines);
      setTranscribedLinesTemp(translatedLines);
      setTranscriptionText(translatedLines.map(l => l.text).join('\n'));
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao alinhar letra original.');
    } finally {
      setIsTranscribingAi(false);
      setTranscribingProgress('');
    }
  };

  const translateLinesWithMyMemoryFallbackForProgress = async (alignedLines: TranscriptionLine[]): Promise<TranscriptionLine[]> => {
    const updated = [...alignedLines];
    const total = updated.length;
    for (let i = 0; i < total; i++) {
      if (!updated[i].text.trim()) continue;
      const pct = 60 + Math.round((i / total) * 40);
      setTranscribingPercent(pct);
      setTranscribingProgress(`Traduzindo com MyMemory [${i + 1}/${total}]...`);
      try {
        const trans = await translateWithMyMemory(updated[i].text);
        updated[i] = {
          ...updated[i],
          translation: trans
        };
        await new Promise(r => setTimeout(r, 200));
      } catch (e) {
        console.error(`Falha ao traduzir linha ${i} com MyMemory:`, e);
      }
    }
    toast.success('Letra alinhada e tradução gratuita concluída!');
    return updated;
  };

  // Syncing stamp handlers
  const handleStartManualSync = () => {
    if (!transcriptionText.trim()) {
      toast.error('Escreva ou cole a letra da música primeiro!');
      return;
    }
    setIsSyncInstructionsOpen(true);
  };

  const startManualSyncAfterConfirm = () => {
    setIsSyncInstructionsOpen(false);
    const rawLines = transcriptionText.split('\n').map(l => l.trim()).filter(Boolean);
    const newLines = rawLines.map((text, idx) => {
      const existing = tempLines[idx];
      return {
        id: existing?.text === text ? existing.id : crypto.randomUUID(),
        text,
        startTime: 0,
        endTime: undefined,
        translation: existing?.text === text ? existing.translation : undefined,
        difficulty: existing?.text === text ? existing.difficulty : undefined
      };
    });
    setTempLines(newLines);
    setSyncingLineIdx(0);
    setTranscriptionTab('sync');
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      setProgress(0);
      audioRef.current.play().catch(e => console.warn(e));
      setIsPlaying(true);
    }
  };

  const handleNextSyncStamp = () => {
    if (syncingLineIdx >= tempLines.length) return;
    
    const currentProgress = audioRef.current ? audioRef.current.currentTime : progress;
    
    setTempLines(prev => {
      const copy = [...prev];
      copy[syncingLineIdx] = {
        ...copy[syncingLineIdx],
        startTime: currentProgress
      };
      if (syncingLineIdx > 0 && copy[syncingLineIdx - 1].endTime === undefined) {
        copy[syncingLineIdx - 1] = {
          ...copy[syncingLineIdx - 1],
          endTime: currentProgress
        };
      }
      return copy;
    });
    
    setSyncingLineIdx(prev => prev + 1);
  };

  const undoLastStamp = () => {
    if (syncingLineIdx === 0) return;
    
    setTempLines(prev => {
      const copy = [...prev];
      const prevIdx = syncingLineIdx - 1;
      
      copy[prevIdx] = {
        ...copy[prevIdx],
        startTime: 0,
        endTime: undefined
      };
      
      if (prevIdx > 0) {
        copy[prevIdx - 1] = {
          ...copy[prevIdx - 1],
          endTime: undefined
        };
      }
      return copy;
    });
    
    setSyncingLineIdx(prev => prev - 1);
  };

  const handleImportLRC = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      try {
        const lines = parseLrcToLines(content, audioRef.current?.duration);
        if (lines.length === 0) {
          toast.error('Nenhuma linha de letra encontrada no arquivo LRC.');
          return;
        }
        setTempLines(lines);
        setTranscriptionText(lines.map(l => l.text).join('\n'));
        setSyncingLineIdx(lines.length);
        toast.success(`Importado ${lines.length} linhas do arquivo LRC.`);
        setTranscriptionTab('view');
      } catch (err) {
        console.error(err);
        toast.error('Falha ao processar o arquivo LRC.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportLRC = () => {
    if (tempLines.length === 0) {
      toast.error('Não há letras para exportar.');
      return;
    }
    const lrcContent = formatLrc(tempLines, activeTrack?.title || 'audio');
    const blob = new Blob([lrcContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeTrack?.title || 'letra'}.lrc`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Letras exportadas como arquivo LRC com sucesso!');
  };

  // parseLRC/formatLRC inline foram substituídos por parseLrcToLines/formatLrc
  // (utils/lyricsProvider.ts), que cobrem múltiplas marcações, offset e metadados, com testes.

  // Hotkey listener for manual sync (Space/Enter to stamp, Backspace to undo)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isEditingLyrics || transcriptionTab !== 'sync') return;
      
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleNextSyncStamp();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        undoLastStamp();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isEditingLyrics, transcriptionTab, syncingLineIdx, progress, tempLines]);

  const renderHighlightedText = (text: string, startTime: number, endTime: number, words?: WordTiming[]) => {
    const durationOfLine = endTime - startTime;
    if (durationOfLine <= 0) return <span>{text}</span>;

    // Toda a lógica de sincronia vive em computeWordHighlights (pura e testada); aqui fica só o JSX
    const renderedTokens = computeWordHighlights(text, startTime, endTime, progress, words);

    if (renderedTokens.length === 0) {
      return <span>{text}</span>;
    }

    return (
      <span className="relative inline-block text-center select-none leading-relaxed transition-all">
        {renderedTokens.map((t, idx) => {
          if (t.highlight === 'full') {
            return (
              <span key={idx} className="text-primary drop-shadow-[0_0_15px_hsl(var(--primary)/0.6)]">
                {t.text}
              </span>
            );
          } else if (t.highlight === 'none') {
            return (
              <span key={idx} className="text-foreground/20 dark:text-foreground/10 select-none">
                {t.text}
              </span>
            );
          } else {
            const hLength = t.highlightLength ?? 0;
            return (
              <span key={idx} className="relative inline-block select-none leading-relaxed transition-all">
                <span className="text-primary drop-shadow-[0_0_15px_hsl(var(--primary)/0.6)]">
                  {t.text.slice(0, hLength)}
                </span>
                <span className="text-foreground/20 dark:text-foreground/10 select-none">
                  {t.text.slice(hLength)}
                </span>
              </span>
            );
          }
        })}
      </span>
    );
  };

  // Rendering components
  const renderTranscriptionPanel = () => {
    if (!activeTrack) return null;

    return (
      <div className="flex-1 flex flex-col min-h-0 mt-4 relative z-10">
        {/* Sub-tabs switch between view and adjust, only if not actively syncing */}
        {transcriptionTab !== 'sync' && (
          <StudioTabs
            setTranscriptionTab={setTranscriptionTab}
            transcriptionTab={transcriptionTab}
            handleLoadTextToTempLines={handleLoadTextToTempLines}
            handleOpenReadingExport={handleOpenReadingExport}
            activeReadingText={activeReadingText}
          />
        )}

        {transcriptionTab === 'view' ? (
          <div className="flex-1 flex flex-col min-h-0 space-y-4 overflow-y-auto no-scrollbar animate-fadeIn">
            <div className="flex-1 flex flex-col min-h-[160px] relative">
              <label className="text-xs font-bold text-muted-foreground/80 block mb-1.5 uppercase tracking-widest">
                Letra Original (uma frase por linha)
              </label>
              <textarea
                value={transcriptionText}
                onChange={(e) => setTranscriptionText(e.target.value)}
                placeholder="Cole ou digite a letra da música aqui. Pule uma linha para cada nova frase para que possam ser sincronizadas individualmente no player."
                className="flex-1 w-full bg-muted/20 hover:bg-muted/30 border border-border/40 focus:border-primary focus:ring-1 focus:ring-primary/20 rounded-2xl p-4 text-xs font-medium leading-relaxed resize-none text-foreground placeholder:text-muted-foreground/50 transition-all select-text"
              />
            </div>

            {/* Ações de Letras — uma aba por forma de obter a letra */}
            <div className="shrink-0 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 bg-muted/40 border border-border/30 rounded-xl p-1">
                {LYRICS_SOURCE_TABS.map(tab => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setLyricsSourceTab(tab.value)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      lyricsSourceTab === tab.value
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
                    }`}
                  >
                    {tab.icon === 'music' && <Music size={12} />}
                    {tab.icon === 'sparkles' && <Sparkles size={12} />}
                    {tab.icon === 'settings' && <Settings2 size={12} />}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              {/* Card: Sincronização Manual */}
              {lyricsSourceTab === 'manual' && (
              <ManualLyricsSource
                handleStartManualSync={handleStartManualSync}
                handleImportLRC={handleImportLRC}
                tempLines={tempLines}
                handleExportLRC={handleExportLRC}
              />
              )}

              {/* Card: Buscar letra já sincronizada (caminho preferencial) */}
              {lyricsSourceTab === 'buscar' && (
              <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-4 flex flex-col justify-between space-y-3 animate-fadeIn">
                <div className="space-y-1">
                  <h4 className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Music size={11} />
                    Buscar Letra Sincronizada
                  </h4>
                  <p className="text-[9px] text-muted-foreground leading-normal font-semibold">
                    Procura a letra já pronta e sincronizada por outras pessoas no LRCLIB. Quando a música está catalogada, o resultado é melhor que qualquer transcrição automática — e instantâneo.
                  </p>
                </div>
                <Button
                  onClick={handleOpenLyricsSearch}
                  className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs h-10 rounded-xl shadow-md shadow-emerald-500/25 flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98]"
                >
                  <Music size={13} />
                  Procurar Letra
                </Button>
              </div>
              )}

              {/* Card: Transcrição por IA */}
              {lyricsSourceTab === 'transcrever' && (
              <AudioTranscriptionSource
                transcriptionProvider={transcriptionProvider}
                setTranscriptionProvider={setTranscriptionProvider}
                isTranscribingAi={isTranscribingAi}
                audioLanguage={audioLanguage}
                setAudioLanguage={setAudioLanguage}
                useVocalStemForAsr={useVocalStemForAsr}
                setUseVocalStemForAsr={setUseVocalStemForAsr}
                activeTrack={activeTrack}
                aiProvider={aiProvider}
                setAiProvider={setAiProvider}
                localModelSize={localModelSize}
                setLocalModelSize={setLocalModelSize}
                handleStartAiTranscription={handleStartAiTranscription}
                setIsConfirmRestartModalOpen={setIsConfirmRestartModalOpen}
              />
              )}
            </div>

            {tempLines.length > 0 && (
              <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex flex-col justify-between space-y-3 shrink-0 animate-fadeIn">
                <div className="space-y-1">
                  <h4 className="text-[10px] font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
                    <Languages size={11} className="text-primary" />
                    Ajustar Letra / Sincronia
                  </h4>
                  <p className="text-[9px] text-muted-foreground leading-normal font-semibold">
                    Cole a letra original oficial para sincronizar e gerar a tradução automática atualizada.
                  </p>
                </div>
                <Button
                  onClick={() => {
                    setTranscribedLinesTemp([...tempLines]);
                    setPastedOriginalLyrics('');
                    setIsAdjustmentModalOpen(true);
                  }}
                  variant="outline"
                  className="w-full border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary font-extrabold text-xs h-10 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
                >
                  🛠️ Ajustar Letra / Sincronia
                </Button>
              </div>
            )}

            {/* A exclusão vive no botão "Excluir Letra" da barra do estúdio — manter um
                card duplicado aqui só competia por espaço com as fontes de letra. */}

            {/* Salvar Botão na aba Texto se houver linhas transcritas */}
            {tempLines.length > 0 && (
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/20 shrink-0">
                <span className="text-[10px] text-muted-foreground font-bold leading-normal">
                  Dica: A letra foi sincronizada com sucesso. Salve para aplicar ao player.
                </span>
                <Button
                  onClick={() => handleSaveTranscription()}
                  disabled={tempLines.length === 0}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs h-11 rounded-xl shadow-lg flex items-center justify-center gap-1.5 cursor-pointer px-6 shrink-0"
                >
                  <Save size={13} />
                  Salvar Letra Sincronizada
                </Button>
              </div>
            )}
          </div>
        ) : transcriptionTab === 'adjust' ? (
          /* Aba de Ajuste Manual de Tempos e Frases */
          <LyricsAdjustPanel
            insertLineAtStart={insertLineAtStart}
            tempLines={tempLines}
            updateLineText={updateLineText}
            updateLineTranslation={updateLineTranslation}
            updateLineStartTimeDirectly={updateLineStartTimeDirectly}
            handlePlayFromTime={handlePlayFromTime}
            adjustLineTime={adjustLineTime}
            insertLineAfter={insertLineAfter}
            deleteLine={deleteLine}
            insertLineAtEnd={insertLineAtEnd}
            handleSaveTranscription={handleSaveTranscription}
          />
        ) : (
          /* Aba de Sincronia Manual Ativa (sync) */
          <LyricsSyncPanel
            tempLines={tempLines}
            syncingLineIdx={syncingLineIdx}
            formatTime={formatTime}
            handleNextSyncStamp={handleNextSyncStamp}
            undoLastStamp={undoLastStamp}
            handleSaveTranscription={handleSaveTranscription}
          />
        )}
      </div>
    );
  };

  // Rendering components
  const renderDashboard = () => {
    return (
      <KaraokeDashboard
        setActiveTab={setActiveTab}
        allTracks={allTracks}
        playlists={playlists}
        playlistCoverUrls={playlistCoverUrls}
        getGradientFromTitle={getGradientFromTitle}
        handleOpenTranscription={handleOpenTranscription}
        setIsEditingLyrics={setIsEditingLyrics}
        handlePlayTrack={handlePlayTrack}
      />
    );
  };

  const renderActiveStudio = () => {
    if (!activeTrack) return null;
    const isCinematic = transcriptionViewMode === 'playback';
    const showTranslationsInMode = showTranslation && !isCinematic;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-stretch flex-1 min-h-0 w-full animate-fadeIn">
        
        {/* COLUNA 1: Visualizador de Disco de Vinil (Esquerda) — Oculto em mobile ou Tela Cheia */}
        {!isFullscreenMode && (
          <VinylPanel
            playCount={playCount}
            canvasRef={canvasRef}
            isPlaying={isPlaying}
            playlistCoverUrls={playlistCoverUrls}
            activeTrack={activeTrack}
            getGradientFromTitle={getGradientFromTitle}
            lineScores={lineScores}
          />
        )}

        {/* COLUNA 2: Letras & Controles do Estúdio (Direita) */}
        <div className={`${isFullscreenMode ? 'lg:col-span-4' : 'lg:col-span-3'} flex flex-col h-full space-y-4`}>
          <ShadcnCard className="bg-card/40 backdrop-blur-md border border-border/50 p-5 rounded-2xl shadow-xl flex flex-col flex-1 h-full lg:h-[calc(100vh-180px)] lg:max-h-[calc(100vh-180px)] min-h-[400px] relative overflow-hidden">
            <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-[60px] pointer-events-none" />

            {/* Header Controls Wrapper */}
            <div className="flex flex-col gap-1 shrink-0 relative z-30">
              {/* Cabeçalho do Estúdio */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/40 shrink-0 relative z-10">
                <div className="flex items-center gap-3">
                  <button
                    onClick={isEditingLyrics ? () => setIsEditingLyrics(false) : handleCloseStudio}
                    className="p-1.5 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border border-border/40 bg-card/65 shadow-sm"
                    title={isEditingLyrics ? "Voltar ao Player" : "Voltar ao estúdio"}
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <div className="flex flex-col min-w-0">
                    <h3 className="text-xs font-black text-foreground truncate max-w-[200px] sm:max-w-xs">
                      {activeTrack.title}
                    </h3>
                    <p className="text-[9px] text-muted-foreground font-semibold truncate leading-normal">
                      Estudo e Prática
                    </p>
                  </div>
                </div>

                {/* Toggles de Estudo no Topo */}
                <StudioActions
                  setIsLoopingLine={setIsLoopingLine}
                  isLoopingLine={isLoopingLine}
                  setIsDictationMode={setIsDictationMode}
                  isDictationMode={isDictationMode}
                  handleOpenReadingExport={handleOpenReadingExport}
                  activeReadingText={activeReadingText}
                  setShowTranslation={setShowTranslation}
                  showTranslation={showTranslation}
                  isEditingLyrics={isEditingLyrics}
                  setIsEditingLyrics={setIsEditingLyrics}
                  setTranscriptionText={setTranscriptionText}
                  displayedLines={displayedLines}
                  setTempLines={setTempLines}
                  setSyncingLineIdx={setSyncingLineIdx}
                  setTranscriptionTab={setTranscriptionTab}
                  hasAnyTranscription={hasAnyTranscription}
                  setIsConfirmDeleteLyricsModalOpen={setIsConfirmDeleteLyricsModalOpen}
                  setIsFullscreenMode={setIsFullscreenMode}
                  isFullscreenMode={isFullscreenMode}
                />
              </div>

              {/* Barra de Seleção de Modos */}
              {!isEditingLyrics && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 pb-2 border-b border-border/20 shrink-0 relative z-10 animate-fadeIn">
                  <PracticeModeBar
                    setTranscriptionViewMode={setTranscriptionViewMode}
                    stopSpeechRecognition={stopSpeechRecognition}
                    setIsEditingLyrics={setIsEditingLyrics}
                    transcriptionViewMode={transcriptionViewMode}
                    isEditingLyrics={isEditingLyrics}
                    displayedLines={displayedLines}
                    activeTrack={activeTrack}
                    audioRef={audioRef}
                    setIsPlaying={setIsPlaying}
                    setIsShadowingOpen={setIsShadowingOpen}
                  />

                  {/* Dica de Modo & Vocal Controls */}
                  <PlaybackOptions
                    transcriptionViewMode={transcriptionViewMode}
                    toggleVocalReduction={toggleVocalReduction}
                    isVocalReductionActive={isVocalReductionActive}
                    activeTrack={activeTrack}
                    toggleIaInstrumental={toggleIaInstrumental}
                    isIaInstrumentalActive={isIaInstrumentalActive}
                    isProcessingCloudSeparation={isProcessingCloudSeparation}
                    cloudSeparationMessage={cloudSeparationMessage}
                    cloudSeparationProgress={cloudSeparationProgress}
                    handleStartCloudVocalSeparation={handleStartCloudVocalSeparation}
                  />
                </div>
              )}
            </div>

            {isEditingLyrics ? (
              renderTranscriptionPanel()
            ) : (
              /* Painel Central das Letras */
              <div className="flex-1 flex flex-col min-h-0 relative mt-3 pb-2">
                {/* Floating Feedback Balloons Global Overlay */}
                {transcriptionViewMode === 'pronunciation' && (
                  <div className="absolute inset-0 pointer-events-none z-40 overflow-hidden">
                    {feedbackBalloons.map(balloon => (
                      <div
                        key={balloon.id}
                        className={`absolute px-5 py-2.5 rounded-full text-xs sm:text-sm font-black text-white shadow-xl animate-float-balloon bg-gradient-to-r ${balloon.colorClass} select-none whitespace-nowrap`}
                        style={{
                          left: `calc(50% + ${balloon.xOffset}px)`,
                          bottom: '45%', // visual center of the card
                          transform: 'translateX(-50%)'
                        }}
                      >
                        {balloon.text}
                      </div>
                    ))}
                  </div>
                )}
                <div className="absolute top-0 left-0 right-0 h-8 bg-gradient-to-b from-card/30 to-transparent pointer-events-none z-10" />

              <div ref={scrollContainerRef} className="flex-1 overflow-y-auto no-scrollbar px-6 space-y-5 pt-8 pb-36 select-none relative">
                {transcriptionViewMode === 'reading' ? (
                  <ReadingLyrics
                    lines={displayedLines}
                    activeLineIdx={activeLineIdx}
                    activeLineRef={activeLineRef}
                    showTranslation={showTranslation}
                    onPlayFrom={handleScrub}
                    onTranslate={handleTranslateLyrics}
                  />
                ) : displayedLines
                  .map((line: any, idx: number) => ({ ...line, originalIdx: idx }))
                  .filter((line: any) => {
                    if (transcriptionViewMode === 'pronunciation') {
                      return line.originalIdx >= activeLineIdx && line.originalIdx <= activeLineIdx + 3;
                    }
                    return true;
                  })
                  .map((line: any) => {
                    const idx = line.originalIdx;
                    const isActive = activeLineIdx === idx;
                    
                    let cardStyles = 'border-transparent text-muted-foreground/60 hover:text-foreground hover:scale-[1.01] font-semibold';
                    if (isActive) {
                      if (isCinematic) {
                        cardStyles = 'bg-primary/[0.03] text-primary text-2xl sm:text-3xl font-black py-6 scale-105 drop-shadow-[0_0_12px_rgba(139,92,246,0.35)] border-primary/25 border';
                      } else if (transcriptionViewMode === 'pronunciation') {
                        cardStyles = 'bg-primary/10 text-primary scale-[1.03] font-black border-primary/35 shadow-md shadow-primary/15 ring-1 ring-primary/20';
                      } else {
                        cardStyles = 'bg-primary/5 text-primary scale-105 font-extrabold shadow-sm border-primary/20 shadow-primary/5';
                      }
                    } else {
                      if (isCinematic) {
                        cardStyles = 'opacity-20 scale-95 blur-[0.7px] border-transparent text-muted-foreground/40';
                      } else if (transcriptionViewMode === 'pronunciation') {
                        cardStyles = 'border-transparent text-muted-foreground/35 scale-[0.98] blur-[0.3px] hover:text-foreground hover:opacity-100 hover:scale-100 transition-all';
                      } else if (line.difficulty === 'hard') {
                        cardStyles = 'bg-rose-500/[0.03] border-rose-500/15 text-muted-foreground/75 hover:text-foreground font-semibold hover:border-rose-500/25';
                      } else if (line.difficulty === 'easy') {
                        cardStyles = 'bg-emerald-500/[0.02] border-emerald-500/15 text-muted-foreground/75 hover:text-foreground font-semibold hover:border-emerald-500/25';
                      }
                    }

                    return (
                    <div
                      key={line.id || idx}
                      ref={isActive ? activeLineRef : null}
                      onClick={() => handleScrub(line.startTime)}
                      className={`group relative text-center py-4 px-12 rounded-2xl transition-all duration-300 cursor-pointer border ${cardStyles}`}
                    >


                      {transcriptionViewMode === 'pronunciation' && lineScores[idx] !== undefined && (
                        <div className="absolute right-4 top-4 flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-md text-[9px] font-black">
                          <span>⭐ {lineScores[idx]}%</span>
                        </div>
                      )}

                      <p className={`transition-all ${isActive && !isCinematic ? 'text-sm sm:text-base' : ''}`}>
                        {isActive ? (
                          (() => {
                            const nextLine = displayedLines[idx + 1];
                            const endOfHighlight = (line.endTime !== undefined && line.endTime > line.startTime)
                              ? line.endTime
                              : (nextLine ? nextLine.startTime : duration);
                            return renderHighlightedText(line.text, line.startTime, endOfHighlight, line.words);
                          })()
                        ) : (
                          line.text
                        )}
                      </p>
                      {showTranslationsInMode && (
                        <p className={`text-[10px] sm:text-xs font-medium mt-1 leading-normal transition-opacity ${isActive ? 'text-primary/75' : 'text-muted-foreground/40'}`}>
                          {line.translation}
                        </p>
                      )}


                    </div>
                  );
                })}
              </div>

              <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-card/30 to-transparent pointer-events-none z-10" />

              {/* Pronunciation Feedback Panel */}
              {transcriptionViewMode === 'pronunciation' && (
                <PronunciationPanel
                  startSpeechRecognition={startSpeechRecognition}
                  isListeningSpeech={isListeningSpeech}
                  activeLineIdx={activeLineIdx}
                  displayedLines={displayedLines}
                  micCanvasRef={micCanvasRef}
                  speechWordDiffs={speechWordDiffs}
                  speechTranscript={speechTranscript}
                  displayedSimilarity={displayedSimilarity}
                  lineScores={lineScores}
                  missedWordItems={missedWordItems}
                />
              )}

            </div>
            )}
          </ShadcnCard>
        </div>
      </div>
    );
  };

  const missedWordItems = Object.values(missedWordsByLine)
    .flatMap(({ words, context }) => words.map(word => ({ front: word, context })))
    .filter((item, index, all) => all.findIndex(other => other.front === item.front) === index);

  const getProviderModalDetails = () => {
    switch (transcriptionProvider) {
      case 'openai':
        return {
          title: "Transcrição OpenAI Whisper",
          description: "O modelo Whisper na nuvem oficial da OpenAI está transcrevendo o áudio, e o Gemini traduzirá as frases para o português."
        };
      case 'groq':
        return {
          title: "Transcrição Groq Whisper (Veloz)",
          description: "A infraestrutura ultra-veloz da Groq está transcrevendo o áudio via Whisper, e o Gemini traduzirá as frases para o português."
        };
      case 'local':
        return {
          title: "Transcrição Whisper Local",
          description: "O modelo Whisper está rodando de forma 100% privada e local no seu navegador. O áudio é processado inteiramente no seu dispositivo."
        };
      case 'gemini':
      default:
        return {
          title: "Transcrição Inteligente Gemini",
          description: "A inteligência artificial do Google está analisando o áudio para segmentar, transcrever e traduzir cada frase automaticamente."
        };
    }
  };

  return (
    <div className={`space-y-6 w-full px-4 md:px-8 py-4 relative flex flex-col ${
      activeTrack 
        ? 'h-full max-h-full min-h-0 flex-1' 
        : 'min-h-[calc(100vh-100px)]'
    }`}>
      <style dangerouslySetInnerHTML={{ __html: `
        .custom-slider {
          -webkit-appearance: none;
          appearance: none;
          background: transparent;
        }
        .custom-slider::-webkit-slider-runnable-track {
          background: linear-gradient(
            to right,
            hsl(var(--primary)) var(--slider-fill, 0%),
            rgba(255, 255, 255, 0.08) var(--slider-fill, 0%)
          );
          height: 5px;
          border-radius: 9999px;
          transition: none;
        }
        .custom-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          background: hsl(var(--primary));
          width: 14px;
          height: 14px;
          border-radius: 9999px;
          margin-top: -4.5px;
          cursor: pointer;
          box-shadow: 0 0 10px hsl(var(--primary) / 0.6);
          transition: transform 0.1s ease, background 0.15s ease;
        }
        .custom-slider::-webkit-slider-thumb:hover {
          transform: scale(1.3);
          background: #ffffff;
        }
        .custom-slider::-moz-range-track {
          background: rgba(255, 255, 255, 0.08);
          height: 5px;
          border-radius: 9999px;
        }
        .custom-slider::-moz-range-progress {
          background: hsl(var(--primary));
          height: 5px;
          border-radius: 9999px;
        }
        .custom-slider::-moz-range-thumb {
          background: hsl(var(--primary));
          width: 14px;
          height: 14px;
          border: none;
          border-radius: 9999px;
          cursor: pointer;
          box-shadow: 0 0 10px hsl(var(--primary) / 0.6);
          transition: transform 0.1s ease;
        }
        .custom-slider::-moz-range-thumb:hover {
          transform: scale(1.3);
        }
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 20s linear infinite;
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}} />

      {/* Background glow decoration */}
      <div className="absolute top-20 right-10 w-72 h-72 bg-primary/10 rounded-full blur-[100px] pointer-events-none -z-10" />
      <div className="absolute bottom-10 left-10 w-72 h-72 bg-violet-500/5 rounded-full blur-[100px] pointer-events-none -z-10" />

      {activeTrack ? renderActiveStudio() : renderDashboard()}

      {/* Floating Bottom Fixed Player Bar */}
      {activeTrack && (
        <KaraokePlayerBar
          duration={duration}
          progress={progress}
          handleScrub={handleScrub}
          activeTrack={activeTrack}
          playlistCoverUrls={playlistCoverUrls}
          activeLineIdx={activeLineIdx}
          displayedLines={displayedLines}
          showTranslation={showTranslation}
          formatTime={formatTime}
          toggleVocalReduction={toggleVocalReduction}
          isVocalReductionActive={isVocalReductionActive}
          toggleIaInstrumental={toggleIaInstrumental}
          isIaInstrumentalActive={isIaInstrumentalActive}
          setIsLooping={setIsLooping}
          isLooping={isLooping}
          playbackSpeed={playbackSpeed}
          handleSpeedChange={handleSpeedChange}
          handlePrevTrack={handlePrevTrack}
          audioRef={audioRef}
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          handleNextTrack={handleNextTrack}
        />
      )}

      {/* Modal: Instruções da Sincronização Manual */}
      <SyncInstructionsDialog
        isSyncInstructionsOpen={isSyncInstructionsOpen}
        setIsSyncInstructionsOpen={setIsSyncInstructionsOpen}
        startManualSyncAfterConfirm={startManualSyncAfterConfirm}
      />

      {/* Modal: Transcrição em Andamento */}
      <TranscriptionProgressDialog
        isTranscribingAi={isTranscribingAi}
        getProviderModalDetails={getProviderModalDetails}
        transcribingPercent={transcribingPercent}
        transcribingProgress={transcribingProgress}
        isTranscribeCancelledRef={isTranscribeCancelledRef}
      />

      {/* Modal: Confirmação de Reinício de Transcrição */}
      <RestartSyncDialog
        isConfirmRestartModalOpen={isConfirmRestartModalOpen}
        setIsConfirmRestartModalOpen={setIsConfirmRestartModalOpen}
        handleStartAiTranscription={handleStartAiTranscription}
      />

      {/* Modal: Busca de Letra Sincronizada (LRCLIB) */}
      <LyricsSearchDialog
        isLyricsSearchOpen={isLyricsSearchOpen}
        setIsLyricsSearchOpen={setIsLyricsSearchOpen}
        lyricsQuery={lyricsQuery}
        setLyricsQuery={setLyricsQuery}
        handleSearchLyrics={handleSearchLyrics}
        isSearchingLyrics={isSearchingLyrics}
        lyricsSearchError={lyricsSearchError}
        lyricsResults={lyricsResults}
        handleApplyLyricsResult={handleApplyLyricsResult}
        formatTime={formatTime}
        duration={duration}
        hasSearchedLyrics={hasSearchedLyrics}
      />

      {/* Modal: Confirmação de Exclusão de Letra */}
      <DeleteLyricsDialog
        isConfirmDeleteLyricsModalOpen={isConfirmDeleteLyricsModalOpen}
        setIsConfirmDeleteLyricsModalOpen={setIsConfirmDeleteLyricsModalOpen}
        handleDeleteLyrics={handleDeleteLyrics}
      />

      {/* Modal: Ajuste Fino de Letra e Tradução */}
      <LyricsAdjustmentDialog
        isAdjustmentModalOpen={isAdjustmentModalOpen}
        setIsAdjustmentModalOpen={setIsAdjustmentModalOpen}
        pastedOriginalLyrics={pastedOriginalLyrics}
        setPastedOriginalLyrics={setPastedOriginalLyrics}
        handleAlignOriginalLyricsWithAi={handleAlignOriginalLyricsWithAi}
        handleAlignOriginalLyricsOffline={handleAlignOriginalLyricsOffline}
      />

      {linesToExport && activeTrack && (
        <ExportToReadingModal
          onClose={() => setLinesToExport(null)}
          onConfirm={handleExportToReading}
          defaultTitle={activeReadingText?.showInReadings ? activeReadingText.title : activeTrack.title}
          defaultCategory={activeReadingText?.category ?? 'music'}
          defaultTheme={activeReadingText?.theme}
          defaultCollectionId={activeReadingText?.showInReadings ? activeReadingText.collectionId : undefined}
          footerAction={activeReadingText?.showInReadings && (
            <button
              type="button"
              onClick={handleHideFromReadings}
              className="px-2 py-2 text-xs font-bold text-muted-foreground hover:text-destructive cursor-pointer transition-colors"
            >
              Ocultar das Leituras
            </button>
          )}
        >
          Você está exportando <span className="font-extrabold text-foreground">{linesToExport.length} frase(s)</span> de "{activeTrack.title}" para o módulo de leitura.
          {linesToExport.some(l => !l.translated) && (
            <> Sem tradução: {linesToExport.filter(l => !l.translated).length}, que o MyMemory traduz de graça em segundo plano.</>
          )}
        </ExportToReadingModal>
      )}

      {isShadowingOpen && activeTrack && displayedLines.length > 0 && (
        <ShadowingDialog
          lines={displayedLines}
          startIndex={activeLineIdx}
          playLine={(index, signal) => {
            const { startTime, endTime } = displayedLines[index];
            const next = displayedLines[index + 1]?.startTime;
            const end = endTime && endTime > startTime ? endTime : next && next > startTime ? next : startTime + 6;
            return playSegment(activeTrack.audioFile, startTime, end, playbackSpeed, signal);
          }}
          source="karaoke"
          onClose={() => setIsShadowingOpen(false)}
        />
      )}
    </div>
  );
};
