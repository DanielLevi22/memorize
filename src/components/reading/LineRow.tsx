import type React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Play, Check, Copy, Edit, Trash2, Volume2 } from 'lucide-react';
import type { TextLine } from '../../types';

interface LineRowProps {
  line: TextLine;
  idx: number;
  activeLineIdx: number;
  handleMoveLineTo: (fromIdx: number, toIdx: number) => Promise<void>;
  setActiveLineIdx: React.Dispatch<React.SetStateAction<number>>;
  handleDragStart: (idx: number) => void;
  handleDragOver: (e: React.DragEvent<Element>, idx: number) => void;
  handleDrop: (e: React.DragEvent<Element>, dropIdx: number) => Promise<void>;
  handleDragEnd: () => void;
  dragOverIdx: number | null;
  renderHighlightedText: (text: string, highlights: string[]) => React.ReactNode;
  setExpandedTips: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;
  expandedTips: Record<number, boolean>;
  speakText: (text: string) => void;
  /** A frase tem a voz original da cena. */
  hasOriginalAudio: boolean;
  handleCopyLine: (text: string, idx: number) => void;
  copiedLineIdx: number | null;
  handleStartEditLine: (idx: number) => void;
  setDeletingLineIdx: React.Dispatch<React.SetStateAction<number | null>>;
  handleToggleMastered: (lineIndex: number) => Promise<void>;
}

/** Linha da aba Linha a Linha, com arrastar, dominar, ouvir, editar e apagar. */
export const LineRow: React.FC<LineRowProps> = ({
  line,
  idx,
  activeLineIdx,
  handleMoveLineTo,
  setActiveLineIdx,
  handleDragStart,
  handleDragOver,
  handleDrop,
  handleDragEnd,
  dragOverIdx,
  renderHighlightedText,
  setExpandedTips,
  expandedTips,
  speakText,
  hasOriginalAudio,
  handleCopyLine,
  copiedLineIdx,
  handleStartEditLine,
  setDeletingLineIdx,
  handleToggleMastered,
}) => {
  return (
    <motion.div
      layout
      id={`line-card-${idx}`}
      onClick={(e) => {
        if (e.altKey && activeLineIdx >= 0 && activeLineIdx !== idx) {
          handleMoveLineTo(activeLineIdx, idx);
        } else {
          setActiveLineIdx(idx);
        }
      }}
      draggable
      onDragStart={() => handleDragStart(idx)}
      onDragOver={e => handleDragOver(e, idx)}
      onDrop={e => handleDrop(e, idx)}
      onDragEnd={handleDragEnd}
      className={`flex items-start gap-3 p-4 rounded-2xl border transition-all duration-200 group cursor-pointer ${
        dragOverIdx === idx
          ? 'border-primary/60 bg-primary/5 scale-[1.01]'
          : activeLineIdx === idx
          ? 'border-violet-500 bg-violet-500/[0.03] shadow-sm ring-1 ring-violet-500/30'
          : line.mastered
          ? 'bg-emerald-500/5 border-emerald-500/20'
          : 'bg-card border-border hover:border-border/80'
      }`}
      transition={{ type: 'spring', stiffness: 350, damping: 30 }}
    >
      {/* Drag handle */}
      <div className="flex-shrink-0 pt-1 cursor-grab opacity-30 group-hover:opacity-70 transition-opacity select-none">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" className="text-muted-foreground">
          <circle cx="4" cy="3" r="1.2"/><circle cx="10" cy="3" r="1.2"/>
          <circle cx="4" cy="7" r="1.2"/><circle cx="10" cy="7" r="1.2"/>
          <circle cx="4" cy="11" r="1.2"/><circle cx="10" cy="11" r="1.2"/>
        </svg>
      </div>

      {/* Content */}
      <div className="flex-1 space-y-1.5 min-w-0">
        <p className="text-sm font-semibold text-foreground leading-relaxed">
          {renderHighlightedText(line.original, line.highlights)}
        </p>
        <p className="text-xs text-muted-foreground leading-relaxed flex items-center gap-1.5 flex-wrap">
          <span>{line.translated}</span>
          {hasOriginalAudio && (
            <span className="inline-flex items-center gap-1 font-semibold text-primary"><Volume2 size={12} aria-hidden="true" /> Voz original</span>
          )}
          {line.context && line.context.trim() && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setExpandedTips(prev => ({ ...prev, [idx]: !prev[idx] }));
              }}
              className="text-[10px] font-bold text-amber-500 hover:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/20 flex items-center gap-0.5 transition-all cursor-pointer ml-1 select-none"
              title="Ver dica gramatical / explicação"
            >
              <Sparkles size={9} className="animate-pulse" />
              <span>{expandedTips[idx] ? 'Ocultar Dica' : 'Ver Dica'}</span>
            </button>
          )}
        </p>
        {line.context && line.context.trim() && expandedTips[idx] && (
          <div className="text-[10px] text-amber-400/80 bg-amber-500/5 px-2.5 py-2 rounded-xl border border-amber-500/10 font-mono leading-relaxed mt-2 animate-fadeIn whitespace-pre-wrap">
            <span className="font-bold text-amber-500 mr-1 select-none block mb-1">💡 Dica IA / Explicação:</span>
            {line.context}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 flex-shrink-0 pt-0.5">
        <button
          onClick={(e) => { e.stopPropagation(); speakText(line.original); }}
          className="p-2 rounded-xl hover:bg-primary/10 text-primary transition-colors cursor-pointer border border-border bg-card shadow-sm"
          title={hasOriginalAudio ? 'Ouvir a voz original' : 'Ouvir frase'}
        >
          <Play size={13} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); handleCopyLine(line.original, idx); }}
          className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border border-border bg-card shadow-sm"
          title="Copiar frase"
        >
          {copiedLineIdx === idx ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); handleStartEditLine(idx); }}
          className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border border-border bg-card shadow-sm"
          title="Editar frase"
        >
          <Edit size={13} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); setDeletingLineIdx(idx); }}
          className="p-2 rounded-xl hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer border border-border bg-card shadow-sm"
          title="Deletar frase"
        >
          <Trash2 size={13} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); handleToggleMastered(idx); }}
          className={`p-2 rounded-xl transition-colors cursor-pointer border shadow-sm ${
            line.mastered
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/20'
              : 'bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted'
          }`}
          title={line.mastered ? 'Desmarcar dominada' : 'Marcar como dominada'}
        >
          <Check size={13} />
        </button>
      </div>
    </motion.div>
  );
};
