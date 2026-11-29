package com.cepp.app.ui

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import com.cepp.app.CeppViewModel
import com.cepp.app.R
import com.cepp.app.data.*
import com.cepp.app.ui.theme.*
import java.io.File
import java.time.LocalDate

// Port of the "Wrapped" story in web/src/components/TripSheet.tsx.

private class Wrap(val places: List<TripItem>, val acts: List<TripItem>, val km: Int, val deepest: Int, val persona: String, val line: String)

private fun wrapOf(vm: CeppViewModel, items: List<TripItem>): Wrap {
    val checked = items.filter { it.key in vm.done }.sortedBy { vm.checkedAt(it.key) }
    fun placeOf(item: TripItem): Place? {
        val id = item.key.substringAfter(':')
        return vm.city.places.find { it.id == if (item.isPlace) id else vm.city.activities.find { a -> a.id == id }?.at }
    }
    val places = checked.filter { it.isPlace }
    val km = places.mapNotNull(::placeOf).zipWithNext { a, b -> distanceKm(a.coords, b.coords) }.sum()
    val top = checked.mapNotNull { placeOf(it)?.category }.groupingBy { it }.eachCount().maxByOrNull { it.value }?.key
    val (persona, line) = when (top) {
        "underground" -> "The Explorer" to "You went where the signal could never follow."
        "food" -> "The Taster" to "You ate the city, one clay pot at a time."
        "heritage" -> "The Historian" to "A thousand years of stories, and you saw them."
        else -> "The Wanderer" to "Valleys, ridges, and long golden walks."
    }
    val ids = places.map { it.key.substringAfter(':') }
    val deepest = if ("derinkuyu" in ids) 85 else if ("kaymakli" in ids) 40 else 0
    return Wrap(places, checked.filter { !it.isPlace }, Math.round(km).toInt(), deepest, persona, line)
}

/** The 1080×1920 share card. */
private fun renderCard(context: Context, city: City, wrap: Wrap): Bitmap {
    val card = Bitmap.createBitmap(1080, 1920, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(card)
    canvas.drawColor(0xFF111111.toInt())
    runCatching {
        val cover = context.assets.open(city.cover).use { BitmapFactory.decodeStream(it) }
        val scale = maxOf(1080f / cover.width, 1060f / cover.height)
        val w = cover.width * scale
        val h = cover.height * scale
        canvas.save()
        canvas.clipRect(0, 0, 1080, 1060)
        canvas.drawBitmap(cover, null, RectF((1080 - w) / 2, (1060 - h) / 2, (1080 + w) / 2, (1060 + h) / 2), Paint(Paint.FILTER_BITMAP_FLAG))
        canvas.restore()
        canvas.drawRect(0f, 600f, 1080f, 1060f, Paint().apply { shader = LinearGradient(0f, 600f, 0f, 1060f, 0x00111111, 0xFF111111.toInt(), Shader.TileMode.CLAMP) })
    }
    fun text(value: String, x: Float, y: Float, size: Float, font: Int, color: Int = 0xFFF2F1EC.toInt()) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color
            textSize = size
            typeface = ResourcesCompat.getFont(context, font) ?: Typeface.DEFAULT
        }
        // shrink long lines to the card's width
        val room = 1000f - x
        if (paint.measureText(value) > room) paint.textSize = size * room / paint.measureText(value)
        canvas.drawText(value, x, y, paint)
    }
    val faint = 0x99F2F1EC.toInt()
    text("${city.name.uppercase()} · WRAPPED ${LocalDate.now().year}", 80f, 120f, 30f, R.font.space_mono_bold)
    text(wrap.persona, 80f, 900f, 120f, R.font.inter_tight)
    text(wrap.line, 80f, 975f, 48f, R.font.instrument_serif, 0xBFF2F1EC.toInt())
    listOf(
        "${wrap.places.size}" to "PLACES",
        "${wrap.acts.size}" to "EXPERIENCES",
        "${wrap.km}" to "KM BETWEEN THEM",
        if (wrap.deepest > 0) "${wrap.deepest} m" to "UNDERGROUND" else "${wrap.places.size + wrap.acts.size}" to "TICKED OFF",
    ).forEachIndexed { i, (value, label) ->
        val x = 80f + (i % 2) * 470
        val y = 1170f + (i / 2) * 260
        text(value, x, y, 150f, R.font.doto, if (i == 0) 0xFFD71921.toInt() else 0xFFF2F1EC.toInt())
        text(label, x, y + 56, 30f, R.font.space_mono_bold, faint)
    }
    wrap.acts.take(3).forEachIndexed { i, a -> text("●  ${a.title}", 80f, 1620f + i * 58, 36f, R.font.inter_tight) }
    text("CEPP — A FRIEND WHO KNOWS THE CITY", 80f, 1850f, 28f, R.font.space_mono_bold, faint)
    canvas.drawCircle(1000f, 1840f, 14f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFD71921.toInt() })
    return card
}

private fun Context.share(card: Bitmap, title: String) {
    val file = File(cacheDir, "cepp-wrapped.png")
    file.outputStream().use { card.compress(Bitmap.CompressFormat.PNG, 100, it) }
    val uri = FileProvider.getUriForFile(this, "$packageName.files", file)
    val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri(title, uri)
    startActivity(Intent.createChooser(send, title))
}

@Composable
fun Wrapped(vm: CeppViewModel, items: List<TripItem>, onClose: () -> Unit) {
    val context = LocalContext.current
    val city = vm.city
    val wrap = remember { wrapOf(vm, items) }
    var step by remember { mutableIntStateOf(0) }
    val slides = 6
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxSize().background(Ink).padding(horizontal = 24.dp, vertical = 16.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(slides) { Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(Color.White.copy(alpha = if (it <= step) 1f else 0.2f))) }
            }
            Box(Modifier.fillMaxWidth().padding(top = 12.dp), Alignment.CenterEnd) {
                RoundButton(R.drawable.ic_close, "Close", tint = Color.White, border = Color.White.copy(alpha = 0.25f), onClick = onClose)
            }
            val soft = Color.White.copy(alpha = 0.65f)
            Column(
                Modifier.weight(1f).fillMaxWidth().clickable(enabled = step < slides - 1, onClickLabel = "Next") { step++ },
                verticalArrangement = Arrangement.Center,
            ) {
                when (step) {
                    0 -> {
                        Label("${city.name} · ${LocalDate.now().year}", 11.sp, soft)
                        Text("Your trip,\nwrapped.", color = Color.White, fontFamily = InstrumentSerif, fontSize = 64.sp, lineHeight = 62.sp)
                    }
                    1 -> {
                        Text("${wrap.places.size}", color = Red, fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 140.sp)
                        Text("places seen with your own eyes.", color = Color.White, fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.SemiBold)
                        Text(wrap.places.joinToString(" · ") { it.title.substringBefore('(').trim() }, color = soft, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp))
                    }
                    2 -> {
                        Text("${wrap.km} km", color = Color.White, fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 90.sp)
                        Text("between the places you checked off.", color = Color.White, fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.SemiBold)
                        if (wrap.deepest > 0) Text("And you went ${wrap.deepest} m underground.", color = soft, fontSize = 16.sp, modifier = Modifier.padding(top = 20.dp))
                    }
                    3 -> {
                        Label("Experiences", 11.sp, soft)
                        wrap.acts.forEach { Text("• ${it.title}", color = Color.White, fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 12.dp)) }
                        if (wrap.acts.isEmpty()) Text("Nothing ticked yet. Plenty for next time.", color = soft)
                    }
                    4 -> {
                        Label("Your travel type", 11.sp, soft)
                        Text(wrap.persona, color = Color.White, fontSize = 52.sp, lineHeight = 54.sp, fontWeight = FontWeight.SemiBold)
                        Text(wrap.line, color = Color.White.copy(alpha = 0.8f), fontFamily = InstrumentSerif, fontSize = 30.sp, lineHeight = 33.sp, modifier = Modifier.padding(top = 16.dp))
                    }
                    else -> {
                        val card = remember { renderCard(context, city, wrap) }
                        Image(card.asImageBitmap(), "Your ${city.name} wrap card", Modifier.fillMaxSize().padding(vertical = 16.dp).clip(RoundedCornerShape(18.dp)))
                    }
                }
            }
            if (step == slides - 1) {
                Box(
                    Modifier.fillMaxWidth().height(56.dp).clip(CircleShape).background(Color.White)
                        .clickable(role = Role.Button) { context.share(renderCard(context, city, wrap), "My ${city.name}, wrapped") },
                    Alignment.Center,
                ) { Text("Share to stories", color = Ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
            } else {
                Label("Tap to continue", 10.sp, Color.White.copy(alpha = 0.5f), Modifier.align(Alignment.CenterHorizontally))
            }
        }
    }
}
