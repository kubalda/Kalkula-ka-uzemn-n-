package cz.sbprojekt.uzemneni;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tisk protokolu přes systémový tisk Androidu (umí i „Uložit jako PDF“).
 * window.print() ve WebView Androidu nefunguje, proto vlastní plugin.
 */
@CapacitorPlugin(name = "Tisk")
public class TiskPlugin extends Plugin {

    @PluginMethod
    public void print(PluginCall call) {
        final String name = call.getString("name", "Uzemneni");
        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(name);
                PrintAttributes attrs = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4.asLandscape())
                        .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                        .build();
                pm.print(name, adapter, attrs);
                call.resolve(new JSObject());
            } catch (Exception e) {
                call.reject("Tisk se nepodařil: " + e.getMessage(), e);
            }
        });
    }
}
