package com.ilkkun.urban.connection.push;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Data-only AI 배차 FCM 은 Native(fullScreenIntent·WAKE) 로 처리하고,
 * Capacitor PushNotifications JS 브릿지로도 전달한다.
 */
public class IlkkunFirebaseMessagingService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        if (ErrandAiPushWakeHelper.isErrandAiProposal(data)) {
            ErrandAiPushWakeHelper.handlePush(getApplicationContext(), data);
        }
        PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        PushNotificationsPlugin.onNewToken(token);
    }
}
