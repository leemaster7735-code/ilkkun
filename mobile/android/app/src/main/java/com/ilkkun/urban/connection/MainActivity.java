package com.ilkkun.urban.connection;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.ilkkun.urban.connection.errand.ErrandAiOsGuidePlugin;
import com.ilkkun.urban.connection.errand.ErrandAiRiderPlugin;
import com.ilkkun.urban.connection.map.NativeErrandMapManager;
import com.ilkkun.urban.connection.map.NativeErrandMapPlugin;
import com.ilkkun.urban.connection.push.ErrandAiPushWakeHelper;
import com.ilkkun.urban.connection.push.ErrandAiPushWakePlugin;
import com.ilkkun.urban.connection.push.IlkkunFcmPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ErrandAiPushWakePlugin.class);
        registerPlugin(IlkkunFcmPlugin.class);
        registerPlugin(NativeErrandMapPlugin.class);
        registerPlugin(ErrandAiOsGuidePlugin.class);
        registerPlugin(ErrandAiRiderPlugin.class);
        super.onCreate(savedInstanceState);
        NativeErrandMapManager.getInstance().bindActivity(this);
        handleErrandAiPushIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleErrandAiPushIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        ErrandAiPushWakeHelper.setForeground(true);
        ErrandAiPushWakeHelper.tryDeliverPendingToPlugin(this);
    }

    @Override
    public void onPause() {
        ErrandAiPushWakeHelper.setForeground(false);
        super.onPause();
    }

    @Override
    public void onDestroy() {
        NativeErrandMapManager.getInstance().unbindActivity(this);
        super.onDestroy();
    }

    private void handleErrandAiPushIntent(Intent intent) {
        if (intent == null) return;
        if (!intent.getBooleanExtra("errand_ai_push_wake", false)) return;
        ErrandAiPushWakeHelper.prepareActivityForWake(this);
        ErrandAiPushWakeHelper.handleLaunchIntent(this, intent);
    }
}
