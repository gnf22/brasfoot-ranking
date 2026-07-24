import { useRef } from 'react';
import html2canvas from 'html2canvas';
import { Download, Share2, Trophy } from 'lucide-react';
import { Modal } from './common/Modal';
import type { Coach, CoachTeam, Competition, CoachTitle } from '../models';

interface CoachCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  coach: Coach;
  passagens: CoachTeam[];
  hallItems: { comp: Competition; list: CoachTitle[] }[];
}

export function CoachCardModal({ isOpen, onClose, coach, passagens, hallItems }: CoachCardModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const totalJogos = passagens.reduce((acc, p) => acc + p.jogos, 0);
  const totalVitorias = passagens.reduce((acc, p) => acc + p.vitorias, 0);
  const totalEmpates = passagens.reduce((acc, p) => acc + p.empates, 0);
  const winRate = totalJogos > 0 ? ((totalVitorias * 3 + totalEmpates) / (totalJogos * 3)) * 100 : 0;
  
  const totalTitulos = hallItems.reduce((acc, item) => acc + item.list.length, 0);
  const topTitulos = hallItems.slice(0, 3);

  const handleDownload = async () => {
    if (!cardRef.current) return;
    try {
      const canvas = await html2canvas(cardRef.current, { backgroundColor: null, scale: 3, useCORS: true });
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `card-${coach.nome.replace(/\s+/g, '-').toLowerCase()}.png`;
      a.click();
    } catch (e) {
      console.error(e);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!cardRef.current) return;
    try {
      const canvas = await html2canvas(cardRef.current, { backgroundColor: null, scale: 3, useCORS: true });
      
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        
        const file = new File([blob], 'card.png', { type: 'image/png' });
        
        // try navigator.share with files
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'Card do Treinador',
            text: `Estatísticas incríveis de ${coach.nome}!`,
            files: [file]
          });
        } else {
          // Fallback se n suportar arquivo ou web share API
          const text = encodeURIComponent(`Olha as estatísticas de ${coach.nome}!\nTítulos: ${totalTitulos}\nVitórias: ${totalVitorias}`);
          window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
        }
      });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Card do Treinador">
      <div className="flex flex-col items-center pb-4">
        {/* The Card */}
        <div 
          ref={cardRef} 
          className="relative w-80 h-[450px] bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 rounded-2xl shadow-2xl p-6 border border-slate-700 text-white flex flex-col items-center overflow-hidden"
        >
          {/* Subtle background overlay */}
          <div className="absolute inset-0 bg-black/10 pointer-events-none" />
          <div className="absolute top-0 right-0 w-32 h-32 bg-yellow-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
          
          {/* Header (Initials) */}
          <div className="w-24 h-24 bg-gradient-to-tr from-yellow-500 to-yellow-300 rounded-full flex items-center justify-center text-4xl font-black text-slate-900 shadow-[0_0_20px_rgba(234,179,8,0.5)] border-4 border-slate-900 mt-4 z-10">
            {coach.nome.substring(0, 2).toUpperCase()}
          </div>
          
          <h2 className="mt-4 text-2xl font-black uppercase tracking-wider text-center z-10 leading-tight">
            {coach.nome}
          </h2>
          <p className="text-yellow-400 font-bold text-sm tracking-widest uppercase mb-4 z-10">Treinador Lendário</p>

          {/* Divider */}
          <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-500 to-transparent my-2 z-10" />

          {/* Stats Grid */}
          <div className="w-full grid grid-cols-3 gap-2 text-center mt-2 z-10">
            <div className="flex flex-col">
              <span className="text-xl font-bold">{totalTitulos}</span>
              <span className="text-[10px] uppercase text-slate-400">Títulos</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-bold">{winRate.toFixed(1)}%</span>
              <span className="text-[10px] uppercase text-slate-400">Sucesso</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-bold">{totalJogos}</span>
              <span className="text-[10px] uppercase text-slate-400">Jogos</span>
            </div>
          </div>

          <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-500 to-transparent my-4 z-10" />

          {/* Top Titles */}
          <div className="w-full flex-1 flex flex-col justify-center gap-2 z-10">
            <p className="text-[10px] uppercase text-slate-400 text-center tracking-widest mb-1">Maiores Conquistas</p>
            <div className="flex items-center justify-center gap-4">
              {topTitulos.length > 0 ? topTitulos.map((item, idx) => (
                <div key={idx} className="flex flex-col items-center">
                  {item.comp?.logoTrofeu ? (
                    <img src={item.comp.logoTrofeu} alt="Troféu" className="w-10 h-10 object-contain drop-shadow-md" />
                  ) : (
                    <Trophy className="w-10 h-10 text-yellow-500 drop-shadow-md" />
                  )}
                  <span className="font-black text-lg mt-1">{item.list.length}x</span>
                </div>
              )) : (
                <p className="text-xs text-slate-400 italic">Nenhum título oficial.</p>
              )}
            </div>
          </div>

          {/* Footer watermark */}
          <div className="absolute bottom-3 opacity-30 flex items-center justify-center w-full z-10">
            <span className="text-[8px] font-bold tracking-widest uppercase">Brasfoot Ranking</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-4 mt-8 w-full max-w-xs">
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
