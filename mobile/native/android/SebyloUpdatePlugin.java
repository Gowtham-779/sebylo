package com.sebylo.app;

import android.app.AlertDialog;
import android.content.Intent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.os.Environment;
import android.widget.Toast;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.io.InputStream;
import java.net.URL;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "SebyloUpdates")
public class SebyloUpdatePlugin extends Plugin {
    private static final String API = "https://api.github.com/repos/Gowtham-779/sebylo";
    private static final String KEY_ALIAS = "sebylo-private-release-access";
    private static final long MAX_APK_BYTES = 150L * 1024L * 1024L;
    private static final Pattern VERSION = Pattern.compile("^v?(\\d+)\\.(\\d+)\\.(\\d+)(?:-review\\.(\\d+))?$");
    private final AtomicBoolean working = new AtomicBoolean();

    @PluginMethod
    public void check(PluginCall call) {
        boolean manual = call.getBoolean("manual", true);
        call.resolve();
        clearLegacyAccess();
        ui(() -> checkForUpdate(manual));
    }

    private void clearLegacyAccess() {
        android.content.SharedPreferences oldAccess = getContext().getSharedPreferences("sebylo-update-access", 0);
        if (oldAccess.getAll().isEmpty()) return;
        oldAccess.edit().clear().apply();
        try {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            if (store.containsAlias(KEY_ALIAS)) store.deleteEntry(KEY_ALIAS);
        } catch (Exception ignored) {
            // The old credential cannot be used by this public updater.
        }
    }

    private void checkForUpdate(boolean manual) {
        if (!working.compareAndSet(false, true)) return;
        if (manual) toast("Checking for Sebylo updates…");
        new Thread(() -> {
            try {
                PackageInfo installed = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
                Release update = findRelease(installed.versionName);
                if (update != null) {
                    ui(() -> new AlertDialog.Builder(getActivity())
                        .setTitle("Sebylo update available")
                        .setMessage(update.tag + " is available. Download the verified APK and open it in Files to update.")
                        .setPositiveButton("Download update", (dialog, which) -> saveUpdate(update))
                        .setNegativeButton("Later", null).show());
                } else if (manual) {
                    alert("You're up to date", "Sebylo " + installed.versionName + " is the latest available version.");
                }
            } catch (Exception error) {
                if (manual) alert("Update check unavailable", "Check your internet connection and try again.");
            } finally {
                working.set(false);
            }
        }, "sebylo-update-check").start();
    }



    private static final class Release {
        final String tag;
        final long size;
        final String digest;
        Release(String tag, long size, String digest) {
            this.tag = tag; this.size = size; this.digest = digest;
        }
    }

    static long[] version(String tag) {
        Matcher match = VERSION.matcher(tag == null ? "" : tag);
        if (!match.matches()) return null;
        try {
            return new long[]{Long.parseLong(match.group(1)), Long.parseLong(match.group(2)),
                Long.parseLong(match.group(3)), match.group(4) == null ? Long.MAX_VALUE : Long.parseLong(match.group(4))};
        } catch (NumberFormatException error) { return null; }
    }

    static int compare(long[] left, long[] right) {
        for (int index = 0; index < left.length; index++) {
            int comparison = Long.compare(left[index], right[index]);
            if (comparison != 0) return comparison;
        }
        return 0;
    }

    private Release findRelease(String installed) throws Exception {
        long[] best = version(installed);
        if (best == null) throw new IllegalStateException("Invalid installed version");
        Release selected = null;
        for (int page = 1; page <= 10; page++) {
            HttpsURLConnection connection = connect(new URL(API + "/releases?per_page=100&page=" + page), "application/vnd.github+json");
            JSONArray releases;
            try {
                requireSuccess(connection);
                try (InputStream input = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192];
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        if (bytes.size() + count > 16 * 1024 * 1024) throw new IllegalStateException("Release response too large");
                        bytes.write(buffer, 0, count);
                    }
                    releases = new JSONArray(bytes.toString("UTF-8"));
                }
            } finally { connection.disconnect(); }
            for (int index = 0; index < releases.length(); index++) {
                JSONObject release = releases.getJSONObject(index);
                if (release.optBoolean("draft")) continue;
                String tag = release.optString("tag_name");
                long[] candidate = version(tag);
                if (candidate == null || compare(candidate, best) <= 0) continue;
                JSONArray assets = release.optJSONArray("assets");
                if (assets == null) continue;
                for (int assetIndex = 0; assetIndex < assets.length(); assetIndex++) {
                    JSONObject asset = assets.getJSONObject(assetIndex);
                    String digest = asset.optString("digest", "");
                    long size = asset.optLong("size");
                    long id = asset.optLong("id");
                    if ("Sebylo-Android.apk".equals(asset.optString("name")) &&
                        "uploaded".equals(asset.optString("state")) && id > 0 && size > 0 && size <= MAX_APK_BYTES &&
                        digest.matches("sha256:[0-9a-fA-F]{64}")) {
                        selected = new Release(tag, size, digest.substring(7).toLowerCase(Locale.ROOT));
                        best = candidate;
                    }
                }
            }
            if (releases.length() < 100) break;
        }
        return selected;
    }

    private HttpsURLConnection connect(URL url, String accept) throws Exception {
        if (!"https".equals(url.getProtocol())) throw new IllegalArgumentException("HTTPS required");
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("Accept", accept);
        connection.setRequestProperty("User-Agent", "Sebylo-Android-Updater");
        if ("api.github.com".equals(url.getHost())) connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
        return connection;
    }

    private void requireSuccess(HttpsURLConnection connection) throws Exception {
        int status = connection.getResponseCode();

        if (status != 200) throw new IllegalStateException("Unexpected response");
    }

    private void saveUpdate(Release update) {
        if (Build.VERSION.SDK_INT < 29) {
            new AlertDialog.Builder(getActivity()).setTitle("Download update")
                .setMessage("Open the public release download in your browser, then use Android's Files app to install the update.")
                .setPositiveButton("Open download", (dialog, which) -> getActivity().startActivity(new Intent(
                    Intent.ACTION_VIEW, Uri.parse("https://github.com/Gowtham-779/sebylo/releases/download/" + update.tag + "/Sebylo-Android.apk"))))
                .setNegativeButton("Later", null).show();
            return;
        }
        if (!working.compareAndSet(false, true)) return;
        toast("Downloading " + update.tag + "…");
        new Thread(() -> {
            File directory = new File(getContext().getCacheDir(), "sebylo-updates");
            File temporary = new File(directory, "download.part.apk");
            try {
                if (!directory.exists() && !directory.mkdirs()) throw new IllegalStateException("Cannot prepare update");
                download(update, temporary);
                verifyPackage(temporary);
                String name = publishDownload(temporary, "Sebylo-" + update.tag + ".apk");
                alert("Update saved", "Open My Files or Files → Downloads → Sebylo → " + name +
                    ". Android will check the package and ask you to confirm the update.");
            } catch (Exception error) {
                alert("Update could not be saved", "The download, verification or save did not complete. Try again from Updates.");
            } finally {
                temporary.delete();
                working.set(false);
            }
        }, "sebylo-update-download").start();
    }

    private String publishDownload(File source, String name) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, "application/vnd.android.package-archive");
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Sebylo/");
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri destination = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (destination == null) throw new IllegalStateException("Cannot create download");
        boolean complete = false;
        try {
            try (FileInputStream input = new FileInputStream(source); OutputStream output = resolver.openOutputStream(destination, "w")) {
                if (output == null) throw new IllegalStateException("Cannot open download");
                byte[] buffer = new byte[64 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            }
            ContentValues ready = new ContentValues();
            ready.put(MediaStore.Downloads.IS_PENDING, 0);
            if (resolver.update(destination, ready, null, null) != 1) throw new IllegalStateException("Cannot finalize download");
            complete = true;
            try (android.database.Cursor cursor = resolver.query(destination, new String[]{MediaStore.Downloads.DISPLAY_NAME}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) return cursor.getString(0);
            } catch (Exception ignored) {}
            return name;
        } finally {
            if (!complete) resolver.delete(destination, null, null);
        }
    }

    private void download(Release update, File target) throws Exception {
        HttpsURLConnection connection = connect(new URL("https://github.com/Gowtham-779/sebylo/releases/download/" + update.tag + "/Sebylo-Android.apk"), "application/octet-stream");
        try {
            for (int redirects = 0; redirects < 5; redirects++) {
                int status = connection.getResponseCode();
                if (status != 301 && status != 302 && status != 303 && status != 307 && status != 308) break;
                String location = connection.getHeaderField("Location");
                URL next = new URL(connection.getURL(), location);
                connection.disconnect();
                String host = next.getHost().toLowerCase(Locale.ROOT);
                if (!host.equals("github.com") && !host.equals("api.github.com") && !host.endsWith(".githubusercontent.com"))
                    throw new IllegalArgumentException("Unexpected download host");
                connection = connect(next, "application/octet-stream");
            }
            requireSuccess(connection);
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            long total = 0;
            try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(target)) {
                byte[] buffer = new byte[64 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > update.size || total > MAX_APK_BYTES) throw new IllegalStateException("Unexpected update size");
                    sha.update(buffer, 0, count);
                    output.write(buffer, 0, count);
                }
            }
            StringBuilder digest = new StringBuilder();
            for (byte value : sha.digest()) digest.append(String.format(Locale.ROOT, "%02x", value & 255));
            if (total != update.size || !update.digest.equals(digest.toString())) throw new IllegalStateException("Update checksum mismatch");
        } finally { connection.disconnect(); }
    }

    @SuppressWarnings("deprecation")
    private void verifyPackage(File apk) throws Exception {
        PackageManager manager = getContext().getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo installed = manager.getPackageInfo(getContext().getPackageName(), flags);
        PackageInfo candidate = manager.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
        if (candidate == null || !installed.packageName.equals(candidate.packageName) ||
            (Build.VERSION.SDK_INT >= 28 ? candidate.getLongVersionCode() <= installed.getLongVersionCode() : candidate.versionCode <= installed.versionCode) ||
            !sameSigner(installed, candidate))
            throw new IllegalStateException("Invalid update package or signature");
    }

    @SuppressWarnings("deprecation")
    private boolean sameSigner(PackageInfo installed, PackageInfo candidate) {
        if (Build.VERSION.SDK_INT >= 28) {
            return installed.signingInfo != null && candidate.signingInfo != null &&
                installed.signingInfo.getApkContentsSigners().length > 0 &&
                Arrays.equals(installed.signingInfo.getApkContentsSigners(), candidate.signingInfo.getApkContentsSigners());
        }
        return installed.signatures != null && installed.signatures.length > 0 &&
            Arrays.equals(installed.signatures, candidate.signatures);
    }

    private void ui(Runnable action) {
        android.app.Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) return;
        activity.runOnUiThread(() -> {
            if (getActivity() == activity && !activity.isFinishing() && !activity.isDestroyed()) action.run();
        });
    }

    private void alert(String title, String message) {
        ui(() -> {
            new AlertDialog.Builder(getActivity())
                .setTitle(title).setMessage(message).setPositiveButton("OK", null).show();
        });
    }

    private void toast(String message) {
        ui(() -> Toast.makeText(getContext(), message, Toast.LENGTH_SHORT).show());
    }
}
