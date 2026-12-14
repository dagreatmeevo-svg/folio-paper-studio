package app.folio.paperstudio;

import android.app.Activity;
import android.content.Intent;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "FolioDevice")
public class FolioDevice extends Plugin {
    private static final String ALIAS = "folio.provider.v1";
    private volatile String pending = "";
    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("folio.private", Context.MODE_PRIVATE);
    }

    private synchronized SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }

    @PluginMethod public void secure(PluginCall call) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] bytes = c.doFinal(call.getString("value", "").getBytes(StandardCharsets.UTF_8));
            prefs().edit().putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                .putString("cipher", Base64.encodeToString(bytes, Base64.NO_WRAP)).apply();
            call.resolve();
        } catch (Exception e) { call.reject("Android Keystore error"); }
    }

    @PluginMethod public void read(PluginCall call) {
        try {
            JSObject result = new JSObject();
            String value = "";
            if (prefs().contains("cipher")) {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                byte[] iv = Base64.decode(prefs().getString("iv",""), Base64.DEFAULT);
                c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128,iv));
                value = new String(c.doFinal(Base64.decode(prefs().getString("cipher",""), Base64.DEFAULT)), StandardCharsets.UTF_8);
            }
            result.put("value", value);
            call.resolve(result);
        } catch (Exception e) { call.reject("Could not read stored key"); }
    }

    @PluginMethod public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("enabled", prefs().getBoolean("biometrics",false));
        call.resolve(result);
    }

    @PluginMethod public void lock(PluginCall call) { authenticate(call,true); }
    @PluginMethod public void unlock(PluginCall call) { authenticate(call,false); }
    private void authenticate(PluginCall call, boolean configure) {
        getActivity().runOnUiThread(() -> {
            BiometricPrompt prompt = new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                        if (configure) prefs().edit().putBoolean("biometrics",call.getBoolean("enabled",false)).apply();
                        call.resolve();
                    }
                    @Override public void onAuthenticationError(int code, @NonNull CharSequence message) {
                        call.reject("Authentication cancelled or unavailable");
                    }
                });
            prompt.authenticate(new BiometricPrompt.PromptInfo.Builder()
                .setTitle(configure ? "Change Folio lock" : "Unlock Folio")
                .setNegativeButtonText("Cancel").build());
        });
    }

    @PluginMethod public void vibrate(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().getWindow().getDecorView()
            .performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP));
        call.resolve();
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        if (Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(intent.getType())) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null) {
                pending = text;
                intent.removeExtra(Intent.EXTRA_TEXT);
                notifyListeners("resumeFolio",new JSObject());
            }
        }
    }
    @PluginMethod public synchronized void consume(PluginCall call) {
        JSObject result = new JSObject();
        result.put("text",pending);
        pending = "";
        call.resolve(result);
    }

    @PluginMethod public void saveFile(PluginCall call) {
        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mime","application/octet-stream")).putExtra(Intent.EXTRA_TITLE,call.getString("name","Folio"));
        startActivityForResult(call,create,"saveResult");
    }
    @ActivityCallback private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode()!=Activity.RESULT_OK || data==null || data.getData()==null) {
            call.reject("Export cancelled"); return;
        }
        getBridge().execute(() -> {
            try(OutputStream stream = getContext().getContentResolver().openOutputStream(data.getData())) {
                stream.write(Base64.decode(call.getString("data",""),Base64.DEFAULT));
                stream.flush();
                call.resolve();
            } catch(Exception e) {call.reject("Could not write file");}
        });
    }
}
