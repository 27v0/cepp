package com.cepp.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.cepp.app.data.parseCity
import com.cepp.app.ui.CeppApp
import com.cepp.app.ui.theme.CeppTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // shortcut: parsed on the main thread (one 20 KB file); move off it when more cities are bundled
        val city = parseCity(assets.open("cappadocia.md").bufferedReader().use { it.readText() })
        setContent { CeppTheme { CeppApp(city) } }
    }
}
