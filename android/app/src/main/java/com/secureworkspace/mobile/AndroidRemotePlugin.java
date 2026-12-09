package com.secureworkspace.mobile;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor Native Plugin exposing Android Screen Capture (MediaProjection) + Remote Touch (AccessibilityService)
 * Enables Phone <-> Phone and PC -> Phone UltraViewer seamlessly!
 */
@CapacitorPlugin(name = "AndroidRemote")
public class AndroidRemotePlugin extends Plugin {
    private int pendingMaxWidth = 540;
    private int pendingFps = 20;
    private int pendingQuality = 55;

    @Override
    public void load() {
        ScreenCaptureForegroundService.setFrameListener((base64Jpeg, width, height) -> {
            JSObject payload = new JSObject();
            payload.put("frameBase64", base64Jpeg);
            payload.put("width", width);
            payload.put("height", height);
            payload.put("timestamp", System.currentTimeMillis());
            notifyListeners("screenFrame", payload);
        });
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("isAndroid", true);
        ret.put("accessibilityEnabled", RemoteAccessibilityService.isServiceRunning());
        ret.put("isCapturing", ScreenCaptureForegroundService.isRunning());
        call.resolve(ret);
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Cannot open accessibility settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void startBackgroundCall(PluginCall call) {
        try {
            String roomName = call.getString("roomName", "Cuộc gọi trực tuyến");
            Intent svc = new Intent(getContext(), OngoingCallForegroundService.class);
            svc.putExtra("roomName", roomName);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(svc);
            } else {
                getContext().startService(svc);
            }
            JSObject ret = new JSObject();
            ret.put("started", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Cannot start background call service: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopBackgroundCall(PluginCall call) {
        try {
            Intent svc = new Intent(getContext(), OngoingCallForegroundService.class);
            getContext().stopService(svc);
            call.resolve();
        } catch (Exception e) {
            call.resolve();
        }
    }

    @PluginMethod
    public void startScreenCapture(PluginCall call) {
        pendingMaxWidth = call.getInt("maxWidth", 540);
        pendingFps = call.getInt("fps", 20);
        pendingQuality = call.getInt("quality", 55);

        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) {
            call.reject("MediaProjectionManager unavailable");
            return;
        }
        Intent captureIntent = mpm.createScreenCaptureIntent();
        startActivityForResult(call, captureIntent, "handleScreenCaptureResult");
    }

    @ActivityCallback
    private void handleScreenCaptureResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Người dùng đã từ chối quyền chia sẻ màn hình.");
            return;
        }

        Intent svcIntent = new Intent(getContext(), ScreenCaptureForegroundService.class);
        svcIntent.putExtra("resultCode", result.getResultCode());
        svcIntent.putExtra("resultData", result.getData());
        svcIntent.putExtra("maxWidth", pendingMaxWidth);
        svcIntent.putExtra("fps", pendingFps);
        svcIntent.putExtra("quality", pendingQuality);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(svcIntent);
        } else {
            getContext().startService(svcIntent);
        }

        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopScreenCapture(PluginCall call) {
        Intent svcIntent = new Intent(getContext(), ScreenCaptureForegroundService.class);
        svcIntent.setAction("STOP");
        getContext().startService(svcIntent);
        call.resolve();
    }

    @PluginMethod
    public void performTouch(PluginCall call) {
        RemoteAccessibilityService svc = RemoteAccessibilityService.getInstance();
        if (svc == null) {
            call.resolve(new JSObject().put("executed", false).put("reason", "accessibility_disabled"));
            return;
        }
        String action = call.getString("action", "tap");
        float x1 = call.getFloat("xRatio", 0.5f);
        float y1 = call.getFloat("yRatio", 0.5f);
        long dur = call.getInt("durationMs", 60);

        boolean ok;
        if ("swipe".equals(action)) {
            float x2 = call.getFloat("x2Ratio", x1);
            float y2 = call.getFloat("y2Ratio", y1);
            ok = svc.dispatchSwipe(x1, y1, x2, y2, Math.max(120, dur));
        } else if ("long_press".equals(action)) {
            ok = svc.dispatchTap(x1, y1, 650);
        } else {
            ok = svc.dispatchTap(x1, y1, dur);
        }
        call.resolve(new JSObject().put("executed", ok));
    }

    @PluginMethod
    public void performGlobalAction(PluginCall call) {
        RemoteAccessibilityService svc = RemoteAccessibilityService.getInstance();
        if (svc == null) {
            call.resolve(new JSObject().put("executed", false));
            return;
        }
        String key = call.getString("key", "BACK");
        boolean ok = svc.executeGlobalKey(key);
        call.resolve(new JSObject().put("executed", ok));
    }
}
