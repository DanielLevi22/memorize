import type React from 'react';
import { Sparkles, Play, RefreshCw } from 'lucide-react';
import type { AudioTrack } from '../../types';
import { AUDIO_LANGUAGES, LOCAL_WHISPER_MODELS } from '../../utils/transcription';
import { Button } from '../ui/button';

interface AudioTranscriptionSourceProps {
  transcriptionProvider: "gemini" | "openai" | "groq" | "local";
  setTranscriptionProvider: React.Dispatch<React.SetStateAction<"gemini" | "openai" | "groq" | "local">>;
  isTranscribingAi: boolean;
  audioLanguage: string;
  setAudioLanguage: React.Dispatch<React.SetStateAction<string>>;
  useVocalStemForAsr: boolean;
  setUseVocalStemForAsr: React.Dispatch<React.SetStateAction<boolean>>;
  activeTrack: AudioTrack;
  aiProvider: "gemini" | "ollama";
  setAiProvider: (provider: "gemini" | "ollama") => void;
  localModelSize: string;
  setLocalModelSize: React.Dispatch<React.SetStateAction<string>>;
  handleStartAiTranscription: () => Promise<void>;
  setIsConfirmRestartModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Fonte automática da letra: transcrição do áudio por IA local ou em nuvem. */
export const AudioTranscriptionSource: React.FC<AudioTranscriptionSourceProps> = ({
  transcriptionProvider,
  setTranscriptionProvider,
  isTranscribingAi,
  audioLanguage,
  setAudioLanguage,
  useVocalStemForAsr,
  setUseVocalStemForAsr,
  activeTrack,
  aiProvider,
  setAiProvider,
  localModelSize,
  setLocalModelSize,
  handleStartAiTranscription,
  setIsConfirmRestartModalOpen,
}) => {
  return (
    <div className="bg-muted/30 border border-border/30 rounded-2xl p-4 flex flex-col justify-between space-y-3 animate-fadeIn">
      <div className="space-y-1">
        <h4 className="text-[10px] font-black text-foreground uppercase tracking-widest flex items-center gap-1.5">
          <Sparkles size={11} className="text-primary animate-pulse" />
          Transcrição com Inteligência Artificial
        </h4>
        <p className="text-[9px] text-muted-foreground leading-normal font-semibold">
          Segmenta e transcreve a letra no idioma original automaticamente, traduzindo as frases para português.
        </p>
      </div>

      <div className="space-y-1.5 w-full">
        <label className="text-[8px] font-black text-muted-foreground uppercase tracking-wider block">
          Motor de Transcrição
        </label>
        <select
          value={transcriptionProvider}
          onChange={(e) => setTranscriptionProvider(e.target.value as any)}
          disabled={isTranscribingAi}
          className="w-full bg-background border border-border text-foreground px-3 py-1.5 rounded-xl text-xs font-bold outline-none focus:border-violet-500/50 cursor-pointer"
        >
          <option value="gemini">IA Gemini (API)</option>
          <option value="openai">OpenAI Whisper (API)</option>
          <option value="groq">Groq Whisper (API - Veloz)</option>
          <option value="local">Whisper Local (No Navegador - 100% Grátis)</option>
        </select>
      </div>

      <div className="space-y-1.5 w-full">
        <label className="text-[8px] font-black text-muted-foreground uppercase tracking-wider block">
          Idioma do Áudio
        </label>
        <select
          value={audioLanguage}
          onChange={(e) => setAudioLanguage(e.target.value)}
          disabled={isTranscribingAi}
          className="w-full bg-background border border-border text-foreground px-3 py-1.5 rounded-xl text-xs font-bold outline-none focus:border-violet-500/50 cursor-pointer"
        >
          {AUDIO_LANGUAGES.map(lang => (
            <option key={lang.value} value={lang.value}>{lang.label}</option>
          ))}
        </select>
        <p className="text-[9px] text-muted-foreground leading-normal font-semibold mt-1">
          Idioma cantado na faixa. Fixar o idioma evita que a IA troque de idioma no meio da música. A tradução continua sendo para português.
        </p>
      </div>

      <div className="space-y-1.5 w-full">
        <label className="flex items-start gap-2 cursor-pointer group">
          <input
            type="checkbox"
            checked={useVocalStemForAsr}
            onChange={(e) => setUseVocalStemForAsr(e.target.checked)}
            disabled={isTranscribingAi}
            className="mt-0.5 accent-violet-600 cursor-pointer"
          />
          <span className="flex-1">
            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-wider block group-hover:text-foreground transition-colors">
              Isolar vocal antes de transcrever
            </span>
            <span className="text-[9px] text-muted-foreground leading-normal font-semibold block mt-0.5">
              {activeTrack.vocalFile
                ? 'Esta faixa já tem o vocal isolado salvo — será usado automaticamente, sem espera.'
                : 'Melhora bastante o reconhecimento em música, mas usa a fila gratuita do Demucs e leva alguns minutos. O resultado fica salvo na faixa.'}
            </span>
          </span>
        </label>
      </div>

      <div className="space-y-1.5 w-full">
        <label className="text-[8px] font-black text-muted-foreground uppercase tracking-wider block">
          IA para Tradução & Alinhamento
        </label>
        <select
          value={aiProvider}
          onChange={(e) => setAiProvider(e.target.value as 'gemini' | 'ollama')}
          className="w-full bg-background border border-border text-foreground px-3 py-1.5 rounded-xl text-xs font-bold outline-none focus:border-violet-500/50 cursor-pointer"
        >
          <option value="gemini">Gemini (Nuvem)</option>
          <option value="ollama">Ollama (Local / Auto)</option>
        </select>
      </div>

      {transcriptionProvider === 'local' && (
        <div className="space-y-1.5 w-full">
          <label className="text-[8px] font-black text-muted-foreground uppercase tracking-wider block">
            Tamanho do Modelo Whisper Local
          </label>
          <select
            value={localModelSize}
            onChange={(e) => setLocalModelSize(e.target.value)}
            disabled={isTranscribingAi}
            className="w-full bg-background border border-border text-foreground px-3 py-1.5 rounded-xl text-xs font-bold outline-none focus:border-violet-500/50 cursor-pointer"
          >
            {LOCAL_WHISPER_MODELS.map(model => (
              <option key={model.value} value={model.value}>{model.label}</option>
            ))}
          </select>
          <p className="text-[9px] text-muted-foreground leading-normal font-semibold mt-1">
            Modelos maiores exigem mais processamento. O download inicial é feito apenas uma vez.
          </p>
        </div>
      )}

      {activeTrack.aiTranscriptionProgress ? (
        <div className="flex flex-col gap-2 w-full">
          <div className="text-[9px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-xl flex flex-col gap-0.5">
            <span>Progresso anterior encontrado:</span>
            <span className="font-extrabold">Trecho {activeTrack.aiTranscriptionProgress.lastProcessedChunkIndex} de {activeTrack.aiTranscriptionProgress.splitPoints.length + 1} processados.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => handleStartAiTranscription()}
              disabled={isTranscribingAi}
              className="flex-1 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-xs h-10 rounded-xl shadow-md shadow-violet-500/25 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all active:scale-[0.98]"
            >
              <Play size={13} />
              Continuar
            </Button>
            <Button
              onClick={() => {
                setIsConfirmRestartModalOpen(true);
              }}
              disabled={isTranscribingAi}
              variant="outline"
              className="border-border/60 hover:bg-muted text-foreground font-extrabold text-xs h-10 px-3 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-50 transition-all active:scale-[0.98]"
              title="Recomeçar do zero"
            >
              <RefreshCw size={13} />
            </Button>
          </div>
        </div>
      ) : (
        <Button
          onClick={() => handleStartAiTranscription()}
          disabled={isTranscribingAi}
          className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-xs h-10 rounded-xl shadow-md shadow-violet-500/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all active:scale-[0.98]"
        >
          <Sparkles size={13} />
          Auto-Transcrever e Traduzir
        </Button>
      )}
    </div>
  );
};
