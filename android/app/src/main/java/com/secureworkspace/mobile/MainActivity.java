package com.secureworkspace.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AndroidRemotePlugin.class);
        super.onCreate(savedInstanceState);
        enableWebRtcAutoplay();
    }

    @Override
    public void onStart() {
        super.onStart();
        enableWebRtcAutoplay();
    }

    private void enableWebRtcAutoplay() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onPause() {
        super.onPause();
        // Keep WebView WebRTC audio & JS timers running when a call is active in background
        if (OngoingCallForegroundService.isCallActive && getBridge() != null && getBridge().getWebView() != null) {
            try {
                getBridge().getWebView().onResume();
                getBridge().getWebView().resumeTimers();
            } catch (Exception ignored) {}
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (OngoingCallForegroundService.isCallActive && getBridge() != null && getBridge().getWebView() != null) {
            try {
                getBridge().getWebView().onResume();
                getBridge().getWebView().resumeTimers();
            } catch (Exception ignored) {}
        }
    }
}
