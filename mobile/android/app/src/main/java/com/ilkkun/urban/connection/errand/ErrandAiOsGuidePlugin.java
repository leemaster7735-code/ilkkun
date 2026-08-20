package com.ilkkun.urban.connection.errand;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * 심부름 AI — APK 설치·로그인 직후 OS 권한(백그라운드 위치·배터리 예외).
 * AI ON 시 커스텀 confirm 없이, 여기서 받은 권한만 사용한다.
 */
@CapacitorPlugin(
    name = "ErrandAiOsGuide",
    permissions = {
        @Permission(
            alias = "backgroundLocation",
            strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION }
        )
    }
)
public class ErrandAiOsGuidePlugin extends Plugin {

    private static boolean isBackgroundLocationGranted(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return true;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
    }

    private static boolean isFineLocationGranted(Context ctx) {
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void checkBackgroundLocation(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            ret.put("granted", true);
            ret.put("supported", false);
            call.resolve(ret);
            return;
        }
        Context ctx = getContext();
        ret.put("supported", true);
        ret.put("granted", isBackgroundLocationGranted(ctx));
        ret.put("foregroundGranted", isFineLocationGranted(ctx));
        call.resolve(ret);
    }

    /** Android 10+ — 「항상 허용」 OS 권한 창 (설치·로그인 직후 1회) */
    @PluginMethod
    public void requestBackgroundLocation(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        Context ctx = getContext();
        if (!isFineLocationGranted(ctx)) {
            call.reject("foreground_location_required");
            return;
        }
        if (isBackgroundLocationGranted(ctx)) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (getPermissionState("backgroundLocation") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("backgroundLocation", call, "backgroundLocationCallback");
    }

    @PermissionCallback
    private void backgroundLocationCallback(PluginCall call) {
        JSObject ret = new JSObject();
        boolean granted = getPermissionState("backgroundLocation") == PermissionState.GRANTED;
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            ret.put("ignoring", true);
            ret.put("supported", false);
            call.resolve(ret);
            return;
        }
        Context ctx = getContext();
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        boolean ignoring =
            pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        ret.put("ignoring", ignoring);
        ret.put("supported", true);
        call.resolve(ret);
    }

    /** 시스템 「배터리 사용량 최적화 제외」 요청 다이얼로그 */
    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            call.resolve();
            return;
        }
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            openAppDetailsSettings(call);
        }
    }

    /** 앱 상세 설정 (위치·배터리 수동 진입용) */
    @PluginMethod
    public void openAppDetailsSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("openAppDetailsSettings failed: " + e.getMessage());
        }
    }
}
