
import { useEffect, useState, useRef } from 'react';
/* Fixed: notificationsRepo is exported from the index file of repositories, not notificationsRepo.ts */
import { ADMIN_API_POLL_MS } from '../admin/adminApiPollInterval';
import { notificationsRepo } from '../repositories';
import { NotificationItem } from '../repositories/notificationsRepo';

/**
 * 실시간 알림 폴링 서비스 훅
 */
export const useNotificationPolling = (userId: string | undefined, intervalMs: number = ADMIN_API_POLL_MS) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  // Use number instead of NodeJS.Timeout for browser environments
  const timerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchNotes = async () => {
    if (!userId) return;

    // 이전 요청 취소
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    try {
      const data = await notificationsRepo.getNotifications(abortControllerRef.current.signal);
      setNotifications(data);
      setUnreadCount(data.filter(n => !n.isRead).length);
    } catch (err: any) {
      if (err.name !== 'AbortError') console.error('Notification Polling Error:', err);
    }
  };

  const markAsRead = async (id: string) => {
    try {
      await notificationsRepo.markAsRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (userId) {
      fetchNotes();
      // Store the timer ID as a number using window.setInterval to specify browser context
      timerRef.current = window.setInterval(fetchNotes, intervalMs);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [userId, intervalMs]);

  return { notifications, unreadCount, markAsRead, refresh: fetchNotes };
};
