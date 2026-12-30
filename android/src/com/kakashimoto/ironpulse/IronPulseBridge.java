package com.kakashimoto.ironpulse;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.Locale;

public class IronPulseBridge {
    private final Activity activity;
    private final WebView webView;
    private final Vibrator vibrator;
    private ToneGenerator toneGen;
    private volatile boolean isDownloading = false;

    public IronPulseBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        this.vibrator = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
        try {
            this.toneGen = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 75);
        } catch (Exception ignored) {
            this.toneGen = null;
        }
    }

    private void pulse(long[] timings, int[] amplitudes) {
        if (vibrator == null || !vibrator.hasVibrator()) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1));
            } else {
                vibrator.vibrate(timings, -1);
            }
        } catch (Exception ignored) {}
    }

    private void evalJs(final String script) {
        activity.runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(script, null);
            }
        });
    }

    private static String toB64(String text) {
        byte[] data = (text == null ? "" : text).getBytes(StandardCharsets.UTF_8);
        return Base64.encodeToString(data, Base64.NO_WRAP);
    }

    private static boolean isValidRepoSlug(String repo) {
        return repo != null && repo.matches("^[A-Za-z0-9_.-]{1,64}/[A-Za-z0-9_.-]{1,100}$");
    }

    private static boolean isSafeHttpUrl(String urlStr) {
        if (urlStr == null) return false;
        try {
            URL u = new URL(urlStr);
            String proto = u.getProtocol().toLowerCase(Locale.US);
            return "https".equals(proto) || "http".equals(proto);
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean isTrustedGitHubUrl(String urlStr) {
        if (urlStr == null) return false;
        try {
            URL u = new URL(urlStr);
            if (!"https".equalsIgnoreCase(u.getProtocol())) return false;
            String host = u.getHost().toLowerCase(Locale.US);
            return "github.com".equals(host)
                    || "api.github.com".equals(host)
                    || "raw.githubusercontent.com".equals(host)
                    || "objects.githubusercontent.com".equals(host)
                    || "release-assets.githubusercontent.com".equals(host)
                    || host.endsWith(".githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    private HttpURLConnection openFollowingRedirects(String urlStr, String acceptHeader, boolean githubOnly) throws Exception {
        String current = urlStr;
        for (int hop = 0; hop < 6; hop++) {
            if (githubOnly && !isTrustedGitHubUrl(current)) {
                throw new SecurityException("Blocked untrusted download host");
            }
            if (!isSafeHttpUrl(current)) {
                throw new SecurityException("Blocked unsafe URL scheme");
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(25000);
            conn.setRequestProperty("User-Agent", "IronPulse-Android/" + BuildConfig.VERSION_NAME);
            if (acceptHeader != null) {
                conn.setRequestProperty("Accept", acceptHeader);
            }
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new Exception("Redirect missing Location header");
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            return conn;
        }
        throw new Exception("Too many HTTP redirects");
    }

    @JavascriptInterface
    public void vibrateLight() {
        pulse(new long[]{0, 22}, new int[]{0, 90});
    }

    @JavascriptInterface
    public void vibrateSetDone() {
        pulse(new long[]{0, 45, 35, 30}, new int[]{0, 180, 0, 120});
    }

    @JavascriptInterface
    public void vibratePR() {
        pulse(new long[]{0, 70, 50, 70, 50, 140}, new int[]{0, 220, 0, 220, 0, 255});
    }

    @JavascriptInterface
    public void vibrateRestEnd() {
        pulse(new long[]{0, 90, 70, 90}, new int[]{0, 240, 0, 240});
    }

    @JavascriptInterface
    public void setKeepScreenOn(final boolean keepOn) {
        activity.runOnUiThread(() -> {
            if (keepOn) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    @JavascriptInterface
    public void playTone(String kind) {
        if (toneGen == null) return;
        try {
            switch (kind) {
                case "tick":
                    toneGen.startTone(ToneGenerator.TONE_PROP_BEEP, 45);
                    break;
                case "peak":
                    toneGen.startTone(ToneGenerator.TONE_PROP_ACK, 85);
                    break;
                case "rest":
                    toneGen.startTone(ToneGenerator.TONE_PROP_BEEP2, 180);
                    break;
                case "pr":
                    toneGen.startTone(ToneGenerator.TONE_CDMA_CONFIRM, 240);
                    break;
                default:
                    toneGen.startTone(ToneGenerator.TONE_PROP_BEEP, 50);
            }
        } catch (Exception ignored) {}
    }

    private String pendingBackup;

    @JavascriptInterface
    public void saveBackup(final String json, final String fileName) {
        activity.runOnUiThread(() -> {
            pendingBackup = json;
            Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            create.addCategory(Intent.CATEGORY_OPENABLE);
            create.setType("application/json");
            create.putExtra(Intent.EXTRA_TITLE, fileName);
            try {
                activity.startActivityForResult(create, MainActivity.SAVE_BACKUP);
            } catch (Exception e) {
                pendingBackup = null;
                copyToClipboard(json);
            }
        });
    }

    void writeBackup(Uri uri) {
        String json = pendingBackup;
        pendingBackup = null;
        if (uri == null || json == null) return;
        boolean ok = false;
        try (OutputStream out = activity.getContentResolver().openOutputStream(uri, "wt")) {
            if (out != null) {
                out.write(json.getBytes(StandardCharsets.UTF_8));
                ok = true;
            }
        } catch (Exception ignored) {}
        Toast.makeText(activity, ok ? "Backup saved" : "The backup could not be saved there", Toast.LENGTH_SHORT).show();
    }

    /* Body photos: private files that Android's own cloud backup skips */
    private File photoFile(String id) {
        if (id == null || !id.matches("[A-Za-z0-9-]{1,64}")) return null;
        File dir = new File(activity.getNoBackupFilesDir(), "photos");
        if (!dir.isDirectory() && !dir.mkdirs()) return null;
        return new File(dir, id + ".jpg");
    }

    @JavascriptInterface
    public boolean savePhoto(String id, String base64) {
        File file = photoFile(id);
        if (file == null || base64 == null) return false;
        File part = new File(file.getPath() + ".part");
        try (FileOutputStream out = new FileOutputStream(part)) {
            out.write(Base64.decode(base64, Base64.DEFAULT));
            out.getFD().sync();
        } catch (Exception e) {
            part.delete();
            return false;
        }
        return part.renameTo(file);
    }

    @JavascriptInterface
    public String loadPhoto(String id) {
        File file = photoFile(id);
        if (file == null || !file.isFile()) return "";
        try {
            return Base64.encodeToString(Files.readAllBytes(file.toPath()), Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public void deletePhoto(String id) {
        File file = photoFile(id);
        if (file != null) file.delete();
    }

    @JavascriptInterface
    public void copyToClipboard(String text) {
        activity.runOnUiThread(() -> {
            ClipboardManager cb = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cb != null) {
                cb.setPrimaryClip(ClipData.newPlainText("IronPulse", text));
                Toast.makeText(activity, "Copied", Toast.LENGTH_SHORT).show();
            }
        });
    }

    @JavascriptInterface
    public String getVersion() {
        return BuildConfig.VERSION_NAME;
    }

    @JavascriptInterface
    public int getVersionCode() {
        return BuildConfig.VERSION_CODE;
    }

    @JavascriptInterface
    public String getDefaultRepo() {
        return BuildConfig.GITHUB_REPO;
    }

    @JavascriptInterface
    public void openExternalUrl(final String url) {
        if (!isSafeHttpUrl(url)) {
            activity.runOnUiThread(() -> Toast.makeText(activity, "Blocked unsafe URL", Toast.LENGTH_SHORT).show());
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (Exception e) {
                Toast.makeText(activity, "Unable to open browser URL", Toast.LENGTH_SHORT).show();
            }
        });
    }

    @JavascriptInterface
    public void checkGitHubRelease(final String repoInput) {
        final String repo = (repoInput == null || repoInput.trim().isEmpty())
                ? BuildConfig.GITHUB_REPO
                : repoInput.trim();
        if (!isValidRepoSlug(repo)) {
            evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onReleaseCheckError('" + toB64("Invalid repository name") + "')");
            return;
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String apiUrl = "https://api.github.com/repos/" + repo + "/releases/latest";
                conn = openFollowingRedirects(apiUrl, "application/vnd.github+json", true);
                int status = conn.getResponseCode();
                InputStream stream = (status >= 200 && status < 300) ? conn.getInputStream() : conn.getErrorStream();
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                if (stream != null) {
                    byte[] buf = new byte[4096];
                    int read;
                    while ((read = stream.read(buf)) != -1) {
                        out.write(buf, 0, read);
                    }
                    stream.close();
                }
                String body = out.toString("UTF-8");
                if (status == 200) {
                    final String b64 = toB64(body);
                    evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onReleaseCheckResult('" + b64 + "')");
                } else {
                    // Fallback to CDN-cached raw version.json when GitHub API is rate-limited (403/429) or unavailable
                    HttpURLConnection rawConn = null;
                    try {
                        String rawUrl = "https://raw.githubusercontent.com/" + repo + "/main/version.json";
                        rawConn = openFollowingRedirects(rawUrl, "application/json", true);
                        int rawStatus = rawConn.getResponseCode();
                        if (rawStatus == 200) {
                            ByteArrayOutputStream rawOut = new ByteArrayOutputStream();
                            try (InputStream rin = rawConn.getInputStream()) {
                                byte[] rbuf = new byte[4096];
                                int rread;
                                while ((rread = rin.read(rbuf)) != -1) rawOut.write(rbuf, 0, rread);
                            }
                            final String b64 = toB64(rawOut.toString("UTF-8"));
                            evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onReleaseCheckResult('" + b64 + "')");
                            return;
                        }
                    } catch (Exception ignoredFallback) {
                    } finally {
                        if (rawConn != null) rawConn.disconnect();
                    }
                    if (status == 404) {
                        evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onReleaseCheckError('" + toB64("NO_RELEASE_YET") + "')");
                    } else {
                        evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onReleaseCheckError('" + toB64("GitHub API HTTP " + status) + "')");
                    }
                }
            } catch (Exception e) {
                final String msg = e.getMessage() != null ? e.getMessage() : "Network unavailable";
                final String b64 = toB64(msg);
                evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onReleaseCheckError('" + b64 + "')");
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @JavascriptInterface
    public void downloadAndInstallApk(final String downloadUrl) {
        if (isDownloading) return;
        if (!isTrustedGitHubUrl(downloadUrl)) {
            evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onDownloadError('" + toB64("Untrusted APK download URL") + "')");
            return;
        }
        isDownloading = true;

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openFollowingRedirects(downloadUrl, "application/octet-stream", true);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new Exception("Download failed (HTTP " + status + ")");
                }
                long total = conn.getContentLengthLong();
                File target = ApkFileProvider.getUpdateApkFile(activity);
                File partFile = new File(target.getParentFile(), ApkFileProvider.APK_FILENAME + ".part");
                if (partFile.exists()) partFile.delete();

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream fos = new FileOutputStream(partFile)) {
                    byte[] buf = new byte[16384];
                    long downloaded = 0;
                    int read;
                    long lastPush = 0;
                    while ((read = in.read(buf)) != -1) {
                        fos.write(buf, 0, read);
                        downloaded += read;
                        long now = System.currentTimeMillis();
                        if (now - lastPush >= 120) {
                            lastPush = now;
                            int pct = total > 0 ? (int) Math.min(99, (downloaded * 100L) / total) : 50;
                            evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onDownloadProgress(" + pct + "," + downloaded + "," + total + ")");
                        }
                    }
                    fos.flush();
                }

                if (!partFile.exists() || partFile.length() < 102400L) {
                    partFile.delete();
                    throw new Exception("Downloaded update file is incomplete or corrupted");
                }
                byte[] magic = new byte[4];
                try (java.io.FileInputStream fis = new java.io.FileInputStream(partFile)) {
                    if (fis.read(magic) < 4 || magic[0] != 0x50 || magic[1] != 0x4B || magic[2] != 0x03 || magic[3] != 0x04) {
                        partFile.delete();
                        throw new Exception("Downloaded file is not a valid Android APK package");
                    }
                }
                if (target.exists()) target.delete();
                if (!partFile.renameTo(target)) {
                    throw new Exception("Failed to finalize update APK file");
                }

                evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onDownloadComplete()");
                installDownloadedApk();
            } catch (Exception e) {
                final String msg = e.getMessage() != null ? e.getMessage() : "Download failed";
                final String b64 = toB64(msg);
                evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onDownloadError('" + b64 + "')");
            } finally {
                isDownloading = false;
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @JavascriptInterface
    public void installDownloadedApk() {
        activity.runOnUiThread(() -> {
            try {
                File apkFile = ApkFileProvider.getUpdateApkFile(activity);
                if (!apkFile.exists()) {
                    Toast.makeText(activity, "Downloaded APK not found. Please download again.", Toast.LENGTH_SHORT).show();
                    return;
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.getPackageManager().canRequestPackageInstalls()) {
                    Toast.makeText(activity, "Allow IronPulse to install updates, then return and tap Install.", Toast.LENGTH_LONG).show();
                    Intent permIntent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + activity.getPackageName())
                    );
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(permIntent);
                    evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onInstallPermissionNeeded()");
                    return;
                }

                Uri apkUri = ApkFileProvider.getUpdateApkUri();
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(installIntent);
            } catch (Exception e) {
                final String msg = e.getMessage() != null ? e.getMessage() : "Installer launch failed";
                final String b64 = toB64(msg);
                evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onDownloadError('" + b64 + "')");
            }
        });
    }

    @JavascriptInterface
    public void updateWidget(
            final String dayTitle,
            final String focus,
            final String discipline,
            final String readiness,
            final String sessionsLabel
    ) {
        activity.runOnUiThread(() -> {
            try {
                IronPulseWidgetProvider.saveSnapshotAndRefresh(
                        activity.getApplicationContext(),
                        dayTitle, focus, discipline, readiness, sessionsLabel
                );
            } catch (Exception ignored) {}
        });
    }

    @JavascriptInterface
    public String getSigningSha256() {
        try {
            PackageManager pm = activity.getPackageManager();
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo pi = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                if (pi.signingInfo != null) {
                    sigs = pi.signingInfo.hasMultipleSigners()
                            ? pi.signingInfo.getApkContentsSigners()
                            : pi.signingInfo.getSigningCertificateHistory();
                }
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo pi = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNATURES);
                sigs = pi.signatures;
            }
            if (sigs == null || sigs.length == 0) return "";
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(sigs[0].toByteArray());
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public void fetchReleaseVersionMeta(final String metaUrl) {
        if (!isTrustedGitHubUrl(metaUrl)) return;
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openFollowingRedirects(metaUrl, "application/json", true);
                int status = conn.getResponseCode();
                if (status >= 200 && status < 300) {
                    InputStream stream = conn.getInputStream();
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[2048];
                    int read;
                    while ((read = stream.read(buf)) != -1) {
                        out.write(buf, 0, read);
                    }
                    stream.close();
                    final String b64 = toB64(out.toString("UTF-8"));
                    evalJs("window.IronPulseUpdater && window.IronPulseUpdater.onReleaseMetaResult('" + b64 + "')");
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @JavascriptInterface
    public String getNotificationPermissionStatus() {
        if (Build.VERSION.SDK_INT < 33) return "granted";
        return activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                ? "granted" : "denied";
    }

    @JavascriptInterface
    public void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return;
        activity.runOnUiThread(() -> {
            if (activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, MainActivity.ASK_NOTIFICATIONS);
            }
        });
    }

    @JavascriptInterface
    public boolean canScheduleExactAlarms() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) activity.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    @JavascriptInterface
    public void openExactAlarmSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + activity.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception e) {
                Toast.makeText(activity, "Open Android App Settings to allow exact alarms", Toast.LENGTH_SHORT).show();
            }
        });
    }

    public void release() {
        if (toneGen != null) {
            try {
                toneGen.release();
            } catch (Exception ignored) {}
            toneGen = null;
        }
    }

    @JavascriptInterface
    public void showNotification(final String title, final String body) {
        activity.runOnUiThread(() -> {
            try {
                if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, MainActivity.ASK_NOTIFICATIONS);
                    return;
                }
                NotificationManager nm = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                String chId = "ironpulse_tips";
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    NotificationChannel ch = new NotificationChannel(chId, "Coach Tips & Rest Alerts", NotificationManager.IMPORTANCE_DEFAULT);
                    nm.createNotificationChannel(ch);
                }
                Intent intent = new Intent(activity, MainActivity.class);
                intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getActivity(activity, 0, intent, flags);
                Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? new Notification.Builder(activity, chId)
                        : new Notification.Builder(activity);
                b.setContentTitle(title != null ? title : "IronPulse")
                        .setContentText(body != null ? body : "")
                        .setStyle(new Notification.BigTextStyle().bigText(body != null ? body : ""))
                        .setSmallIcon(R.drawable.ic_mark)
                        .setContentIntent(pi)
                        .setAutoCancel(true);
                nm.notify((int) (System.currentTimeMillis() & 0x7fff), b.build());
            } catch (Exception ignored) {}
        });
    }

    @JavascriptInterface
    public String scheduleRestAlarm(final long delayMs, final String title, final String body) {
        if (delayMs <= 0) {
            cancelRestAlarm();
            return "cancelled";
        }
        final long triggerAt = System.currentTimeMillis() + delayMs;
        final String safeTitle = title != null ? title : "Rest complete";
        final String safeBody = body != null ? body : "Time for your next set.";
        SharedPreferences prefs = activity.getSharedPreferences(BootReceiver.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putLong(BootReceiver.KEY_END_AT, triggerAt)
                .putString(BootReceiver.KEY_TITLE, safeTitle)
                .putString(BootReceiver.KEY_BODY, safeBody)
                .apply();

        final boolean exactAllowed = canScheduleExactAlarms();
        activity.runOnUiThread(() -> {
            try {
                AlarmManager am = (AlarmManager) activity.getSystemService(Context.ALARM_SERVICE);
                if (am == null) return;
                Intent intent = new Intent(activity, RestTimerReceiver.class);
                intent.putExtra("title", safeTitle);
                intent.putExtra("body", safeBody);
                int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                        : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getBroadcast(activity, RestTimerReceiver.NOTIF_ID, intent, flags);
                try {
                    if (exactAllowed) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                        } else {
                            am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                        }
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else {
                        am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    }
                } catch (SecurityException se) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else {
                        am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    }
                }
            } catch (Exception ignored) {}
        });
        return exactAllowed ? "exact" : "inexact";
    }

    @JavascriptInterface
    public void cancelRestAlarm() {
        SharedPreferences prefs = activity.getSharedPreferences(BootReceiver.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(BootReceiver.KEY_END_AT).remove(BootReceiver.KEY_TITLE).remove(BootReceiver.KEY_BODY).apply();
        activity.runOnUiThread(() -> {
            try {
                AlarmManager am = (AlarmManager) activity.getSystemService(Context.ALARM_SERVICE);
                if (am == null) return;
                Intent intent = new Intent(activity, RestTimerReceiver.class);
                int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                        : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getBroadcast(activity, RestTimerReceiver.NOTIF_ID, intent, flags);
                am.cancel(pi);
                NotificationManager nm = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(RestTimerReceiver.NOTIF_ID);
            } catch (Exception ignored) {}
        });
    }
}
