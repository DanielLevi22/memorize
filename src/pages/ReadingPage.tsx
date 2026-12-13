import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Plus, Volume2, HelpCircle, Eye, FolderOpen, FolderPlus, Upload } from 'lucide-react';
import { Button } from '../components/ui/button';
import { db } from '../db/db';
import type { ReadingText, ReadingCollection, Note, Card } from '../types';
import { toast } from 'sonner';
import { useAI } from '../services/ai/AIContext';
import { ReadingImportModal } from '../components/ReadingImportModal';
import { KeyboardShortcutCheatsheet } from '../components/KeyboardShortcutCheatsheet';
import { FloatingSelectionLookup } from '../components/FloatingSelectionLookup';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { ShadowingDialog } from '../components/ShadowingDialog';
import { getLineAudios } from '../utils/sceneAudio';
import { speakSentence } from '../utils/shadowing';
import { createImportJob, getRunningImportId, runImportInBackground } from '../utils/readingImport';
import { extractTextFromPdf, segmentTextManually, translateWithMyMemory } from '../utils/readingProcessor';
import { getWordLevenshteinDistance, diffWords, type DiffWord, getLevenshteinDistance, diffStrings, type DiffChar } from '../utils/srs';
import { syncNoteCards } from '../utils/siblings';
import { cleanString, stripHtmlTags } from '../utils/textClean';
import { isTextStudied } from '../utils/cefrLevelContent';
import { logPractice, setPracticeDone, usePracticeTime } from '../utils/practiceLog';
import { findLine, moveLine, patchLine, updateReadingLines } from '../utils/readingLines';
import type { DraftCard } from '../components/reading/types';
import { AddToDeckDialog } from '../components/reading/AddToDeckDialog';
import { AppendBlockDialog } from '../components/reading/AppendBlockDialog';
import { AppendSentenceForm } from '../components/reading/AppendSentenceForm';
import { CollectionHeader } from '../components/reading/CollectionHeader';
import { CollectionReadingCard } from '../components/reading/CollectionReadingCard';
import { CollectionsGrid } from '../components/reading/CollectionsGrid';
import { CreateCollectionDialog } from '../components/reading/CreateCollectionDialog';
import { DeleteCollectionDialog } from '../components/reading/DeleteCollectionDialog';
import { DeleteLineDialog } from '../components/reading/DeleteLineDialog';
import { DeleteReadingDialog } from '../components/reading/DeleteReadingDialog';
import { EditCollectionDialog } from '../components/reading/EditCollectionDialog';
import { EditReadingDialog } from '../components/reading/EditReadingDialog';
import { LineEditor } from '../components/reading/LineEditor';
import { LineRow } from '../components/reading/LineRow';
import { PdfShowcase } from '../components/reading/PdfShowcase';
import { ReaderHeader } from '../components/reading/ReaderHeader';
import { ReaderPlayerBar } from '../components/reading/ReaderPlayerBar';
import { ReaderToolbar } from '../components/reading/ReaderToolbar';
import { ReadingCard } from '../components/reading/ReadingCard';
import { SearchResults } from '../components/reading/SearchResults';
import { SpeakingPractice } from '../components/reading/SpeakingPractice';
import { TitleSuggestionDialog } from '../components/reading/TitleSuggestionDialog';
import { WritingPractice } from '../components/reading/WritingPractice';
import { ZenReaderHeader } from '../components/reading/ZenReaderHeader';

interface ReadingPageProps {
  geminiApiKey: string;
  ttsRate: number;
  ttsVoice: string;
  isZenMode: boolean;
  setIsZenMode: (zen: boolean) => void;
}

export const ReadingPage: React.FC<ReadingPageProps> = ({
  geminiApiKey,
  ttsRate,
  ttsVoice,
  isZenMode,
  setIsZenMode,
}) => {
  const { aiService, aiProvider, setAiProvider } = useAI();
  const readings = useLiveQuery(() => db.texts.orderBy('createdAt').reverse().filter(t => t.showInReadings !== false).toArray());
  const collections = useLiveQuery(() => db.readingCollections?.orderBy('createdAt').reverse().toArray()) || [];
  const decks = useLiveQuery(() => db.decks.orderBy('name').toArray()) || [];
  
  
  const [selectedTextId, setSelectedTextId] = useState<string | null>(() => {
    return localStorage.getItem('memorize_active_reading_id') || null;
  });

  useEffect(() => {
    if (selectedTextId) {
      localStorage.setItem('memorize_active_reading_id', selectedTextId);
    } else {
      localStorage.removeItem('memorize_active_reading_id');
    }
  }, [selectedTextId]);

  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [activeReaderTab, setActiveReaderTab] = useState<'lineByLine' | 'textAudio' | 'vitrine'>('lineByLine');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [copiedLineIdx, setCopiedLineIdx] = useState<number | null>(null);
  const [selectedLevelFilter, setSelectedLevelFilter] = useState<'all' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'>('all');
  const [selectedThemeFilter, setSelectedThemeFilter] = useState<string>('all');

  // Compute unique themes from all reading texts
  const availableThemes = React.useMemo(() => {
    const themes = new Set<string>();
    readings?.forEach(r => r.theme && themes.add(r.theme));
    return Array.from(themes).sort();
  }, [readings]);

  // Collection creation states
  const [isCreatingCollection, setIsCreatingCollection] = useState(false);
  const [newCollectionTitle, setNewCollectionTitle] = useState('');
  const [newCollectionDescription, setNewCollectionDescription] = useState('');
  const [textToDelete, setTextToDelete] = useState<string | null>(null);

  // Reading text editing states
  const [editingReading, setEditingReading] = useState<{ id: string; title: string; description?: string } | null>(null);
  const [editReadingTitle, setEditReadingTitle] = useState('');
  const [editReadingDescription, setEditReadingDescription] = useState('');

  // Collection editing states
  const [editingCollection, setEditingCollection] = useState<ReadingCollection | null>(null);
  const [editCollectionTitle, setEditCollectionTitle] = useState('');
  const [editCollectionDescription, setEditCollectionDescription] = useState('');

  // Collection deletion states
  const [deletingCollection, setDeletingCollection] = useState<ReadingCollection | null>(null);
  const [associatedReadingsCount, setAssociatedReadingsCount] = useState<number>(0);

  // Inside-text editor/importer states for empty lessons
  // Append sentence states
  const [appendOriginal, setAppendOriginal] = useState('');
  const [appendTranslated, setAppendTranslated] = useState('');
  const [isAppending, setIsAppending] = useState(false);

  // Append Block (PDF / Text / IA) states
  const [isAppendBlockModalOpen, setIsAppendBlockModalOpen] = useState(false);
  const [appendBlockOriginalText, setAppendBlockOriginalText] = useState('');
  const [appendBlockTranslatedText, setAppendBlockTranslatedText] = useState('');
  const [appendBlockMode, setAppendBlockMode] = useState<'manual' | 'gemini' | 'mymemory'>(() => {
    const key = localStorage.getItem('memorize_gemini_api_key') || '';
    return key.trim() ? 'gemini' : 'mymemory';
  });
  const [isShadowingOpen, setIsShadowingOpen] = useState(false);
  const [appendBlockIsProcessing, setAppendBlockIsProcessing] = useState(false);
  const [appendBlockErrorMsg, setAppendBlockErrorMsg] = useState('');
  const [appendBlockPdfBlob, setAppendBlockPdfBlob] = useState<Blob | null>(null);
  const [appendBlockIsPdfLoading, setAppendBlockIsPdfLoading] = useState(false);

  // Suggested Title states
  const [, setPdfSuggestedTitle] = useState<string | null>(null);
  const [pdfSuggestedTitleInput, setPdfSuggestedTitleInput] = useState('');
  const [isTitleSuggestionModalOpen, setIsTitleSuggestionModalOpen] = useState(false);

  // Selection phonetic lookup states
  const readerContainerRef = useRef<HTMLDivElement>(null);
  const isClickingTooltip = useRef(false);
  const [lookupText, setLookupText] = useState('');
  const [lookupPosition, setLookupPosition] = useState({ top: 0, left: 0 });
  const [isLookupVisible, setIsLookupVisible] = useState(false);

  // Search global
  const [searchQuery, setSearchQuery] = useState('');

  // Edit line
  const [editingLineIdx, setEditingLineIdx] = useState<number | null>(null);
  const [editLineOriginal, setEditLineOriginal] = useState('');
  const [editLineTranslated, setEditLineTranslated] = useState('');

  // Drag and drop reorder
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const dragSrcIdx = useRef<number | null>(null);

  // Add to deck
  const [isAddToDeckOpen, setIsAddToDeckOpen] = useState(false);
  const [addToDeckId, setAddToDeckId] = useState('');
  const [addToDeckNoteType, setAddToDeckNoteType] = useState<'basic' | 'reversed' | 'optional_reversed' | 'typing' | 'cloze' | 'listening'>('basic');
  const [selectedLineIdxs, setSelectedLineIdxs] = useState<Set<number>>(new Set());
  const [draftCards, setDraftCards] = useState<Record<number, DraftCard>>({});
  const [isAddingToDeck, setIsAddingToDeck] = useState(false);
  const [addToDeckSuccess, setAddToDeckSuccess] = useState('');

  // Delete line confirmation
  const [deletingLineIdx, setDeletingLineIdx] = useState<number | null>(null);

  // Fullscreen PDF Viewer state
  const [isFullscreenPdfOpen, setIsFullscreenPdfOpen] = useState(false);

  // Karaoke state
  const [activeCharIndex, setActiveCharIndex] = useState<number>(-1);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [showTranslation, setShowTranslation] = useState(false);

  // Click-to-reveal translation states
  const [hideActiveTranslation, setHideActiveTranslation] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('memorize_hide_active_translation') === 'true';
    }
    return false;
  });
  const [revealedLines, setRevealedLines] = useState<Set<number>>(new Set());

  // Toggleable grammar/context explanation tips state
  const [expandedTips, setExpandedTips] = useState<Record<number, boolean>>({});

  useEffect(() => {
    localStorage.setItem('memorize_hide_active_translation', String(hideActiveTranslation));
  }, [hideActiveTranslation]);

  // Reset revealed lines when active sentence changes
  useEffect(() => {
    setRevealedLines(new Set());
  }, [activeLineIdx]);

  // Reset expanded tips when text changes
  useEffect(() => {
    setExpandedTips({});
  }, [selectedTextId]);

  // Practice Mode states
  const [readingPracticeMode, setReadingPracticeMode] = useState<'none' | 'speaking' | 'writing'>('none');
  const isPronunciationMode = readingPracticeMode === 'speaking';
  const isWritingMode = readingPracticeMode === 'writing';
  const [isListeningSpeech, setIsListeningSpeech] = useState(false);
  const [speechTranscript, setSpeechTranscript] = useState('');
  const [speechSimilarity, setSpeechSimilarity] = useState<number | null>(null);
  const [speechIsCorrect, setSpeechIsCorrect] = useState<boolean | null>(null);
  const [speechWordDiffs, setSpeechWordDiffs] = useState<DiffWord[]>([]);
  const [speechTargetSnippet, setSpeechTargetSnippet] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const [selectedWordIndices, setSelectedWordIndices] = useState<Set<number>>(new Set());
  const [isDraggingSelection, setIsDraggingSelection] = useState(false);


  const handleWordMouseDown = (wordIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingSelection(true);
    setSelectedWordIndices(prev => {
      const next = new Set(prev);
      if (next.has(wordIndex) && next.size === 1) {
        next.delete(wordIndex);
      } else {
        next.add(wordIndex);
      }
      return next;
    });
  };

  const handleWordMouseEnter = (wordIndex: number) => {
    if (isDraggingSelection) {
      setSelectedWordIndices(prev => {
        const next = new Set(prev);
        next.add(wordIndex);
        return next;
      });
    }
  };

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      setIsDraggingSelection(false);
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, []);

  // Writing Mode states
  const [writingInput, setWritingInput] = useState('');
  const [writingCharDiffs, setWritingCharDiffs] = useState<DiffChar[]>([]);
  const [writingIsCorrect, setWritingIsCorrect] = useState<boolean | null>(null);
  
  const activeWordRef = useRef<HTMLSpanElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<any>(null);
  const currentWordIdxRef = useRef<number>(-1);
  const isPlayingRef = useRef(false);
  const receivedBoundaryRef = useRef(false);
  const sessionStartTime = useRef<number>(0);
  const readWordsSet = useRef<Set<string>>(new Set());
  const sessionMasteredCount = useRef<number>(0);
  const lastActiveLineIdxRef = useRef<number>(-1);
  const restoredRef = useRef<string | null>(null);

  const [zenTheme, setZenTheme] = useState<'default' | 'sepia' | 'dark-matte'>(() => {
    return (localStorage.getItem('memorize_zen_theme') as any) || 'default';
  });

  const handleSetZenTheme = (theme: 'default' | 'sepia' | 'dark-matte') => {
    setZenTheme(theme);
    localStorage.setItem('memorize_zen_theme', theme);
  };

  const selectedText = readings?.find((r) => r.id === selectedTextId) || null;

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  // Manage PDF Object URL for the Vitrine view
  useEffect(() => {
    if (selectedText?.pdfFile && activeReaderTab === 'vitrine') {
      const url = URL.createObjectURL(selectedText.pdfFile);
      setPdfUrl(url);
      return () => {
        URL.revokeObjectURL(url);
        setPdfUrl(null);
      };
    } else {
      setPdfUrl(null);
    }
  }, [selectedText, activeReaderTab]);

  // Monitor text selections for floating pronunciation lookup
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const tooltip = document.getElementById('floating-selection-lookup');
      if (tooltip && tooltip.contains(e.target as Node)) {
        isClickingTooltip.current = true;
      } else {
        isClickingTooltip.current = false;
      }
    };

    const handleSelectionChange = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        if (isClickingTooltip.current) return;
        setIsLookupVisible(false);
        return;
      }

      const text = selection.toString().trim();
      if (text.length > 0 && text.length < 60) {
        if (readerContainerRef.current && readerContainerRef.current.contains(selection.anchorNode)) {
          const range = selection.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          setLookupText(text);
          setLookupPosition({
            top: rect.top + window.scrollY - 8,
            left: rect.left + rect.width / 2 + window.scrollX
          });
          setIsLookupVisible(true);
        }
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [selectedTextId]);

  // Keyboard shortcuts for reading and karaoke
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Ignore if typing in input/textarea/editable
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        if (e.key === 'Escape' && editingLineIdx !== null) {
          setEditingLineIdx(null);
        }
        return;
      }

      if (!selectedText) return;

      // 2. Ignore reading shortcuts if currently editing
      if (editingLineIdx !== null) {
        if (e.key === 'Escape') {
          setEditingLineIdx(null);
        }
        return;
      }

      // 3. Handle specific shortcuts
      switch (e.code) {
        case 'Space': {
          e.preventDefault();
          togglePlayPause();
          break;
        }
        case 'ArrowDown': {
          e.preventDefault();
          if (e.altKey) {
            if (activeLineIdx >= 0 && activeLineIdx < selectedText.lines.length) {
              handleMoveLine(activeLineIdx, 'down');
            }
          } else {
            setActiveLineIdx(prev => {
              const nextIdx = prev + 1;
              if (nextIdx < selectedText.lines.length) {
                const el = document.getElementById(`line-card-${nextIdx}`);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
                return nextIdx;
              }
              return prev;
            });
          }
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          if (e.altKey) {
            if (activeLineIdx >= 0 && activeLineIdx < selectedText.lines.length) {
              handleMoveLine(activeLineIdx, 'up');
            }
          } else {
            setActiveLineIdx(prev => {
              const nextIdx = prev - 1;
              if (nextIdx >= 0) {
                const el = document.getElementById(`line-card-${nextIdx}`);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
                return nextIdx;
              }
              return prev;
            });
          }
          break;
        }
        case 'KeyD':
        case 'KeyM': {
          e.preventDefault();
          if (activeLineIdx >= 0 && activeLineIdx < selectedText.lines.length) {
            handleToggleMastered(activeLineIdx);
          }
          break;
        }
        case 'KeyE': {
          e.preventDefault();
          if (activeLineIdx >= 0 && activeLineIdx < selectedText.lines.length) {
            handleStartEditLine(activeLineIdx);
          }
          break;
        }
        case 'KeyR': {
          e.preventDefault();
          if (activeLineIdx >= 0) {
            const currentIdx = activeLineIdx;
            stopPlayback();
            setTimeout(() => {
              startFromSentence(currentIdx);
            }, 50);
          }
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedText, activeLineIdx, editingLineIdx]);


  // Compute character ranges for each line in the clean text
  const linesWithRanges = React.useMemo(() => {
    if (!selectedText) return [];
    let currentOffset = 0;
    return selectedText.lines.map((line, index) => {
      const start = currentOffset;
      const end = start + line.original.length;
      // Account for the space between sentences
      currentOffset = end + 1;
      return {
        index,
        line,
        start,
        end
      };
    });
  }, [selectedText]);

  // Vale com o texto na tela, ou tocando com a tela apagada
  usePracticeTime('reading', !!selectedTextId, () => document.visibilityState === 'visible' || isPlaying);

  // Telemetry session tracking & bookmarking
  useEffect(() => {
    if (selectedTextId) {
      sessionStartTime.current = Date.now();
      readWordsSet.current.clear();
      sessionMasteredCount.current = 0;
    }
    return () => {
      if (selectedTextId) {
        const duration = (Date.now() - sessionStartTime.current) / 1000;
        
        // Save session telemetry if duration >= 5s
        if (duration >= 5) {
          const readingId = selectedTextId;
          const wordsCount = readWordsSet.current.size;
          const masteredCount = sessionMasteredCount.current;
          
          db.readingSessions.add({
            id: crypto.randomUUID(),
            readingId,
            timestamp: Date.now(),
            duration: Math.round(duration),
            wordsRead: wordsCount,
            sentencesMastered: masteredCount
          }).catch(err => console.error('Erro ao salvar sessão de leitura:', err));
        }

        // Save page bookmark position (always save index if valid)
        if (lastActiveLineIdxRef.current >= 0) {
          db.texts.update(selectedTextId, { lastLineIndex: lastActiveLineIdxRef.current })
            .catch(err => console.error('Erro ao salvar marcador de página:', err));
        }
      }
    };
  }, [selectedTextId]);

  // Track last active line for bookmarking
  useEffect(() => {
    lastActiveLineIdxRef.current = activeLineIdx;
  }, [activeLineIdx]);

  // Backfill unique IDs for reading lines if they don't have them
  useEffect(() => {
    if (selectedTextId && selectedText) {
      const hasMissingId = selectedText.lines.some(l => !l.id);
      if (hasMissingId) {
        updateReadingLines(selectedTextId, lines => lines.map(l => ({ ...l, id: l.id || crypto.randomUUID() })), { touch: false })
          .catch(err => console.error('Erro ao migrar IDs de linha:', err));
      }
    }
  }, [selectedTextId, selectedText]);

  // Restore position from bookmark
  useEffect(() => {
    if (selectedTextId && selectedText) {
      if (restoredRef.current === selectedTextId) return;
      restoredRef.current = selectedTextId;

      const idx = selectedText.lastLineIndex;
      const targetIdx = (idx !== undefined && idx >= 0 && idx < selectedText.lines.length) ? idx : 0;
      setActiveLineIdx(targetIdx);
      if (linesWithRanges[targetIdx]) {
        setActiveCharIndex(linesWithRanges[targetIdx].start);
      }
      setTimeout(() => {
        const lineEl = document.querySelector(`[data-line-index="${targetIdx}"]`);
        lineEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 200);
    } else if (!selectedTextId) {
      restoredRef.current = null;
      setActiveLineIdx(-1);
      setActiveCharIndex(-1);
    }
  }, [selectedTextId, selectedText, linesWithRanges]);

  // Migrate standalone texts to the first available collection (or create one)
  useEffect(() => {
    const migrateStandaloneTexts = async () => {
      try {
        const standalone = await db.texts.filter(r => r.showInReadings !== false && !r.collectionId).toArray();
        if (standalone.length === 0) return;

        let targetCollectionId = '';
        const existingCollections = await db.readingCollections.toArray();
        
        if (existingCollections.length > 0) {
          // Use the oldest/first collection
          const sorted = existingCollections.sort((a, b) => a.createdAt - b.createdAt);
          targetCollectionId = sorted[0].id;
        } else {
          // Create a default collection
          const id = typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : Math.random().toString(36).substring(2, 15);
          
          await db.readingCollections.add({
            id,
            title: 'Biblioteca Geral',
            description: 'Coleção criada para agrupar seus textos existentes.',
            createdAt: Date.now(),
            updatedAt: Date.now()
          });
          targetCollectionId = id;
        }

        // Update all standalone texts
        for (const reading of standalone) {
          await db.texts.update(reading.id, { collectionId: targetCollectionId });
        }
        console.log(`Migrados ${standalone.length} textos para a coleção ${targetCollectionId}`);
      } catch (error) {
        console.error('Erro na migração de textos avulsos:', error);
      }
    };

    if (readings) {
      migrateStandaloneTexts();
    }
  }, [readings]);

  // Track words read based on activeLineIdx
  useEffect(() => {
    if (selectedText && activeLineIdx >= 0 && linesWithRanges[activeLineIdx]) {
      const words = linesWithRanges[activeLineIdx].line.original.split(/\s+/).filter(Boolean);
      words.forEach((_, i) => {
        readWordsSet.current.add(`${activeLineIdx}-${i}`);
      });
    }
  }, [activeLineIdx, linesWithRanges, selectedText]);

  // Find active line index based on character index
  useEffect(() => {
    if (isPlaying && selectedText && linesWithRanges.length > 0 && activeCharIndex >= 0) {
      const activeIdx = linesWithRanges.findIndex(
        ({ start, end }) => activeCharIndex >= start && activeCharIndex < end
      );
      if (activeIdx >= 0) {
        setActiveLineIdx(activeIdx);
      }
    }
  }, [activeCharIndex, linesWithRanges, selectedText, isPlaying]);

  // Auto-scroll active line smoothly
  useEffect(() => {
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setSelectedWordIndices(new Set());
  }, [activeLineIdx]);

  // Frases guardadas pela extensão podem ter a voz do personagem
  const lineAudios = useLiveQuery(() => getLineAudios(selectedText?.lines ?? []), [selectedText]);
  const originalRef = useRef<HTMLAudioElement | null>(null);
  const originalTextRef = useRef('');

  const silence = () => {
    window.speechSynthesis?.cancel();
    const audio = originalRef.current;
    originalRef.current = null;
    if (!audio) return;
    audio.onended = audio.onerror = null;
    audio.pause();
    URL.revokeObjectURL(audio.src);
  };

  /** Toca a voz original da frase, se houver. Se o aparelho não conseguir tocar, `onFail` usa a voz sintética. */
  const playOriginal = (text: string, onEnd: () => void, onFail: () => void): boolean => {
    const blob = lineAudios?.get(text);
    if (!blob) return false;
    const audio = new Audio(URL.createObjectURL(blob));
    originalRef.current = audio;
    originalTextRef.current = text;
    const finish = (next: () => void) => {
      if (originalRef.current !== audio) return;
      silence();
      next();
    };
    audio.playbackRate = playbackSpeed;
    audio.onended = () => finish(onEnd);
    audio.onerror = () => finish(onFail);
    audio.play().catch((err: DOMException) => { if (err.name !== 'AbortError') finish(onFail); });
    return true;
  };

  // Stop TTS and clear timer on unmount or view/lesson change
  useEffect(() => {
    return () => {
      isPlayingRef.current = false;
      silence();
      clearTimeout(timerRef.current);
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) {}
      }
      setReadingPracticeMode('none');
      setIsListeningSpeech(false);
      setSpeechTranscript('');
      setSpeechSimilarity(null);
      setSpeechIsCorrect(null);
      setSpeechWordDiffs([]);
      setSpeechTargetSnippet(null);
      setSelectedWordIndices(new Set());

      // Reset writing states
      setWritingInput('');
      setWritingCharDiffs([]);
      setWritingIsCorrect(null);
    };
  }, [selectedTextId, activeReaderTab]);

  const speakText = (text: string, synthetic = false) => {
    silence();
    if (!synthetic && playOriginal(text, () => {}, () => speakText(text, true))) return;
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'en-US';
    utt.rate = playbackSpeed * ttsRate;
    if (ttsVoice) {
      const voices = window.speechSynthesis?.getVoices() ?? [];
      const matched = voices.find((v) => v.name === ttsVoice);
      if (matched) { utt.voice = matched; utt.lang = matched.lang; }
    }
    window.speechSynthesis?.speak(utt);
  };

  const speakSentenceOrSelection = (lineText: string) => {
    const rawOriginal = stripHtmlTags(lineText);
    const sentenceWords: string[] = [];
    const regex = /\S+/g;
    let match;
    while ((match = regex.exec(rawOriginal)) !== null) {
      sentenceWords.push(match[0]);
    }
    const hasSnippetSelection = selectedWordIndices.size > 0;
    const selectedSnippetWords = Array.from(selectedWordIndices)
      .sort((a, b) => a - b)
      .map(idx => sentenceWords[idx]);
    const speakTargetText = hasSnippetSelection ? selectedSnippetWords.join(' ') : lineText;
    speakText(speakTargetText);
  };

  const playSuccessChime = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      
      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.15, start + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        
        osc.start(start);
        osc.stop(start + duration);
      };
      
      const now = ctx.currentTime;
      playTone(523.25, now, 0.4); // C5
      playTone(659.25, now + 0.12, 0.5); // E5
    } catch (e) {
      console.error("Web Audio API not supported or blocked:", e);
    }
  };

  const shadowingLines = React.useMemo(
    () => (selectedText?.lines ?? []).map(l => ({ text: stripHtmlTags(l.original), translation: l.translated })),
    [selectedText]
  );

  const openShadowing = () => {
    stopPlayback();
    setIsShadowingOpen(true);
  };

  const togglePronunciationMode = () => {
    if (isPronunciationMode) {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) {}
      }
      setReadingPracticeMode('none');
      setIsListeningSpeech(false);
      setSpeechTranscript('');
      setSpeechSimilarity(null);
      setSpeechIsCorrect(null);
      setSpeechWordDiffs([]);
      setSpeechTargetSnippet(null);
      setSelectedWordIndices(new Set());
    } else {
      stopPlayback();
      setReadingPracticeMode('speaking');
      if (activeLineIdx < 0) {
        setActiveLineIdx(0);
      }
    }
  };

  const handleStartSpeechRecognition = (targetIndexOverride?: number) => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Reconhecimento de voz não é suportado neste navegador. Use o Chrome ou Edge.");
      return;
    }

    if (isListeningSpeech) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
      return;
    }

    const targetIdx = targetIndexOverride !== undefined ? targetIndexOverride : activeLineIdx;

    if (!selectedText || targetIdx < 0 || targetIdx >= selectedText.lines.length) {
      toast.error("Por favor, selecione uma frase para ler.");
      return;
    }

    const currentLine = selectedText.lines[targetIdx];
    const rawExpected = stripHtmlTags(currentLine.original);

    // Reconstruct target expected based on clicked word indices if there is any selection
    const sentenceWords: string[] = [];
    const regex = /\S+/g;
    let match;
    while ((match = regex.exec(rawExpected)) !== null) {
      sentenceWords.push(match[0]);
    }

    const hasSnippetSelection = selectedWordIndices.size > 0;
    const selectedSnippetWords = Array.from(selectedWordIndices)
      .sort((a, b) => a - b)
      .map(idx => sentenceWords[idx]);
    const targetExpected = hasSnippetSelection ? selectedSnippetWords.join(' ') : rawExpected;

    setIsListeningSpeech(true);
    setSpeechTranscript('');
    setSpeechSimilarity(null);
    setSpeechIsCorrect(null);
    setSpeechWordDiffs([]);
    setSpeechTargetSnippet(hasSnippetSelection ? targetExpected : null);

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        const resultText = event.results[0][0].transcript;
        setSpeechTranscript(resultText);

        const cleanTyped = cleanString(resultText);
        const cleanExpected = cleanString(targetExpected);

        const spokenWords = cleanTyped.split(/\s+/).filter(Boolean);
        const expectedWords = cleanExpected.split(/\s+/).filter(Boolean);

        let correct = false;
        let similarity = 0;
        if (spokenWords.length > 0 && expectedWords.length > 0) {
          const wordDist = getWordLevenshteinDistance(spokenWords, expectedWords);
          const maxWords = Math.max(spokenWords.length, expectedWords.length);
          similarity = Math.max(0, 1 - wordDist / maxWords) * 100;
          correct = similarity >= 80;
        } else {
          correct = cleanTyped === cleanExpected;
          similarity = correct ? 100 : 0;
        }

        const diff = diffWords(resultText, targetExpected);
        setSpeechWordDiffs(diff);
        void logPractice('pronunciation', 1, targetExpected);
        setSpeechSimilarity(similarity);
        setSpeechIsCorrect(correct);

        if (correct) {
          playSuccessChime();

          if (!hasSnippetSelection) {
            if (!currentLine.mastered) {
              handleToggleMastered(targetIdx);
            }

            setTimeout(() => {
              setActiveLineIdx(prev => {
                const nextIdx = prev + 1;
                if (nextIdx < selectedText.lines.length) {
                  setSpeechTranscript('');
                  setSpeechSimilarity(null);
                  setSpeechIsCorrect(null);
                  setSpeechWordDiffs([]);
                  setSpeechTargetSnippet(null);

                  setTimeout(() => {
                    const el = document.getElementById(`line-card-${nextIdx}`);
                    if (el) {
                      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                    handleStartSpeechRecognition(nextIdx);
                  }, 100);

                  return nextIdx;
                } else {
                  toast.success("Parabéns! Você concluiu a leitura e pronúncia de todas as frases do texto!");
                  return prev;
                }
              });
            }, 1500);
          }
        }
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event);
        setIsListeningSpeech(false);
      };

      recognition.onend = () => {
        setIsListeningSpeech(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (error) {
      console.error("Failed to start speech recognition:", error);
      setIsListeningSpeech(false);
    }
  };

  const startSentenceTimer = (index: number, wordOffset = 0) => {
    clearTimeout(timerRef.current);
    if (!selectedText || linesWithRanges.length === 0 || index >= linesWithRanges.length) return;

    const lr = linesWithRanges[index];
    const startCharOffset = lr.start;

    const words: { word: string; start: number; end: number }[] = [];
    const regex = /\S+/g;
    let match;
    while ((match = regex.exec(lr.line.original)) !== null) {
      words.push({
        word: match[0],
        start: startCharOffset + match.index,
        end: startCharOffset + match.index + match[0].length
      });
    }

    const playNext = (wIdx: number) => {
      if (!isPlayingRef.current) return;
      if (wIdx >= words.length) {
        return;
      }

      currentWordIdxRef.current = wIdx;
      const word = words[wIdx];
      setActiveCharIndex(word.start);

      // Speed calibrated for standard TTS rate
      const charDuration = 24;
      const baseDuration = 150;
      const duration = ((word.word.length * charDuration) + baseDuration) / (playbackSpeed * ttsRate);

      timerRef.current = setTimeout(() => {
        playNext(wIdx + 1);
      }, duration);
    };

    playNext(wordOffset);
  };

  const startFromSentence = (index: number, synthetic = false) => {
    silence();
    clearTimeout(timerRef.current);
    if (!selectedText || linesWithRanges.length === 0 || index >= linesWithRanges.length) return;

    currentWordIdxRef.current = 0;
    receivedBoundaryRef.current = false;

    const lr = linesWithRanges[index];
    const sentenceText = lr.line.original;
    const startCharOffset = lr.start;

    // Tokenize words for this sentence
    const words: { word: string; start: number; end: number }[] = [];
    const regex = /\S+/g;
    let match;
    while ((match = regex.exec(sentenceText)) !== null) {
      words.push({
        word: match[0],
        start: startCharOffset + match.index,
        end: startCharOffset + match.index + match[0].length
      });
    }

    const goOn = () => {
      if (!isPlayingRef.current) return;
      if (activeReaderTab !== 'lineByLine' && index + 1 < linesWithRanges.length) startFromSentence(index + 1);
      else stopPlayback();
    };

    if (!synthetic && playOriginal(sentenceText, goOn, () => startFromSentence(index, true))) {
      // A gravação não informa a palavra de cada instante: o destaque fica na frase
      setActiveCharIndex(-1);
      setActiveLineIdx(index);
      setIsPlaying(true);
      isPlayingRef.current = true;
      return;
    }

    const utt = new SpeechSynthesisUtterance(sentenceText);
    utt.lang = 'en-US';
    utt.rate = playbackSpeed * ttsRate;
    
    if (ttsVoice) {
      const voices = window.speechSynthesis?.getVoices() ?? [];
      const matched = voices.find((v) => v.name === ttsVoice);
      if (matched) { utt.voice = matched; utt.lang = matched.lang; }
    }

    utt.onboundary = (event) => {
      if (event.name === 'word') {
        receivedBoundaryRef.current = true;
        clearTimeout(timerRef.current);

        // Find the tokenized word matching event.charIndex
        const word = words.find(w => {
          const localStart = w.start - startCharOffset;
          const localEnd = w.end - startCharOffset;
          return event.charIndex >= localStart && event.charIndex < localEnd;
        }) || words.find(w => {
          const localStart = w.start - startCharOffset;
          return event.charIndex <= localStart;
        });

        if (word) {
          setActiveCharIndex(word.start);
          currentWordIdxRef.current = words.indexOf(word);
        }
      }
    };

    utt.onstart = () => {
      if (!isPlayingRef.current) {
        window.speechSynthesis?.pause();
        return;
      }
      setIsPlaying(true);
      setActiveLineIdx(index);

      // Start fallback timer after 350ms if no boundaries were received
      timerRef.current = setTimeout(() => {
        if (!receivedBoundaryRef.current) {
          startSentenceTimer(index, 0);
        }
      }, 350);
    };

    utt.onend = goOn;

    utt.onerror = () => {
      stopPlayback();
    };

    setIsPlaying(true);
    isPlayingRef.current = true;
    window.speechSynthesis?.speak(utt);
  };

  // Restart playback if speed changes during playback
  useEffect(() => {
    if (isPlaying) {
      const startIdx = activeLineIdx >= 0 ? activeLineIdx : 0;
      startFromSentence(startIdx);
    }
  }, [playbackSpeed]);

  const togglePlayPause = () => {
    if (isPronunciationMode) {
      handleStartSpeechRecognition();
      return;
    }
    if (isWritingMode) {
      if (activeLineIdx >= 0 && selectedText) {
        speakText(selectedText.lines[activeLineIdx].original);
      }
      return;
    }
    if (isPlaying) {
      // Pausar a voz sintética sem nada na fila prenderia a próxima frase
      if (originalRef.current) originalRef.current.pause();
      else window.speechSynthesis?.pause();
      clearTimeout(timerRef.current);
      isPlayingRef.current = false;
      setIsPlaying(false);
    } else if (originalRef.current?.paused && linesWithRanges[activeLineIdx]?.line.original === originalTextRef.current) {
      isPlayingRef.current = true;
      setIsPlaying(true);
      void originalRef.current.play();
    } else if (window.speechSynthesis?.paused) {
      isPlayingRef.current = true;
      setIsPlaying(true);
      window.speechSynthesis?.resume();
      if (!receivedBoundaryRef.current && activeLineIdx >= 0) {
        startSentenceTimer(activeLineIdx, currentWordIdxRef.current);
      }
    } else if (selectedText) {
      const startIdx = activeLineIdx >= 0 ? activeLineIdx : 0;
      startFromSentence(startIdx);
    }
  };

  const stopPlayback = () => {
    if (isPronunciationMode) {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) {}
      }
      setIsListeningSpeech(false);
      setSpeechTranscript('');
      setSpeechSimilarity(null);
      setSpeechIsCorrect(null);
      setSpeechWordDiffs([]);
      setSpeechTargetSnippet(null);
      setSelectedWordIndices(new Set());
      return;
    }
    if (isWritingMode) {
      silence();
      clearTimeout(timerRef.current);
      setIsPlaying(false);
      setWritingInput('');
      setWritingCharDiffs([]);
      setWritingIsCorrect(null);
      return;
    }
    isPlayingRef.current = false;
    silence();
    clearTimeout(timerRef.current);
    setActiveCharIndex(-1);
    setIsPlaying(false);
    currentWordIdxRef.current = -1;
  };

  const handleCheckWritingPracticeAnswer = () => {
    if (!selectedText || activeLineIdx < 0) return;
    const currentLine = selectedText.lines[activeLineIdx];
    const expected = stripHtmlTags(currentLine.original);

    const cleanTyped = cleanString(writingInput);
    const cleanExpected = cleanString(expected);

    const dist = getLevenshteinDistance(cleanTyped, cleanExpected);
    const maxLen = Math.max(cleanTyped.length, cleanExpected.length);
    const similarity = maxLen > 0 ? Math.max(0, 1 - dist / maxLen) * 100 : (cleanTyped === cleanExpected ? 100 : 0);

    const isCorrect = similarity >= 90;
    
    const diff = diffStrings(writingInput, expected);
    setWritingCharDiffs(diff);
    setWritingIsCorrect(isCorrect);
    if (writingInput.trim()) void logPractice('writing', 1, expected);

    if (isCorrect) {
      playSuccessChime();

      if (!currentLine.mastered) {
        handleToggleMastered(activeLineIdx);
      }

      setTimeout(() => {
        setActiveLineIdx(prev => {
          const nextIdx = prev + 1;
          if (nextIdx < selectedText.lines.length) {
            setWritingInput('');
            setWritingCharDiffs([]);
            setWritingIsCorrect(null);

            setTimeout(() => {
              const el = document.getElementById(`line-card-${nextIdx}`);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
              const nextInput = document.getElementById(`writing-input-${nextIdx}`);
              if (nextInput) {
                nextInput.focus();
              }
              speakText(selectedText.lines[nextIdx].original);
            }, 100);

            return nextIdx;
          } else {
            toast.success("Parabéns! Você concluiu a escrita de todas as frases do texto!");
            return prev;
          }
        });
      }, 1500);
    }
  };

  const handleRevealWritingAnswer = () => {
    if (!selectedText || activeLineIdx < 0) return;
    const currentLine = selectedText.lines[activeLineIdx];
    const expected = stripHtmlTags(currentLine.original);
    
    const diff = diffStrings("", expected);
    setWritingCharDiffs(diff);
    setWritingIsCorrect(false);
  };

  const handleNextWritingSentence = () => {
    if (!selectedText || activeLineIdx < 0) return;
    const nextIdx = activeLineIdx + 1;
    if (nextIdx < selectedText.lines.length) {
      setWritingInput('');
      setWritingCharDiffs([]);
      setWritingIsCorrect(null);
      setActiveLineIdx(nextIdx);
      setTimeout(() => {
        const el = document.getElementById(`line-card-${nextIdx}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        const nextInput = document.getElementById(`writing-input-${nextIdx}`);
        if (nextInput) {
          nextInput.focus();
        }
        speakText(selectedText.lines[nextIdx].original);
      }, 100);
    } else {
      toast.success("Parabéns! Você concluiu a escrita de todas as frases do texto!");
    }
  };

  const handleSaveReading = async (reading: ReadingText) => {
    await db.texts.put(reading);
  };

  const handleDeleteReading = (id: string) => {
    setTextToDelete(id);
  };

  const confirmDeleteReading = async () => {
    if (textToDelete) {
      await db.texts.delete(textToDelete);
      if (selectedTextId === textToDelete) setSelectedTextId(null);
      setTextToDelete(null);
      toast.success("Texto excluído com sucesso!");
    }
  };

  const handleOpenEditReading = (e: React.MouseEvent, reading: ReadingText) => {
    e.stopPropagation();
    setEditingReading({ id: reading.id, title: reading.title, description: reading.description });
    setEditReadingTitle(reading.title);
    setEditReadingDescription(reading.description || '');
  };

  const handleSaveEditReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReading || !editReadingTitle.trim()) return;
    await db.texts.update(editingReading.id, {
      title: editReadingTitle.trim(),
      description: editReadingDescription.trim() || undefined,
      updatedAt: Date.now()
    });
    toast.success('Texto atualizado!');
    setEditingReading(null);
  };

  const handleCreateCollection = async () => {
    if (!newCollectionTitle.trim()) return;
    const id = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2, 15);
    await db.readingCollections.add({
      id,
      title: newCollectionTitle.trim(),
      description: newCollectionDescription.trim() || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    setNewCollectionTitle('');
    setNewCollectionDescription('');
    setIsCreatingCollection(false);
  };

  const handleOpenEditCollection = (e: React.MouseEvent, collection: ReadingCollection) => {
    e.stopPropagation();
    setEditingCollection(collection);
    setEditCollectionTitle(collection.title);
    setEditCollectionDescription(collection.description || '');
  };

  const handleSaveEditCollection = async () => {
    if (!editingCollection || !editCollectionTitle.trim()) return;
    await db.readingCollections.update(editingCollection.id, {
      title: editCollectionTitle.trim(),
      description: editCollectionDescription.trim() || undefined,
      updatedAt: Date.now()
    });
    setEditingCollection(null);
  };

  const handleOpenDeleteCollection = async (e: React.MouseEvent, collection: ReadingCollection) => {
    e.stopPropagation();
    const count = readings ? readings.filter(r => r.collectionId === collection.id).length : 0;
    setAssociatedReadingsCount(count);
    setDeletingCollection(collection);
  };

  const handleDeleteCollection = async (cascade: boolean) => {
    if (!deletingCollection) return;
    const id = deletingCollection.id;
    if (cascade) {
      const associated = readings ? readings.filter(r => r.collectionId === id) : [];
      for (const r of associated) {
        await db.texts.delete(r.id);
      }
    } else {
      const associated = readings ? readings.filter(r => r.collectionId === id) : [];
      for (const r of associated) {
        await db.texts.update(r.id, { collectionId: undefined });
      }
    }
    await db.readingCollections.delete(id);
    setDeletingCollection(null);
    if (selectedCollectionId === id) {
      setSelectedCollectionId(null);
    }
  };
  const handleAppendSentence = async () => {
    if (!selectedText || !appendOriginal.trim()) return;
    const newSentence = {
      id: crypto.randomUUID(),
      original: appendOriginal.trim(),
      translated: appendTranslated.trim(),
      highlights: [],
      mastered: false
    };
    await updateReadingLines(selectedText.id, lines => [...lines, newSentence], { syncFullText: true });

    setAppendOriginal('');
    setAppendTranslated('');
    setIsAppending(false);
  };

  const handleAppendBlockPdfUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setAppendBlockErrorMsg('Por favor, selecione um arquivo PDF.');
      return;
    }
    setAppendBlockIsPdfLoading(true);
    setAppendBlockErrorMsg('');
    try {
      const text = await extractTextFromPdf(file);
      if (!text.trim()) {
        setAppendBlockErrorMsg('Não foi possível extrair texto do PDF.');
        return;
      }
      setAppendBlockOriginalText(text);
      setAppendBlockPdfBlob(file);

      // Tentar obter a primeira linha não vazia do texto
      const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      let suggested = '';
      if (lines.length > 0) {
        // Encontra a primeira linha com tamanho razoável (ex: entre 3 e 80 caracteres)
        for (const line of lines) {
          if (line.length > 2 && line.length < 80) {
            // Se a linha não começar com números de página ou caracteres de layout típicos
            if (!/^(page|pág|p\.)\s*\d+/i.test(line) && !/^\d+$/i.test(line)) {
              suggested = line;
              break;
            }
          }
        }
      }
      if (!suggested) {
        // Se não encontrar no texto, usa o nome do arquivo limpo
        const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        suggested = nameWithoutExt.replace(/[_-]/g, ' ').trim();
      }

      if (suggested) {
        setPdfSuggestedTitle(suggested);
        setPdfSuggestedTitleInput(suggested);
        setIsTitleSuggestionModalOpen(true);
      }
    } catch (err: any) {
      setAppendBlockErrorMsg(`Erro ao processar PDF: ${err.message || 'Erro desconhecido'}`);
    } finally {
      setAppendBlockIsPdfLoading(false);
    }
  };

  const handleConfirmSuggestedTitle = async () => {
    if (!selectedTextId || !pdfSuggestedTitleInput.trim()) return;
    try {
      await db.texts.update(selectedTextId, {
        title: pdfSuggestedTitleInput.trim(),
        updatedAt: Date.now()
      });
      toast.success('Título do texto atualizado com sucesso!');
    } catch (err: any) {
      toast.error(`Erro ao atualizar o título: ${err.message}`);
    } finally {
      setIsTitleSuggestionModalOpen(false);
      setPdfSuggestedTitle(null);
      setPdfSuggestedTitleInput('');
    }
  };

  const handleAppendBlockProcess = async () => {
    if (!selectedText || !appendBlockOriginalText.trim()) return;
    setAppendBlockErrorMsg('');
    setAppendBlockIsProcessing(true);
    
    try {
      if (appendBlockMode !== 'manual') {
        if (appendBlockMode === 'gemini' && aiProvider !== 'ollama' && !geminiApiKey.trim()) {
          throw new Error('Inteligência Artificial não configurada nas Configurações.');
        }
        if (getRunningImportId()) {
          throw new Error('Já existe uma importação em andamento. Aguarde ela terminar.');
        }
        const jobId = await createImportJob({
          textId: selectedText.id,
          mode: appendBlockMode,
          sourceText: appendBlockOriginalText,
          provider: aiProvider,
          pdfFile: appendBlockPdfBlob || undefined
        });
        void runImportInBackground(jobId, aiService);
        closeAppendBlockModal();
        toast.info('Importação iniciada. Você pode usar outras telas enquanto ela roda.');
        return;
      }

      const newLines = segmentTextManually(appendBlockOriginalText, appendBlockTranslatedText);
      const currentRaw = selectedText.rawPdfText || '';
      const updatedRaw = currentRaw ? `${currentRaw}\n\n${appendBlockOriginalText.trim()}` : appendBlockOriginalText.trim();
      const pdfFileToSave = appendBlockPdfBlob || selectedText.pdfFile;
      
      await db.texts.update(selectedText.id, {
        rawPdfText: updatedRaw || undefined,
        pdfFile: pdfFileToSave || undefined
      });
      await updateReadingLines(selectedText.id, lines => [...lines, ...newLines], { syncFullText: true });
      
      closeAppendBlockModal();
    } catch (err: any) {
      setAppendBlockErrorMsg(err.message || 'Erro ao processar e anexar o texto.');
    } finally {
      setAppendBlockIsProcessing(false);
    }
  };

  const closeAppendBlockModal = () => {
    setIsAppendBlockModalOpen(false);
    setAppendBlockOriginalText('');
    setAppendBlockTranslatedText('');
    setAppendBlockPdfBlob(null);
    setAppendBlockErrorMsg('');
    setAppendBlockIsProcessing(false);
  };

  // ── Edit line handlers ──────────────────────────────────────
  const handleStartEditLine = (idx: number) => {
    if (!selectedText) return;
    setEditingLineIdx(idx);
    setEditLineOriginal(selectedText.lines[idx].original);
    setEditLineTranslated(selectedText.lines[idx].translated);
  };

  const handleSaveEditLine = async () => {
    if (!selectedText || editingLineIdx === null) return;
    const line = selectedText.lines[editingLineIdx];
    await updateReadingLines(selectedText.id, lines => patchLine(lines, line, editingLineIdx, {
      original: editLineOriginal.trim(),
      translated: editLineTranslated.trim(),
    }));
    setEditingLineIdx(null);
    setEditLineOriginal('');
    setEditLineTranslated('');
  };

  const handleDeleteLine = async (idx: number) => {
    if (!selectedText) return;
    const line = selectedText.lines[idx];
    await updateReadingLines(selectedText.id, lines => {
      const at = findLine(lines, line, idx);
      return lines.filter((_, i) => i !== at);
    });
    // Frase minerada em um desafio: sem esta marca, ela voltaria ao completar o texto do episódio
    if (line?.id) await db.minedSentences.update(line.id, { removedFromText: true, updatedAt: Date.now() });
    if (editingLineIdx === idx) setEditingLineIdx(null);
  };

  // ── Drag-and-drop handlers ──────────────────────────────────
  const handleDragStart = (idx: number) => {
    dragSrcIdx.current = idx;
  };

  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    setDragOverIdx(idx);
  };

  const handleDrop = async (e: React.DragEvent, dropIdx: number) => {
    e.preventDefault();
    setDragOverIdx(null);
    if (!selectedText || dragSrcIdx.current === null || dragSrcIdx.current === dropIdx) return;
    const fromIdx = dragSrcIdx.current;
    const moved = selectedText.lines[fromIdx];
    const target = selectedText.lines[dropIdx];
    dragSrcIdx.current = null;
    await updateReadingLines(selectedText.id, lines =>
      moveLine(lines, findLine(lines, moved, fromIdx), findLine(lines, target, dropIdx)));
  };

  const handleDragEnd = () => {
    setDragOverIdx(null);
    dragSrcIdx.current = null;
  };

  const handleMoveLineTo = async (fromIdx: number, toIdx: number) => {
    if (!selectedText) return;
    if (toIdx < 0 || toIdx >= selectedText.lines.length || fromIdx === toIdx) return;

    const moved = selectedText.lines[fromIdx];
    const target = selectedText.lines[toIdx];

    setActiveLineIdx(toIdx);
    await updateReadingLines(selectedText.id, lines =>
      moveLine(lines, findLine(lines, moved, fromIdx), findLine(lines, target, toIdx)));

    setTimeout(() => {
      const el = document.getElementById(`line-card-${toIdx}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 50);
  };

  const handleMoveLine = async (fromIdx: number, direction: 'up' | 'down') => {
    const toIdx = direction === 'up' ? fromIdx - 1 : fromIdx + 1;
    await handleMoveLineTo(fromIdx, toIdx);
  };

  // ── Add to deck handlers ────────────────────────────────────
  const handleOpenAddToDeck = () => {
    if (!selectedText) return;
    const allIdxs = new Set(selectedText.lines.map((_, i) => i));
    setSelectedLineIdxs(allIdxs);
    setAddToDeckId(decks[0]?.id || '');
    setAddToDeckSuccess('');

    const initialDrafts: Record<number, DraftCard> = {};
    selectedText.lines.forEach((line, idx) => {
      initialDrafts[idx] = {
        id: `draft_${idx}_${Date.now()}`,
        originalLineIdx: idx,
        field0: line.original,
        field1: line.translated,
        field2: '',
        explanation: line.context || ''
      };
    });
    setDraftCards(initialDrafts);

    setIsAddToDeckOpen(true);
  };

  const handleToggleLineIdx = (idx: number) => {
    setSelectedLineIdxs(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleAddToDeck = async () => {
    if (!selectedText || !addToDeckId || selectedLineIdxs.size === 0) return;
    setIsAddingToDeck(true);
    try {
      // 1. Obter todos os cartões e notas do baralho de destino para detecção de duplicidade
      const existingNotes = await db.notes.where('deckId').equals(addToDeckId).toArray();
      const existingCards = await db.cards.where('deckId').equals(addToDeckId).toArray();
      const existingFronts = new Set([
        ...existingNotes.map(n => n.fields[0]?.trim().toLowerCase()),
        ...existingCards.map(c => c.front?.trim().toLowerCase())
      ].filter(Boolean));

      const newNotes: Note[] = [];
      const newCards: Card[] = [];
      let skippedCount = 0;

      for (const idx of selectedLineIdxs) {
        const draft = draftCards[idx];
        if (!draft) continue;

        // Verificar se a frase já existe no baralho
        const normalizedFrontText = draft.field0?.trim().toLowerCase();
        if (existingFronts.has(normalizedFrontText)) {
          skippedCount++;
          continue;
        }

        const noteId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15);
        
        const newNote: Note = {
          id: noteId,
          deckId: addToDeckId,
          type: addToDeckNoteType,
          fields: [draft.field0, draft.field1, draft.field2],
          tags: selectedText.theme 
            ? ['reading', `tema-${selectedText.theme.toLowerCase().trim().replace(/\s+/g, '-').normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`] 
            : ['reading'],
          context: selectedText.title,
          explanation: draft.explanation?.trim() || '',
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        newNotes.push(newNote);

        const { toAdd } = syncNoteCards(newNote, []);
        newCards.push(...toAdd);
      }

      if (newNotes.length === 0 && skippedCount > 0) {
        toast.warning('Todas as frases selecionadas já existem neste baralho!');
        setIsAddToDeckOpen(false);
        return;
      }

      if (newNotes.length > 0) {
        await db.notes.bulkAdd(newNotes);
        await db.cards.bulkAdd(newCards);
      }

      if (skippedCount > 0) {
        setAddToDeckSuccess(`${newNotes.length} card${newNotes.length !== 1 ? 's' : ''} adicionado${newNotes.length !== 1 ? 's' : ''}! ${skippedCount} duplicado${skippedCount !== 1 ? 's foram' : ' foi'} ignorado${skippedCount !== 1 ? 's' : ''}.`);
      } else {
        setAddToDeckSuccess(`${newCards.length} card${newCards.length !== 1 ? 's' : ''} adicionado${newCards.length !== 1 ? 's' : ''} ao baralho!`);
      }
      setTimeout(() => {
        setIsAddToDeckOpen(false);
        setAddToDeckSuccess('');
      }, 1800);
    } catch (err: any) {
      console.error(err);
      toast.error('Erro ao adicionar frases ao baralho: ' + err.message);
    } finally {
      setIsAddingToDeck(false);
    }
  };

  const handleToggleMastered = async (lineIndex: number) => {
    if (!selectedText) return;
    const line = selectedText.lines[lineIndex];
    const newMasteredState = !line.mastered;

    // Update session mastered count balance (+1 if mastered, -1 if unmastered)
    sessionMasteredCount.current += newMasteredState ? 1 : -1;

    let finished = false;
    await updateReadingLines(selectedText.id, lines => {
      const changed = patchLine(lines, line, lineIndex, { mastered: newMasteredState });
      finished = isTextStudied({ lines: changed });
      return changed;
    });

    void setPracticeDone('mastered', line.id || `${selectedText.id}:${lineIndex}`, newMasteredState);
    if (selectedText.cefrLevel) void setPracticeDone('trail', selectedText.id, finished);
  };

  const handleCopyLine = (text: string, idx: number) => {
    navigator.clipboard?.writeText(text);
    setCopiedLineIdx(idx);
    setTimeout(() => setCopiedLineIdx(null), 2000);
  };

  const renderHighlightedText = (text: string, highlights: string[]) => {
    if (!highlights || highlights.length === 0) {
      return <span>{text}</span>;
    }
    const escapedHighlights = highlights.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escapedHighlights.join('|')})`, 'gi');
    const parts = text.split(regex);

    return parts.map((part, i) => {
      const isHighlight = highlights.some((h) => h.toLowerCase() === part.toLowerCase());
      return isHighlight ? (
        <span key={i} className="text-primary font-bold">{part}</span>
      ) : (
        <span key={i}>{part}</span>
      );
    });
  };

  const renderSentenceWithWordHighlights = (lineText: string, lineStartOffset: number, isActiveLine: boolean) => {
    const words: { word: string; start: number; end: number }[] = [];
    const regex = /\S+/g;
    let match;
    while ((match = regex.exec(lineText)) !== null) {
      const wordStart = lineStartOffset + match.index;
      words.push({
        word: match[0],
        start: wordStart,
        end: wordStart + match[0].length
      });
    }

    return words.map(({ word, start, end }, i) => {
      const isActiveWord = activeCharIndex >= start && activeCharIndex < end;
      const isPastWord = activeCharIndex >= end;

      let wordClass = '';

      if (isZenMode && zenTheme === 'sepia') {
        if (isPlaying) {
          if (isActiveLine) {
            if (isActiveWord) {
              wordClass = 'bg-[#8b5a2b] text-[#f4ecd8] border-[#8b5a2b] font-bold shadow-sm px-1 py-0.5 rounded border';
            } else if (isPastWord) {
              wordClass = 'text-[#8b5a2b]/85 font-bold border-transparent px-1 py-0.5 rounded border';
            } else {
              wordClass = 'text-[#5c4033] font-bold border-transparent px-1 py-0.5 rounded border';
            }
          } else {
            wordClass = 'text-[#5c4033]/50 border-transparent px-1 py-0.5 rounded border';
          }
        } else {
          if (isActiveLine) {
            if (isActiveWord) {
              wordClass = 'bg-[#8b5a2b] text-[#f4ecd8] border-[#8b5a2b] font-bold shadow-sm px-1 py-0.5 rounded border';
            } else {
              wordClass = 'text-[#5c4033] font-bold border-transparent px-1 py-0.5 rounded border';
            }
          } else {
            wordClass = 'text-[#5c4033] font-semibold border-transparent px-1 py-0.5 rounded border';
          }
        }
      } else if (isZenMode && zenTheme === 'dark-matte') {
        if (isPlaying) {
          if (isActiveLine) {
            if (isActiveWord) {
              wordClass = 'bg-[#51afef] text-[#1a1c23] border-[#51afef] font-bold shadow-sm px-1 py-0.5 rounded border';
            } else if (isPastWord) {
              wordClass = 'text-[#51afef]/85 font-bold border-transparent px-1 py-0.5 rounded border';
            } else {
              wordClass = 'text-[#cbd5e1] font-bold border-transparent px-1 py-0.5 rounded border';
            }
          } else {
            wordClass = 'text-[#cbd5e1]/45 border-transparent px-1 py-0.5 rounded border';
          }
        } else {
          if (isActiveLine) {
            if (isActiveWord) {
              wordClass = 'bg-[#51afef] text-[#1a1c23] border-[#51afef] font-bold shadow-sm px-1 py-0.5 rounded border';
            } else {
              wordClass = 'text-[#cbd5e1] font-bold border-transparent px-1 py-0.5 rounded border';
            }
          } else {
            wordClass = 'text-[#cbd5e1] font-semibold border-transparent px-1 py-0.5 rounded border';
          }
        }
      } else {
        // Default theme
        if (isPlaying) {
          if (isActiveLine) {
            if (isActiveWord) {
              wordClass = 'bg-primary text-primary-foreground border-primary font-bold shadow-sm px-1 py-0.5 rounded border';
            } else if (isPastWord) {
              wordClass = 'text-primary/80 font-bold border-transparent px-1 py-0.5 rounded border';
            } else {
              wordClass = 'text-foreground font-bold border-transparent px-1 py-0.5 rounded border';
            }
          } else {
            wordClass = 'text-muted-foreground/60 border-transparent px-1 py-0.5 rounded border';
          }
        } else {
          if (isActiveLine) {
            if (isActiveWord) {
              wordClass = 'bg-primary text-primary-foreground border-primary font-bold shadow-sm px-1 py-0.5 rounded border';
            } else {
              wordClass = 'text-foreground font-bold border-transparent px-1 py-0.5 rounded border';
            }
          } else {
            wordClass = 'text-foreground font-semibold border-transparent px-1 py-0.5 rounded border';
          }
        }
      }

      const isWordClickable = isActiveLine && isPronunciationMode;
      const isSelectedForPractice = isActiveLine && isPronunciationMode && selectedWordIndices.has(i);
      
      if (isSelectedForPractice) {
        if (isZenMode && zenTheme === 'sepia') {
          wordClass = 'bg-[#8b5a2b]/25 text-[#5c4033] border-[#8b5a2b]/50 border rounded px-1 py-0.5 shadow-sm font-black';
        } else if (isZenMode && zenTheme === 'dark-matte') {
          wordClass = 'bg-[#51afef]/25 text-[#cbd5e1] border-[#51afef]/50 border rounded px-1 py-0.5 shadow-sm font-black';
        } else {
          wordClass = 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40 border rounded px-1 py-0.5 shadow-sm font-black';
        }
      }

      return (
        <span
          key={i}
          ref={isActiveWord ? activeWordRef : undefined}
          className={`inline-block transition-all duration-150 ${wordClass} ${
            isWordClickable ? 'cursor-pointer hover:bg-amber-500/5 hover:border-amber-500/20 select-none' : ''
          }`}
          onMouseDown={(e) => {
            if (isWordClickable) {
              handleWordMouseDown(i, e);
            }
          }}
          onMouseEnter={() => {
            if (isWordClickable) {
              handleWordMouseEnter(i);
            }
          }}
          onContextMenu={(e) => {
            if (isWordClickable) {
              e.preventDefault();
              e.stopPropagation();
              const cleanedWord = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, "").trim();
              if (cleanedWord) {
                const rect = e.currentTarget.getBoundingClientRect();
                setLookupText(cleanedWord);
                setLookupPosition({
                  top: rect.top + window.scrollY - 8,
                  left: rect.left + rect.width / 2 + window.scrollX
                });
                setIsLookupVisible(true);
              }
            }
          }}
        >
          {word}
        </span>
      );
    });
  };

  const renderVitrineText = (rawText: string | undefined) => {
    if (!rawText) {
      return (
        <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-2 shadow-sm">
          <HelpCircle size={32} className="mx-auto text-muted-foreground/40 animate-pulse" />
          <p className="text-sm font-semibold text-foreground">Sem conteúdo brutas do PDF</p>
          <p className="text-xs text-muted-foreground">
            Esta lição não possui texto bruto do PDF disponível.
          </p>
        </div>
      );
    }

    // Split by page marker "--- PAGE \d+ ---"
    const pages = rawText.split(/--- PAGE \d+ ---/gi);
    const matches = [...rawText.matchAll(/--- PAGE (\d+) ---/gi)];
    const pageNumbers = matches.map((m) => m[1]);

    if (pages.length <= 1) {
      return (
        <div className="bg-card border border-border rounded-2xl p-6 md:p-8 shadow-sm leading-relaxed whitespace-pre-wrap text-sm text-foreground font-sans font-medium tracking-wide">
          {rawText}
        </div>
      );
    }

    // If first chunk is empty (which happens if file starts with page marker), remove it
    const hasEmptyFirst = !pages[0].trim();
    const cleanPages = hasEmptyFirst ? pages.slice(1) : pages;
    const cleanPageNumbers = hasEmptyFirst ? pageNumbers : ['', ...pageNumbers];

    return (
      <div className="space-y-6">
        {cleanPages.map((pageContent, idx) => {
          const pageNum = cleanPageNumbers[idx] || (idx + 1).toString();
          if (!pageContent.trim()) return null;
          return (
            <div
              key={idx}
              className="bg-card border border-border rounded-2xl p-6 md:p-8 shadow-sm space-y-4 relative overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-border pb-3 mb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                  <span className="text-xs font-black text-foreground uppercase tracking-widest">
                    PÁGINA {pageNum}
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground font-bold tracking-wider uppercase bg-muted px-2 py-0.5 rounded border border-border">
                  Layout Original do PDF
                </span>
              </div>
              <div className="text-sm leading-[1.8] text-foreground whitespace-pre-line font-sans font-medium tracking-wide">
                {pageContent.trim()}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ═══════════════════════════════════════════
  // READER VIEW
  // ═══════════════════════════════════════════

  if (selectedText) {
    const masteredCount = selectedText.lines.filter((l) => l.mastered).length;

    const speedSelector = (
      <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground select-none">
        <Volume2 size={14} className={
          isZenMode && zenTheme === 'sepia'
            ? 'text-[#5c4033]/70'
            : isZenMode && zenTheme === 'dark-matte'
            ? 'text-[#cbd5e1]/70'
            : 'text-muted-foreground'
        } />
        <span className={
          isZenMode && zenTheme === 'sepia'
            ? 'text-[#5c4033]/70'
            : isZenMode && zenTheme === 'dark-matte'
            ? 'text-[#cbd5e1]/70'
            : 'text-muted-foreground'
        }>Velocidade:</span>
        <div className="flex items-center gap-1">
          {[0.5, 0.75, 1.0, 1.25, 1.5, 2.0].map((speed) => (
            <button
              key={speed}
              onClick={() => setPlaybackSpeed(speed)}
              className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer transition-all ${
                playbackSpeed === speed
                  ? (
                      isZenMode && zenTheme === 'sepia'
                        ? 'bg-[#8b5a2b] text-[#f4ecd8]'
                        : isZenMode && zenTheme === 'dark-matte'
                        ? 'bg-[#51afef] text-[#1a1c23]'
                        : 'bg-primary text-primary-foreground'
                    )
                  : (
                      isZenMode && zenTheme === 'sepia'
                        ? 'hover:bg-[#8b5a2b]/10 text-[#5c4033]/70'
                        : isZenMode && zenTheme === 'dark-matte'
                        ? 'hover:bg-white/10 text-[#cbd5e1]/70'
                        : 'hover:bg-muted text-muted-foreground'
                    )
              }`}
            >
              {speed}x
            </button>
          ))}
        </div>
      </div>
    );

    return (
      <div ref={readerContainerRef} className="space-y-0 w-full max-w-none relative">
        {/* Header */}
        {!isZenMode && (
          <ReaderHeader
            setSelectedTextId={setSelectedTextId}
            stopPlayback={stopPlayback}
            selectedText={selectedText}
            masteredCount={masteredCount}
            setActiveReaderTab={setActiveReaderTab}
            activeReaderTab={activeReaderTab}
            setIsZenMode={setIsZenMode}
          />
        )}

        {/* Floating header when in Zen Mode */}
        {isZenMode && (
          <ZenReaderHeader
            zenTheme={zenTheme}
            selectedText={selectedText}
            handleSetZenTheme={handleSetZenTheme}
            setIsZenMode={setIsZenMode}
          />
        )}

        {/* TAB: Linha a Linha */}
        {activeReaderTab === 'lineByLine' && (
          <div className="px-2 md:px-6 py-4 space-y-3">
            {/* Header actions */}
            {selectedText.lines.length > 0 && (
              <div className="flex items-center justify-between pb-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
                  {selectedText.lines.length} frase{selectedText.lines.length !== 1 ? 's' : ''} · arraste para reordenar
                </span>
                <Button
                  onClick={handleOpenAddToDeck}
                  disabled={decks.length === 0}
                  title={decks.length === 0 ? 'Crie um baralho primeiro em Baralhos' : undefined}
                  className="bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-bold rounded-xl cursor-pointer gap-1.5 h-8"
                >
                  <BookOpen size={12} /> Adicionar ao Baralho
                </Button>
              </div>
            )}

            {selectedText.lines.length === 0 ? (
              <div className="bg-card border border-border border-dashed rounded-2xl p-10 text-center space-y-3 shadow-inner">
                <BookOpen size={36} className="mx-auto text-muted-foreground/30 animate-pulse" />
                <h3 className="text-sm font-bold text-foreground">Este texto está vazio</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                  Adicione frases manualmente ou importe o conteúdo de um PDF/texto (com tradução via IA) para começar a estudar.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Button
                    onClick={() => setIsAppending(true)}
                    variant="outline"
                    className="text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-9"
                  >
                    <Plus size={14} /> Adicionar Frase Manual
                  </Button>
                  <Button
                    onClick={() => setIsAppendBlockModalOpen(true)}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-9"
                  >
                    <Upload size={14} /> Importar do PDF / Texto em Lote
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedText.lines.map((line, idx) => (
                  editingLineIdx === idx ? (
                    /* ── EDIT MODE ── */
                    <LineEditor
                      key={idx}
                      idx={idx}
                      editLineOriginal={editLineOriginal}
                      setEditLineOriginal={setEditLineOriginal}
                      editLineTranslated={editLineTranslated}
                      setEditLineTranslated={setEditLineTranslated}
                      setEditingLineIdx={setEditingLineIdx}
                      handleSaveEditLine={handleSaveEditLine}
                    />
                  ) : (
                    <LineRow
                      key={line.id || `line-${idx}`}
                      line={line}
                      idx={idx}
                      activeLineIdx={activeLineIdx}
                      handleMoveLineTo={handleMoveLineTo}
                      setActiveLineIdx={setActiveLineIdx}
                      handleDragStart={handleDragStart}
                      handleDragOver={handleDragOver}
                      handleDrop={handleDrop}
                      handleDragEnd={handleDragEnd}
                      dragOverIdx={dragOverIdx}
                      renderHighlightedText={renderHighlightedText}
                      setExpandedTips={setExpandedTips}
                      expandedTips={expandedTips}
                      speakText={speakText}
                      hasOriginalAudio={!!lineAudios?.has(line.original)}
                      handleCopyLine={handleCopyLine}
                      copiedLineIdx={copiedLineIdx}
                      handleStartEditLine={handleStartEditLine}
                      setDeletingLineIdx={setDeletingLineIdx}
                      handleToggleMastered={handleToggleMastered}
                    />
                  )
                ))}
              </div>
            )}

            {isAppending && (
              <AppendSentenceForm
                appendOriginal={appendOriginal}
                setAppendOriginal={setAppendOriginal}
                appendTranslated={appendTranslated}
                setAppendTranslated={setAppendTranslated}
                handleAppendSentence={handleAppendSentence}
                setIsAppending={setIsAppending}
              />
            )}

            {!isAppending && selectedText.lines.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                <button
                  onClick={() => setIsAppending(true)}
                  className="py-3 bg-muted/30 border border-dashed border-border rounded-2xl text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} /> Adicionar Frase Manual
                </button>
                <button
                  onClick={() => setIsAppendBlockModalOpen(true)}
                  className="py-3 bg-muted/30 border border-dashed border-border rounded-2xl text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload size={14} /> Importar do PDF / Texto em Lote
                </button>
              </div>
            )}
          </div>
        )}


        {/* TAB: Texto + Áudio (Karaokê) */}
        {activeReaderTab === 'textAudio' && (
          selectedText.lines.length === 0 ? (
            <div className="px-2 md:px-6 py-10">
              <div className="bg-card border border-border border-dashed rounded-2xl p-10 text-center space-y-3 shadow-inner">
                <BookOpen size={36} className="mx-auto text-muted-foreground/30 animate-pulse" />
                <h3 className="text-sm font-bold text-foreground">Sem áudio para reproduzir</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                  Adicione frases na aba "Linha a Linha" para poder praticar a escuta com áudio/karaokê.
                </p>
                <div className="pt-2">
                  <Button
                    onClick={() => setActiveReaderTab('lineByLine')}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-9"
                  >
                    Ir para Linha a Linha
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className={
              isZenMode
                ? `fixed inset-0 z-50 overflow-y-auto pb-28 flex flex-col transition-all duration-300 ${
                    zenTheme === 'sepia'
                      ? 'bg-[#f4ecd8] text-[#5c4033]'
                      : zenTheme === 'dark-matte'
                      ? 'bg-[#1a1c23] text-[#cbd5e1]'
                      : 'bg-background text-foreground'
                  }`
                : `py-4 space-y-4 pb-28 animate-fadeIn ${isZenMode ? 'px-4' : 'px-2 md:px-6'}`
            }>
            {/* Toggle Tradução */}
            {!isZenMode && (
              <ReaderToolbar
                readingPracticeMode={readingPracticeMode}
                stopPlayback={stopPlayback}
                setReadingPracticeMode={setReadingPracticeMode}
                activeLineIdx={activeLineIdx}
                setActiveLineIdx={setActiveLineIdx}
                isListeningSpeech={isListeningSpeech}
                openShadowing={openShadowing}
                shadowingLines={shadowingLines}
                selectedText={selectedText}
                speakText={speakText}
                setShowTranslation={setShowTranslation}
                showTranslation={showTranslation}
                setHideActiveTranslation={setHideActiveTranslation}
                hideActiveTranslation={hideActiveTranslation}
              />
            )}

            {/* Texto com Karaokê */}
            <div className={`mx-auto w-full transition-all duration-300 ${isZenMode ? 'max-w-2xl py-6 md:py-12' : ''}`}>
              <div className={`transition-all duration-300 ${isZenMode ? 'bg-transparent border-none shadow-none p-0' : 'bg-card border border-border rounded-2xl p-6 shadow-sm'}`}>
                <div className={isZenMode ? 'space-y-6 md:space-y-8' : 'space-y-4'}>
                  {linesWithRanges.map(({ index, line, start }) => {
                    const isActiveLine = activeLineIdx === index;
                    
                    let containerClass = '';
                    if (isActiveLine) {
                      if (isZenMode && zenTheme === 'sepia') {
                        containerClass = 'bg-[#8b5a2b]/10 border-[#8b5a2b]/25 shadow-sm opacity-100';
                      } else if (isZenMode && zenTheme === 'dark-matte') {
                        containerClass = 'bg-[#51afef]/10 border-[#51afef]/25 shadow-sm opacity-100';
                      } else {
                        containerClass = 'bg-primary/5 border-primary/20 shadow-sm opacity-100 dark:bg-primary/10 dark:border-primary/30';
                      }
                    } else {
                      if (isPlaying) {
                        containerClass = 'bg-transparent border-transparent opacity-40 hover:opacity-75 transition-opacity duration-300';
                      } else {
                        if (isZenMode && zenTheme === 'sepia') {
                          containerClass = 'bg-transparent border-transparent opacity-100 hover:bg-[#8b5a2b]/5';
                        } else if (isZenMode && zenTheme === 'dark-matte') {
                          containerClass = 'bg-transparent border-transparent opacity-100 hover:bg-[#51afef]/5';
                        } else {
                          containerClass = 'bg-transparent border-transparent opacity-100 hover:bg-muted/30';
                        }
                      }
                    }

                    const displayOriginalText = readingPracticeMode === 'writing' &&
                      (!isActiveLine || writingIsCorrect === null)
                      ? line.original.replace(/[a-zA-Z0-9]/g, '•')
                      : line.original;

                    return (
                      <div
                        key={index}
                        ref={isActiveLine ? activeLineRef : undefined}
                        onClick={() => {
                          if (isPronunciationMode) {
                            if (isListeningSpeech && recognitionRef.current) {
                              try { recognitionRef.current.abort(); } catch (e) {}
                            }
                            setActiveLineIdx(index);
                            setSpeechTranscript('');
                            setSpeechSimilarity(null);
                            setSpeechIsCorrect(null);
                            setSpeechWordDiffs([]);
                          } else if (readingPracticeMode === 'writing') {
                            setActiveLineIdx(index);
                            setWritingInput('');
                            setWritingCharDiffs([]);
                            setWritingIsCorrect(null);
                            speakText(line.original);
                            setTimeout(() => {
                              const input = document.getElementById(`writing-input-${index}`);
                              if (input) input.focus();
                            }, 100);
                          } else {
                            startFromSentence(index);
                          }
                        }}
                        data-line-index={index}
                        className={`p-3 rounded-xl transition-all duration-200 cursor-pointer border ${containerClass}`}
                      >
                        <p className={`font-semibold text-foreground flex flex-wrap gap-x-1 items-center transition-all ${
                          isZenMode
                            ? 'text-lg md:text-2xl leading-[2] md:leading-[2.2]'
                            : 'text-sm md:text-base leading-relaxed'
                        }`}>
                          {renderSentenceWithWordHighlights(displayOriginalText, start, isActiveLine)}
                        </p>
                        {(() => {
                          const isTranslationVisible = showTranslation || revealedLines.has(index) || (isActiveLine && !hideActiveTranslation);
                          
                          if (isTranslationVisible) {
                            if (line.translated) {
                              return (
                                <p 
                                  onClick={(e) => {
                                    if (revealedLines.has(index)) {
                                      e.stopPropagation();
                                      const newSet = new Set(revealedLines);
                                      newSet.delete(index);
                                      setRevealedLines(newSet);
                                    }
                                  }}
                                  className={`text-muted-foreground mt-1.5 font-medium leading-relaxed animate-fadeIn pl-2 border-l border-primary/30 hover:opacity-80 transition-opacity ${
                                    isZenMode ? 'text-sm md:text-base pl-3' : 'text-xs'
                                  } ${revealedLines.has(index) ? 'cursor-pointer' : ''}`}
                                  title={revealedLines.has(index) ? "Clique para ocultar tradução" : undefined}
                                >
                                  {line.translated}
                                </p>
                              );
                            } else {
                              return (
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    try {
                                      const translatedText = await translateWithMyMemory(line.original);
                                      if (translatedText && selectedText?.id) {
                                        await updateReadingLines(selectedText.id, lines =>
                                          patchLine(lines, selectedText.lines[index], index, { translated: translatedText }));
                                      }
                                    } catch (err) {
                                      console.error("Failed on-the-fly translation:", err);
                                    }
                                  }}
                                  className="text-[10px] text-primary font-bold hover:underline mt-1.5 flex items-center gap-1 cursor-pointer"
                                >
                                  <span>🌐 Traduzir frase gratuitamente</span>
                                </button>
                              );
                            }
                          } else {
                            if (line.translated) {
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const newSet = new Set(revealedLines);
                                    newSet.add(index);
                                    setRevealedLines(newSet);
                                  }}
                                  className="text-[10px] text-amber-500/80 hover:text-amber-500 font-bold hover:underline mt-1.5 flex items-center gap-1.5 cursor-pointer animate-fadeIn bg-amber-500/5 px-2 py-0.5 rounded-lg border border-amber-500/10 w-fit"
                                >
                                  <Eye size={10} />
                                  <span>Mostrar tradução</span>
                                </button>
                              );
                            } else {
                              return (
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    try {
                                      const translatedText = await translateWithMyMemory(line.original);
                                      if (translatedText && selectedText?.id) {
                                        await updateReadingLines(selectedText.id, lines =>
                                          patchLine(lines, selectedText.lines[index], index, { translated: translatedText }));
                                      }
                                    } catch (err) {
                                      console.error("Failed on-the-fly translation:", err);
                                    }
                                  }}
                                  className="text-[10px] text-primary font-bold hover:underline mt-1.5 flex items-center gap-1 cursor-pointer"
                                >
                                  <span>🌐 Traduzir frase gratuitamente</span>
                                </button>
                              );
                            }
                          }
                        })()}

                        {isActiveLine && isPronunciationMode && (
                          <SpeakingPractice
                            isListeningSpeech={isListeningSpeech}
                            handleStartSpeechRecognition={handleStartSpeechRecognition}
                            speakSentenceOrSelection={speakSentenceOrSelection}
                            line={line}
                            selectedWordIndices={selectedWordIndices}
                            setSelectedWordIndices={setSelectedWordIndices}
                            setSpeechTargetSnippet={setSpeechTargetSnippet}
                            speechSimilarity={speechSimilarity}
                            speechTranscript={speechTranscript}
                            speechIsCorrect={speechIsCorrect}
                            speechTargetSnippet={speechTargetSnippet}
                            speechWordDiffs={speechWordDiffs}
                          />
                        )}

                        {isActiveLine && readingPracticeMode === 'writing' && (
                          <WritingPractice
                            speakText={speakText}
                            line={line}
                            index={index}
                            writingInput={writingInput}
                            setWritingInput={setWritingInput}
                            handleCheckWritingPracticeAnswer={handleCheckWritingPracticeAnswer}
                            isActiveLine={isActiveLine}
                            writingIsCorrect={writingIsCorrect}
                            handleRevealWritingAnswer={handleRevealWritingAnswer}
                            handleNextWritingSentence={handleNextWritingSentence}
                            writingCharDiffs={writingCharDiffs}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Player fixo na base */}
            <div className={`fixed bottom-0 left-0 right-0 border-t px-4 py-3 z-50 shadow-lg transition-all duration-300 ${
              isZenMode && zenTheme === 'sepia'
                ? 'bg-[#f4ecd8]/95 backdrop-blur-lg border-[#8b5a2b]/20 text-[#5c4033]'
                : isZenMode && zenTheme === 'dark-matte'
                ? 'bg-[#1a1c23]/95 backdrop-blur-lg border-white/10 text-[#cbd5e1]'
                : 'bg-card/95 backdrop-blur-lg border-border'
            }`}>
              <ReaderPlayerBar
                isPronunciationMode={isPronunciationMode}
                handleStartSpeechRecognition={handleStartSpeechRecognition}
                isListeningSpeech={isListeningSpeech}
                isZenMode={isZenMode}
                zenTheme={zenTheme}
                activeLineIdx={activeLineIdx}
                selectedText={selectedText}
                speakSentenceOrSelection={speakSentenceOrSelection}
                speedSelector={speedSelector}
                togglePronunciationMode={togglePronunciationMode}
                readingPracticeMode={readingPracticeMode}
                speakText={speakText}
                stopPlayback={stopPlayback}
                setReadingPracticeMode={setReadingPracticeMode}
                togglePlayPause={togglePlayPause}
                isPlaying={isPlaying}
              />
            </div>
            </div>
          )
        )}

        {/* TAB: Vitrine de Leitura */}
        {activeReaderTab === 'vitrine' && (
          <PdfShowcase
            selectedText={selectedText}
            setIsFullscreenPdfOpen={setIsFullscreenPdfOpen}
            pdfUrl={pdfUrl}
            renderVitrineText={renderVitrineText}
          />
        )}

        {/* Delete Line Confirmation Dialog */}
        <DeleteLineDialog
          deletingLineIdx={deletingLineIdx}
          setDeletingLineIdx={setDeletingLineIdx}
          selectedText={selectedText}
          handleDeleteLine={handleDeleteLine}
        />

        {/* Add to Deck Dialog */}
        <AddToDeckDialog
          isAddToDeckOpen={isAddToDeckOpen}
          setIsAddToDeckOpen={setIsAddToDeckOpen}
          addToDeckSuccess={addToDeckSuccess}
          addToDeckId={addToDeckId}
          setAddToDeckId={setAddToDeckId}
          decks={decks}
          addToDeckNoteType={addToDeckNoteType}
          setAddToDeckNoteType={setAddToDeckNoteType}
          selectedLineIdxs={selectedLineIdxs}
          selectedText={selectedText}
          setSelectedLineIdxs={setSelectedLineIdxs}
          draftCards={draftCards}
          handleToggleLineIdx={handleToggleLineIdx}
          setDraftCards={setDraftCards}
          isAddingToDeck={isAddingToDeck}
          handleAddToDeck={handleAddToDeck}
        />

        {/* Fullscreen PDF Dialog */}
        <Dialog open={isFullscreenPdfOpen} onOpenChange={(open) => !open && setIsFullscreenPdfOpen(false)}>
          <DialogContent className="bg-card border-none ring-0 gap-0 max-w-none sm:max-w-none max-h-none w-screen h-screen flex flex-col p-0 m-0 rounded-none top-0 left-0 translate-x-0 translate-y-0">
            <DialogHeader className="p-4 border-b border-border/40 pr-12 flex-shrink-0">
              <DialogTitle className="flex items-center gap-2 text-foreground font-black text-sm md:text-base">
                <BookOpen className="text-violet-500" size={18} />
                Visualizador de PDF · {selectedText?.title}
              </DialogTitle>
            </DialogHeader>
            <div className="flex-1 w-full bg-[#525659] overflow-hidden">
              <iframe
                src={pdfUrl || ''}
                className="w-full h-full border-0"
                title={selectedText?.title}
              />
            </div>
          </DialogContent>
        </Dialog>

        {isShadowingOpen && shadowingLines.length > 0 && (
          <ShadowingDialog
            lines={shadowingLines}
            startIndex={activeLineIdx}
            playLine={(index, signal) =>
              speakSentence(shadowingLines[index].text, { rate: playbackSpeed * ttsRate, voice: ttsVoice }, signal)}
            source="leitura"
            onClose={() => setIsShadowingOpen(false)}
          />
        )}

        {/* Append Block Dialog */}
        <AppendBlockDialog
          isAppendBlockModalOpen={isAppendBlockModalOpen}
          closeAppendBlockModal={closeAppendBlockModal}
          selectedText={selectedText}
          appendBlockOriginalText={appendBlockOriginalText}
          setAppendBlockOriginalText={setAppendBlockOriginalText}
          appendBlockIsProcessing={appendBlockIsProcessing}
          appendBlockMode={appendBlockMode}
          appendBlockTranslatedText={appendBlockTranslatedText}
          setAppendBlockTranslatedText={setAppendBlockTranslatedText}
          appendBlockIsPdfLoading={appendBlockIsPdfLoading}
          appendBlockPdfBlob={appendBlockPdfBlob}
          handleAppendBlockPdfUpload={handleAppendBlockPdfUpload}
          setAppendBlockMode={setAppendBlockMode}
          aiProvider={aiProvider}
          geminiApiKey={geminiApiKey}
          setAiProvider={setAiProvider}
          appendBlockErrorMsg={appendBlockErrorMsg}
          handleAppendBlockProcess={handleAppendBlockProcess}
        />

        {/* Modal de Confirmação de Título Sugerido */}
        <TitleSuggestionDialog
          isTitleSuggestionModalOpen={isTitleSuggestionModalOpen}
          setIsTitleSuggestionModalOpen={setIsTitleSuggestionModalOpen}
          selectedText={selectedText}
          pdfSuggestedTitleInput={pdfSuggestedTitleInput}
          setPdfSuggestedTitleInput={setPdfSuggestedTitleInput}
          setPdfSuggestedTitle={setPdfSuggestedTitle}
          handleConfirmSuggestedTitle={handleConfirmSuggestedTitle}
        />

        {activeReaderTab !== 'vitrine' && (
          <KeyboardShortcutCheatsheet
            positionClassName="fixed bottom-20 right-4"
            shortcuts={[
              { keys: ['Espaço'], description: 'Iniciar / Pausar áudio' },
              { keys: ['R'], description: 'Reiniciar áudio da frase' },
              { keys: ['Seta ↓'], description: 'Próxima frase' },
              { keys: ['Seta ↑'], description: 'Frase anterior' },
              { keys: ['Alt + ↓ / ↑', 'Alt + Clique'], description: 'Mover frase ativa' },
              { keys: ['D', 'M'], description: 'Marcar como Dominada' },
              { keys: ['E'], description: 'Editar frase ativa' },
              { keys: ['Esc'], description: 'Cancelar edição' },
              { keys: ['Seleção de Texto'], description: 'Pronúncia IPA / Figurada' },
              { keys: ['Botão Direito / Long Press'], description: 'Pronúncia no modo fala' },
            ]}
          />
        )}

        {isLookupVisible && lookupText && (
          <FloatingSelectionLookup
            text={lookupText}
            position={lookupPosition}
            onClose={() => setIsLookupVisible(false)}
            geminiApiKey={geminiApiKey}
            readingTitle={selectedText.title}
          />
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════
  // COLLECTION DETAIL VIEW
  // ═══════════════════════════════════════════
  if (selectedCollectionId !== null) {
    const activeCollection = collections.find(c => c.id === selectedCollectionId);
    const collectionReadings = (readings?.filter(r => r.collectionId === selectedCollectionId) || [])
      .filter(r => selectedThemeFilter === 'all' || r.theme === selectedThemeFilter);
    const totalTexts = collectionReadings.length;
    const totalLines = collectionReadings.reduce((sum, r) => sum + r.lines.length, 0);
    const masteredLines = collectionReadings.reduce((sum, r) => sum + r.lines.filter(l => l.mastered).length, 0);
    const progress = totalLines > 0 ? Math.round((masteredLines / totalLines) * 100) : 0;

    return (
      <div className="space-y-5 w-full max-w-none px-2 md:px-6">
        {/* Detail view Header */}
        <CollectionHeader
          setSelectedCollectionId={setSelectedCollectionId}
          activeCollection={activeCollection}
          handleOpenEditCollection={handleOpenEditCollection}
          handleOpenDeleteCollection={handleOpenDeleteCollection}
          setIsImportModalOpen={setIsImportModalOpen}
        />

        {/* Consolidated stats card */}
        {totalTexts > 0 && (
          <div className="bg-muted/30 border border-border/80 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-inner animate-fadeIn">
            <div className="flex-1 space-y-1">
              <span className="text-[10px] font-black text-muted-foreground/80 uppercase tracking-widest">Progresso Consolidado</span>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-extrabold text-foreground">{progress}%</span>
                <span className="text-xs text-muted-foreground font-semibold">
                  ({masteredLines} de {totalLines} frases dominadas)
                </span>
              </div>
              <div className="w-full h-2 bg-muted rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            
            <div className="flex items-center gap-4 text-xs font-bold text-muted-foreground border-t md:border-t-0 md:border-l border-border/60 pt-3 md:pt-0 md:pl-6 flex-shrink-0">
              <div className="space-y-0.5">
                <span className="text-[9px] font-black text-muted-foreground/60 uppercase tracking-widest">Textos</span>
                <p className="text-sm font-extrabold text-foreground">{totalTexts}</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-[9px] font-black text-muted-foreground/60 uppercase tracking-widest">Criada em</span>
                <p className="text-sm font-extrabold text-foreground">
                  {activeCollection ? new Date(activeCollection.createdAt).toLocaleDateString('pt-BR') : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Texts in collection */}
        <div className="space-y-3">
          {collectionReadings.length > 0 ? (
            collectionReadings.map((reading) => {
              const masteredCount = reading.lines.filter((l) => l.mastered).length;
              const totalLines = reading.lines.length;
              const progress = totalLines > 0 ? Math.round((masteredCount / totalLines) * 100) : 0;
              const preview = reading.lines[0]?.original || reading.fullTextOriginal.slice(0, 80);

              return (
                <CollectionReadingCard
                  key={reading.id}
                  reading={reading}
                  setSelectedTextId={setSelectedTextId}
                  preview={preview}
                  progress={progress}
                  masteredCount={masteredCount}
                  totalLines={totalLines}
                  handleOpenEditReading={handleOpenEditReading}
                  handleDeleteReading={handleDeleteReading}
                />
              );
            })
          ) : (
            <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-3 shadow-sm">
              <FolderOpen size={40} className="mx-auto text-muted-foreground/30" />
              <h3 className="text-sm font-bold text-foreground">Esta coleção está vazia</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                Adicione textos nesta pasta para começar a estudá-los.
              </p>
              <Button
                onClick={() => setIsImportModalOpen(true)}
                variant="outline"
                className="mt-2 text-xs font-bold rounded-xl cursor-pointer gap-1.5 animate-pulse"
              >
                <Plus size={14} /> Importar Texto
              </Button>
            </div>
          )}
        </div>

        <ReadingImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSave={handleSaveReading}
          preselectedCollectionId={selectedCollectionId || undefined}
        />

        {/* Criar Coleção Dialog */}
        <CreateCollectionDialog
          isCreatingCollection={isCreatingCollection}
          setIsCreatingCollection={setIsCreatingCollection}
          newCollectionTitle={newCollectionTitle}
          setNewCollectionTitle={setNewCollectionTitle}
          newCollectionDescription={newCollectionDescription}
          setNewCollectionDescription={setNewCollectionDescription}
          handleCreateCollection={handleCreateCollection}
        />

        {/* Editar Coleção Dialog */}
        <EditCollectionDialog
          editingCollection={editingCollection}
          setEditingCollection={setEditingCollection}
          editCollectionTitle={editCollectionTitle}
          setEditCollectionTitle={setEditCollectionTitle}
          editCollectionDescription={editCollectionDescription}
          setEditCollectionDescription={setEditCollectionDescription}
          handleSaveEditCollection={handleSaveEditCollection}
        />

        {/* Excluir Coleção Dialog */}
        <DeleteCollectionDialog
          deletingCollection={deletingCollection}
          setDeletingCollection={setDeletingCollection}
          associatedReadingsCount={associatedReadingsCount}
          handleDeleteCollection={handleDeleteCollection}
        />

        {/* Modal de Edição de Texto */}
        <EditReadingDialog
          editingReading={editingReading}
          setEditingReading={setEditingReading}
          handleSaveEditReading={handleSaveEditReading}
          editReadingTitle={editReadingTitle}
          setEditReadingTitle={setEditReadingTitle}
          editReadingDescription={editReadingDescription}
          setEditReadingDescription={setEditReadingDescription}
        />

        {/* Modal de Confirmação de Exclusão de Texto */}
        <DeleteReadingDialog
          textToDelete={textToDelete}
          setTextToDelete={setTextToDelete}
          confirmDeleteReading={confirmDeleteReading}
        />
      </div>
    );
  }

  // ROOT VIEW
  const searchResults = searchQuery.trim().length >= 2
    ? (readings || []).flatMap(reading =>
        reading.lines
          .map((line, lineIdx) => ({ reading, line, lineIdx }))
          .filter(({ reading, line }) =>
            reading.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            line.original.toLowerCase().includes(searchQuery.toLowerCase()) ||
            line.translated.toLowerCase().includes(searchQuery.toLowerCase())
          )
      ).slice(0, 40)
    : [];

  const highlightMatch = (text: string, query: string) => {
    if (!query.trim()) return <span>{text}</span>;
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return (
      <>
        {parts.map((part, i) =>
          regex.test(part)
            ? <mark key={i} className="bg-primary/20 text-primary font-bold rounded px-0.5">{part}</mark>
            : <span key={i}>{part}</span>
        )}
      </>
    );
  };

  return (
    <div className="space-y-4 w-full max-w-none px-2 md:px-6">
      <div className="flex items-center justify-between">
        <h2 className="font-extrabold text-md text-foreground tracking-tight flex items-center gap-2">
          <BookOpen size={18} className="text-primary" />
          Biblioteca de Leitura
        </h2>
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setIsCreatingCollection(true)}
            className="text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-9"
          >
            <FolderPlus size={14} /> Nova Coleção
          </Button>
        </div>
      </div>

      {/* Search bar */}
      <div className="relative">
        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-muted-foreground">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
        </div>
        <input
          type="text"
          placeholder="Pesquisar em todos os textos e frases..."
          className="w-full bg-muted border border-border text-foreground pl-9 pr-4 py-2.5 rounded-xl text-sm outline-none focus:border-primary/50 font-semibold transition-colors"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute inset-y-0 right-3 flex items-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        )}
      </div>

      {/* CEFR Level Filters */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0 scrollbar-none animate-fadeIn">
        <span className="text-[10px] font-black uppercase text-muted-foreground mr-1.5 shrink-0">Filtrar CEFR:</span>
        {(['all', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map((lvl) => {
          const isSelected = selectedLevelFilter === lvl;
          return (
            <button
              key={lvl}
              onClick={() => setSelectedLevelFilter(lvl)}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-primary border-primary text-primary-foreground font-black'
                  : 'bg-muted/40 hover:bg-muted border-border/80 text-muted-foreground hover:text-foreground font-semibold'
              }`}
            >
              {lvl === 'all' ? 'TODOS' : lvl}
            </button>
          );
        })}
      </div>

      {/* Theme Filter */}
      {availableThemes.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0 scrollbar-none animate-fadeIn mt-1">
          <span className="text-[10px] font-black uppercase text-muted-foreground mr-1.5 shrink-0">Filtrar Tema:</span>
          <button
            onClick={() => setSelectedThemeFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black border transition-all cursor-pointer ${
              selectedThemeFilter === 'all'
                ? 'bg-primary border-primary text-primary-foreground font-black'
                : 'bg-muted/40 hover:bg-muted border-border/80 text-muted-foreground hover:text-foreground font-semibold'
            }`}
          >
            TODOS
          </button>
          {availableThemes.map((theme) => {
            const isSelected = selectedThemeFilter === theme;
            return (
              <button
                key={theme}
                onClick={() => setSelectedThemeFilter(theme)}
                className={`px-3 py-1.5 rounded-xl text-[10px] font-black border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-primary border-primary text-primary-foreground font-black'
                    : 'bg-muted/40 hover:bg-muted border-border/80 text-muted-foreground hover:text-foreground font-semibold'
                }`}
              >
                #{theme}
              </button>
            );
          })}
        </div>
      )}

      {/* Search results */}
      {searchQuery.trim().length >= 2 && (
        <SearchResults
          searchResults={searchResults}
          searchQuery={searchQuery}
          setSelectedTextId={setSelectedTextId}
          highlightMatch={highlightMatch}
        />
      )}

      {selectedLevelFilter === 'all' ? (
        collections.length > 0 ? (
          <CollectionsGrid
            collections={collections}
            readings={readings}
            selectedThemeFilter={selectedThemeFilter}
            setSelectedCollectionId={setSelectedCollectionId}
            handleOpenEditCollection={handleOpenEditCollection}
            handleOpenDeleteCollection={handleOpenDeleteCollection}
          />
        ) : (
          <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-3 shadow-sm">
            <BookOpen size={40} className="mx-auto text-muted-foreground/30" />
            <h3 className="text-sm font-bold text-foreground">Nenhuma coleção adicionada</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
              Crie uma coleção para organizar seus textos de estudos.
            </p>
            <div className="flex justify-center gap-3 mt-4">
              <Button
                onClick={() => setIsCreatingCollection(true)}
                className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl cursor-pointer gap-1.5"
              >
                <FolderPlus size={14} /> Criar Coleção
              </Button>
            </div>
          </div>
        )
      ) : (
        /* RENDER FLAT LIST OF LEVEL-MATCHED READINGS */
        <div className="space-y-3 animate-fadeIn">
          <h3 className="text-xs uppercase font-black tracking-wider text-muted-foreground/80 pl-1">
            Textos de Nível {selectedLevelFilter}
          </h3>
          {(() => {
            const filteredReadings = (readings?.filter(r => r.cefrLevel === selectedLevelFilter) || [])
              .filter(r => selectedThemeFilter === 'all' || r.theme === selectedThemeFilter);
            if (filteredReadings.length === 0) {
              return (
                <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-3 shadow-sm">
                  <BookOpen size={40} className="mx-auto text-muted-foreground/30" />
                  <p className="text-sm font-bold text-foreground">Nenhum texto encontrado</p>
                  <p className="text-xs text-muted-foreground">Não há textos cadastrados no nível {selectedLevelFilter} ainda.</p>
                </div>
              );
            }
            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredReadings.map((reading) => {
                  const masteredCount = reading.lines.filter((l) => l.mastered).length;
                  const totalLines = reading.lines.length;
                  const progress = totalLines > 0 ? Math.round((masteredCount / totalLines) * 100) : 0;
                  const preview = reading.lines[0]?.original || reading.fullTextOriginal.slice(0, 80);

                  return (
                    <ReadingCard
                      key={reading.id}
                      reading={reading}
                      setSelectedTextId={setSelectedTextId}
                      preview={preview}
                      handleOpenEditReading={handleOpenEditReading}
                      handleDeleteReading={handleDeleteReading}
                      masteredCount={masteredCount}
                      totalLines={totalLines}
                      progress={progress}
                    />
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* Criar Coleção Dialog */}
      <CreateCollectionDialog
        isCreatingCollection={isCreatingCollection}
        setIsCreatingCollection={setIsCreatingCollection}
        newCollectionTitle={newCollectionTitle}
        setNewCollectionTitle={setNewCollectionTitle}
        newCollectionDescription={newCollectionDescription}
        setNewCollectionDescription={setNewCollectionDescription}
        handleCreateCollection={handleCreateCollection}
      />

      {/* Editar Coleção Dialog */}
      <EditCollectionDialog
        editingCollection={editingCollection}
        setEditingCollection={setEditingCollection}
        editCollectionTitle={editCollectionTitle}
        setEditCollectionTitle={setEditCollectionTitle}
        editCollectionDescription={editCollectionDescription}
        setEditCollectionDescription={setEditCollectionDescription}
        handleSaveEditCollection={handleSaveEditCollection}
      />

      {/* Excluir Coleção Dialog */}
      <DeleteCollectionDialog
        deletingCollection={deletingCollection}
        setDeletingCollection={setDeletingCollection}
        associatedReadingsCount={associatedReadingsCount}
        handleDeleteCollection={handleDeleteCollection}
      />

      {/* Modal de Confirmação de Exclusão de Texto */}
      {/* Modal de Edição de Texto */}
      <EditReadingDialog
        editingReading={editingReading}
        setEditingReading={setEditingReading}
        handleSaveEditReading={handleSaveEditReading}
        editReadingTitle={editReadingTitle}
        setEditReadingTitle={setEditReadingTitle}
        editReadingDescription={editReadingDescription}
        setEditReadingDescription={setEditReadingDescription}
      />

      <DeleteReadingDialog
        textToDelete={textToDelete}
        setTextToDelete={setTextToDelete}
        confirmDeleteReading={confirmDeleteReading}
      />
    </div>
  );
};
