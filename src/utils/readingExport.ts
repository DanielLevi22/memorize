import { toast } from 'sonner';
import { db } from '../db/db';
import type { TextLine, TextResource } from '../types';
import { translateSentences } from './readingProcessor';

/** Escolha feita no modal de exportar para a Leitura. */
export interface ReadingDestination {
  /** Pasta existente; vazio quando `newCollectionName` deve ser criada. */
  collectionId?: string;
  newCollectionName?: string;
  /** Texto que recebe as frases; vazio para criar um novo. */
  textId?: string;
  title: string;
  category: NonNullable<TextResource['category']>;
  theme?: string;
}

/** Devolve a pasta escolhida, criando-a se for nova. */
export async function resolveCollection({ collectionId, newCollectionName }: ReadingDestination): Promise<string> {
  if (collectionId) return collectionId;
  if (!newCollectionName) throw new Error('Escolha uma pasta.');
  const id = crypto.randomUUID();
  await db.readingCollections.add({ id, title: newCollectionName, createdAt: Date.now(), updatedAt: Date.now() });
  return id;
}

/** Acrescenta frases ao fim de um texto, sem mexer nas que já estão lá. */
export function appendLines(textId: string, lines: TextLine[]): Promise<void> {
  return db.transaction('rw', db.texts, async () => {
    const text = await db.texts.get(textId);
    if (!text) throw new Error('Texto de destino não encontrado.');
    await db.texts.update(textId, {
      lines: [...(text.lines || []), ...lines],
      fullTextOriginal: [text.fullTextOriginal, ...lines.map(l => l.original)].filter(Boolean).join('\n'),
      fullTextTranslated: [text.fullTextTranslated, ...lines.map(l => l.translated)].filter(Boolean).join('\n'),
      updatedAt: Date.now()
    });
  });
}

/** Frases que faltam traduzir em cada texto que está sendo traduzido agora. */
const queues = new Map<string, Set<string>>();

/**
 * Traduz, com a API gratuita, as frases do texto que ainda estão sem tradução.
 *
 * Cada frase é gravada assim que fica pronta, e versos repetidos gastam uma tradução só. Se a cota
 * acabar no meio, basta chamar de novo: só o que falta é traduzido.
 */
export async function fillMissingTranslations(
  textId: string,
  originals: string[],
  onProgress?: (done: number, total: number) => void,
  onTranslated?: (original: string, translated: string) => void
): Promise<void> {
  const running = queues.get(textId);
  if (running) {
    // A tradução em andamento também percorre as frases acrescentadas aqui
    originals.forEach(o => running.add(o));
    return;
  }

  const queue = new Set(originals);
  queues.set(textId, queue);
  try {
    let done = 0;
    for (const original of queue) {
      onProgress?.(++done, queue.size);
      const text = await db.texts.get(textId);
      if (!text) return;
      const same = text.lines.filter(l => l.original === original);
      if (!original.trim() || !same.some(l => !l.translated)) continue;

      const translated = same.find(l => l.translated)?.translated
        || (await translateSentences([original]))[0].translated;
      if (!translated) continue;

      await db.transaction('rw', db.texts, async () => {
        // Relê: o texto pode ter sido editado enquanto a API respondia
        const current = await db.texts.get(textId);
        if (!current) return;
        const lines = current.lines.map(l => l.original === original && !l.translated ? { ...l, translated } : l);
        await db.texts.update(textId, {
          lines,
          fullTextTranslated: lines.map(l => l.translated).join('\n'),
          updatedAt: Date.now()
        });
      });
      onTranslated?.(original, translated);
    }
  } finally {
    queues.delete(textId);
  }
}

/** Traduz o que falta avisando o andamento, em qualquer tela em que o usuário esteja. */
export async function translateInBackground(
  textId: string,
  lines: TextLine[],
  onTranslated?: (original: string, translated: string) => void
) {
  const missing = lines.filter(l => !l.translated).map(l => l.original);
  if (missing.length === 0) return;
  const id = `translate-${textId}`;
  try {
    await fillMissingTranslations(
      textId,
      missing,
      (done, total) => toast.loading(`Traduzindo frases ${done}/${total}...`, { id, action: undefined }),
      onTranslated
    );
    toast.success('Tradução das frases concluída!', { id, duration: 4000, action: undefined });
  } catch (err) {
    console.error('Falha ao traduzir as frases:', err);
    toast.error(`Tradução pausada: ${err instanceof Error ? err.message : 'erro desconhecido'}`, {
      id,
      duration: 15000,
      action: { label: 'Continuar', onClick: () => { void translateInBackground(textId, lines, onTranslated); } }
    });
  }
}
