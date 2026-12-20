package com.sebylo.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SebyloExportPlugin.class);
        registerPlugin(SebyloUpdatePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
