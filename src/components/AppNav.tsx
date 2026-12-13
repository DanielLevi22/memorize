import {
  BookOpen, Bot, ClipboardList, GraduationCap, Headphones, Info, Layers, LayoutDashboard, ListChecks,
  MessageSquare, Mic, Search, Settings, Target, TrendingUp, User, type LucideIcon
} from 'lucide-react';
import type { AppTab } from '../types';
import { Button } from './ui/button';

const NAV_ITEMS: { tab: AppTab; label: string; icon: LucideIcon }[] = [
  { tab: 'today', label: 'Plano de Hoje', icon: ListChecks },
  { tab: 'goals', label: 'Objetivos', icon: Target },
  { tab: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { tab: 'exams', label: 'Exames & Diagnóstico', icon: ClipboardList },
  { tab: 'reading', label: 'Leitura', icon: BookOpen },
  { tab: 'library', label: 'Trilha de Leitura', icon: GraduationCap },
  { tab: 'conversation', label: 'Conversação', icon: MessageSquare },
  { tab: 'stats', label: 'Estatísticas', icon: TrendingUp },
  { tab: 'cefr', label: 'Baralhos (SRS)', icon: Layers },
  { tab: 'playlist', label: 'Playlist', icon: Headphones },
  { tab: 'karaoke', label: 'Karaokê e Estúdio', icon: Mic },
  { tab: 'cards', label: 'Banco de Cards', icon: Search },
  { tab: 'mining', label: 'Mineração (Fila)', icon: Bot },
  { tab: 'profile', label: 'Meu Perfil', icon: User },
  { tab: 'settings', label: 'Configurações', icon: Settings },
  { tab: 'history', label: 'Histórico', icon: ClipboardList },
  { tab: 'guide', label: 'Guia & Ajuda', icon: Info }
];

interface AppNavProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  dueCount: number;
  cardCount?: number;
  pendingMiningCount: number;
  /** Nível do usuário; omitido enquanto não há sequência ativa. */
  userLevel?: number;
}

/** Lista de navegação, usada na barra lateral do desktop e na gaveta do celular. */
export function AppNav({ activeTab, onNavigate, dueCount, cardCount, pendingMiningCount, userLevel }: AppNavProps) {
  const renderBadge = (tab: AppTab) => {
    const isActive = activeTab === tab;
    const neutral = isActive
      ? 'bg-background/20 text-primary-foreground'
      : 'bg-muted border border-border text-muted-foreground';

    if (tab === 'cefr' && dueCount > 0) {
      const color = isActive ? 'bg-background text-primary' : 'bg-rose-500 text-white shadow-rose-500/20';
      return <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-sm ${color}`}>{dueCount}</span>;
    }
    if (tab === 'cards' && cardCount !== undefined) {
      return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${neutral}`}>{cardCount}</span>;
    }
    if (tab === 'mining' && pendingMiningCount > 0) {
      return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${neutral}`}>{pendingMiningCount}</span>;
    }
    if (tab === 'profile' && userLevel !== undefined) {
      return <span className="text-[10px] font-bold bg-amber-500 text-zinc-950 px-2 py-0.5 rounded-full">Nív. {userLevel}</span>;
    }
    return null;
  };

  return (
    <nav className="flex flex-col gap-2">
      {NAV_ITEMS.map(({ tab, label, icon: Icon }) => (
        <Button
          key={tab}
          variant="ghost"
          aria-current={activeTab === tab ? 'page' : undefined}
          className={`w-full justify-between font-semibold text-sm h-11 px-4 rounded-xl cursor-pointer transition-all duration-200 ${
            activeTab === tab
              ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
          }`}
          onClick={() => onNavigate(tab)}
        >
          <div className="flex items-center gap-3">
            <Icon size={16} />
            <span>{label}</span>
          </div>
          {renderBadge(tab)}
        </Button>
      ))}
    </nav>
  );
}
