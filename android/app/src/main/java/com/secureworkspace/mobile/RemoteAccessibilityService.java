package com.secureworkspace.mobile;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.os.Build;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;

/**
 * System-wide Android AccessibilityService for Secure Workspace UltraViewer (Phone <-> Phone & PC -> Phone).
 * Executes real taps, drags/swipes, long presses, and global Android navigation actions (Back, Home, Recents).
 */
public class RemoteAccessibilityService extends AccessibilityService {
    private static RemoteAccessibilityService instance;

    public static RemoteAccessibilityService getInstance() {
        return instance;
    }

    public static boolean isServiceRunning() {
        return instance != null;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Minimal overhead: we only need gesture dispatch & global navigation
    }

    @Override
    public void onInterrupt() {
        // No-op
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        if (instance == this) {
            instance = null;
        }
    }

    private int[] getScreenSize() {
        DisplayMetrics dm = new DisplayMetrics();
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        if (wm != null && wm.getDefaultDisplay() != null) {
            wm.getDefaultDisplay().getRealMetrics(dm);
            return new int[]{Math.max(1, dm.widthPixels), Math.max(1, dm.heightPixels)};
        }
        return new int[]{1080, 1920};
    }

    public boolean dispatchTap(float xRatio, float yRatio, long durationMs) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false;
        int[] sz = getScreenSize();
        float x = Math.max(1f, Math.min(sz[0] - 1f, xRatio * sz[0]));
        float y = Math.max(1f, Math.min(sz[1] - 1f, yRatio * sz[1]));
        Path path = new Path();
        path.moveTo(x, y);
        GestureDescription.StrokeDescription stroke =
                new GestureDescription.StrokeDescription(path, 0, Math.max(40, Math.min(1200, durationMs)));
        GestureDescription.Builder builder = new GestureDescription.Builder();
        builder.addStroke(stroke);
        return dispatchGesture(builder.build(), null, null);
    }

    public boolean dispatchSwipe(float x1Ratio, float y1Ratio, float x2Ratio, float y2Ratio, long durationMs) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false;
        int[] sz = getScreenSize();
        float x1 = Math.max(1f, Math.min(sz[0] - 1f, x1Ratio * sz[0]));
        float y1 = Math.max(1f, Math.min(sz[1] - 1f, y1Ratio * sz[1]));
        float x2 = Math.max(1f, Math.min(sz[0] - 1f, x2Ratio * sz[0]));
        float y2 = Math.max(1f, Math.min(sz[1] - 1f, y2Ratio * sz[1]));
        Path path = new Path();
        path.moveTo(x1, y1);
        path.lineTo(x2, y2);
        GestureDescription.StrokeDescription stroke =
                new GestureDescription.StrokeDescription(path, 0, Math.max(80, Math.min(1200, durationMs)));
        GestureDescription.Builder builder = new GestureDescription.Builder();
        builder.addStroke(stroke);
        return dispatchGesture(builder.build(), null, null);
    }

    public boolean executeGlobalKey(String key) {
        if (key == null) return false;
        switch (key.toUpperCase()) {
            case "BACK":
                return performGlobalAction(GLOBAL_ACTION_BACK);
            case "HOME":
                return performGlobalAction(GLOBAL_ACTION_HOME);
            case "RECENTS":
                return performGlobalAction(GLOBAL_ACTION_RECENTS);
            case "NOTIFICATIONS":
                return performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS);
            default:
                return false;
        }
    }
}
