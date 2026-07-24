import { useRef, useState } from 'react';
import domtoimage from 'dom-to-image-more';
import { Download, Share2, Trophy } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Modal } from './common/Modal';
import type { Coach, CoachTeam, Competition, CoachTitle, Team } from '../models';

interface CoachCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  coach: Coach;
  passagens: CoachTeam[];
  hallItems: { comp: Competition; list: CoachTitle[] }[];
  teams: Team[];
}

export function CoachCardModal({ isOpen, onClose, coach, passagens, hallItems, teams }: CoachCardModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const totalJogos = passagens.reduce((acc, p) => acc + p.jogos, 0);
  const totalVitorias = passagens.reduce((acc, p) => acc + p.vitorias, 0);
  const totalEmpates = passagens.reduce((acc, p) => acc + p.empates, 0);
  const winRate = totalJogos > 0 ? ((totalVitorias * 3 + totalEmpates) / (totalJogos * 3)) * 100 : 0;
  
  const totalTitulos = hallItems.reduce((acc, item) => acc + item.list.length, 0);

  // Extract teams from passagens (sorted chronologically) and titles (as fallback)
  const sortedPassagens = [...passagens].sort((a, b) => a.anoInicio - b.anoInicio);
  const passagensTeamIds = sortedPassagens.map(p => p.teamId);
  const titlesTeamIds = hallItems.flatMap(item => item.list.map(t => t.teamId));
  
  const uniqueTeamIds = Array.from(new Set([...passagensTeamIds, ...titlesTeamIds]));
  const coachTeams = uniqueTeamIds.map(id => teams.find(t => t.id === id)).filter(Boolean) as Team[];
  const clubes = coachTeams.filter(t => t.tipo !== 'Selecao');
  const selecoes = coachTeams.filter(t => t.tipo === 'Selecao');

  const getCoachRank = (titlesCount: number, clubsCount: number, nationalCount: number) => {
    // 1. Níveis Divinos (Focados puramente na insanidade de títulos)
    if (titlesCount >= 100) return 'Deus do Futebol';
    if (titlesCount >= 75) return 'Técnico Imortal';
    if (titlesCount >= 50) return 'Lenda Absoluta';
    
    // 2. Cenários Especiais Extremos
    if (nationalCount >= 15 && titlesCount >= 10) return 'Imperador das Copas';
    if (titlesCount >= 25 && clubsCount <= 3) return 'Mito da Fidelidade'; // Muitos títulos em poucos times
    if (clubsCount >= 30 && titlesCount <= 5) return 'Técnico Mercenário'; // Rodou o mundo, ganhou pingado
    if (clubsCount >= 20 && titlesCount === 0) return 'Professor Sofredor'; // Muito time, nenhuma taça
    if (nationalCount >= 10 && titlesCount === 0) return 'Turista de Copas'; // Muitas seleções, nenhum título

    // 3. Foco em Seleções (Internacional)
    if (nationalCount >= 10 && titlesCount >= 8) return 'Rei das Nações';
    if (nationalCount >= 6 && titlesCount >= 10) return 'Mestre Internacional';
    if (nationalCount >= 5 && titlesCount <= 3) return 'Técnico Globalizado';
    
    // 4. Altos Títulos (Geral)
    if (titlesCount >= 40) return 'Ícone Histórico';
    if (titlesCount >= 30) return 'Lenda Viva';
    if (titlesCount >= 25) return 'Técnico Soberano';
    if (titlesCount >= 20) return 'Mestre da Tática';
    if (titlesCount >= 15) return 'Gênio da Prancheta';
    if (titlesCount >= 12) return 'Técnico Multicampeão';
    
    // 5. Cenários de "Andarilho" (Muitos clubes, títulos medianos/baixos)
    if (clubsCount >= 15 && titlesCount <= 4) return 'Técnico Mochileiro';
    if (clubsCount >= 10 && titlesCount <= 2) return 'Andarilho da Bola';
    if (clubsCount >= 8 && titlesCount <= 1) return 'Técnico Folclórico';

    // 6. Níveis Consagrados
    if (titlesCount >= 9) return 'Técnico Consagrado';
    if (titlesCount >= 7) return 'Técnico de Elite';
    if (titlesCount >= 5 && clubsCount <= 4) return 'Técnico Eficiente';
    if (titlesCount >= 4) return 'Técnico Vencedor';
    
    // 7. Níveis Iniciais de Conquista
    if (titlesCount >= 3) return 'Técnico Respeitado';
    if (titlesCount >= 2) return 'Técnico Promissor';
    if (titlesCount === 1) return 'Campeão Estreante';
    
    // 8. Zero Títulos
    if (clubsCount >= 6) return 'Técnico Persistente';
    if (clubsCount >= 4) return 'Técnico Esforçado';
    if (clubsCount >= 2) return 'Técnico Amador';
    
    return 'Técnico Iniciante';
  };

  const [circleColor, setCircleColor] = useState('#eab308');

  const generateCanvas = async (): Promise<Blob | null> => {
    if (!cardRef.current) return null;
    
    const imgs = cardRef.current.querySelectorAll('img');
    const imageMap = new Map<string, string>();
    const blobUrls: string[] = [];

    const proxies = [
      (url: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
      (url: string) => `https://corsproxy.io/?${encodeURIComponent(url)}`,
      (url: string) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`
    ];

    // Fetch images in parallel with multiple proxy fallbacks
    await Promise.all(Array.from(imgs).map(async (img) => {
      const src = img.src;
      if (src.startsWith('http') && !src.startsWith(window.location.origin) && !src.startsWith('blob:')) {
        let success = false;
        
        // 1. Try native fetch first (for sites that support CORS like Wikipedia, Imgur)
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 3000);
          const response = await fetch(src, { mode: 'cors', signal: controller.signal });
          clearTimeout(timeoutId);
          
          if (response.ok) {
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            blobUrls.push(blobUrl);
            imageMap.set(src, blobUrl);
            success = true;
          }
        } catch (err) {
          // Native fetch failed (CORS block or network error), fallback to proxies
        }

        // 2. Fallback to proxies if native fetch failed
        if (!success) {
          for (const proxy of proxies) {
            if (success) break;
            try {
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 4000);
              const response = await fetch(proxy(src), { signal: controller.signal });
              clearTimeout(timeoutId);
              
              if (response.ok) {
                const blob = await response.blob();
                const blobUrl = URL.createObjectURL(blob);
                blobUrls.push(blobUrl);
                imageMap.set(src, blobUrl);
                success = true;
              }
            } catch (err) {
              // Ignore proxy failure, try next
            }
          }
        }
        
        if (!success) {
          console.warn('Native and all proxies failed for:', src);
        }
      }
    }));

    // Apply blob URLs to a cloned DOM tree manually to avoid mutating real DOM
    const clone = cardRef.current.cloneNode(true) as HTMLElement;
    const clonedImgs = clone.querySelectorAll('img');
    clonedImgs.forEach(img => {
      if (imageMap.has(img.src)) {
        img.src = imageMap.get(img.src)!;
      } else if (img.src.startsWith('http') && !img.src.startsWith(window.location.origin) && !img.src.startsWith('blob:')) {
        // Hide image completely if it failed to load via all proxies, preventing crash
        img.style.display = 'none';
        img.removeAttribute('src');
      }
    });

    // Ensure the clone is visible for rendering
    clone.style.position = 'absolute';
    clone.style.top = '-9999px';
    clone.style.left = '-9999px';
    
    // Adiciona margens laterais na hora de exportar para "engordar" a imagem.
    // Isso melhora a proporção (aspect ratio) para que o WhatsApp não precise
    // cortar o topo e o fundo na miniatura do chat.
    clone.style.paddingLeft = '80px';
    clone.style.paddingRight = '80px';
    clone.style.paddingTop = '20px';
    clone.style.paddingBottom = '20px';
    document.body.appendChild(clone);

    try {
      const scale = 3;
      const dataUrl = await domtoimage.toPng(clone, {
        width: clone.offsetWidth * scale,
        height: clone.offsetHeight * scale,
        style: {
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          width: `${clone.offsetWidth}px`,
          height: `${clone.offsetHeight}px`,
        }
      });
      
      const res = await fetch(dataUrl);
      return await res.blob();
    } finally {
      document.body.removeChild(clone);
      blobUrls.forEach(url => URL.revokeObjectURL(url));
    }
  };

  const handleDownload = async () => {
    if (!cardRef.current) return;
    const toastId = toast.loading('Gerando imagem...');
    try {
      const blob = await generateCanvas();
      if (!blob) throw new Error('Canvas nulo');
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `card-${coach.nome.replace(/\s+/g, '-').toLowerCase()}.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Imagem baixada!', { id: toastId });
    } catch (e) {
      console.error(e);
      toast.error('Erro ao gerar imagem.', { id: toastId });
    }
  };

  const handleShareWhatsApp = async () => {
    if (!cardRef.current) return;
    const toastId = toast.loading('Gerando imagem...');
    try {
      const blob = await generateCanvas();
      if (!blob) throw new Error('Canvas nulo');
      
      const file = new File([blob], 'card.png', { type: 'image/png' });
      
      // try navigator.share with files
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        toast.dismiss(toastId);
        await navigator.share({
          title: 'Card do Treinador',
          text: `Estatísticas incríveis de ${coach.nome}!`,
          files: [file]
        });
      } else {
        toast.dismiss(toastId);
        // Fallback se n suportar arquivo ou web share API
        const text = encodeURIComponent(`Olha as estatísticas de ${coach.nome}!\nTítulos: ${totalTitulos}\nVitórias: ${totalVitorias}`);
        window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
      }
    } catch (e) {
      console.error(e);
      toast.error('Erro ao compartilhar.', { id: toastId });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Card do Treinador">
      <div className="flex flex-col items-center pb-4 max-h-[80vh] overflow-y-auto">
        {/* Actions Bar */}
        <div className="w-[360px] sm:w-[400px] flex justify-between items-center mb-4 shrink-0">
          <div className="flex items-center gap-2 bg-secondary/30 px-3 py-1.5 rounded-lg">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Cor da Bolinha</label>
            <input 
              type="color" 
              value={circleColor}
              onChange={(e) => setCircleColor(e.target.value)}
              className="w-6 h-6 p-0 border-0 rounded cursor-pointer bg-transparent"
            />
          </div>
        </div>

        {/* The Card */}
        <div 
          ref={cardRef} 
          className="shrink-0 relative w-[360px] sm:w-[380px] pt-5 px-6 pb-5 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 shadow-2xl text-white flex flex-col items-center overflow-hidden"
        >
          {/* Subtle background overlay */}
          <div className="absolute inset-0 bg-black/10 pointer-events-none" />
          <div className="absolute top-0 right-0 w-32 h-32 bg-yellow-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
          
          {/* Header (Initials) */}
          <div 
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-2xl sm:text-3xl font-black text-slate-900 border-2 sm:border-4 border-slate-900 mt-2 z-10 shrink-0"
            style={{ 
              background: circleColor,
              boxShadow: `0 0 15px ${circleColor}80`
            }}
          >
            {coach.nome.substring(0, 2).toUpperCase()}
          </div>
          
          <div className="text-center mt-2 z-10 w-full px-2">
            <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-wider text-center leading-tight whitespace-nowrap overflow-hidden text-ellipsis">
              {coach.nome}
            </h2>
            <div className="text-yellow-400 font-bold text-[10px] sm:text-xs tracking-widest uppercase mb-2">
              {getCoachRank(totalTitulos, clubes.length, selecoes.length)}
            </div>
          </div>

          {/* Divider */}
          <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-500 to-transparent my-2 z-10 shrink-0" />

          {/* Stats Grid */}
          <div className="w-full grid grid-cols-3 gap-2 text-center mt-1 z-10 shrink-0">
            <div className="flex flex-col">
              <span className="text-lg sm:text-xl font-bold">{totalTitulos}</span>
              <span className="text-[9px] uppercase text-slate-400">Títulos</span>
            </div>
            <div className="flex flex-col">
              <span className="text-lg sm:text-xl font-bold">{winRate.toFixed(1)}%</span>
              <span className="text-[9px] uppercase text-slate-400">Aproveitamento</span>
            </div>
            <div className="flex flex-col">
              <span className="text-lg sm:text-xl font-bold">{totalJogos}</span>
              <span className="text-[9px] uppercase text-slate-400">Jogos</span>
            </div>
          </div>

          <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-500 to-transparent my-3 z-10 shrink-0" />

          {/* Titles */}
          <div className="w-full flex flex-col justify-center gap-2 z-10 shrink-0">
            <p className="text-[10px] uppercase text-slate-400 text-center tracking-widest mb-1 shrink-0">Conquistas</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hallItems.length > 0 ? hallItems.map((item, idx) => (
                <div key={idx} className="flex flex-col items-center">
                  {item.comp?.logoTrofeu ? (
                    <img src={item.comp.logoTrofeu} alt="Troféu" className="w-6 h-6 sm:w-7 sm:h-7 object-contain drop-shadow-md" />
                  ) : (
                    <Trophy className="w-6 h-6 sm:w-7 sm:h-7 text-yellow-500 drop-shadow-md" />
                  )}
                  <span className="font-black text-[10px] sm:text-xs mt-0.5">{item.list.length}x</span>
                </div>
              )) : (
                <p className="text-xs text-slate-400 italic">Nenhum título oficial.</p>
              )}
            </div>
          </div>

          {(clubes.length > 0 || selecoes.length > 0) && (
            <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-500 to-transparent my-3 z-10 shrink-0" />
          )}

          {/* Teams Grid */}
          <div className="w-full flex flex-col items-center gap-2 z-10">
            {clubes.length > 0 && (
              <div className="flex flex-col items-center gap-1.5 w-full">
                <p className="text-[9px] uppercase text-slate-400 tracking-widest">Clubes</p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {clubes.map(clube => (
                    clube.escudo ? (
                       <img key={clube.id} src={clube.escudo} alt={clube.nome} className="w-5 h-5 sm:w-6 sm:h-6 object-contain drop-shadow-md" title={clube.nome} />
                    ) : (
                      <div key={clube.id} className="w-5 h-5 sm:w-6 sm:h-6 bg-white/10 rounded-full flex items-center justify-center text-[8px] font-bold" title={clube.nome}>
                        {clube.nome.substring(0, 2).toUpperCase()}
                      </div>
                    )
                  ))}
                </div>
              </div>
            )}
            
            {selecoes.length > 0 && (
              <div className="flex flex-col items-center gap-1.5 w-full mt-1.5">
                <p className="text-[9px] uppercase text-slate-400 tracking-widest">Seleções</p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {selecoes.map(selecao => (
                    selecao.escudo ? (
                       <img key={selecao.id} src={selecao.escudo} alt={selecao.nome} className="w-5 h-5 sm:w-6 sm:h-6 object-contain drop-shadow-md" title={selecao.nome} />
                    ) : (
                      <div key={selecao.id} className="w-5 h-5 sm:w-6 sm:h-6 bg-white/10 rounded-full flex items-center justify-center text-[8px] font-bold" title={selecao.nome}>
                        {selecao.nome.substring(0, 2).toUpperCase()}
                      </div>
                    )
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer watermark */}
          <div className="mt-auto pt-4 opacity-30 flex items-center justify-center w-full z-10 shrink-0">
            <span className="text-[8px] font-bold tracking-widest uppercase">Brasfoot Ranking</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-4 mt-8 w-full max-w-xs shrink-0">
          <button 
            onClick={handleDownload}
            className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-md font-bold flex flex-col items-center justify-center hover:bg-primary/90 transition-colors shadow-sm"
          >
            <Download size={20} className="mb-1" />
            <span className="text-[11px] uppercase tracking-wide">Baixar</span>
          </button>
          <button 
            onClick={handleShareWhatsApp}
            className="flex-1 bg-green-600 text-white py-2.5 rounded-md font-bold flex flex-col items-center justify-center hover:bg-green-700 transition-colors shadow-sm"
          >
            <Share2 size={20} className="mb-1" />
            <span className="text-[11px] uppercase tracking-wide">WhatsApp</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
