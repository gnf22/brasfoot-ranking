import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

/** Trilha exibida na barra superior (ex.: ["Técnicos", "Guilherme Nascimento"]). */
type Crumbs = string[];

const Ctx = createContext<{ crumbs: Crumbs; setCrumbs: (c: Crumbs) => void }>({ crumbs: [], setCrumbs: () => undefined });

export function PageMetaProvider({ children }: { children: ReactNode }) {
  const [crumbs, setCrumbs] = useState<Crumbs>([]);
  return <Ctx.Provider value={{ crumbs, setCrumbs }}>{children}</Ctx.Provider>;
}

export const usePageMeta = () => useContext(Ctx);

/** Cada tela informa sua trilha: usePageCrumbs(['Técnicos', coach?.nome]). */
export function usePageCrumbs(...crumbs: (string | undefined | null)[]) {
  const { setCrumbs } = useContext(Ctx);
  const key = crumbs.filter(Boolean).join('›');
  useEffect(() => {
    setCrumbs(key ? key.split('›') : []);
    document.title = key ? `${key.split('›').pop()} · Brasfoot` : 'Brasfoot · Ranking de técnicos';
  }, [key, setCrumbs]);
}
