package com.cepp.app.ui

import android.graphics.Bitmap
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.R
import kotlinx.coroutines.delay
import kotlin.random.Random

/** The painting, full screen, for a moment after the system's launch screen. */
@Composable
fun Splash(cover: String) {
    var shown by rememberSaveable { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        delay(1100)
        shown = false
    }
    AnimatedVisibility(shown, exit = fadeOut(tween(350))) {
        // swallows taps so nothing underneath is pressed by accident
        Box(Modifier.fillMaxSize().pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent().changes.forEach { it.consume() } } }) {
            AssetImage(cover, Modifier.fillMaxSize(), maxWidthPx = 2000)
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.6f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.65f))))
            Row(
                Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 48.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Image(painterResource(R.drawable.ic_cepp), null, Modifier.size(32.dp, 37.dp), colorFilter = androidx.compose.ui.graphics.ColorFilter.tint(Color.White))
                Text("Cepp", color = Color.White, fontSize = 40.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 12.dp))
            }
        }
    }
}

/** Paper grain: a tile of faint dark and light specks, two pixels each. */
fun paperGrain(): Bitmap {
    val side = 256
    val random = Random(7)
    val cells = IntArray(side / 2 * (side / 2)) {
        val alpha = random.nextInt(22)
        (alpha shl 24) or if (random.nextBoolean()) 0xFFFFFF else 0x000000
    }
    val pixels = IntArray(side * side) { cells[it / side / 2 * (side / 2) + it % side / 2] }
    return Bitmap.createBitmap(pixels, side, side, Bitmap.Config.ARGB_8888)
}
