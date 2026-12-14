package app.folio.paperstudio;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(FolioDevice.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
