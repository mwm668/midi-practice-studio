package com.musicapp.midipractice;

import android.app.Activity;
import android.content.Context;
import android.content.res.AssetManager;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private WebView webView;
    private ServerSocket serverSocket;
    private int serverPort = 0;
    private MidiManager midiManager;
    private final List<MidiOutputPort> openPorts = new ArrayList<>();
    private final List<String> connectedDeviceNames = new ArrayList<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUI();

        startAssetServer();

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new NativeMidiBridge(), "AndroidMidi");
        setContentView(webView);

        initAndroidMidi();
        webView.loadUrl("http://127.0.0.1:" + serverPort + "/index.html");
    }

    private void hideSystemUI() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        );
    }

    public class NativeMidiBridge {
        @JavascriptInterface
        public String getDevicesJson() {
            StringBuilder sb = new StringBuilder("[");
            synchronized (connectedDeviceNames) {
                for (int i = 0; i < connectedDeviceNames.size(); i++) {
                    if (i > 0) sb.append(",");
                    String safe = connectedDeviceNames.get(i).replace("\"", "\\\"");
                    sb.append("{\"name\":\"").append(safe).append("\",\"state\":\"connected\",\"connection\":\"open\"}");
                }
            }
            sb.append("]");
            return sb.toString();
        }

        @JavascriptInterface
        public void rescan() {
            mainHandler.post(() -> scanMidiDevices());
        }
    }

    private void initAndroidMidi() {
        midiManager = (MidiManager) getSystemService(Context.MIDI_SERVICE);
        if (midiManager == null) return;
        scanMidiDevices();
        midiManager.registerDeviceCallback(new MidiManager.DeviceCallback() {
            @Override
            public void onDeviceAdded(MidiDeviceInfo device) {
                scanMidiDevices();
            }

            @Override
            public void onDeviceRemoved(MidiDeviceInfo device) {
                scanMidiDevices();
            }
        }, mainHandler);
    }

    private void scanMidiDevices() {
        if (midiManager == null) return;
        for (MidiOutputPort p : openPorts) {
            try { p.close(); } catch (IOException ignored) {}
        }
        openPorts.clear();
        synchronized (connectedDeviceNames) {
            connectedDeviceNames.clear();
        }

        MidiDeviceInfo[] infos = midiManager.getDevices();
        for (MidiDeviceInfo info : infos) {
            if (info.getOutputPortCount() <= 0) continue;
            Bundle props = info.getProperties();
            final String name = props.getString(MidiDeviceInfo.PROPERTY_NAME, "USB MIDI Device");
            midiManager.openDevice(info, new MidiManager.OnDeviceOpenedListener() {
                @Override
                public void onDeviceOpened(MidiDevice device) {
                    if (device == null) return;
                    MidiOutputPort port = device.openOutputPort(0);
                    if (port == null) return;
                    openPorts.add(port);
                    synchronized (connectedDeviceNames) {
                        connectedDeviceNames.add(name);
                    }
                    notifyWebMidiChanged();
                    port.connect(new MidiReceiver() {
                        @Override
                        public void onSend(byte[] msg, int offset, int count, long timestamp) {
                            dispatchMidiBytes(name, msg, offset, count);
                        }
                    });
                }
            }, mainHandler);
        }
        notifyWebMidiChanged();
    }

    private void notifyWebMidiChanged() {
        mainHandler.post(() -> {
            if (webView != null) {
                webView.evaluateJavascript("window.__onNativeMidiStateChange && window.__onNativeMidiStateChange()", null);
            }
        });
    }

    private void dispatchMidiBytes(final String deviceName, byte[] msg, int offset, int count) {
        if (count <= 0) return;
        final StringBuilder arr = new StringBuilder("[");
        for (int i = 0; i < count; i++) {
            if (i > 0) arr.append(",");
            arr.append(msg[offset + i] & 0xFF);
        }
        arr.append("]");
        final String safeName = deviceName.replace("'", "\\'");
        mainHandler.post(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                    "window.__onNativeMidiPacket && window.__onNativeMidiPacket('" + safeName + "'," + arr + ")",
                    null
                );
            }
        });
    }

    private void startAssetServer() {
        try {
            serverSocket = new ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"));
            serverPort = serverSocket.getLocalPort();
            Thread t = new Thread(() -> {
                while (!serverSocket.isClosed()) {
                    try {
                        Socket client = serverSocket.accept();
                        handleClient(client);
                    } catch (IOException ignored) {
                        break;
                    }
                }
            });
            t.setDaemon(true);
            t.start();
        } catch (IOException e) {
            e.printStackTrace();
        }
    }

    private void handleClient(Socket client) {
        new Thread(() -> {
            try (Socket s = client) {
                BufferedReader reader = new BufferedReader(new InputStreamReader(s.getInputStream()));
                String line = reader.readLine();
                if (line == null) return;
                String[] parts = line.split(" ");
                String path = parts.length > 1 ? parts[1] : "/index.html";
                int q = path.indexOf('?');
                if (q >= 0) path = path.substring(0, q);
                if (path.equals("/")) path = "/index.html";
                if (path.startsWith("/")) path = path.substring(1);

                byte[] body = readAsset("www/" + path);
                OutputStream out = s.getOutputStream();
                if (body == null) {
                    out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n".getBytes());
                } else {
                    String mime = guessMime(path);
                    String header = "HTTP/1.1 200 OK\r\nContent-Type: " + mime
                        + "\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n";
                    out.write(header.getBytes());
                    out.write(body);
                }
                out.flush();
            } catch (IOException ignored) {}
        }).start();
    }

    private byte[] readAsset(String assetPath) {
        AssetManager am = getAssets();
        try (InputStream is = am.open(assetPath)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private String guessMime(String path) {
        if (path.endsWith(".html")) return "text/html; charset=utf-8";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (path.endsWith(".css")) return "text/css; charset=utf-8";
        if (path.endsWith(".json")) return "application/json; charset=utf-8";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        try { if (serverSocket != null) serverSocket.close(); } catch (IOException ignored) {}
        for (MidiOutputPort p : openPorts) {
            try { p.close(); } catch (IOException ignored) {}
        }
    }
}
