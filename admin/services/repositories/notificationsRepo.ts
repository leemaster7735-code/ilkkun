import { httpClient } from '../api/httpClient';

export interface NotificationItem {
  id: string;
  type: 'MATCH' | 'STATUS' | 'SYSTEM' | 'NOTICE';
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  link?: string;
}

export const notificationsRealRepo = {
  getNotifications: async (signal?: AbortSignal): Promise<NotificationItem[]> => {
    return httpClient('/notifications', { method: 'GET', signal });
  },
  markAsRead: async (id: string): Promise<void> => {
    return httpClient(`/notifications/${id}/read`, { method: 'POST' });
  }
};
