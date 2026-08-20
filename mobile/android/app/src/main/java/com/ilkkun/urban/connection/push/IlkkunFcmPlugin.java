package com.ilkkun.urban.connection.push;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

/**
 * FCM 토큰 안전 조회 — Firebase 미초기화(google-services.json 없음) 시 register() 강제 종료 방지.
 */
@CapacitorPlugin(name = "IlkkunFcm")
public class IlkkunFcmPlugin extends Plugin {

    @PluginMethod
    public void isReady(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ready", isFirebaseReady());
        call.resolve(ret);
    }

    @PluginMethod
    public void getToken(PluginCall call) {
        JSObject ret = new JSObject();
        if (!isFirebaseReady()) {
            ret.put("ready", false);
            ret.put("token", "");
            ret.put("error", "firebase_not_initialized");
            call.resolve(ret);
            return;
        }
        try {
            FirebaseMessaging.getInstance()
                .getToken()
                .addOnCompleteListener(
                    task -> {
                        JSObject out = new JSObject();
                        out.put("ready", true);
                        if (task.isSuccessful() && task.getResult() != null) {
                            String token = String.valueOf(task.getResult()).trim();
                            out.put("token", token);
                        } else {
                            out.put("token", "");
                            Exception ex = task.getException();
                            out.put("error", ex != null ? ex.getMessage() : "getToken_failed");
                        }
                        call.resolve(out);
                    }
                );
        } catch (Exception e) {
            ret.put("ready", false);
            ret.put("token", "");
            ret.put("error", e.getMessage() != null ? e.getMessage() : "getToken_exception");
            call.resolve(ret);
        }
    }

    private boolean isFirebaseReady() {
        try {
            return getContext() != null && !FirebaseApp.getApps(getContext()).isEmpty();
        } catch (Exception e) {
            return false;
        }
    }
}
