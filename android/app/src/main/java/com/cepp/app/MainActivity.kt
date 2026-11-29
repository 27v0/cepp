package com.cepp.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import com.cepp.app.ui.CeppApp
import com.cepp.app.ui.theme.CeppTheme
import com.google.firebase.FirebaseApp

class MainActivity : ComponentActivity() {
    private val vm: CeppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (FirebaseApp.initializeApp(applicationContext) != null) installAppCheck()
        setContent { CeppTheme { CeppApp(vm) } }
    }
}
