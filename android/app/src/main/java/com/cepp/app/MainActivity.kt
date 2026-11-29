package com.cepp.app

import android.Manifest
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import com.cepp.app.ui.CeppApp
import com.cepp.app.ui.Splash
import com.cepp.app.ui.theme.CeppTheme
import com.google.firebase.FirebaseApp

class MainActivity : ComponentActivity() {
    private val vm: CeppViewModel by viewModels()

    private val askLocation = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        vm.startLocation()
    }

    override fun onStart() {
        super.onStart()
        vm.startLocation()
    }

    override fun onStop() {
        vm.stopLocation()
        super.onStop()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (FirebaseApp.initializeApp(applicationContext) != null) installAppCheck()
        if (savedInstanceState == null) {
            askLocation.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
        }
        setContent {
            // Screens are drawn for at least 360x760dp; smaller phones get the same layout, shrunk
            val config = LocalConfiguration.current
            val density = LocalDensity.current
            val fit = minOf(1f, config.screenWidthDp / 360f, config.screenHeightDp / 760f).coerceAtLeast(0.75f)
            CompositionLocalProvider(LocalDensity provides Density(density.density * fit, density.fontScale)) {
                CeppTheme {
                    Box {
                        CeppApp(vm)
                        Splash(vm.city.cover)
                    }
                }
            }
        }
    }
}
