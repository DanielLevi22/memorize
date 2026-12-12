import type React from 'react';
import { Maximize2, ExternalLink } from 'lucide-react';
import { Button } from '../ui/button';
import type { TextResource } from '../../types';

interface PdfShowcaseProps {
  selectedText: TextResource;
  setIsFullscreenPdfOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pdfUrl: string | null;
  renderVitrineText: (rawText: string | undefined) => React.ReactNode;
}

/** Aba Vitrine: o PDF original ou a leitura formatada. */
export const PdfShowcase: React.FC<PdfShowcaseProps> = ({
  selectedText,
  setIsFullscreenPdfOpen,
  pdfUrl,
  renderVitrineText,
}) => {
  return (
    <div className="px-2 md:px-6 py-4 space-y-4 animate-fadeIn">
      {selectedText.pdfFile ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/20 border border-border p-3 rounded-2xl">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" />
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Layout Original (PDF)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={() => setIsFullscreenPdfOpen(true)}
                variant="outline"
                className="text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-8 border-border bg-card hover:bg-muted"
              >
                <Maximize2 size={12} /> Tela Cheia
              </Button>
              <Button
                onClick={() => window.open(pdfUrl || '', '_blank')}
                variant="outline"
                className="text-xs font-bold rounded-xl cursor-pointer gap-1.5 h-8 border-border bg-card hover:bg-muted"
              >
                <ExternalLink size={12} /> Abrir em Nova Guia
              </Button>
            </div>
          </div>
          <div className="w-full rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <iframe
              src={pdfUrl || ''}
              className="w-full h-[78vh] border-0"
              title={selectedText.title}
            />
          </div>
        </div>
      ) : (
        renderVitrineText(selectedText.rawPdfText)
      )}
    </div>
  );
};
