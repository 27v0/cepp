package com.cepp.app.ui

import com.cepp.app.R
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.rotate
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.RepeatMode
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.cepp.app.ui.theme.Card
import com.cepp.app.ui.theme.Ink
import com.cepp.app.ui.theme.PanelRadius
import com.cepp.app.ui.theme.Rule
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

/** The PWA's .panel: card surface with a hairline border. */
fun Modifier.panel(shape: Shape = RoundedCornerShape(PanelRadius)) =
    clip(shape).background(Card).border(1.dp, Rule, shape)

/** Round outlined icon button, as used for close / new chat / edit. */
@Composable
fun RoundButton(icon: Int, label: String, modifier: Modifier = Modifier, tint: Color = Ink, border: Color = Rule, onClick: () -> Unit) {
    Box(
        modifier.size(44.dp).clip(CircleShape).border(1.dp, border, CircleShape).clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(painterResource(icon), label, Modifier.size(20.dp), tint = tint)
    }
}

/** Opens the dialer with the number filled in; the traveler presses call. No permission needed. */
fun Context.dial(number: String) {
    runCatching { startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + number.filter { it.isDigit() || it == '+' }))) }
}

/** A chevron and a word bobbing upwards: there is more below. */
@Composable
fun SwipeHint(text: String, color: Color, modifier: Modifier = Modifier) {
    val lift by rememberInfiniteTransition().animateFloat(0f, -6f, infiniteRepeatable(tween(700), RepeatMode.Reverse))
    Column(modifier.graphicsLayer { translationY = lift.dp.toPx() }, horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(painterResource(R.drawable.ic_chevron_down), null, Modifier.size(16.dp).rotate(180f), tint = color)
        Label(text, 8.sp, color)
    }
}
