package com.ilkkun.urban.connection.push;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.ilkkun.urban.connection.MainActivity;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONObject;

/** AI 배차 Data-only FCM → 화면 깨움 + Overlay용 pending payload 저장 */
public final class ErrandAiPushWakeHelper {

    private static final String TAG = "ErrandAiPushWake";
    private static final String PREFS = "ilkkun_errand_ai_push";
    private static final String PENDING_JSON = "pending_json";
    private static final String CHANNEL_ID = "ilkkun_errand_ai";
    private static final int NOTIFICATION_ID = 77010103;

    private static volatile boolean foreground = false;
    private static ErrandAiPushWakePlugin plugin;

    private ErrandAiPushWakeHelper() {}

    public static void setForeground(boolean value) {
        foreground = value;
    }

    public static void setPlugin(ErrandAiPushWakePlugin value) {
        plugin = value;
    }

    public static boolean isAppInForeground() {
        return foreground;
    }

    public static boolean isErrandAiProposal(Map<String, String> data) {
        if (data == null || data.isEmpty()) return false;
        String type = normalizeType(data.get("type"));
        if (type.isEmpty()) type = normalizeType(data.get("kind"));
        if (type.isEmpty()) type = normalizeType(data.get("target"));
        return "errand_ai_proposal".equals(type) || "ai_proposal".equals(type) || "ai-proposal".equals(type);
    }

    private static String normalizeType(String raw) {
        if (raw == null) return "";
        return raw.trim().toLowerCase();
    }

    public static void handlePush(Context context, Map<String, String> data) {
        persistPendingPush(context, data);
        if (isAppInForeground()) {
            /** 포그라운드: Capacitor 외 Native wake 브릿지로도 즉시 Overlay 주입 */
            deliverToPluginIfReady();
            Log.i(TAG, "AI proposal push received (foreground) — delivered to plugin");
        } else {
            wakeScreenBriefly(context);
            showFullScreenWakeNotification(context, data);
            launchMainActivity(context, data);
            Log.i(TAG, "AI proposal push received (background) — fullscreen wake");
        }
    }

    static void persistPendingPush(Context context, Map<String, String> data) {
        try {
            JSONObject json = new JSONObject();
            for (Map.Entry<String, String> e : data.entrySet()) {
                if (e.getKey() != null && e.getValue() != null) {
                    json.put(e.getKey(), e.getValue());
                }
            }
            json.put("_nativeWakeAt", String.valueOf(System.currentTimeMillis()));
            SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            prefs.edit().putString(PENDING_JSON, json.toString()).apply();
        } catch (Exception e) {
            Log.w(TAG, "persistPendingPush", e);
        }
    }

    static JSObject peekPending(Context context) {
        SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(PENDING_JSON, null);
        if (raw == null || raw.trim().isEmpty()) return null;
        try {
            JSONObject json = new JSONObject(raw);
            JSObject out = new JSObject();
            Iterator<String> keys = json.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                out.put(key, json.optString(key));
            }
            return out;
        } catch (Exception e) {
            Log.w(TAG, "peekPending", e);
            return null;
        }
    }

    static JSObject consumePending(Context context) {
        SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(PENDING_JSON, null);
        if (raw == null || raw.trim().isEmpty()) return null;
        prefs.edit().remove(PENDING_JSON).apply();
        try {
            JSONObject json = new JSONObject(raw);
            JSObject out = new JSObject();
            Iterator<String> keys = json.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                out.put(key, json.optString(key));
            }
            return out;
        } catch (Exception e) {
            Log.w(TAG, "consumePending", e);
            return null;
        }
    }

    /** WebView·JS 리스너 준비 전 pending 소비 금지 — peek 후 emit 만 */
    public static void tryDeliverPendingToPlugin(Context context) {
        if (plugin == null) return;
        JSObject pending = peekPending(context);
        if (pending == null) return;
        JSObject envelope = new JSObject();
        envelope.put("data", pending);
        emitWake(envelope);
    }

    public static void deliverToPluginIfReady() {
        if (plugin == null) return;
        if (!isAppInForeground()) return;
        Context ctx = plugin.getContext();
        if (ctx == null) return;
        tryDeliverPendingToPlugin(ctx);
    }

    static void emitWake(JSObject envelope) {
        if (plugin != null) {
            plugin.emitWake(envelope);
        }
    }

    private static void wakeScreenBriefly(Context context) {
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            @SuppressWarnings("deprecation")
            PowerManager.WakeLock wl = pm.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                "ilkkun:errand_ai_push_wake"
            );
            wl.acquire(8_000L);
        } catch (Exception e) {
            Log.w(TAG, "wakeScreenBriefly", e);
        }
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;
        Uri soundUri = resolveErrandAiNotificationSound(context);
        AudioAttributes audioAttributes = new AudioAttributes.Builder()
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .build();
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "심부름 AI 배차",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("AI 자동배차 제안 — 전체 화면 알림");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.enableVibration(true);
        channel.enableLights(true);
        channel.setSound(soundUri, audioAttributes);
        nm.createNotificationChannel(channel);
    }

  private static Uri resolveErrandAiNotificationSound(Context context) {
        int soundRes = context.getResources().getIdentifier("ilkkun3", "raw", context.getPackageName());
        if (soundRes != 0) {
            return Uri.parse("android.resource://" + context.getPackageName() + "/" + soundRes);
        }
        Uri fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (fallback == null) {
            fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        return fallback;
    }

    private static void showFullScreenWakeNotification(Context context, Map<String, String> data) {
        try {
            ensureChannel(context);
            Intent fullScreenIntent = buildMainIntent(context, data);
            fullScreenIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent fullScreenPendingIntent = PendingIntent.getActivity(context, NOTIFICATION_ID, fullScreenIntent, flags);

            Uri soundUri = resolveErrandAiNotificationSound(context);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(context.getApplicationInfo().icon)
                .setContentTitle("AI 자동배차")
                .setContentText("근처 심부름 제안이 도착했습니다. 확인해 주세요.")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setAutoCancel(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setDefaults(NotificationCompat.DEFAULT_VIBRATE | NotificationCompat.DEFAULT_LIGHTS)
                .setSound(soundUri)
                .setContentIntent(fullScreenPendingIntent)
                .setFullScreenIntent(fullScreenPendingIntent, true);

            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
        } catch (Exception e) {
            Log.w(TAG, "showFullScreenWakeNotification", e);
        }
    }

    private static void launchMainActivity(Context context, Map<String, String> data) {
        try {
            Intent intent = buildMainIntent(context, data);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            context.startActivity(intent);
        } catch (Exception e) {
            Log.w(TAG, "launchMainActivity", e);
        }
    }

    private static Intent buildMainIntent(Context context, Map<String, String> data) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.putExtra("errand_ai_push_wake", true);
        if (data != null) {
            for (Map.Entry<String, String> e : data.entrySet()) {
                if (e.getKey() != null && e.getValue() != null) {
                    intent.putExtra("push_" + e.getKey(), e.getValue());
                }
            }
        }
        return intent;
    }

    public static void handleLaunchIntent(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (!intent.getBooleanExtra("errand_ai_push_wake", false)) return;
        try {
            Bundle extras = intent.getExtras();
            if (extras == null) return;
            JSONObject json = new JSONObject();
            json.put("_nativeWakeAt", String.valueOf(System.currentTimeMillis()));
            for (String key : extras.keySet()) {
                if (key == null || key.equals("errand_ai_push_wake")) continue;
                Object val = extras.get(key);
                if (val == null) continue;
                String storeKey = key.startsWith("push_") ? key.substring(5) : key;
                json.put(storeKey, String.valueOf(val));
            }
            context.getApplicationContext()
                .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(PENDING_JSON, json.toString())
                .apply();
            dismissWakeNotification(context);
        } catch (Exception e) {
            Log.w(TAG, "handleLaunchIntent", e);
        }
    }

    private static void dismissWakeNotification(Context context) {
        if (context == null) return;
        try {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
        } catch (Exception ignored) {
            /* ignore */
        }
    }

    /** 잠금 화면 위 표시 허용(가능한 기기) */
    public static void prepareActivityForWake(Activity activity) {
        if (activity == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                activity.setShowWhenLocked(true);
                activity.setTurnScreenOn(true);
                KeyguardManager km = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
                if (km != null) {
                    km.requestDismissKeyguard(activity, null);
                }
            } else {
                activity.getWindow().addFlags(
                    android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        | android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                );
            }
        } catch (Exception e) {
            Log.w(TAG, "prepareActivityForWake", e);
        }
    }
}
