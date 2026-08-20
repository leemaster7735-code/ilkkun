
import React, { useState } from 'react';
import { X, ChevronRight, Check } from 'lucide-react';
import MobilePremiumBackButton from '../common/MobilePremiumBackButton';
import { KOREA_ADDRESS_DATA } from '../../../services/mock/addressData';

interface HierarchicalAddressModalProps {
  onClose: () => void;
  onComplete: (data: { sido: string; sigungu: string; dong?: string; fullText: string }) => void;
}

const HierarchicalAddressModal: React.FC<HierarchicalAddressModalProps> = ({ onClose, onComplete }) => {
  const [step, setStep] = useState(1); // 1: 시도, 2: 구군, 3: 동
  const [selectedSido, setSelectedSido] = useState<string>('');
  const [selectedSigungu, setSelectedSigungu] = useState<string>('');
  
  const currentSidoNode = KOREA_ADDRESS_DATA.find(n => n.label === selectedSido);
  const currentSigunguNode = currentSidoNode?.children?.find(n => n.label === selectedSigungu);

  const handleSidoSelect = (label: string) => {
    setSelectedSido(label);
    setStep(2);
  };

  const handleSigunguSelect = (label: string) => {
    setSelectedSigungu(label);
    setStep(3);
  };

  const handleDongSelect = (label: string) => {
    const fullText = `${selectedSido} ${selectedSigungu} ${label}`;
    onComplete({
      sido: selectedSido,
      sigungu: selectedSigungu,
      dong: label,
      fullText
    });
  };

  const handleBack = () => {
    if (step === 2) setStep(1);
    if (step === 3) setStep(2);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-md animate-[fadeIn_0.2s_ease-out]">
      <div className="w-full max-w-[360px] bg-slate-900 border border-white/10 rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="p-6 border-b border-white/5 flex items-center justify-between bg-white/5">
          <div className="flex items-center gap-3">
            {step > 1 && (
              <MobilePremiumBackButton onClick={handleBack} className="scale-90" />
            )}
            <div className="flex flex-col">
              <span className="text-xs font-bold text-cyan-400 uppercase tracking-widest">Address Select</span>
              <h3 className="text-lg font-bold text-white">
                {step === 1 ? '시/도 선택' : step === 2 ? '구/군 선택' : '동/읍/면 선택'}
              </h3>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-white/20 hover:text-white">
            <X size={20} />
          </button>
        </div>

        {/* Current Path Indicator */}
        <div className="px-6 py-3 bg-black/40 flex items-center gap-2 overflow-x-auto scrollbar-hide border-b border-white/5">
          <div className={`text-[10px] font-bold px-2 py-1 rounded-full ${step >= 1 ? 'bg-cyan-500/20 text-cyan-400' : 'text-white/20'}`}>시/도</div>
          <ChevronRight size={10} className="text-white/10" />
          <div className={`text-[10px] font-bold px-2 py-1 rounded-full ${step >= 2 ? 'bg-cyan-500/20 text-cyan-400' : 'text-white/20'}`}>
            {selectedSido || '미선택'}
          </div>
          <ChevronRight size={10} className="text-white/10" />
          <div className={`text-[10px] font-bold px-2 py-1 rounded-full ${step >= 3 ? 'bg-cyan-500/20 text-cyan-400' : 'text-white/20'}`}>
            {selectedSigungu || '미선택'}
          </div>
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2 custom-scrollbar">
          {step === 1 && KOREA_ADDRESS_DATA.map(node => (
            <button
              key={node.label}
              onClick={() => handleSidoSelect(node.label)}
              className="p-4 rounded-2xl bg-white/5 border border-white/5 hover:border-cyan-500/50 hover:bg-cyan-500/5 text-sm font-bold text-white/80 transition-all flex items-center justify-between group"
            >
              {node.label}
              <ChevronRight size={14} className="text-white/10 group-hover:text-cyan-400" />
            </button>
          ))}

          {step === 2 && currentSidoNode?.children?.map(node => (
            <button
              key={node.label}
              onClick={() => handleSigunguSelect(node.label)}
              className="p-4 rounded-2xl bg-white/5 border border-white/5 hover:border-cyan-500/50 hover:bg-cyan-500/5 text-sm font-bold text-white/80 transition-all flex items-center justify-between group"
            >
              {node.label}
              <ChevronRight size={14} className="text-white/10 group-hover:text-cyan-400" />
            </button>
          ))}

          {step === 3 && (
            <>
              {currentSigunguNode?.children?.map(node => (
                <button
                  key={node.label}
                  onClick={() => handleDongSelect(node.label)}
                  className="p-4 rounded-2xl bg-white/5 border border-white/5 hover:border-cyan-500/50 hover:bg-cyan-500/5 text-sm font-bold text-white/80 transition-all flex items-center justify-between group"
                >
                  {node.label}
                  <Check size={14} className="text-cyan-400 opacity-0 group-hover:opacity-100" />
                </button>
              ))}
              <button
                onClick={() => handleDongSelect('')}
                className="col-span-2 p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-xs font-bold text-cyan-400 hover:bg-cyan-500/20 transition-all text-center"
              >
                동/읍/면 선택 안 함 (전체)
              </button>
            </>
          )}
        </div>

        {/* Footer info */}
        <div className="p-4 bg-white/5 text-center">
          <p className="text-[9px] text-white/20 font-mono tracking-widest">KOREA HIERARCHICAL ADDRESS SYSTEM</p>
        </div>
      </div>
    </div>
  );
};

export default HierarchicalAddressModal;
