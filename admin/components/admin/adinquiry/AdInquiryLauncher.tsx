import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, Sparkles, Zap } from 'lucide-react';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import { isMessagesV2Enabled, listMessagesV2Rooms } from '../../../services/messagesV2/messagesV2Api';
import { isAdInquiryMessagesRoom } from '../../../services/messagesV2/messagesV2RoomClassifier';
import AdInquiryPanel from './AdInquiryPanel';

const AdInquiryLauncher: React.FC = () => {
  const enabled = isMessagesV2Enabled();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const failRef = useRef(0);
  const prevUnreadRef = useRef(0);
  const alarmIntervalRef = useRef<number | null>(null);

  const playAdInquiryAlarm = useCallback(() => {
    try {
      const a = new Audio('/audio/tts/Advertising.mp3');
      a.volume = 1;
      void a.play().catch(() => {});
    } catch {
      // ignore autoplay/device restrictions
    }
  }, []);

  const tick = useCallback(async () => {
    if (!enabled) return;
    try {
      const rooms = await listMessagesV2Rooms();
      const adRooms = rooms.filter(isAdInquiryMessagesRoom);
      const actionableUnreadRooms = adRooms.filter((r) => {
        const unread = Number(r.unreadForAdmin) || 0;
        const lastFromOwner = String(r.lastMessage?.senderKind || '') === 'owner';
        return r.status === 'open' && unread > 0 && lastFromOwner;
      });
      const unreadTotal = actionableUnreadRooms.reduce((acc, r) => acc + (Number(r.unreadForAdmin) || 0), 0);
      setUnread(unreadTotal);
      failRef.current = 0;
    } catch {
      failRef.current += 1;
      if (failRef.current >= 3) setUnread(0);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void tick();
    const id = window.setInterval(tick, ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [enabled, tick]);

  useEffect(() => {
    if (!enabled) return;
    const prev = prevUnreadRef.current;
    // 새 미확인 문의가 생기면 즉시 1회 알림
    if (unread > 0 && prev <= 0) {
      playAdInquiryAlarm();
    }
    prevUnreadRef.current = unread;
    if (alarmIntervalRef.current != null) {
      window.clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    // 확인될 때까지 10분 간격 반복
    if (unread > 0) {
      alarmIntervalRef.current = window.setInterval(
        () => playAdInquiryAlarm(),
        10 * 60 * 1000,
      );
    }
    return () => {
      if (alarmIntervalRef.current != null) {
        window.clearInterval(alarmIntervalRef.current);
        alarmIntervalRef.current = null;
      }
    };
  }, [enabled, unread, playAdInquiryAlarm]);

  if (!enabled) return null;
  return (
    <>
      <div className="ilk-mcv2-fab-wrap" style={{ right: 108 }}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ilk-mcv2-fab"
          aria-label="광고 문의 상담 열기"
          style={{
            borderColor: 'rgba(251,191,36,0.66)',
            background:
              'radial-gradient(circle at 30% 20%, rgba(254,243,199,0.35), transparent 56%), linear-gradient(135deg, rgba(146,64,14,0.95), rgba(217,119,6,0.86))',
            boxShadow:
              '0 16px 40px rgba(251,191,36,0.36), inset 0 1px 0 rgba(255,255,255,0.38), inset 0 -8px 18px rgba(120,53,15,0.42)',
          }}
        >
          <span className="ilk-mcv2-fab-icon">
            <BellRing size={24} strokeWidth={1.9} />
            <span className="ilk-mcv2-fab-tag">
              <Sparkles size={8} style={{ verticalAlign: '-2px', marginRight: 2 }} />
              AD
            </span>
          </span>
          <Zap size={14} className="ilk-mcv2-fab-zap" />
          {unread > 0 ? <span className="ilk-mcv2-fab-badge">{unread > 99 ? '99+' : unread}</span> : null}
        </button>
      </div>
      <AdInquiryPanel open={open} onClose={() => setOpen(false)} onUnreadChange={setUnread} />
    </>
  );
};

export default AdInquiryLauncher;

