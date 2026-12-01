package cz.sbprojekt.uzemneni;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.regex.Pattern;

/**
 * Aktualizace webové části aplikace z GitHubu (bez reinstalace).
 * Manifest update.json (verze, minShell, SHA-256 souborů) z pevné adresy; soubory do
 * filesDir/web-update/<verze>, každý ověřen hashem. Nová verze musí do 20 s zavolat ready(),
 * jinak se aplikace vrátí k poslední funkční (nebo vestavěné) verzi.
 */
@CapacitorPlugin(name = "Aktualizace")
public class AktualizacePlugin extends Plugin {

    static final int SHELL = 1; // verze „obalu“ – zvýšit při změně nativní části
    static final String BASE = "https://raw.githubusercontent.com/kubalda/Kalkula-ka-uzemn-n-/main/web/";
    static final long READY_TIMEOUT_MS = 20000;
    static final String PREFS = "KalkAktualizace";
    static final Pattern SAFE = Pattern.compile("^[A-Za-z0-9_\\-./]+$");
    static final Pattern HEX64 = Pattern.compile("^[0-9a-f]{64}$");

    private final Handler main = new Handler(Looper.getMainLooper());
    private Runnable watchdog;
    private volatile boolean readyOk = false;

    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, Activity.MODE_PRIVATE); }
    private SharedPreferences capPrefs() {
        return getContext().getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
    }
    private File root() { return new File(getContext().getFilesDir(), "web-update"); }

    /** Verze aktuálně načtená z web-update (null = vestavěná). */
    private String loadedUpdateVersion() {
        String p = capPrefs().getString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, "");
        if (p == null || p.isEmpty()) return null;
        File f = new File(p);
        return f.getParentFile() != null && f.getParentFile().equals(root()) && f.exists() ? f.getName() : null;
    }

    @Override
    public void load() {
        // Start ze stažené verze → hlídat, že naběhne
        String v = loadedUpdateVersion();
        if (v != null) armWatchdog(v);
    }

    private void armWatchdog(final String version) {
        readyOk = false;
        if (watchdog != null) main.removeCallbacks(watchdog);
        watchdog = () -> { if (!readyOk) revert(version); };
        main.postDelayed(watchdog, READY_TIMEOUT_MS);
    }

    private void revert(String failedVersion) {
        SharedPreferences p = prefs();
        String failed = p.getString("failed", "");
        String good = p.getString("good", null);
        p.edit()
            .putString("failed", failed + "," + failedVersion + ",")
            .putString("lastResult", "reverted:" + failedVersion)
            .apply();
        File goodDir = good != null && !good.equals(failedVersion) ? new File(root(), good) : null;
        if (goodDir != null && new File(goodDir, "index.html").exists()) {
            useDir(goodDir);
        } else {
            capPrefs().edit().putString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, "").apply();
            getBridge().setServerAssetPath("public");
        }
    }

    private void useDir(File dir) {
        capPrefs().edit().putString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, dir.getAbsolutePath()).apply();
        getBridge().setServerBasePath(dir.getAbsolutePath());
    }

    @PluginMethod
    public void ready(PluginCall call) {
        readyOk = true;
        if (watchdog != null) main.removeCallbacks(watchdog);
        String v = loadedUpdateVersion();
        if (v != null) prefs().edit().putString("good", v).apply();
        call.resolve();
    }

    @PluginMethod
    public void lastResult(PluginCall call) {
        String r = prefs().getString("lastResult", null);
        JSObject o = new JSObject();
        if (r != null && r.startsWith("reverted:")) {
            o.put("status", "reverted");
            o.put("version", r.substring("reverted:".length()));
            prefs().edit().remove("lastResult").apply();
        }
        call.resolve(o);
    }

    @PluginMethod
    public void check(final PluginCall call) {
        final String current = call.getString("current", "0");
        new Thread(() -> {
            try {
                JSONObject m = new JSONObject(new String(get(BASE + "update.json?t=" + System.currentTimeMillis()), "UTF-8"));
                String version = m.getString("version");
                JSObject res = new JSObject();
                res.put("version", version);
                if (cmpVer(version, current) <= 0 || prefs().getString("failed", "").contains("," + version + ",")) {
                    res.put("status", "none"); call.resolve(res); return;
                }
                if (m.optInt("minShell", 1) > SHELL) { res.put("status", "needs-install"); call.resolve(res); return; }
                File fin = new File(root(), version);
                if (!new File(fin, "index.html").exists()) {
                    File tmp = new File(root(), version + ".tmp");
                    deleteRec(tmp);
                    JSONObject files = m.getJSONObject("files");
                    Iterator<String> it = files.keys();
                    while (it.hasNext()) {
                        String rel = it.next();
                        String hash = files.getString(rel);
                        if (!SAFE.matcher(rel).matches() || rel.contains("..") || rel.startsWith("/") || !HEX64.matcher(hash).matches()) {
                            throw new Exception("Neplatný manifest: " + rel);
                        }
                        StringBuilder url = new StringBuilder(BASE);
                        String[] parts = rel.split("/");
                        for (int i = 0; i < parts.length; i++) {
                            if (i > 0) url.append('/');
                            url.append(URLEncoder.encode(parts[i], "UTF-8").replace("+", "%20"));
                        }
                        byte[] data = get(url.toString());
                        if (!sha256(data).equals(hash)) throw new Exception("Nesouhlasí kontrolní součet: " + rel);
                        File out = new File(tmp, rel);
                        out.getParentFile().mkdirs();
                        try (FileOutputStream fo = new FileOutputStream(out)) { fo.write(data); }
                    }
                    deleteRec(fin);
                    if (!tmp.renameTo(fin)) throw new Exception("Nelze uložit aktualizaci");
                }
                // úklid: ponechat novou a poslední funkční verzi
                String good = prefs().getString("good", null);
                File[] all = root().listFiles();
                if (all != null) for (File f : all) {
                    if (!f.getName().equals(version) && !f.getName().equals(good)) deleteRec(f);
                }
                res.put("status", "ready");
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Aktualizace se nezdařila: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void apply(final PluginCall call) {
        final String version = call.getString("version");
        final File dir = new File(root(), version == null ? "" : version);
        if (version == null || !new File(dir, "index.html").exists()) { call.reject("Verze není stažená"); return; }
        call.resolve();
        main.post(() -> { armWatchdog(version); useDir(dir); });
    }

    // ── pomocné ──
    private static byte[] get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode() + " " + url);
            try (InputStream in = c.getInputStream(); ByteArrayOutputStream bo = new ByteArrayOutputStream()) {
                byte[] buf = new byte[16384]; int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                return bo.toByteArray();
            }
        } finally { c.disconnect(); }
    }
    private static String sha256(byte[] d) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-256").digest(d);
        StringBuilder sb = new StringBuilder();
        for (byte b : h) sb.append(String.format("%02x", b));
        return sb.toString();
    }
    static int cmpVer(String a, String b) {
        String[] pa = a.split("\\."), pb = b.split("\\.");
        for (int i = 0; i < Math.max(pa.length, pb.length); i++) {
            int x = i < pa.length ? parseInt(pa[i]) : 0, y = i < pb.length ? parseInt(pb[i]) : 0;
            if (x != y) return x - y;
        }
        return 0;
    }
    private static int parseInt(String s) { try { return Integer.parseInt(s); } catch (Exception e) { return 0; } }
    private static void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        File[] ch = f.listFiles();
        if (ch != null) for (File c : ch) deleteRec(c);
        f.delete();
    }
}
