package com.cepp.app.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import com.cepp.app.ui.theme.Muted
import com.cepp.app.ui.theme.SpaceMono

/** The PWA's .font-label: small uppercase Space Mono. */
@Composable
fun Label(text: String, size: TextUnit, color: Color = Muted, modifier: Modifier = Modifier, bold: Boolean = false) {
    Text(
        text.uppercase(),
        modifier = modifier,
        color = color,
        fontFamily = SpaceMono,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
        fontSize = size,
        lineHeight = size * 1.4f,
        letterSpacing = 0.08.em,
        maxLines = 1,
    )
}

/**
 * A photo bundled in assets, cropped to fill.
 * shortcut: decodes on the main thread, fine for a few small local JPEGs; use Coil for feeds (Discover).
 */
@Composable
fun AssetImage(path: String, modifier: Modifier = Modifier, maxWidthPx: Int = 1400) {
    val assets = LocalContext.current.assets
    val bitmap = remember(path, maxWidthPx) {
        val name = path.removePrefix("/")
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        assets.open(name).use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (bounds.outWidth / (sample * 2) >= maxWidthPx) sample *= 2
        val options = BitmapFactory.Options().apply { inSampleSize = sample }
        assets.open(name).use { BitmapFactory.decodeStream(it, null, options) }!!.asImageBitmap()
    }
    Image(bitmap, contentDescription = null, modifier = modifier, contentScale = ContentScale.Crop)
}
