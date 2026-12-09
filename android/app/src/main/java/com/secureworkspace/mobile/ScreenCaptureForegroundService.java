package com.secureworkspace.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

/**
 * Low-latency Hardware Screen Capture Foreground Service for Android UltraViewer Host (Phone <-> Phone & PC -> Phone).
 */
public class ScreenCaptureForegroundService extends Service {
    public static final String CHANNEL_ID = "sw_remote_capture_channel";
    public static final int NOTIF_ID = 7788;

    public interface FrameListener {
        void onFrameCaptured(String base64Jpeg, int width, int height);
    }

    private static volatile FrameListener frameListener;
    private static volatile boolean running = false;

    private MediaProjection mediaProjection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private long lastFrameTime = 0;
    private long lastSentTime = 0;
    private long lastFrameSignature = 0;
    private int targetIntervalMs = 40; // ~25fps snappy mobile capture
    private int jpegQuality = 44;

    public static void setFrameListener(FrameListener listener) {
        frameListener = listener;
    }

    public static boolean isRunning() {
        return running;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        captureThread = new HandlerThread("SW_ScreenCapture");
        captureThread.start();
        captureHandler = new Handler(captureThread.getLooper());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || "STOP".equals(intent.getAction())) {
            stopCaptureInternal();
            stopSelf();
            return START_NOT_STICKY;
        }

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Secure Workspace UltraViewer")
                .setContentText("Đang chia sẻ màn hình thiết bị an toàn...")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setOngoing(true)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIF_ID, notification);
        }

        int resultCode = intent.getIntExtra("resultCode", 0);
        Intent resultData = intent.getParcelableExtra("resultData");
        int maxWidth = intent.getIntExtra("maxWidth", 420);
        int fps = intent.getIntExtra("fps", 25);
        jpegQuality = intent.getIntExtra("quality", 44);
        targetIntervalMs = Math.max(33, 1000 / Math.max(5, Math.min(30, fps)));

        if (resultData == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        startCapture(resultCode, resultData, maxWidth);
        return START_NOT_STICKY;
    }

    private void startCapture(int resultCode, Intent resultData, int maxWidth) {
        stopCaptureInternal();
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) return;

        mediaProjection = mpm.getMediaProjection(resultCode, resultData);
        if (mediaProjection == null) return;

        DisplayMetrics dm = new DisplayMetrics();
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        if (wm != null && wm.getDefaultDisplay() != null) {
            wm.getDefaultDisplay().getRealMetrics(dm);
        } else {
            dm.widthPixels = 1080;
            dm.heightPixels = 1920;
            dm.densityDpi = 320;
        }

        float scale = Math.min(1f, (float) maxWidth / Math.max(1, dm.widthPixels));
        final int width = Math.max(240, (int) (dm.widthPixels * scale) & ~1);
        final int height = Math.max(240, (int) (dm.heightPixels * scale) & ~1);

        imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
        imageReader.setOnImageAvailableListener(reader -> {
            Image image = null;
            try {
                image = reader.acquireLatestImage();
                if (image == null) return;
                long now = System.currentTimeMillis();
                if (now - lastFrameTime < targetIntervalMs) return;
                lastFrameTime = now;

                Image.Plane[] planes = image.getPlanes();
                ByteBuffer buffer = planes[0].getBuffer();
                int pixelStride = planes[0].getPixelStride();
                int rowStride = planes[0].getRowStride();
                int rowPadding = rowStride - pixelStride * width;

                Bitmap fullBmp = Bitmap.createBitmap(width + rowPadding / pixelStride, height, Bitmap.Config.ARGB_8888);
                fullBmp.copyPixelsFromBuffer(buffer);
                Bitmap cropped = rowPadding > 0 ? Bitmap.createBitmap(fullBmp, 0, 0, width, height) : fullBmp;

                // Fast 32-point Frame-Diff Skip: avoid re-encoding & sending identical static frames (saves 80% bandwidth!)
                long sig = 17L;
                int stepX = Math.max(1, width / 8);
                int stepY = Math.max(1, height / 4);
                for (int sy = stepY / 2; sy < height; sy += stepY) {
                    for (int sx = stepX / 2; sx < width; sx += stepX) {
                        sig = sig * 31L + cropped.getPixel(sx, sy);
                    }
                }
                if (sig == lastFrameSignature && (now - lastSentTime) < 1200) {
                    if (cropped != fullBmp) cropped.recycle();
                    fullBmp.recycle();
                    return;
                }
                lastFrameSignature = sig;
                lastSentTime = now;

                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                cropped.compress(Bitmap.CompressFormat.JPEG, jpegQuality, baos);
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);

                if (cropped != fullBmp) cropped.recycle();
                fullBmp.recycle();

                FrameListener listener = frameListener;
                if (listener != null) {
                    listener.onFrameCaptured(b64, width, height);
                }
            } catch (Throwable ignored) {
            } finally {
                if (image != null) {
                    try { image.close(); } catch (Throwable ignored) {}
                }
            }
        }, captureHandler);

        virtualDisplay = mediaProjection.createVirtualDisplay(
                "SW_RemoteDisplay",
                width,
                height,
                dm.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                imageReader.getSurface(),
                null,
                captureHandler
        );
        running = true;
    }

    private void stopCaptureInternal() {
        running = false;
        if (virtualDisplay != null) {
            try { virtualDisplay.release(); } catch (Throwable ignored) {}
            virtualDisplay = null;
        }
        if (imageReader != null) {
            try { imageReader.close(); } catch (Throwable ignored) {}
            imageReader = null;
        }
        if (mediaProjection != null) {
            try { mediaProjection.stop(); } catch (Throwable ignored) {}
            mediaProjection = null;
        }
    }

    @Override
    public void onDestroy() {
        stopCaptureInternal();
        if (captureThread != null) {
            captureThread.quitSafely();
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Secure Workspace Remote Screen",
                    NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }
}
