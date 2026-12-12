import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { isStoragePersisted, requestPersistentStorage } from '../utils/persistentStorage';
import { Button } from './ui/button';

/** Mostra se o navegador pode apagar os dados locais e permite pedir a proteção. */
export function StorageProtection() {
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    isStoragePersisted().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  if (persisted === null) return null;

  const handleRequest = async () => {
    const granted = await requestPersistentStorage().catch(() => false);
    setPersisted(granted);
    if (granted) toast.success('Dados locais protegidos!');
    else toast.info('O navegador ainda não permitiu. Instalar o app ou usá-lo com frequência costuma liberar.');
  };

  return persisted ? (
    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
      <ShieldCheck size={14} className="shrink-0" /> Dados protegidos: o navegador não os apaga para liberar espaço.
    </p>
  ) : (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
        <ShieldAlert size={14} className="shrink-0" /> O navegador pode apagar seus dados se faltar espaço no disco.
      </p>
      <Button variant="outline" onClick={handleRequest} className="h-8 shrink-0 rounded-xl text-xs font-bold cursor-pointer">
        Proteger
      </Button>
    </div>
  );
}
