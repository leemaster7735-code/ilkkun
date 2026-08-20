
export type NotificationPermissionState = NotificationPermission;

/** 브라우저·PWA 푸시용 로켓 아이콘 (관리자 알림 등 공통) */
export const PUSH_ICON_ROCKET =
  'https://cdn-icons-png.flaticon.com/512/3212/3212564.png';

export const pushService = {
  requestPermission: async (): Promise<NotificationPermissionState> => {
    if (!('Notification' in window)) return 'denied';
    const permission = await Notification.requestPermission();
    return permission;
  },

  showLocalNotification: (title: string, body: string, url?: string, icon: string = PUSH_ICON_ROCKET) => {
    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
      // 서비스 워커를 통한 알림 (백그라운드 대응)
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then((registration) => {
          registration.showNotification(title, {
            body,
            icon,
            vibrate: [200, 100, 200],
            data: { url }
          } as any);
        });
      } else {
        // 일반 브라우저 알림 Fallback
        new Notification(title, { 
          body, 
          icon
        });
      }
    }
  },

  // (선택) 실제 WebPush 연동 시 사용할 자리만 마련
  subscribePush: async (_vapidPublicKey: string) => {
    // 서버 연동 필요: 서비스워커 준비 + PushManager 구독 + 구독정보 서버 저장
    // 지금 단계에서는 인터페이스만 제공
    return null;
  },

  unsubscribePush: async () => {
    return;
  }
};
