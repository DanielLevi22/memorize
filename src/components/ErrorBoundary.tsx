import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './ui/button';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Quando muda (ex.: troca de aba), o erro é descartado e a tela tenta de novo. */
  resetKey?: string;
}

/** Mostra uma tela de recuperação em vez de deixar o app em branco quando algo quebra. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro de renderização:', error, info.componentStack);
  }

  componentDidUpdate(prev: ErrorBoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div role="alert" className="flex flex-col items-center justify-center text-center p-10 gap-4 min-h-[50vh] text-foreground">
        <AlertTriangle size={44} className="text-amber-500" />
        <h2 className="font-bold text-lg">Algo deu errado nesta tela</h2>
        <p className="text-sm text-muted-foreground max-w-sm">
          Seus cards e seu progresso continuam salvos neste aparelho. Recarregue para continuar.
        </p>
        <Button className="cursor-pointer" onClick={() => window.location.reload()}>Recarregar</Button>
        <details className="text-xs text-muted-foreground max-w-md">
          <summary className="cursor-pointer">Detalhes técnicos</summary>
          <p className="mt-2 break-words">{this.state.error.message}</p>
        </details>
      </div>
    );
  }
}
