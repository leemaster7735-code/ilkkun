package com.ilkkun.urban.connection.map;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.widget.FrameLayout;

import org.osmdroid.config.Configuration;
import org.osmdroid.tileprovider.tilesource.TileSourceFactory;
import org.osmdroid.util.BoundingBox;
import org.osmdroid.util.GeoPoint;
import org.osmdroid.views.MapView;
import org.osmdroid.views.overlay.Marker;
import org.osmdroid.views.overlay.Polyline;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Native map layer behind the Capacitor WebView (Phase 3 PoC).
 * WebView 터치 리스너는 interactive 슬롯이 있을 때만 붙인다(심부름상세 Naver 지도 보호).
 */
public final class NativeErrandMapManager {

    private static NativeErrandMapManager instance;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Activity activity;
    private View webView;
    private ViewGroup mapHost;
    private boolean osmReady;
    private int underlayRefCount;
    private int interactiveSlotCount;
    private View.OnTouchListener touchListener;
    private final Map<String, MapSlot> slots = new HashMap<>();

    private NativeErrandMapManager() {}

    public static synchronized NativeErrandMapManager getInstance() {
        if (instance == null) instance = new NativeErrandMapManager();
        return instance;
    }

    public void bindActivity(Activity act) {
        if (act == null) return;
        activity = act;
        ensureOsm(act.getApplicationContext());
        attachWebView();
        ensureHost();
    }

    public void unbindActivity(Activity act) {
        if (activity != act) return;
        destroyAll();
        setUnderlayActive(false, true);
        if (mapHost != null) {
            ViewParent parent = mapHost.getParent();
            if (parent instanceof ViewGroup) {
                ((ViewGroup) parent).removeView(mapHost);
            }
        }
        mapHost = null;
        webView = null;
        activity = null;
    }

    /** fullScreen Native Map 활성 시 WebView underlay(투명) — 해제 시 즉시 복원 */
    public void setUnderlayActive(boolean active, boolean forceReset) {
        runOnMain(() -> {
            if (forceReset) underlayRefCount = 0;
            else if (active) underlayRefCount++;
            else underlayRefCount = Math.max(0, underlayRefCount - 1);
            refreshWebViewPresentation();
        });
    }

    private void attachWebView() {
        if (activity == null) return;
        try {
            webView = activity.findViewById(com.getcapacitor.android.R.id.webview);
        } catch (Exception ignored) {
            webView = null;
        }
    }

    private void refreshWebViewPresentation() {
        if (webView == null) attachWebView();
        if (webView == null) return;
        if (underlayRefCount > 0) {
            webView.setBackgroundColor(Color.TRANSPARENT);
        } else {
            webView.setBackgroundColor(Color.WHITE);
        }
        refreshTouchListener();
    }

    private void refreshTouchListener() {
        if (webView == null) return;
        if (interactiveSlotCount > 0 && underlayRefCount > 0) {
            if (touchListener == null) {
                touchListener = (v, event) -> onWebViewTouch(event);
                webView.setOnTouchListener(touchListener);
            }
        } else {
            webView.setOnTouchListener(null);
            touchListener = null;
        }
    }

    private void ensureOsm(Context ctx) {
        if (osmReady) return;
        Configuration.getInstance().load(ctx, ctx.getSharedPreferences("osmdroid", Context.MODE_PRIVATE));
        Configuration.getInstance().setUserAgentValue(ctx.getPackageName());
        osmReady = true;
    }

    private void ensureHost() {
        if (activity == null || mapHost != null) return;
        attachWebView();
        ViewGroup parent = null;
        if (webView != null && webView.getParent() instanceof ViewGroup) {
            parent = (ViewGroup) webView.getParent();
        }
        if (parent == null) {
            parent = activity.findViewById(android.R.id.content);
        }
        if (parent == null) return;
        mapHost = new FrameLayout(activity);
        mapHost.setClickable(false);
        mapHost.setFocusable(false);
        int insertIndex = webView != null ? parent.indexOfChild(webView) : 0;
        if (insertIndex < 0) insertIndex = 0;
        parent.addView(
            mapHost,
            insertIndex,
            new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        );
    }

    public void createMap(String mapId, boolean interactive) {
        runOnMain(() -> {
            if (activity == null || mapId == null || mapId.isEmpty()) return;
            ensureHost();
            destroyMap(mapId);
            MapView mapView = new MapView(activity);
            mapView.setTileSource(TileSourceFactory.MAPNIK);
            mapView.setMultiTouchControls(interactive);
            mapView.setBuiltInZoomControls(false);
            mapView.setClickable(interactive);
            mapView.setFocusable(interactive);
            mapView.getController().setZoom(14.0);
            FrameLayout wrapper = new FrameLayout(activity);
            wrapper.setClickable(interactive);
            wrapper.addView(
                mapView,
                new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            );
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(1, 1);
            lp.gravity = Gravity.TOP | Gravity.START;
            mapHost.addView(wrapper, lp);
            MapSlot slot = new MapSlot(mapId, wrapper, mapView, interactive);
            slots.put(mapId, slot);
            slot.visible = false;
            wrapper.setVisibility(View.GONE);
            if (interactive) {
                interactiveSlotCount++;
                refreshTouchListener();
            }
        });
    }

    public void updateLayout(String mapId, float x, float y, float width, float height, float density) {
        runOnMain(() -> {
            MapSlot slot = slots.get(mapId);
            if (slot == null || activity == null) return;
            float d = density > 0 ? density : activity.getResources().getDisplayMetrics().density;
            slot.density = d;
            slot.hitRect.set(x, y, x + Math.max(0, width), y + Math.max(0, height));
            int left = Math.round(x * d);
            int top = Math.round(y * d);
            int w = Math.max(1, Math.round(width * d));
            int h = Math.max(1, Math.round(height * d));
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) slot.wrapper.getLayoutParams();
            lp.width = w;
            lp.height = h;
            lp.leftMargin = left;
            lp.topMargin = top;
            slot.wrapper.setLayoutParams(lp);
            slot.mapView.invalidate();
        });
    }

    public void setRoutes(String mapId, List<RouteLeg> legs) {
        runOnMain(() -> {
            MapSlot slot = slots.get(mapId);
            if (slot == null) return;
            slot.clearOverlays();
            if (legs == null || legs.isEmpty()) return;

            double minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
            for (RouteLeg leg : legs) {
                if (leg == null) continue;
                GeoPoint from = new GeoPoint(leg.fromLat, leg.fromLng);
                GeoPoint to = new GeoPoint(leg.toLat, leg.toLng);
                minLat = Math.min(minLat, Math.min(from.getLatitude(), to.getLatitude()));
                maxLat = Math.max(maxLat, Math.max(from.getLatitude(), to.getLatitude()));
                minLng = Math.min(minLng, Math.min(from.getLongitude(), to.getLongitude()));
                maxLng = Math.max(maxLng, Math.max(from.getLongitude(), to.getLongitude()));

                List<GeoPoint> road = snapPathToMarkers(leg.pathPoints(), from, to);
                boolean hasRoad = road.size() >= 2;
                if (hasRoad) {
                    for (GeoPoint gp : road) {
                        minLat = Math.min(minLat, gp.getLatitude());
                        maxLat = Math.max(maxLat, gp.getLatitude());
                        minLng = Math.min(minLng, gp.getLongitude());
                        maxLng = Math.max(maxLng, gp.getLongitude());
                    }
                }

                /** 1) 직선 보조선 — 실버 점선 */
                Polyline crow = new Polyline(slot.mapView);
                crow.setPoints(java.util.Arrays.asList(from, to));
                Paint crowPaint = crow.getOutlinePaint();
                crowPaint.setColor(Color.parseColor("#cbd5e1"));
                crowPaint.setStrokeWidth(2.5f);
                crowPaint.setAlpha(110);
                crowPaint.setStrokeCap(Paint.Cap.ROUND);
                crowPaint.setPathEffect(new DashPathEffect(new float[]{14f, 10f}, 0));
                slot.mapView.getOverlays().add(crow);
                slot.overlays.add(crow);

                if (!hasRoad) {
                    addMarker(slot, from, leg.fromLabel);
                    addMarker(slot, to, leg.toLabel);
                    continue;
                }

                /** 2) TMAP 실도로 — 출발→도착 단일 색 */
                Polyline casing = new Polyline(slot.mapView);
                casing.setPoints(road);
                Paint casingPaint = casing.getOutlinePaint();
                casingPaint.setColor(Color.parseColor("#020617"));
                casingPaint.setStrokeWidth(24f);
                casingPaint.setAlpha(140);
                casingPaint.setStrokeCap(Paint.Cap.ROUND);
                casingPaint.setStrokeJoin(Paint.Join.ROUND);
                slot.mapView.getOverlays().add(casing);
                slot.overlays.add(casing);

                Polyline line = new Polyline(slot.mapView);
                line.setPoints(road);
                Paint paint = line.getOutlinePaint();
                paint.setColor(parseColor(leg.color, Color.parseColor("#5eead4")));
                paint.setStrokeWidth(13f);
                paint.setStrokeCap(Paint.Cap.ROUND);
                paint.setStrokeJoin(Paint.Join.ROUND);
                slot.mapView.getOverlays().add(line);
                slot.overlays.add(line);

                addMarker(slot, from, leg.fromLabel);
                addMarker(slot, to, leg.toLabel);
            }

            if (minLat <= maxLat && minLng <= maxLng) {
                BoundingBox box = new BoundingBox(maxLat, maxLng, minLat, minLng);
                slot.mapView.post(() -> slot.mapView.zoomToBoundingBox(box, true, 48));
            }
            slot.mapView.invalidate();
        });
    }

    private void addMarker(MapSlot slot, GeoPoint point, String label) {
        Marker marker = new Marker(slot.mapView);
        marker.setPosition(point);
        marker.setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM);
        if (label != null && !label.isEmpty()) {
            marker.setTitle(label);
        }
        slot.mapView.getOverlays().add(marker);
        slot.overlays.add(marker);
    }

    public void setVisible(String mapId, boolean visible) {
        runOnMain(() -> {
            MapSlot slot = slots.get(mapId);
            if (slot == null) return;
            slot.visible = visible;
            slot.wrapper.setVisibility(visible ? View.VISIBLE : View.GONE);
        });
    }

    public void destroyMap(String mapId) {
        runOnMain(() -> {
            MapSlot slot = slots.remove(mapId);
            if (slot == null || mapHost == null) return;
            if (slot.interactive) {
                interactiveSlotCount = Math.max(0, interactiveSlotCount - 1);
                refreshTouchListener();
            }
            slot.clearOverlays();
            mapHost.removeView(slot.wrapper);
            slot.mapView.onDetach();
        });
    }

    public void destroyAll() {
        runOnMain(() -> {
            ArrayList<String> ids = new ArrayList<>(slots.keySet());
            for (String id : ids) {
                MapSlot slot = slots.remove(id);
                if (slot == null || mapHost == null) continue;
                slot.clearOverlays();
                mapHost.removeView(slot.wrapper);
                try {
                    slot.mapView.onDetach();
                } catch (Exception ignored) {
                    /* ignore */
                }
            }
            interactiveSlotCount = 0;
            underlayRefCount = 0;
            refreshWebViewPresentation();
        });
    }

    /** WebView 좌표계(getX/getY) — interactive 슬롯 영역만 Native Map에 전달 */
    public boolean onWebViewTouch(MotionEvent event) {
        if (event == null || slots.isEmpty()) return false;
        float x = event.getX();
        float y = event.getY();
        for (MapSlot slot : slots.values()) {
            if (!slot.visible || !slot.interactive) continue;
            if (!slot.hitRect.contains(x, y)) continue;
            MotionEvent mapped = MotionEvent.obtain(event);
            float localX = (x - slot.hitRect.left) * slot.density;
            float localY = (y - slot.hitRect.top) * slot.density;
            mapped.setLocation(localX, localY);
            boolean handled = slot.mapView.dispatchTouchEvent(mapped);
            mapped.recycle();
            return handled;
        }
        return false;
    }

    private static List<GeoPoint> snapPathToMarkers(List<GeoPoint> road, GeoPoint from, GeoPoint to) {
        List<GeoPoint> out = new ArrayList<>();
        out.add(from);
        if (road != null) {
            int n = road.size();
            for (int i = 0; i < n; i++) {
                GeoPoint gp = road.get(i);
                if (i == 0 && near(gp, from)) continue;
                if (i == n - 1 && near(gp, to)) continue;
                out.add(gp);
            }
        }
        out.add(to);
        return out;
    }

    private static boolean near(GeoPoint a, GeoPoint b) {
        return Math.abs(a.getLatitude() - b.getLatitude()) < 1e-6
            && Math.abs(a.getLongitude() - b.getLongitude()) < 1e-6;
    }

    private static int parseColor(String hex, int fallback) {
        if (hex == null || hex.isEmpty()) return fallback;
        try {
            return Color.parseColor(hex);
        } catch (IllegalArgumentException e) {
            return fallback;
        }
    }

    private void runOnMain(Runnable r) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            r.run();
        } else {
            mainHandler.post(r);
        }
    }

    public static final class RouteLeg {
        public final double fromLat;
        public final double fromLng;
        public final double toLat;
        public final double toLng;
        public final String color;
        public final String fromLabel;
        public final String toLabel;
        private final List<GeoPoint> path = new ArrayList<>();

        public RouteLeg(
            double fromLat,
            double fromLng,
            double toLat,
            double toLng,
            String color,
            String fromLabel,
            String toLabel
        ) {
            this.fromLat = fromLat;
            this.fromLng = fromLng;
            this.toLat = toLat;
            this.toLng = toLng;
            this.color = color;
            this.fromLabel = fromLabel;
            this.toLabel = toLabel;
        }

        public void addPathPoint(double lat, double lng) {
            if (Double.isNaN(lat) || Double.isNaN(lng)) return;
            if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
            if (lat == 0d && lng == 0d) return;
            path.add(new GeoPoint(lat, lng));
        }

        public List<GeoPoint> pathPoints() {
            return path;
        }
    }

    private static final class MapSlot {
        final String id;
        final FrameLayout wrapper;
        final MapView mapView;
        final boolean interactive;
        final List<Object> overlays = new ArrayList<>();
        final RectF hitRect = new RectF();
        float density = 1f;
        boolean visible;

        MapSlot(String id, FrameLayout wrapper, MapView mapView, boolean interactive) {
            this.id = id;
            this.wrapper = wrapper;
            this.mapView = mapView;
            this.interactive = interactive;
        }

        void clearOverlays() {
            for (Object o : overlays) {
                mapView.getOverlays().remove(o);
            }
            overlays.clear();
        }
    }
}
