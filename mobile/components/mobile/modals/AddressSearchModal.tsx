import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { showAppAlert } from '../../../services/ui/appAlertStore';
import { buildAddressSearchPayload, type AddressSearchResult } from './addressSearchPayload';

export type { AddressSearchResult };
export { buildAddressSearchPayload, stripZonecodePrefixFromRoad, parseAddressSearchForRegister, mergeAddressDetailExtra, normalizeRegisterAddressPayload } from './addressSearchPayload';

/** daum.Postcode 인스턴스 — 공식 destroy API 없음, embed 내부 참조 정리용 */
type DaumPostcodeInstance = {
  embed?: (el: HTMLElement, opts?: { q?: string; autoClose?: boolean }) => void;
  open?: (opts?: Record<string, unknown>) => void;
  close?: () => void;
  destroy?: () => void;
  _frame?: HTMLIFrameElement | null;
  frame?: HTMLIFrameElement | null;
  [key: string]: unknown;
};

/** iframe 내부 jquery unload 등록 전에 연결 해제 — Permissions-Policy violation 완화 */
function neutralizePostcodeIframe(frame: HTMLIFrameElement) {
  try {
    frame.setAttribute('allow', 'unload');
  } catch {
    /* ignore */
  }
  try {
    const w = frame.contentWindow;
    if (w) {
      try {
        w.onbeforeunload = null;
        w.onunload = null;
      } catch {
        /* cross-origin */
      }
      try {
        (w as Window & { jQuery?: { cleanData?: (nodes: unknown) => void } }).jQuery?.cleanData?.([
          w.document,
        ]);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
  try {
    if (frame.src && frame.src !== 'about:blank') {
      frame.src = 'about:blank';
    }
  } catch {
    /* ignore */
  }
}

function collectPostcodeIframes(host: HTMLElement): HTMLIFrameElement[] {
  return Array.from(host.querySelectorAll('iframe'));
}

/** 공식 close/destroy 없음 — 알려진 내부 메서드·frame 참조 null 처리 */
function disposeDaumPostcodeInstance(instance: DaumPostcodeInstance | null) {
  if (!instance) return;
  for (const key of ['close', 'destroy', 'remove', '_close', '_destroy'] as const) {
    try {
      const fn = instance[key];
      if (typeof fn === 'function') (fn as () => void).call(instance);
    } catch {
      /* ignore */
    }
  }
  for (const frameKey of ['_frame', 'frame', 'iframe', '_iframe'] as const) {
    try {
      const frame = instance[frameKey];
      if (frame && frame instanceof HTMLIFrameElement) {
        neutralizePostcodeIframe(frame);
        frame.remove();
      }
      instance[frameKey] = null;
    } catch {
      /* ignore */
    }
  }
}

/**
 * embed 호스트 정리 — 인스턴스 dispose → iframe unload 핸들러 해제 → about:blank → DOM 제거
 */
function teardownPostcodeEmbed(
  instance: DaumPostcodeInstance | null,
  host: HTMLElement | null,
) {
  disposeDaumPostcodeInstance(instance);
  if (!host) return;
  const frames = collectPostcodeIframes(host);
  for (const frame of frames) {
    neutralizePostcodeIframe(frame);
    try {
      frame.remove();
    } catch {
      /* ignore */
    }
  }
  try {
    host.replaceChildren();
  } catch {
    while (host.firstChild) {
      try {
        host.removeChild(host.firstChild);
      } catch {
        break;
      }
    }
  }
  delete host.dataset.daumEmbedded;
}

function tagPostcodeIframes(host: HTMLElement) {
  for (const frame of collectPostcodeIframes(host)) {
    neutralizePostcodeIframe(frame);
    try {
      frame.setAttribute('title', '다음 우편번호 검색');
      frame.setAttribute('loading', 'lazy');
    } catch {
      /* ignore */
    }
  }
}

interface AddressSearchModalProps {
  isOpen?: boolean;
  onClose: () => void;
  onComplete: (data: AddressSearchResult) => void;
}

const AddressSearchModal: React.FC<AddressSearchModalProps> = ({
  isOpen = true,
  onClose,
  onComplete,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const daumPostcodeRef = useRef<DaumPostcodeInstance | null>(null);
  const embedGenerationRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  const onCloseRef = useRef(onClose);
  onCompleteRef.current = onComplete;
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    const host = containerRef.current;

    if (!isOpen) {
      teardownPostcodeEmbed(daumPostcodeRef.current, host);
      daumPostcodeRef.current = null;
      return;
    }

    const daum = (window as { daum?: { Postcode?: new (opts: Record<string, unknown>) => DaumPostcodeInstance } })
      .daum;

    if (!daum?.Postcode) {
      console.error('Daum Postcode script not loaded');
      showAppAlert('주소 검색 서비스를 로드할 수 없습니다.');
      queueMicrotask(() => onCloseRef.current());
      return;
    }

    if (!host) return;

    teardownPostcodeEmbed(daumPostcodeRef.current, host);
    daumPostcodeRef.current = null;

    const generation = ++embedGenerationRef.current;

    const postcode = new daum.Postcode({
      animation: false,
      oncomplete: function (data: unknown) {
        if (generation !== embedGenerationRef.current) return;
        const payload = buildAddressSearchPayload(data);
        try {
          onCompleteRef.current(payload);
        } catch (err) {
          console.error('[AddressSearchModal] onComplete failed', err);
          showAppAlert('주소를 다시 선택해주세요.');
        }
        /* autoClose:true — 다음 API가 embed DOM을 자체 정리. 이후 ref·잔여 iframe만 정리 */
        queueMicrotask(() => {
          if (generation !== embedGenerationRef.current) return;
          teardownPostcodeEmbed(daumPostcodeRef.current, containerRef.current);
          daumPostcodeRef.current = null;
        });
      },
      onclose: function (state: string) {
        if (generation !== embedGenerationRef.current) return;
        if (state === 'COMPLETE_CLOSE') return;
        teardownPostcodeEmbed(daumPostcodeRef.current, containerRef.current);
        daumPostcodeRef.current = null;
        onCloseRef.current();
      },
      width: '100%',
      height: '100%',
      theme: {
        bgColor: '#0f172a',
        searchBgColor: '#0f172a',
        contentBgColor: '#1e293b',
        pageBgColor: '#1e293b',
        textColor: '#FFFFFF',
        queryTextColor: '#FFFFFF',
        postcodeTextColor: '#ea580c',
        emphTextColor: '#22d3ee',
        outlineColor: '#334155',
      },
    });

    daumPostcodeRef.current = postcode;

    try {
      postcode.embed?.(host, { autoClose: true });
      host.dataset.daumEmbedded = '1';
      tagPostcodeIframes(host);
    } catch (err) {
      console.error('[AddressSearchModal] embed failed', err);
      teardownPostcodeEmbed(daumPostcodeRef.current, host);
      daumPostcodeRef.current = null;
      showAppAlert('주소 검색 화면을 불러오지 못했습니다.');
      onCloseRef.current();
      return;
    }

    return () => {
      if (generation !== embedGenerationRef.current) return;
      teardownPostcodeEmbed(daumPostcodeRef.current, host);
      daumPostcodeRef.current = null;
    };
  }, [isOpen]);

  if (typeof document === 'undefined' || !isOpen) return null;

  const portalTarget = document.getElementById('ilkkun-portal-root') ?? document.body;

  const overlay = (
    <div
      className="fixed inset-0 z-[30000] flex items-center justify-center bg-black/85 p-4"
      onClick={() => {
        teardownPostcodeEmbed(daumPostcodeRef.current, containerRef.current);
        daumPostcodeRef.current = null;
        onCloseRef.current();
      }}
      role="presentation"
    >
      <div
        className="flex h-[min(500px,85dvh)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-white/20 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="주소 검색"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-slate-800/50 p-4">
          <span className="text-lg font-bold text-white">주소 검색</span>
          <button
            type="button"
            onClick={() => {
              teardownPostcodeEmbed(daumPostcodeRef.current, containerRef.current);
              daumPostcodeRef.current = null;
              onCloseRef.current();
            }}
            className="rounded-full p-1 transition-colors hover:bg-white/10"
            aria-label="닫기"
          >
            <X size={24} className="text-white" />
          </button>
        </div>
        <div className="relative min-h-0 flex-1 bg-white">
          <div ref={containerRef} className="absolute inset-0 h-full w-full" />
        </div>
      </div>
    </div>
  );

  return createPortal(overlay, portalTarget);
};

export default AddressSearchModal;
