package com.ilkkun.urban.connection.map;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "NativeErrandMap")
public class NativeErrandMapPlugin extends Plugin {

    @Override
    public void load() {
        if (getActivity() != null) {
            NativeErrandMapManager.getInstance().bindActivity(getActivity());
        }
    }

    @PluginMethod
    public void forceResetPresentation(PluginCall call) {
        NativeErrandMapManager.getInstance().setUnderlayActive(false, true);
        NativeErrandMapManager.getInstance().destroyAll();
        call.resolve();
    }

    @PluginMethod
    public void setUnderlayActive(PluginCall call) {
        boolean active = call.getBoolean("active", false);
        NativeErrandMapManager.getInstance().setUnderlayActive(active, false);
        call.resolve();
    }

    @PluginMethod
    public void createMap(PluginCall call) {
        String mapId = call.getString("mapId");
        if (mapId == null || mapId.isEmpty()) {
            call.reject("mapId required");
            return;
        }
        boolean interactive = call.getBoolean("interactive", true);
        NativeErrandMapManager.getInstance().createMap(mapId, interactive);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void updateLayout(PluginCall call) {
        String mapId = call.getString("mapId");
        if (mapId == null || mapId.isEmpty()) {
            call.reject("mapId required");
            return;
        }
        float x = call.getFloat("x", 0f);
        float y = call.getFloat("y", 0f);
        float width = call.getFloat("width", 0f);
        float height = call.getFloat("height", 0f);
        float dpr = call.getFloat("devicePixelRatio", 0f);
        NativeErrandMapManager.getInstance().updateLayout(mapId, x, y, width, height, dpr);
        call.resolve();
    }

    @PluginMethod
    public void setRoutes(PluginCall call) {
        String mapId = call.getString("mapId");
        if (mapId == null || mapId.isEmpty()) {
            call.reject("mapId required");
            return;
        }
        JSArray legsArr = call.getArray("legs");
        List<NativeErrandMapManager.RouteLeg> legs = new ArrayList<>();
        if (legsArr != null) {
            for (int i = 0; i < legsArr.length(); i++) {
                try {
                    JSONObject o = legsArr.getJSONObject(i);
                    NativeErrandMapManager.RouteLeg leg = new NativeErrandMapManager.RouteLeg(
                            o.optDouble("fromLat", 0),
                            o.optDouble("fromLng", 0),
                            o.optDouble("toLat", 0),
                            o.optDouble("toLng", 0),
                            o.optString("color", "#22d3ee"),
                            o.optString("fromLabel", ""),
                            o.optString("toLabel", "")
                    );
                    if (o.has("path")) {
                        try {
                            JSONArray pathArr = o.optJSONArray("path");
                            if (pathArr != null) {
                                for (int p = 0; p < pathArr.length(); p++) {
                                    JSONObject pt = pathArr.getJSONObject(p);
                                    leg.addPathPoint(pt.optDouble("lat", 0), pt.optDouble("lng", 0));
                                }
                            }
                        } catch (Exception ignored) {
                            /* skip path */
                        }
                    }
                    legs.add(leg);
                } catch (JSONException e) {
                    /* skip malformed leg */
                }
            }
        }
        NativeErrandMapManager.getInstance().setRoutes(mapId, legs);
        call.resolve();
    }

    @PluginMethod
    public void setVisible(PluginCall call) {
        String mapId = call.getString("mapId");
        if (mapId == null || mapId.isEmpty()) {
            call.reject("mapId required");
            return;
        }
        boolean visible = call.getBoolean("visible", true);
        NativeErrandMapManager.getInstance().setVisible(mapId, visible);
        call.resolve();
    }

    @PluginMethod
    public void destroyMap(PluginCall call) {
        String mapId = call.getString("mapId");
        if (mapId == null || mapId.isEmpty()) {
            call.reject("mapId required");
            return;
        }
        NativeErrandMapManager.getInstance().destroyMap(mapId);
        call.resolve();
    }
}
