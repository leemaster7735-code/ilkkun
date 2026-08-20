import React, { useEffect, useState } from 'react';
import { Radar, Save } from 'lucide-react';
import {
  ERRAND_AI_DISPATCH_CONFIG_DEFAULT,
  ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX,
  ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN,
  ERRAND_AI_DISPATCH_RADIUS_KM_MAX,
  ERRAND_AI_DISPATCH_RADIUS_KM_MIN,
  normalizeErrandAiDispatchConfig,
  type ErrandAiDispatchConfig,
} from '@ilkkun/api';
import { adminAlert } from '../../../utils/adminDialog';
import {
  fetchErrandAiDispatchConfigFromServer,
  putErrandAiDispatchConfigToServer,
} from '../../../services/errand/errandAiDispatchConfigApi';

export default function ErrandAiDispatchSettingsCard() {
  const [draft, setDraft] = useState<ErrandAiDispatchConfig>(() => ({
    ...ERRAND_AI_DISPATCH_CONFIG_DEFAULT,
  }));
  const [radiusText, setRadiusText] = useState(String(ERRAND_AI_DISPATCH_CONFIG_DEFAULT.radiusKm));
  const [timeoutText, setTimeoutText] = useState(
    String(ERRAND_AI_DISPATCH_CONFIG_DEFAULT.proposalTimeoutSec),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      const remote = await fetchErrandAiDispatchConfigFromServer(ac.signal);
      if (!remote || ac.signal.aborted) return;
      setDraft(remote);
      setRadiusText(String(remote.radiusKm));
      setTimeoutText(String(remote.proposalTimeoutSec));
    })();
    return () => ac.abort();
  }, []);

  const saveAll = async () => {
    const next = normalizeErrandAiDispatchConfig({
      enabled: draft.enabled,
      radiusKm: radiusText.trim() === '' ? ERRAND_AI_DISPATCH_CONFIG_DEFAULT.radiusKm : Number(radiusText),
      proposalTimeoutSec:
        timeoutText.trim() === ''
          ? ERRAND_AI_DISPATCH_CONFIG_DEFAULT.proposalTimeoutSec
          : Number(timeoutText),
    });
    setDraft(next);
    setRadiusText(String(next.radiusKm));
    setTimeoutText(String(next.proposalTimeoutSec));
    setSaving(true);
    try {
      const saved = await putErrandAiDispatchConfigToServer(next);
      if (saved.ok) {
        setDraft(saved.config);
        setRadiusText(String(saved.config.radiusKm));
        setTimeoutText(String(saved.config.proposalTimeoutSec));
        await adminAlert(
          '저장되었습니다. 모바일 앱·웹이 다음 동기화 시 동일 AI 자동배차 설정을 적용합니다.',
          'success',
        );
        return;
      }
      await adminAlert(
        `서버 반영에 실패했습니다.\n${saved.message}\n\n` +
          'Nginx·Node API·ILKKUN_ADMIN_TOKEN 설정을 확인해 주세요.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full rounded-2xl border border-cyan-500/25 bg-slate-900/60 p-6 shadow-xl md:p-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
            <Radar size={24} />
          </div>
          <div>
            <h4 className="text-xl font-bold text-white md:text-2xl">심부름 AI 자동배차</h4>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-white/50">
              모바일 심부름 목록의 <span className="text-cyan-200/90">AI 자동배차</span> 동작을 설정합니다.{' '}
              <span className="text-amber-200/90">사용 안 함</span>으로 저장하면 이미 켜 둔 기사도 배차 스캔이
              즉시 멈춥니다. <span className="text-cyan-200/90">배차 반경</span>은 기사 현위치 → 심부름 출발지
              직선거리이며, <span className="text-cyan-200/90">제안 응답 시간</span>은 AI 제안 화면의 카운트다운
              길이입니다. 기본값은{' '}
              <span className="text-emerald-200/90">
                사용함 · {ERRAND_AI_DISPATCH_CONFIG_DEFAULT.radiusKm}km ·{' '}
                {ERRAND_AI_DISPATCH_CONFIG_DEFAULT.proposalTimeoutSec}초
              </span>
              입니다. 「전체 저장」 시 서버 DB에 반영되며 모바일이{' '}
              <span className="text-cyan-200/90">GET /api/errand/ai-dispatch-config</span> 로 불러옵니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={saveAll}
          disabled={saving}
          className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 text-sm font-bold text-white shadow-lg shadow-cyan-900/30 transition-colors hover:bg-cyan-500 disabled:opacity-50 md:self-start"
        >
          <Save size={16} /> 전체 저장
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 bg-black/25 text-[11px] font-bold uppercase tracking-wide text-white/45">
              <th className="px-3 py-3 md:px-4">구분</th>
              <th className="px-3 py-3 md:px-4">설정</th>
              <th className="px-3 py-3 md:px-4">허용 범위</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-white/5 text-white/90">
              <td className="px-3 py-3 font-bold text-white md:px-4">자동배차 사용</td>
              <td className="px-3 py-3 md:px-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, enabled: true }))}
                    className={`h-10 min-w-[5rem] rounded-lg border px-4 text-sm font-bold transition-colors ${
                      draft.enabled
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/10 bg-black/35 text-white/50'
                    }`}
                  >
                    사용함
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, enabled: false }))}
                    className={`h-10 min-w-[5rem] rounded-lg border px-4 text-sm font-bold transition-colors ${
                      draft.enabled
                        ? 'border-white/10 bg-black/35 text-white/50'
                        : 'border-rose-400/60 bg-rose-500/20 text-rose-100'
                    }`}
                  >
                    사용 안 함
                  </button>
                </div>
              </td>
              <td className="px-3 py-3 text-white/45 md:px-4">on / off</td>
            </tr>
            <tr className="border-b border-white/5 text-white/90">
              <td className="px-3 py-3 font-bold text-white md:px-4">배차 반경</td>
              <td className="px-3 py-3 md:px-4">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={ERRAND_AI_DISPATCH_RADIUS_KM_MIN}
                    max={ERRAND_AI_DISPATCH_RADIUS_KM_MAX}
                    step={0.5}
                    value={radiusText}
                    onChange={(e) => setRadiusText(e.target.value)}
                    className="h-10 w-28 rounded-lg border border-white/10 bg-black/35 px-3 text-sm font-bold tabular-nums text-white outline-none focus:border-cyan-500/50"
                  />
                  <span className="text-white/45">km</span>
                </div>
              </td>
              <td className="px-3 py-3 tabular-nums text-white/45 md:px-4">
                {ERRAND_AI_DISPATCH_RADIUS_KM_MIN} ~ {ERRAND_AI_DISPATCH_RADIUS_KM_MAX}km (0.5 단위)
              </td>
            </tr>
            <tr className="border-b border-white/5 text-white/90">
              <td className="px-3 py-3 font-bold text-white md:px-4">제안 응답 시간</td>
              <td className="px-3 py-3 md:px-4">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN}
                    max={ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX}
                    step={1}
                    value={timeoutText}
                    onChange={(e) => setTimeoutText(e.target.value)}
                    className="h-10 w-28 rounded-lg border border-white/10 bg-black/35 px-3 text-sm font-bold tabular-nums text-white outline-none focus:border-cyan-500/50"
                  />
                  <span className="text-white/45">초</span>
                </div>
              </td>
              <td className="px-3 py-3 tabular-nums text-white/45 md:px-4">
                {ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MIN} ~{' '}
                {ERRAND_AI_DISPATCH_PROPOSAL_TIMEOUT_SEC_MAX}초 (정수)
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-white/35">
        범위를 벗어난 값은 저장 시 자동으로 보정됩니다. 저장 전까지는 기존 기본값(
        {ERRAND_AI_DISPATCH_CONFIG_DEFAULT.radiusKm}km ·{' '}
        {ERRAND_AI_DISPATCH_CONFIG_DEFAULT.proposalTimeoutSec}초)이 그대로 적용됩니다. 서버 저장 실패 시 위
        안내 메시지를 확인하세요.
      </p>
    </div>
  );
}
