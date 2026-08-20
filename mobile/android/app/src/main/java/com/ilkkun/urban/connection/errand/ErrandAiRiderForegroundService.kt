package com.ilkkun.urban.connection.errand

import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.HandlerThread
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * 심부름 AI 라이더 모드 — Native Foreground Service 스켈레톤.
 *
 * - Fused Location → OkHttp POST `/api/errand/driver/location` (Bearer, JS 브릿지 없음)
 * - START_STICKY — 시스템 kill 후 재시작 시 SharedPreferences 설정으로 복구
 *
 * JS 연동: [ErrandAiRiderPlugin.startRiderMode] / [stopRiderMode]
 */
class ErrandAiRiderForegroundService : Service() {

    companion object {
        private const val TAG = "ErrandAiRiderFGS"
        private const val NOTIFICATION_ID = 77010204
        private const val CHANNEL_ID = "ilkkun_errand_ai_rider"
        private const val PREFS = "ilkkun_errand_ai_rider_svc"
        private const val PREF_ENABLED = "enabled"

        const val ACTION_START = "com.ilkkun.urban.connection.errand.RIDER_START"
        const val ACTION_STOP = "com.ilkkun.urban.connection.errand.RIDER_STOP"

        const val EXTRA_API_BASE_URL = "apiBaseUrl"
        const val EXTRA_BEARER_TOKEN = "bearerToken"
        const val EXTRA_INTERVAL_MS = "intervalMs"

        /** 기본 위치·POST 간격 — JS getErrandAiNativeRiderIntervalMs()(60s)와 정렬 */
        const val DEFAULT_INTERVAL_MS = 60_000L
        /**
         * offer/active Native poll — **백그라운드 안전망**. 제안은 Data-only FCM 이
         * 즉시 깨우고, 이 폴링은 푸시가 유실됐을 때만 뒤늦게 줍는다.
         *
         * 12초로 돌리던 시절엔 AI ON 내내 셀룰러 라디오가 idle 로 못 내려가
         * (요청 간격 < 라디오 tail) 기기 발열의 주원인이었다. 제안 TTL 이 10초라
         * 12초 폴링은 안전망 구실도 못 했다.
         */
        const val DEFAULT_OFFER_POLL_MS = 30_000L

        /** 앱 화면이 떠 있으면 WebView SSE 가 제안을 받는다 — 네이티브는 최소 확인만 */
        private const val FOREGROUND_OFFER_POLL_MS = 90_000L
        private const val MIN_INTERVAL_MS = 30_000L
        private const val MAX_INTERVAL_MS = 120_000L
        private const val MIN_OFFER_POLL_MS = 20_000L
        private const val MAX_OFFER_POLL_MS = 180_000L
        private const val MIN_MOVE_FOR_POST_M = 120.0

        fun startService(
            context: Context,
            apiBaseUrl: String,
            bearerToken: String,
            intervalMs: Long = DEFAULT_INTERVAL_MS,
        ) {
            val app = context.applicationContext
            val interval = intervalMs.coerceIn(MIN_INTERVAL_MS, MAX_INTERVAL_MS)
            persistConfig(app, apiBaseUrl, bearerToken, interval)
            val intent = Intent(app, ErrandAiRiderForegroundService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_API_BASE_URL, apiBaseUrl.trim())
                putExtra(EXTRA_BEARER_TOKEN, bearerToken.trim())
                putExtra(EXTRA_INTERVAL_MS, interval)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(intent)
            } else {
                app.startService(intent)
            }
        }

        fun stopService(context: Context) {
            val app = context.applicationContext
            app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean(PREF_ENABLED, false)
                .apply()
            app.startService(
                Intent(app, ErrandAiRiderForegroundService::class.java).apply {
                    action = ACTION_STOP
                },
            )
        }

        fun isPrefEnabled(context: Context): Boolean {
            return context.applicationContext
                .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(PREF_ENABLED, false)
        }

        /** JS 콜드 스타트 감사 — 좀비 FGS 여부 */
        fun isServiceRunning(context: Context): Boolean {
            val app = context.applicationContext
            val manager = app.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                ?: return false
            val target = ErrandAiRiderForegroundService::class.java.name
            @Suppress("DEPRECATION")
            for (info in manager.getRunningServices(Int.MAX_VALUE)) {
                if (target == info.service.className) return true
            }
            return false
        }

        private fun persistConfig(
            ctx: Context,
            apiBase: String,
            token: String,
            intervalMs: Long,
        ) {
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(EXTRA_API_BASE_URL, apiBase.trim())
                .putString(EXTRA_BEARER_TOKEN, token.trim())
                .putLong(EXTRA_INTERVAL_MS, intervalMs)
                .putBoolean(PREF_ENABLED, true)
                .apply()
        }
    }

    private var fusedClient: FusedLocationProviderClient? = null
    private var locationCallback: LocationCallback? = null
    private var locationHandlerThread: HandlerThread? = null
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .callTimeout(12, TimeUnit.SECONDS)
        .build()

    private val postInFlight = AtomicBoolean(false)
    private val offerPollInFlight = AtomicBoolean(false)
    private var lastPostMs = 0L
    private var lastPostedLat = 0.0
    private var lastPostedLng = 0.0
    private var activeApiBase: String = ""
    private var activeToken: String = ""
    private var activeIntervalMs = DEFAULT_INTERVAL_MS
    private var offerPollHandlerThread: HandlerThread? = null
    private var offerPollHandler: android.os.Handler? = null
    private var offerPollRunnable: Runnable? = null
    private val offerPollMs = DEFAULT_OFFER_POLL_MS
    private var lastEmittedOfferKey: String = ""

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        fusedClient = LocationServices.getFusedLocationProviderClient(this)
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action
        if (action == ACTION_STOP) {
            stopLocationUpdates()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
            stopSelf()
            return START_NOT_STICKY
        }

        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        val enabled = prefs.getBoolean(PREF_ENABLED, false)
        if (action != ACTION_START && !enabled) {
            stopSelf()
            return START_NOT_STICKY
        }

        activeApiBase = (
            intent?.getStringExtra(EXTRA_API_BASE_URL)
                ?: prefs.getString(EXTRA_API_BASE_URL, "")
                ?: ""
        ).trim()
        activeToken = (
            intent?.getStringExtra(EXTRA_BEARER_TOKEN)
                ?: prefs.getString(EXTRA_BEARER_TOKEN, "")
                ?: ""
        ).trim()
        activeIntervalMs = (
            intent?.getLongExtra(EXTRA_INTERVAL_MS, prefs.getLong(EXTRA_INTERVAL_MS, DEFAULT_INTERVAL_MS))
                ?: prefs.getLong(EXTRA_INTERVAL_MS, DEFAULT_INTERVAL_MS)
        ).coerceIn(MIN_INTERVAL_MS, MAX_INTERVAL_MS)

        if (activeApiBase.isBlank() || activeToken.isBlank()) {
            Log.e(TAG, "missing apiBaseUrl or bearerToken — stopping")
            stopSelf()
            return START_NOT_STICKY
        }

        persistConfig(applicationContext, activeApiBase, activeToken, activeIntervalMs)
        startForeground(NOTIFICATION_ID, buildNotification())
        startLocationUpdates()
        startOfferPolling()

        return START_STICKY
    }

    override fun onDestroy() {
        stopOfferPolling()
        stopLocationUpdates()
        super.onDestroy()
    }

    private fun ensureLocationHandlerThread(): HandlerThread? {
        val existing = locationHandlerThread
        if (existing != null && existing.isAlive) return existing
        val thread = HandlerThread("ErrandAiRiderLoc")
        thread.start()
        locationHandlerThread = thread
        return thread
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(NotificationManager::class.java) ?: return
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "심부름 AI 배차 대기",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "AI 자동배차 — 위치 전송 중"
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        nm.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        var pending: PendingIntent? = null
        if (launchIntent != null) {
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            pending = PendingIntent.getActivity(this, 0, launchIntent, flags)
        }
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(applicationInfo.icon)
            .setContentTitle("심부름 AI 배차 대기 중")
            .setContentText("위치를 전송해 주변 심부름 배차를 받고 있습니다.")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pending)
            .build()
    }

    private fun startLocationUpdates() {
        stopLocationUpdates()
        val client = fusedClient ?: return
        val request = LocationRequest.Builder(activeIntervalMs)
            .setMinUpdateIntervalMillis(activeIntervalMs)
            .setMinUpdateDistanceMeters(500f)
            .setMaxUpdateDelayMillis(activeIntervalMs * 2)
            .setPriority(Priority.PRIORITY_LOW_POWER)
            .build()

        locationCallback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val loc = result.lastLocation ?: return
                maybePostLocation(loc.latitude, loc.longitude, loc.accuracy.toDouble())
            }
        }

        try {
            val looper = ensureLocationHandlerThread()?.looper
            if (looper == null) {
                Log.e(TAG, "location handler thread unavailable")
                stopSelf()
                return
            }
            client.requestLocationUpdates(request, locationCallback!!, looper)
            Log.i(TAG, "location updates started intervalMs=$activeIntervalMs")
            try {
                client.lastLocation.addOnSuccessListener { loc ->
                    if (loc != null) {
                        maybePostLocation(loc.latitude, loc.longitude, loc.accuracy.toDouble())
                    }
                }
            } catch (e: SecurityException) {
                Log.w(TAG, "lastLocation skipped", e)
            }
        } catch (e: SecurityException) {
            Log.e(TAG, "location permission missing", e)
            stopSelf()
        }
    }

    private fun stopLocationUpdates() {
        val callback = locationCallback
        if (callback != null) {
            fusedClient?.removeLocationUpdates(callback)
            locationCallback = null
        }
        locationHandlerThread?.quitSafely()
        locationHandlerThread = null
    }

    private fun maybePostLocation(lat: Double, lng: Double, accuracyM: Double) {
        val now = System.currentTimeMillis()
        if (now - lastPostMs < activeIntervalMs - 2_000L) return
        if (lastPostMs > 0) {
            val moveM = approxMoveMeters(lastPostedLat, lastPostedLng, lat, lng)
            if (moveM < MIN_MOVE_FOR_POST_M) return
        }
        if (!postInFlight.compareAndSet(false, true)) return

        lastPostMs = now
        lastPostedLat = lat
        lastPostedLng = lng

        val url = buildLocationPostUrl(activeApiBase)
        val json = JSONObject().apply {
            put("lat", lat)
            put("lng", lng)
            put("isOnline", true)
            if (accuracyM > 0) put("accuracyM", accuracyM)
        }
        val body = json.toString().toRequestBody("application/json; charset=utf-8".toMediaType())
        val request = Request.Builder()
            .url(url)
            .post(body)
            .header("Authorization", "Bearer $activeToken")
            .header("Accept", "application/json")
            .build()

        httpClient.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                postInFlight.set(false)
                Log.w(TAG, "POST failed: ${e.message}")
            }

            override fun onResponse(call: Call, response: Response) {
                postInFlight.set(false)
                val code = response.code
                response.close()
                if (code in 200..299) {
                    Log.i(TAG, "POST ok $code")
                } else {
                    Log.w(TAG, "POST status=$code")
                }
            }
        })
    }

    private fun buildLocationPostUrl(apiBase: String): String {
        val base = apiBase.trim().removeSuffix("/")
        return "$base/errand/driver/location"
    }

    private fun approxMoveMeters(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val dLat = (lat1 - lat2) * 111_320.0
        val dLng = (lng1 - lng2) * 111_320.0 * kotlin.math.cos(lat1 * kotlin.math.PI / 180.0)
        return kotlin.math.sqrt(dLat * dLat + dLng * dLng)
    }

    private fun ensureOfferPollHandler(): android.os.Handler? {
        val existing = offerPollHandler
        if (existing != null) return existing
        val thread = HandlerThread("ErrandAiOfferPoll")
        thread.start()
        offerPollHandlerThread = thread
        val handler = android.os.Handler(thread.looper)
        offerPollHandler = handler
        return handler
    }

    /** 앱 UI 가 화면에 떠 있는가 — FGS 만 살아 있으면 IMPORTANCE_FOREGROUND_SERVICE */
    private fun isAppUiForeground(): Boolean {
        val manager = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
        val pid = android.os.Process.myPid()
        val processes = manager.runningAppProcesses ?: return false
        for (info in processes) {
            if (info.pid != pid) continue
            return info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
        }
        return false
    }

    private fun nextOfferPollDelayMs(): Long {
        val base = if (isAppUiForeground()) FOREGROUND_OFFER_POLL_MS else offerPollMs
        return base.coerceIn(MIN_OFFER_POLL_MS, MAX_OFFER_POLL_MS)
    }

    private fun startOfferPolling() {
        stopOfferPolling()
        val handler = ensureOfferPollHandler() ?: return
        val runnable = object : Runnable {
            override fun run() {
                pollActiveOffer()
                handler.postDelayed(this, nextOfferPollDelayMs())
            }
        }
        offerPollRunnable = runnable
        handler.post(runnable)
        Log.i(TAG, "offer poll started bgIntervalMs=$offerPollMs fgIntervalMs=$FOREGROUND_OFFER_POLL_MS")
    }

    private fun stopOfferPolling() {
        val handler = offerPollHandler
        val runnable = offerPollRunnable
        if (handler != null && runnable != null) {
            handler.removeCallbacks(runnable)
        }
        offerPollRunnable = null
        offerPollHandler = null
        offerPollHandlerThread?.quitSafely()
        offerPollHandlerThread = null
    }

    private fun pollActiveOffer() {
        if (activeApiBase.isBlank() || activeToken.isBlank()) return
        if (!offerPollInFlight.compareAndSet(false, true)) return
        val url = buildOfferActiveUrl(activeApiBase)
        val request = Request.Builder()
            .url(url)
            .get()
            .header("Authorization", "Bearer $activeToken")
            .header("Accept", "application/json")
            .build()
        httpClient.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                offerPollInFlight.set(false)
                Log.w(TAG, "offer poll failed: ${e.message}")
            }

            override fun onResponse(call: Call, response: Response) {
                offerPollInFlight.set(false)
                val code = response.code
                val body = try {
                    response.body?.string() ?: ""
                } catch (_: Exception) {
                    ""
                }
                response.close()
                if (code !in 200..299) {
                    Log.w(TAG, "offer poll status=$code")
                    return
                }
                deliverNativeOfferFromBody(body)
            }
        })
    }

    private fun deliverNativeOfferFromBody(body: String) {
        if (body.isBlank()) return
        try {
            val json = JSONObject(body)
            val offer = json.optJSONObject("offer")
            if (offer == null || offer.length() == 0) {
                lastEmittedOfferKey = ""
                return
            }
            val listingId = offer.optString("listingId", "").trim()
            if (listingId.isEmpty()) return
            val rawId = offer.opt("id") ?: offer.opt("offerId")
            val offerId = rawId?.toString()?.trim().orEmpty()
            val key = "$listingId:$offerId"
            if (key == lastEmittedOfferKey) return
            lastEmittedOfferKey = key
            val envelope = com.getcapacitor.JSObject()
            envelope.put("source", "native_offer_poll")
            envelope.put("type", "errand_ai_proposal")
            envelope.put("listingId", listingId)
            if (offerId.isNotEmpty()) envelope.put("offerId", offerId)
            ErrandAiRiderPlugin.emitNativeOffer(envelope)
            Log.i(TAG, "offer poll hit listingId=$listingId offerId=$offerId")
        } catch (e: Exception) {
            Log.w(TAG, "offer poll parse", e)
        }
    }

    private fun buildOfferActiveUrl(apiBase: String): String {
        val base = apiBase.trim().removeSuffix("/")
        return "$base/errand/dispatch/offer/active"
    }
}
