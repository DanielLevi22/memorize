import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronDown, FileSpreadsheet, X } from 'lucide-react';
import { db } from '../db/db';
import type { ReadingDestination } from '../utils/readingExport';

const NEW_COLLECTION = 'new_collection';
const NEW_TEXT = 'new_text';

interface ExportToReadingModalProps {
  onClose: () => void;
  onConfirm: (destination: ReadingDestination) => void | Promise<void>;
  /** O que está sendo exportado. */
  children: React.ReactNode;
  defaultTitle: string;
  defaultCategory: ReadingDestination['category'];
  defaultTheme?: string;
  /** Pasta já escolhida antes, ao reabrir algo que já foi exportado. */
  defaultCollectionId?: string;
  themeSuggestions?: string[];
  /** Ação extra à esquerda do rodapé. */
  footerAction?: React.ReactNode;
}

const fieldClass = 'w-full bg-muted/60 border border-border text-foreground rounded-xl focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 placeholder:text-muted-foreground/50 font-semibold transition-all';
const labelClass = 'block text-[10px] font-bold text-muted-foreground tracking-wider uppercase';

/** Pergunta a pasta e o texto de destino. Usado na Mineração e no Karaokê; monte só quando aberto. */
export const ExportToReadingModal: React.FC<ExportToReadingModalProps> = ({
  onClose,
  onConfirm,
  children,
  defaultTitle,
  defaultCategory,
  defaultTheme = '',
  defaultCollectionId = '',
  themeSuggestions = [],
  footerAction,
}) => {
  const collections = useLiveQuery(() => db.readingCollections.toArray()) || [];
  // Só textos de leitura: anexar à letra de outra música estragaria o karaokê dela
  const existingTexts = useLiveQuery(() => db.texts.where('type').equals('reading').toArray()) || [];

  const [collectionId, setCollectionId] = useState(defaultCollectionId);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [textId, setTextId] = useState(defaultCollectionId ? NEW_TEXT : '');
  const [title, setTitle] = useState(defaultTitle);
  const [category, setCategory] = useState(defaultCategory);
  const [theme, setTheme] = useState(defaultTheme);
  const [isSaving, setIsSaving] = useState(false);

  const isNewCollection = collectionId === NEW_COLLECTION;
  const isNewText = textId === NEW_TEXT;
  const textsInCollection = existingTexts.filter(t => t.collectionId === collectionId);

  const handleCollectionChange = (id: string) => {
    setCollectionId(id);
    const hasTexts = existingTexts.some(t => t.collectionId === id);
    setTextId(hasTexts ? '' : NEW_TEXT);
  };

  const canConfirm = !isSaving && !!collectionId && !!textId
    && (!isNewCollection || !!newCollectionName.trim())
    && (!isNewText || !!title.trim());

  const handleConfirm = async () => {
    setIsSaving(true);
    try {
      await onConfirm({
        collectionId: isNewCollection ? undefined : collectionId,
        newCollectionName: isNewCollection ? newCollectionName.trim() : undefined,
        textId: isNewText ? undefined : textId,
        title: isNewText ? title.trim() : existingTexts.find(t => t.id === textId)?.title || '',
        category,
        theme: theme.trim() || undefined
      });
    } finally {
      setIsSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Exportar para Leitura"
        className="bg-card border border-border w-full max-w-md max-h-full rounded-2xl shadow-2xl p-6 relative overflow-y-auto wrap-anywhere space-y-4 animate-in zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <h3 className="text-sm font-extrabold text-foreground flex items-center gap-2 uppercase tracking-wide">
            <FileSpreadsheet className="text-violet-400" size={18} />
            <span>Exportar para Leitura</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="bg-muted/60 border border-border/60 rounded-xl p-3.5 text-xs text-muted-foreground leading-relaxed font-medium">
          {children}
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="export-collection" className={labelClass}>Pasta de Destino (Coleção)</label>
            <div className="relative">
              <select
                id="export-collection"
                value={collectionId}
                onChange={(e) => handleCollectionChange(e.target.value)}
                className={`${fieldClass} appearance-none text-sm pl-3.5 pr-10 py-2.5 cursor-pointer`}
              >
                <option value="" disabled>-- Selecione uma Pasta --</option>
                <option value={NEW_COLLECTION}>+ Criar Nova Pasta...</option>
                {collections.map(c => <option key={c.id} value={c.id}>📁 {c.title}</option>)}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" size={14} />
            </div>

            {isNewCollection && (
              <div className="pt-1.5 animate-in fade-in slide-in-from-top-1 duration-200">
                <input
                  type="text"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="Nome da Nova Pasta..."
                  aria-label="Nome da Nova Pasta"
                  className={`${fieldClass} px-3.5 py-2.5 text-sm`}
                />
              </div>
            )}
          </div>

          {collectionId && (
            <div className="space-y-4 pt-1 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="space-y-1.5">
                <label htmlFor="export-text" className={labelClass}>Texto de Destino</label>
                <div className="relative">
                  <select
                    id="export-text"
                    value={textId}
                    onChange={(e) => setTextId(e.target.value)}
                    className={`${fieldClass} appearance-none text-sm pl-3.5 pr-10 py-2.5 cursor-pointer`}
                  >
                    <option value="" disabled>-- Selecione um Texto --</option>
                    <option value={NEW_TEXT}>{defaultCollectionId ? '📖 Manter em um texto próprio' : '+ Criar Novo Texto...'}</option>
                    {textsInCollection.map(t => (
                      <option key={t.id} value={t.id}>📖 {t.title} {t.theme ? `(#${t.theme})` : ''}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" size={14} />
                </div>
              </div>

              {isNewText && (
                <div className="space-y-4 p-3.5 bg-muted/30 border border-border/60 rounded-2xl animate-in fade-in slide-in-from-top-1.5 duration-200">
                  <div className="space-y-1.5">
                    <label htmlFor="export-title" className={labelClass}>Título do Texto</label>
                    <input
                      id="export-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex: ep 1"
                      className={`${fieldClass} px-3.5 py-2.5 text-sm`}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <label htmlFor="export-category" className={labelClass}>Classificação</label>
                      <div className="relative">
                        <select
                          id="export-category"
                          value={category}
                          onChange={(e) => setCategory(e.target.value as ReadingDestination['category'])}
                          className={`${fieldClass} appearance-none text-xs pl-3.5 pr-8 py-2 cursor-pointer`}
                        >
                          <option value="series">📺 Seriado</option>
                          <option value="movie">🎬 Filme</option>
                          <option value="music">🎵 Música</option>
                          <option value="random">🔀 Aleatório</option>
                        </select>
                        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" size={12} />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="export-theme" className={labelClass}>Tema do Texto</label>
                      <input
                        id="export-theme"
                        list="export-themes-list"
                        type="text"
                        value={theme}
                        onChange={(e) => setTheme(e.target.value)}
                        placeholder="Opcional..."
                        className={`${fieldClass} px-3 py-1.5 text-xs`}
                      />
                      <datalist id="export-themes-list">
                        {themeSuggestions.map(t => <option key={t} value={t} />)}
                      </datalist>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border/60">
          {footerAction && <div className="mr-auto">{footerAction}</div>}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-border rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors border-none"
          >
            <Check size={14} />
            <span>Confirmar e Enviar</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
