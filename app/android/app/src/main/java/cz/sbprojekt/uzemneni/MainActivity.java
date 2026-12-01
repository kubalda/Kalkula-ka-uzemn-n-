package cz.sbprojekt.uzemneni;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TiskPlugin.class);
        registerPlugin(AktualizacePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
