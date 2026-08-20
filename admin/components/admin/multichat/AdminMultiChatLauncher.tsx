import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Sparkles, Zap } from 'lucide-react';
import {
  listMessagesV2Rooms,
  isMessagesV2Enabled,
} from '../../../services/messagesV2/messagesV2Api';
import { isAdInquiryMessagesRoom } from '../../../services/messagesV2/messagesV2RoomClassifier';
import {
  playMessagesV2NewMessageSound,
  armMessagesV2AudioUnlock,
} from '../../../services/messagesV2/messagesV2Audio';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import AdminMultiChatPanel from './AdminMultiChatPanel';
import '../../../styles/multichatV2.css';

/** 미확인 메시지 — 확인될 때까지 음성 재알림 간격 (3분) */
const UNREAD_VOICE_REMIND_MS = 3 * 60 * 1000;

/**
 * 우하단 플로팅 진입 — 다중 채팅 V2.
 *  - 미읽음 카운트 / 새 메시지 음성 알림
 *  - 미확인 유지 시 2분 간격 음성 재알림 (확인 시 중단)
 *  - 클릭 시 컨테이너 패널 오픈
 */
const AdminMultiChatLauncher: React.FC = () => {
  const enabled = isMessagesV2Enabled();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const lastUnreadRef = useRef(0);
  const failStreakRef = useRef(0);
  const initRef = useRef(false);
  const alarmIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (enabled) armMessagesV2AudioUnlock();
  }, [enabled]);

  const tick = useCallback(async () => {
    if (!enabled) return;
    try {
      const rooms = await listMessagesV2Rooms();
      const normalRooms = rooms.filter((r) => !isAdInquiryMessagesRoom(r));
      const s = { unread: normalRooms.reduce((acc, r) => acc + (Number(r.unreadForAdmin) || 0), 0) };
      // 미읽음이 이전보다 늘면(0→N 이 아니어도) 즉시 알림음
      if (initRef.current && s.unread > lastUnreadRef.current) {
        playMessagesV2NewMessageSound();
      }
      lastUnreadRef.current = s.unread;
      setUnread(s.unread);
      initRef.current = true;
      failStreakRef.current = 0;
    } catch {
      failStreakRef.current += 1;
      // 실패해도 카운트 유지(깜박임 방지). 3회 연속 실패 시에만 0으로.
      if (failStreakRef.current >= 3) {
        lastUnreadRef.current = 0;
        setUnread(0);
      }
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void tick();
    const id = window.setInterval(tick, ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [enabled, tick]);

  /** 미확인이 남아 있는 동안 2분 간격 재알림 (도착 즉시 알림음은 tick 에서 처리) */
  useEffect(() => {
    if (!enabled) return;
    if (alarmIntervalRef.current != null) {
      window.clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (unread > 0) {
      alarmIntervalRef.current = window.setInterval(() => {
        playMessagesV2NewMessageSound();
      }, UNREAD_VOICE_REMIND_MS);
    }
    return () => {
      if (alarmIntervalRef.current != null) {
        window.clearInterval(alarmIntervalRef.current);
        alarmIntervalRef.current = null;
      }
    };
  }, [enabled, unread]);

  if (!enabled) return null;

  return (
    <>
      <div className="ilk-mcv2-fab-wrap">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ilk-mcv2-fab"
          aria-label="다중 채팅 열기"
        >
          <span className="ilk-mcv2-fab-icon">
            <MessageSquare size={26} strokeWidth={1.85} />
            <span className="ilk-mcv2-fab-tag">
              <Sparkles size={8} style={{ verticalAlign: '-2px', marginRight: 2 }} />
              CHAT
            </span>
          </span>
          <Zap size={14} className="ilk-mcv2-fab-zap" />
          {unread > 0 && (
            <span className="ilk-mcv2-fab-badge">{unread > 99 ? '99+' : unread}</span>
          )}
        </button>
      </div>
      <AdminMultiChatPanel open={open} onClose={() => setOpen(false)} onUnreadChange={setUnread} />
    </>
  );
};

export default AdminMultiChatLauncher;
