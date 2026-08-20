
import React, { useState } from 'react';
import { Smartphone, ChevronDown, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { CARRIERS } from '../constants';
import { sendRegistrationPhoneOtp, verifyRegistrationPhoneOtp } from '../../../services/registration/phoneOtpApi';
import {
  postAccountRecoveryLookup,
  postAccountRecoveryPassword,
} from '../../../services/registration/accountRecoveryApi';
import { showAppAlert } from '../../../services/ui/appAlertStore';

interface FindAccountModalProps {
  onClose: () => void;
}

const FindAccountModal: React.FC<FindAccountModalProps> = ({ onClose }) => {
    const [activeTab, setActiveTab] = useState<'id' | 'pw'>('id'); 
    const [step, setStep] = useState(1); 
    
    const [name, setName] = useState('');
    const [rrnFront, setRrnFront] = useState('');
    const [rrnBack, setRrnBack] = useState('');
    const [contact, setContact] = useState(''); 
    const [code, setCode] = useState('');
    const [carrier, setCarrier] = useState('');
    const [codeSent, setCodeSent] = useState(false);
    const [statusText, setStatusText] = useState<string>('');
    /** 발송 업체 표기·미수신 안내 */
    const [statusHint, setStatusHint] = useState('');
    /** idle | loading | ok | error */
    const [statusTone, setStatusTone] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
    const [isSending, setIsSending] = useState(false);
    const [recoveryToken, setRecoveryToken] = useState('');
    const [foundLoginId, setFoundLoginId] = useState('');
    const [newPw, setNewPw] = useState('');
    const [newPwConfirm, setNewPwConfirm] = useState('');
    const [pwSubmitting, setPwSubmitting] = useState(false);
    const normalizePhoneDigits = (v: string) => v.replace(/\D/g, '').slice(0, 11);

    const resetRecoveryState = () => {
      setRecoveryToken('');
      setFoundLoginId('');
      setNewPw('');
      setNewPwConfirm('');
    };

    const resetFlowForTab = (tab: 'id' | 'pw') => {
      setActiveTab(tab);
      setStep(1);
      setCode('');
      setCodeSent(false);
      setStatusText('');
      setStatusHint('');
      setStatusTone('idle');
      resetRecoveryState();
    };
    const keepFieldVisible = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      const el = e.currentTarget;
      window.setTimeout(() => {
        try {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch {
          /* no-op */
        }
      }, 120);
    };

    const handleSendCode = () => {
        if (!name.trim()) { showAppAlert('이름을 입력해주세요.'); return; }
        if (rrnFront.length !== 6 || rrnBack.length < 1) { showAppAlert('주민등록번호를 확인해주세요.'); return; }
        if (!carrier || !contact.trim()) { showAppAlert('통신사와 휴대폰 번호를 확인해주세요.'); return; }
        if (isSending) return;

        const phone = normalizePhoneDigits(contact);
        void (async () => {
          try {
            setIsSending(true);
            setStatusHint('');
            setStatusTone('loading');
            setStatusText('인증번호를 발송하고 있습니다…');
            setCodeSent(false);
            const data = await sendRegistrationPhoneOtp({
              phone,
              carrier,
              name,
              purpose: activeTab === 'id' ? 'find_id' : 'find_pw',
            });
            setCodeSent(true);
            setStep(2);
            const mainMsg =
              data.message ||
              '인증번호가 발송되었습니다. 아래 입력란에 입력해 주세요.';
            setStatusTone('ok');
            setStatusText(mainMsg);
            const hintBits: string[] = [];
            if (data.provider) hintBits.push(`발송 채널: ${data.provider}`);
            hintBits.push('문자가 보이지 않으면 스팸·차단 문자함과 발신번호 차단 목록을 확인해 주세요.');
            setStatusHint(hintBits.join(' '));
            if (data.devCode) {
              showAppAlert(
                [
                  `인증번호(점검): ${data.devCode}`,
                  '',
                  '통상은 문자메시지로 수신해야 합니다. 이 알림은 서버에 ILKKUN_SMS_EXPOSE_CODE_IN_API=1 설정 시에만 뜹니다.',
                ].join('\n'),
              );
            }
          } catch (e: unknown) {
            const msg =
              e instanceof Error
                ? e.message
                : '문자 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.';
            setStatusTone('error');
            setStatusText(msg);
            setCodeSent(false);
            setStep(1);
          } finally {
            setIsSending(false);
          }
        })();
    };

    const handleVerify = () => {
        if (code.length < 4) { showAppAlert('인증코드를 정확히 입력해주세요.'); return; }
        const phone = normalizePhoneDigits(contact);
        void (async () => {
            try {
              setStatusHint('');
              setStatusTone('loading');
              setStatusText('인증번호를 확인하고 있습니다…');
              const recoveryFlow = activeTab === 'id' ? 'find_id' : 'find_pw';
            const { recoveryToken: tok } = await verifyRegistrationPhoneOtp(phone, code, recoveryFlow);
            if (!tok) {
              setStatusText('');
              showAppAlert(
                [
                  '인증은 되었지만 계정 찾기용 토큰(recoveryToken)을 받지 못했습니다.',
                  '',
                  '서버에서 아래를 확인해 주세요.',
                  '· server/index.mjs · server/registrationApi.mjs 최신 반영',
                  '· Node 프로세스 재시작 (예: sudo systemctl restart ilkkun-node)',
                  '· nginx에서 /api/auth/ 요청이 Node(예: 127.0.0.1:8888)로 프록시되는지',
                  '',
                  '웹(dist)만 배포하고 Node는 옛 버전이면 이 창이 뜹니다.',
                ].join('\n'),
              );
              return;
            }
            const mode = activeTab === 'id' ? 'find_id' : 'find_pw';
            try {
              const { loginId } = await postAccountRecoveryLookup({
                recoveryToken: tok,
                mode,
                name: name.trim(),
                registrationNumberFront: rrnFront,
                registrationNumberBack: rrnBack,
              });
              setRecoveryToken(tok);
              setFoundLoginId(loginId);
              setNewPw('');
              setNewPwConfirm('');
              setStatusText('');
              setStatusHint('');
              setStatusTone('idle');
              setStep(3);
            } catch (lookupErr: any) {
              setStatusText('');
              setStatusHint('');
              setStatusTone('idle');
              const m = String(lookupErr?.message || '');
              if (m.includes('존재하지') || m.includes('아이디가')) {
                showAppAlert('아이디가 존재하지 않습니다');
              } else {
                showAppAlert(m || '계정을 확인할 수 없습니다.');
              }
            }
          } catch (e: unknown) {
            setStatusText('');
            setStatusHint('');
            setStatusTone('idle');
            showAppAlert(e instanceof Error ? e.message : '인증에 실패했습니다.');
          }
        })();
    };

    const handlePasswordSubmit = () => {
      if (!recoveryToken || !foundLoginId) {
        showAppAlert('인증이 만료되었습니다. 처음부터 다시 진행해 주세요.');
        return;
      }
      const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPw);
      if (newPw.length < 8 || !hasSpecial) {
        showAppAlert('비밀번호는 특수문자를 포함해 8자 이상이어야 합니다.');
        return;
      }
      if (newPw !== newPwConfirm) {
        showAppAlert('비밀번호가 일치하지 않습니다.');
        return;
      }
      void (async () => {
        try {
          setPwSubmitting(true);
          await postAccountRecoveryPassword({
            recoveryToken,
            name: name.trim(),
            registrationNumberFront: rrnFront,
            registrationNumberBack: rrnBack,
            newPassword: newPw,
          });
          showAppAlert('비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.');
          onClose();
        } catch (e: any) {
          showAppAlert(e?.message || '비밀번호 변경에 실패했습니다.');
        } finally {
          setPwSubmitting(false);
        }
      })();
    };

    return (
        /* 
           [수정] 위치 조정: 
           기존 items-end -> items-center justify-center (중앙 정렬) 
           혹은 pb-20 등으로 하단을 띄워 버튼 잘림 방지 
           여기서는 화면 하단에서 약간 띄운 중앙 정렬 스타일로 변경합니다.
        */
        <div
          className="absolute inset-0 z-[100] flex items-start justify-center overflow-y-auto px-4 bg-black/60 backdrop-blur-[2px]"
          style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 0px))', paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
          onClick={onClose}
        >
            
            <div 
                className="relative flex w-full max-w-[min(100%,420px)] flex-col overflow-hidden rounded-[1.4rem] border border-cyan-400/20 bg-gradient-to-b from-[#0f172a] to-[#081225] shadow-2xl shadow-black/50 animate-[slideUpSheet_0.3s_cubic-bezier(0.2,0.8,0.2,1)]" 
                onClick={e => e.stopPropagation()}
            >
                {/* Header Tabs */}
                <div className="flex border-b border-white/10 bg-slate-950/80">
                    <button 
                        type="button"
                        onClick={() => resetFlowForTab('id')} 
                        className={`flex-1 py-4 text-xs font-bold transition-all tracking-widest ${activeTab === 'id' ? 'text-cyan-300 bg-cyan-500/10 border-b-2 border-cyan-400' : 'text-white/45 hover:text-white/70'}`}
                    >
                        ID 찾기
                    </button>
                    <button 
                        type="button"
                        onClick={() => resetFlowForTab('pw')} 
                        className={`flex-1 py-4 text-xs font-bold transition-all tracking-widest ${activeTab === 'pw' ? 'text-cyan-300 bg-cyan-500/10 border-b-2 border-cyan-400' : 'text-white/45 hover:text-white/70'}`}
                    >
                        PW 찾기
                    </button>
                </div>

                <div className="p-3 text-white">
                    {step < 3 ? (
                        <div className="space-y-2.5">
                            <div className="flex p-1 bg-black/35 rounded-lg border border-white/10">
                                <div className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-[10px] font-bold bg-cyan-600 text-white shadow-sm">
                                    <Smartphone size={14} /> 휴대폰 본인인증
                                </div>
                            </div>

                            {/* Form Fields */}
                            <div className="space-y-2">
                                {/* 상태 영역: 성공/오류/진행 문구만 표시 (기본 안내 문구는 제거) */}
                                {statusText ? (
                                  <div className="space-y-1">
                                    <div
                                      className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 ${
                                        statusTone === 'error'
                                          ? 'border-rose-400/35 bg-rose-500/15'
                                          : statusTone === 'ok'
                                            ? 'border-emerald-400/30 bg-emerald-500/10'
                                            : 'border-cyan-400/25 bg-cyan-500/10'
                                      }`}
                                    >
                                      {statusTone === 'loading' ? (
                                        <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin text-cyan-300" />
                                      ) : statusTone === 'error' ? (
                                        <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-300" />
                                      ) : (
                                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-300" />
                                      )}
                                      <span
                                        className={`min-w-0 flex-1 text-[11px] font-bold leading-snug ${
                                          statusTone === 'error'
                                            ? 'text-rose-100/95'
                                            : statusTone === 'ok'
                                              ? 'text-emerald-100/95'
                                              : 'text-cyan-50/95'
                                        }`}
                                      >
                                        {statusText}
                                      </span>
                                    </div>
                                    {statusHint ? (
                                      <p className="ml-0.5 text-[10px] leading-relaxed text-white/50">{statusHint}</p>
                                    ) : null}
                                  </div>
                                ) : null}
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-cyan-300/70 uppercase tracking-widest ml-1">성명</label>
                                    <input
                                        type="text" value={name} onChange={e => setName(e.target.value)} onFocus={keepFieldVisible}
                                        className="w-full h-10 bg-black/40 border border-white/10 rounded-md px-3 text-white text-sm outline-none focus:border-cyan-500/50 transition-all placeholder:text-white/35"
                                        placeholder="실명을 입력하세요"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-cyan-300/70 uppercase tracking-widest ml-1">주민등록번호</label>
                                    <div className="grid grid-cols-[minmax(0,1fr)_12px_minmax(0,1fr)] items-center gap-2">
                                        <input
                                            type="tel"
                                            inputMode="numeric"
                                            value={rrnFront}
                                            onChange={e => setRrnFront(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                            onFocus={keepFieldVisible}
                                            className="h-10 bg-black/40 border border-white/10 rounded-md px-3 text-white text-sm text-center tracking-[0.16em] outline-none focus:border-cyan-500/50 placeholder:text-white/35"
                                            placeholder="생년월일"
                                        />
                                        <span className="text-center text-white/40">-</span>
                                        <div className="flex items-center h-10 bg-black/40 border border-white/10 rounded-md px-3">
                                            <input
                                                type="tel"
                                                inputMode="numeric"
                                                value={rrnBack}
                                                onChange={e => setRrnBack(e.target.value.replace(/\D/g, '').slice(0, 1))}
                                                onFocus={keepFieldVisible}
                                                className="min-w-0 flex-1 bg-transparent text-white text-sm text-center outline-none"
                                                placeholder=""
                                            />
                                            <span className="pl-2 font-mono tracking-widest text-white/35">******</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                      <div className="space-y-1">
                                        <label className="text-[10px] font-bold text-cyan-300/70 uppercase tracking-widest ml-1">통신사</label>
                                        <div className="relative">
                                            <select 
                                                value={carrier} onChange={e => setCarrier(e.target.value)} onFocus={keepFieldVisible}
                                                className="w-full h-10 bg-black/40 border border-white/10 rounded-md px-3 text-[11px] text-white appearance-none outline-none focus:border-cyan-500/50 [&>option]:bg-slate-900"
                                            >
                                                <option value="">선택</option>
                                                {CARRIERS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                                            </select>
                                            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
                                        </div>
                                      </div>
                                      <div className="space-y-1">
                                        <label className="text-[10px] font-bold text-cyan-300/70 uppercase tracking-widest ml-1">휴대폰 번호</label>
                                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(5.75rem,6.5rem)] gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
                                            <input 
                                                type="tel" inputMode="numeric" value={contact} onChange={e => setContact(normalizePhoneDigits(e.target.value))} onFocus={keepFieldVisible}
                                                className="min-w-0 flex-1 h-10 bg-black/40 border border-white/10 rounded-md px-3 text-white text-sm outline-none focus:border-cyan-500/50 placeholder:text-white/35"
                                                placeholder="01012345678"
                                            />
                                            <button 
                                                type="button"
                                                onClick={handleSendCode}
                                                disabled={isSending}
                                                className="h-10 w-full bg-cyan-600/90 hover:bg-cyan-500 border border-cyan-400/40 rounded-md text-[10px] font-black text-white transition-[transform,opacity,background-color] disabled:pointer-events-none active:scale-[0.96] aria-busy:bg-cyan-700"
                                                aria-busy={isSending}
                                                aria-label={isSending ? '인증번호 발송 요청 처리 중' : '인증번호 발송'}
                                                style={{
                                                  opacity: isSending ? 0.88 : 1,
                                                  boxShadow: isSending ? '0 0 0 2px rgba(34,211,238,0.35)' : undefined,
                                                }}
                                            >
                                              <span className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                                                {isSending ? (
                                                  <>
                                                    <Loader2 size={14} className="shrink-0 animate-spin text-white/95" aria-hidden />
                                                    <span className="leading-none">발송중</span>
                                                  </>
                                                ) : (
                                                  <span className="leading-none">인증발송</span>
                                                )}
                                              </span>
                                            </button>
                                        </div>
                                      </div>
                                </div>

                                {/* 인증번호 입력란 (항상 표시, 발송 전엔 비활성화) */}
                                <div className="pt-2 mt-1 border-t border-white/10">
                                  <div className={`space-y-1 animate-[fadeIn_0.3s_ease-out] ${codeSent ? '' : 'opacity-60'}`}>
                                    <label className="text-[9px] font-bold text-emerald-400/60 uppercase tracking-widest ml-1">
                                      인증번호 입력
                                    </label>
                                    <div className="grid grid-cols-[minmax(0,1fr)_56px] sm:grid-cols-[minmax(0,1fr)_72px] gap-2">
                                        <input
                                            type="text"
                                            value={code}
                                            onChange={e => setCode(e.target.value)}
                                            onFocus={keepFieldVisible}
                                            disabled={!codeSent}
                                            className="flex-1 h-10 bg-black/60 border border-emerald-500/30 rounded-md px-3 text-white text-sm tracking-widest outline-none disabled:opacity-50"
                                            placeholder={codeSent ? '000000' : '먼저 인증을 눌러주세요'}
                                        />
                                        <button 
                                            onClick={handleVerify}
                                            disabled={!codeSent}
                                            className="h-10 w-full bg-emerald-600 hover:bg-emerald-500 rounded-md text-[10px] font-black text-white transition-all shadow-[0_0_15px_rgba(16,185,129,0.3)] disabled:opacity-40 whitespace-nowrap flex items-center justify-center leading-none"
                                        >
                                            확인
                                        </button>
                                    </div>
                                  </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3 py-2 animate-[fadeIn_0.5s_ease-out]">
                            <div className="flex justify-center">
                              <div className="w-14 h-14 bg-emerald-500/20 rounded-full flex items-center justify-center text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 size={28} />
                              </div>
                            </div>
                            <h4 className="text-center text-base font-bold text-white">
                              {activeTab === 'id' ? '아이디 확인' : '비밀번호 재설정'}
                            </h4>
                            <p className="text-center text-[11px] text-cyan-100/90 leading-relaxed px-1">
                              아이디는 <span className="font-mono font-bold text-cyan-300">&quot;{foundLoginId}&quot;</span> 입니다.
                            </p>
                            <p className="text-center text-[10px] text-white/45">
                              보안을 위해 새 비밀번호를 설정해 주세요. (특수문자 포함 8자 이상)
                            </p>
                            <div className="space-y-1.5 pt-1">
                              <label className="text-[10px] font-bold text-cyan-300/70 uppercase tracking-widest ml-1">새 비밀번호</label>
                              <input
                                type="password"
                                value={newPw}
                                onChange={(e) => setNewPw(e.target.value)}
                                onFocus={keepFieldVisible}
                                autoComplete="new-password"
                                className="w-full h-10 bg-black/40 border border-white/10 rounded-md px-3 text-white text-sm outline-none focus:border-cyan-500/50"
                                placeholder="특수문자 포함 8자 이상"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-cyan-300/70 uppercase tracking-widest ml-1">비밀번호 확인</label>
                              <input
                                type="password"
                                value={newPwConfirm}
                                onChange={(e) => setNewPwConfirm(e.target.value)}
                                onFocus={keepFieldVisible}
                                autoComplete="new-password"
                                className="w-full h-10 bg-black/40 border border-white/10 rounded-md px-3 text-white text-sm outline-none focus:border-cyan-500/50"
                                placeholder="한 번 더 입력"
                              />
                            </div>
                            {newPwConfirm && newPw !== newPwConfirm ? (
                              <p className="text-[10px] text-rose-300 text-center">비밀번호가 일치하지 않습니다.</p>
                            ) : null}
                            <button
                              type="button"
                              onClick={handlePasswordSubmit}
                              disabled={pwSubmitting}
                              className="w-full h-12 mt-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-sm font-bold rounded-xl shadow-lg active:scale-[0.98] transition-all disabled:opacity-40"
                            >
                              {pwSubmitting ? '처리 중…' : '비밀번호 변경 후 완료'}
                            </button>
                        </div>
                    )}
                </div>

                {/* Close Button Bottom - Adjusted style */}
                <button onClick={onClose} className="w-full py-3 text-[10px] font-bold text-white/40 hover:text-white hover:bg-white/5 border-t border-white/5 transition-colors uppercase tracking-[0.2em] bg-[#0a0f16]">
                    닫기 (CLOSE)
                </button>
            </div>

            <style dangerouslySetInnerHTML={{ __html: `
                @keyframes slideUpSheet {
                  from { transform: translateY(20px); opacity: 0; }
                  to { transform: translateY(0); opacity: 1; }
                }
                @keyframes fadeIn {
                  from { opacity: 0; }
                  to { opacity: 1; }
                }
            `}} />
        </div>
    );
};

export default FindAccountModal;
