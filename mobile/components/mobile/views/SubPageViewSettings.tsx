import React, { memo } from 'react';
import { Volume2, Music, Info, ChevronDown } from 'lucide-react';
import { useSound, type SoundType } from '../../../context/SoundContext';
import CalmLuxuryLayout from '../layout/CalmLuxuryLayout';
import MobileSystemMenuPageHeader from '../common/MobileSystemMenuPageHeader';
import { safeCapacitorIsNativeAppShell } from '../../../services/utils/capacitorSafe';

const soundOptions: { label: string; type: SoundType }[] = [
  { label: 'Galaxy (우주 멜로디)', type: 'galaxy' },
  { label: 'Sunrise (희망찬 아침)', type: 'sunrise' },
  { label: 'Breeze (산들바람)', type: 'breeze' },
  { label: 'Piano (피아노)', type: 'piano' },
  { label: 'Harp (하프)', type: 'harp' },
  { label: 'Ding (짧은 딩)', type: 'ding' },
  { label: 'Tick (짧은 틱)', type: 'tick' },
  { label: 'Drop (짧은 드롭)', type: 'drop' },
  { label: '이슬 (맑고 잔잔)', type: 'dew' },
  { label: '들판 (포근한 화음)', type: 'meadow' },
  { label: '시냇물 (가벼운 흐름)', type: 'stream' },
  { label: '살결 (부드러운 두 음)', type: 'linen' },
  { label: '노을 (저녁빛 화음)', type: 'dusk' },
];

export interface SubPageViewSettingsProps {
  title?: string;
  userName?: string;
  setCurrentView?: (view: any) => void;
  toggleMenu?: (open: boolean) => void;
}

const SubPageViewSettings: React.FC<SubPageViewSettingsProps> = ({ title = '설정', userName = '', setCurrentView, toggleMenu }) => {
  const { selectedSound, setSound } = useSound();

  const displayLoginName = (() => {
    const cleaned = String(userName || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim();
    return cleaned || '사용자';
  })();

  return (
    <CalmLuxuryLayout plainBackground={safeCapacitorIsNativeAppShell()} className="flex min-h-0 flex-col bg-[#020617]">
      <MobileSystemMenuPageHeader
        title={title}
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView!}
        onOpenMenu={() => toggleMenu?.(true)}
      />
      <div className="flex-1 overflow-y-auto p-2 scrollbar-hide">
      <div className="w-full max-w-full space-y-6">
        {/* Sound Settings Box */}
        <div className="bg-slate-900/80 border border-white/10 rounded-3xl overflow-hidden shadow-2xl relative">
          {/* Decorative Blur */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

          {/* Box Header */}
          <div className="px-6 py-5 border-b border-white/5 bg-white/5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-500/10 flex items-center justify-center border border-cyan-500/30 shadow-[0_0_15px_rgba(34,211,238,0.2)]">
              <Volume2 size={20} className="text-cyan-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">알림 소리 설정</h3>
              <p className="text-[10px] text-white/40 mt-0.5">
                편안한 톤 위주로 선택하세요. 항목을 고르면 짧게 미리 재생됩니다.
              </p>
            </div>
          </div>

          {/* Content Area */}
          <div className="p-6 space-y-4">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-white/50 uppercase tracking-widest ml-1 flex items-center gap-1">
                <Music size={10} /> Melody Type
              </label>

              {/* Styled Dropdown (Select) */}
              <div className="relative">
                <select
                  value={selectedSound}
                  onChange={(e) => setSound(e.target.value as SoundType)}
                  className="w-full h-14 bg-black/40 border border-white/10 rounded-2xl pl-5 pr-12 text-white text-sm font-bold outline-none appearance-none focus:border-cyan-500/50 focus:bg-black/60 transition-all shadow-inner"
                >
                  {soundOptions.map((option) => (
                    <option key={option.type} value={option.type} className="bg-slate-900 text-white py-2">
                      {option.label}
                    </option>
                  ))}
                </select>
                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-cyan-400">
                  <ChevronDown size={20} />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/5 flex items-start gap-3">
              <Info size={16} className="text-white/30 mt-0.5 shrink-0" />
              <p className="text-[10px] text-white/40 leading-relaxed">
                선택한 멜로디는 구인/구직 글이 새로 등록될 때 재생됩니다.
                설정 페이지를 나가도 선택 사항은 자동 저장됩니다.
              </p>
            </div>
          </div>
        </div>
      </div>
      </div>
    </CalmLuxuryLayout>
  );
};

export default memo(SubPageViewSettings);
