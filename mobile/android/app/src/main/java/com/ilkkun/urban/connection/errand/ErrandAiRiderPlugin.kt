package com.ilkkun.urban.connection.errand

import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Capacitor — Native 라이더 FGS start/stop.
 *
 * JS 예:
 * ```ts
 * await ErrandAiRider.startRiderMode({
 *   apiBaseUrl: getApiBaseUrl(),
 *   bearerToken: getStoredAccessToken(),
 *   intervalMs: 50000,
 * });
 * await ErrandAiRider.stopRiderMode();
 * ```
 */
@CapacitorPlugin(name = "ErrandAiRider")
class ErrandAiRiderPlugin : Plugin() {

    companion object {
        @Volatile
        private var pluginRef: ErrandAiRiderPlugin? = null
        @Volatile
        private var pendingOffer: JSObject? = null
        private val mainHandler = Handler(Looper.getMainLooper())

        /** Kotlin FGS offer/active 폴링 → WebView. 플러그인 미기동 시 1건 대기. */
        fun emitNativeOffer(data: JSObject) {
            val plugin = pluginRef
            if (plugin != null) {
                plugin.notifyNativeOffer(data)
            } else {
                pendingOffer = data
            }
        }
    }

    override fun load() {
        super.load()
        pluginRef = this
        val pending = pendingOffer
        if (pending != null) {
            pendingOffer = null
            notifyNativeOffer(pending)
        }
    }

    override fun handleOnDestroy() {
        pluginRef = null
        super.handleOnDestroy()
    }

    fun notifyNativeOffer(data: JSObject) {
        val run = Runnable { notifyListeners("errandAiNativeOffer", data, true) }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            run.run()
        } else {
            mainHandler.post(run)
        }
    }

    @PluginMethod
    fun startRiderMode(call: PluginCall) {
        val apiBaseUrl = call.getString("apiBaseUrl")?.trim() ?: ""
        val bearerToken = call.getString("bearerToken")?.trim() ?: ""
        if (apiBaseUrl.isEmpty() || bearerToken.isEmpty()) {
            call.reject("apiBaseUrl and bearerToken are required")
            return
        }
        val intervalMs =
            call.getLong("intervalMs") ?: ErrandAiRiderForegroundService.DEFAULT_INTERVAL_MS
        val ctx = context ?: run {
            call.reject("context unavailable")
            return
        }
        ErrandAiRiderForegroundService.startService(ctx, apiBaseUrl, bearerToken, intervalMs)
        call.resolve()
    }

    @PluginMethod
    fun stopRiderMode(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("context unavailable")
            return
        }
        ErrandAiRiderForegroundService.stopService(ctx)
        call.resolve()
    }

    /** JS 세션 OFF ↔ 네이티브 prefs·FGS 교차 검증용 */
    @PluginMethod
    fun getRiderModeStatus(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("context unavailable")
            return
        }
        val app = ctx.applicationContext
        val ret = JSObject()
        ret.put("prefEnabled", ErrandAiRiderForegroundService.isPrefEnabled(app))
        ret.put("serviceRunning", ErrandAiRiderForegroundService.isServiceRunning(app))
        call.resolve(ret)
    }
}
