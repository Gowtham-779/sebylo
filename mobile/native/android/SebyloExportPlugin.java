package com.sebylo.app;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "SebyloExport")
public class SebyloExportPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        try {
            File source = cacheFile(call);
            if (!source.isFile()) throw new IllegalArgumentException("Converted file is unavailable");
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(call.getString("mime", "application/octet-stream"));
            intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "converted-image"));
            startActivityForResult(call, intent, "saveResult");
        } catch (Exception error) {
            call.reject("Cannot open the save dialog", error);
        }
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject response = new JSObject();
            response.put("saved", false);
            call.resolve(response);
            return;
        }
        Uri destination = result.getData().getData();
        try {
            try (FileInputStream input = new FileInputStream(cacheFile(call));
                 OutputStream output = getContext().getContentResolver().openOutputStream(destination, "w")) {
                if (output == null) throw new IllegalStateException("Cannot open the destination");
                byte[] buffer = new byte[64 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            }
            String name = call.getString("name", "converted-image");
            try (Cursor cursor = getContext().getContentResolver().query(destination, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
            }
            JSObject response = new JSObject();
            response.put("saved", true);
            response.put("name", name);
            call.resolve(response);
        } catch (Exception error) {
            // A document selected through ACTION_CREATE_DOCUMENT may be newly created.
            // Leave it available to the user if the provider reports a write failure.
            call.reject("Could not save the converted file", error);
        }
    }

    private File cacheFile(PluginCall call) throws Exception {
        Uri uri = Uri.parse(call.getString("uri", ""));
        File cache = getContext().getCacheDir().getCanonicalFile();
        File file = new File(uri.getPath()).getCanonicalFile();
        if (!"file".equals(uri.getScheme()) || !file.getPath().startsWith(cache.getPath() + File.separator + "sebylo-export-")) {
            throw new IllegalArgumentException("Invalid export file");
        }
        return file;
    }
}
