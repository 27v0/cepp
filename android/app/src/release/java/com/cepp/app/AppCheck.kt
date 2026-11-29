package com.cepp.app

import android.util.Log
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory

fun installAppCheck() {
    val appCheck = FirebaseAppCheck.getInstance()
    appCheck.installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance())
    // The AI SDK hides why attestation failed; log it so a tester's logcat explains a rejected request
    appCheck.getAppCheckToken(false)
        .addOnSuccessListener { Log.i("Cepp", "App Check: Play Integrity ok") }
        .addOnFailureListener { Log.w("Cepp", "App Check failed: ${it.message}") }
}
