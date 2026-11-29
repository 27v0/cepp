package com.cepp.app.ui

import android.os.SystemClock
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Velocity
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.delay
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.R
import com.cepp.app.data.City
import com.cepp.app.data.LatLng
import com.cepp.app.data.bearingDeg
import com.cepp.app.data.compassShort
import com.cepp.app.data.distanceKm
import com.cepp.app.data.formatKm
import com.cepp.app.data.Place
import com.cepp.app.ui.theme.*

/** Reels-style feed: one place per screen, swipe up for the next. Bundled photos, so it works offline. */
@Composable
fun DiscoverScreen(city: City, here: LatLng?, onClose: () -> Unit, onMap: (Place) -> Unit, onAsk: (String) -> Unit, onFinish: (List<Place>) -> Unit) {
    val places = city.places.filter { it.image != null }
    val pager = rememberPagerState { places.size + 1 }
    // dwell time per place: the one they stare at is the one they want to ask about
    val dwell = remember { mutableMapOf<Int, Long>() }
    fun seen() = dwell.filterValues { it > 400 }.entries.sortedByDescending { it.value }.map { places[it.key] }
    LaunchedEffect(pager.settledPage) {
        val page = pager.settledPage
        if (page == places.size) {
            delay(700) // let the card land, then hand over
            onFinish(seen())
        } else {
            val since = SystemClock.elapsedRealtime()
            try {
                awaitCancellation()
            } finally {
                dwell[page] = (dwell[page] ?: 0L) + SystemClock.elapsedRealtime() - since
            }
        }
    }
    // Pulling down on the first reel returns home, mirroring the swipe up that opened it
    val threshold = with(LocalDensity.current) { 90.dp.toPx() }
    val pullDown = remember {
        object : NestedScrollConnection {
            var pulled = 0f
            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                if (source == NestedScrollSource.UserInput && pager.currentPage == 0) pulled += available.y.coerceAtLeast(0f)
                return Offset.Zero
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (pulled > threshold) onClose()
                pulled = 0f
                return Velocity.Zero
            }
        }
    }
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        VerticalPager(pager, Modifier.nestedScroll(pullDown)) { page ->
            if (page < places.size) {
                Reel(places[page], here, page, places.size, { onMap(places[page]) }) {
                    onAsk("Tell me the story of ${places[page].name} (${places[page].localName}) and what I should watch out for on-site.")
                }
            } else {
                Column(
                    Modifier.fillMaxSize().background(Paper).padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Text(
                        "That's ${places.size} places. Tell me what you liked.",
                        fontFamily = InstrumentSerif, fontSize = 34.sp, lineHeight = 37.sp, textAlign = TextAlign.Center,
                    )
                    Pill("Talk to Cepp", Ink, Color.White, Modifier.padding(top = 20.dp)) { onFinish(seen()) }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Label("Discover ${city.name}", 9.sp, Color.White, Modifier.background(Color.Black.copy(alpha = 0.4f), CircleShape).padding(12.dp, 8.dp))
            RoundButton(R.drawable.ic_close, "Close", Modifier.background(Color.Black.copy(alpha = 0.4f), CircleShape), tint = Color.White, border = Color.Transparent, onClick = onClose)
        }
    }
}

@Composable
private fun Pill(text: String, background: Color, content: Color, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier.height(48.dp).clip(CircleShape).background(background).border(1.dp, content.copy(alpha = 0.4f), CircleShape)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 24.dp),
        Alignment.Center,
    ) {
        Text(text, color = content, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun Reel(place: Place, here: LatLng?, index: Int, total: Int, onMap: () -> Unit, onAsk: () -> Unit) {
    Box(Modifier.fillMaxSize()) {
        AssetImage(place.image!!, Modifier.fillMaxSize())
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.4f), 0.45f to Color.Black.copy(alpha = 0.1f), 1f to Color.Black.copy(alpha = 0.88f)),
            ),
        )
        Column(Modifier.align(Alignment.BottomStart).navigationBarsPadding().padding(20.dp)) {
            val away = here?.let { " · ${formatKm(distanceKm(it, place.coords))} ${compassShort(bearingDeg(it, place.coords))}" }.orEmpty()
            Label("${place.category} · ${place.duration}$away", 9.sp, Color.White.copy(alpha = 0.7f))
            Text(place.name, color = Color.White, fontSize = 30.sp, lineHeight = 32.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 4.dp))
            Text(place.localName, color = Color.White.copy(alpha = 0.7f), fontSize = 14.sp)
            Text(place.summary, color = Color.White.copy(alpha = 0.9f), fontSize = 15.sp, lineHeight = 20.sp, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 12.dp))
            Text(place.tip, color = Color.White.copy(alpha = 0.65f), fontSize = 13.sp, lineHeight = 18.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 8.dp))
            Row(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Pill("Take me there", Color.White, Ink, Modifier.weight(1f), onMap)
                Pill("Ask friend", Color.White.copy(alpha = 0.1f), Color.White, Modifier.weight(1f), onAsk)
            }
            Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(String.format(java.util.Locale.US, "%02d/%02d", index + 1, total), fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 13.sp, color = Color.White.copy(alpha = 0.6f))
                Text(place.credit, Modifier.weight(1f).padding(start = 16.dp), fontSize = 9.sp, color = Color.White.copy(alpha = 0.55f), textAlign = TextAlign.End, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
