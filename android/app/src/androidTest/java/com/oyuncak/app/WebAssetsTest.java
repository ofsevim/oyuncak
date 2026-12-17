package com.oyuncak.app;

import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import android.content.res.AssetManager;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class WebAssetsTest {

    @Test
    public void apkContainsOfflineGameFiles() throws Exception {
        AssetManager assets = InstrumentationRegistry.getInstrumentation().getTargetContext().getAssets();
        assertNotEmpty(assets, "public/index.html");
        assertNotEmpty(assets, "public/bootstrap.js");

        StringBuilder manifest = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                assets.open("public/precache-manifest.json"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                manifest.append(line);
            }
        }
        JSONArray files = new JSONObject(manifest.toString()).getJSONArray("assets");
        assertTrue("Offline manifest is empty", files.length() > 0);
        for (int i = 0; i < files.length(); i++) {
            String path = files.getString(i);
            assertTrue("Expected a local asset path: " + path, path.startsWith("/"));
            assertNotEmpty(assets, "public" + path);
        }
    }

    private static void assertNotEmpty(AssetManager assets, String path) throws IOException {
        try (InputStream file = assets.open(path)) {
            assertNotEquals("Empty APK asset: " + path, -1, file.read());
        }
    }
}
