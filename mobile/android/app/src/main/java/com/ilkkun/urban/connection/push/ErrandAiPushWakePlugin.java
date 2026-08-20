package com.ilkkun.urban.connection.push;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ErrandAiPushWake")
public class ErrandAiPushWakePlugin extends Plugin {

    @Override
    public void load() {
        ErrandAiPushWakeHelper.setPlugin(this);
        ErrandAiPushWakeHelper.deliverToPluginIfReady();
    }

    @PluginMethod
    public void consumePendingPush(PluginCall call) {
        JSObject pending = ErrandAiPushWakeHelper.consumePending(getContext());
        JSObject result = new JSObject();
        if (pending != null) {
            result.put("data", pending);
            result.put("consumed", true);
        } else {
            result.put("consumed", false);
        }
        call.resolve(result);
    }

    void emitWake(JSObject envelope) {
        notifyListeners("errandAiPushWake", envelope, true);
    }
}
