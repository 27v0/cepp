package com.cepp.app.ui

import android.os.SystemClock
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.*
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
    val pager = rememberPagerState { places.size }
    // dwell time per place: the one they stare at is the one they want to ask about
    val dwell = remember { mutableMapOf<Int, Long>() }
    var since by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    fun bank(page: Int) {
        val now = SystemClock.elapsedRealtime()
        dwell[page] = (dwell[page] ?: 0L) + now - since
        since = now
    }
    fun seen() = dwell.filterValues { it > 400 }.entries.sortedByDescending { it.value }.map { places[it.key] }
    LaunchedEffect(pager.settledPage) {
        val page = pager.settledPage
        since = SystemClock.elapsedRealtime()
        try {
            awaitCancellation()
        } finally {
            bank(page)
        }
    }
    // Pulling down on the first reel returns home; pushing up past the last one hands over to the chat
    val threshold = with(LocalDensity.current) { 90.dp.toPx() }
    val finish by rememberUpdatedState {
        bank(pager.currentPage)
        onFinish(seen())
    }
    val edges = remember {
        object : NestedScrollConnection {
            var down = 0f
            var up = 0f
            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                if (source == NestedScrollSource.UserInput) {
                    if (pager.currentPage == 0) down += available.y.coerceAtLeast(0f)
                    if (pager.currentPage == places.lastIndex) up -= available.y.coerceAtMost(0f)
                }
                return Offset.Zero
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (down > threshold) onClose() else if (up > threshold) finish()
                down = 0f
                up = 0f
                return Velocity.Zero
            }
        }
    }
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        VerticalPager(pager, Modifier.nestedScroll(edges)) { page ->
            Reel(places[page], here, page == pager.settledPage, page == places.lastIndex, { onMap(places[page]) }) {
                onAsk("Tell me the story of ${places[page].name} (${places[page].localName}) and what I should watch out for on-site.")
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
private fun Reel(place: Place, here: LatLng?, active: Boolean, last: Boolean, onMap: () -> Unit, onAsk: () -> Unit) {
    Box(Modifier.fillMaxSize()) {
        AssetImage(place.image!!, Modifier.fillMaxSize())
        // the photo stays underneath until the clip's first frame; only the reel on screen plays
        if (active) place.video?.let { LoopingVideo(it, Modifier.fillMaxSize()) }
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
            Text(place.tip, color = Color.White.copy(alpha = 0.65f), fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 8.dp))
            Row(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Pill("Take me there", Color.White, Ink, Modifier.weight(1f), onMap)
                Pill("Ask Cepp", Color.White.copy(alpha = 0.1f), Color.White, Modifier.weight(1f), onAsk)
            }
            SwipeHint(if (last) "Swipe up to chat" else "Swipe for more", Color.White, Modifier.align(Alignment.CenterHorizontally).padding(top = 16.dp))
            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(place.credit, Modifier.weight(1f).padding(start = 16.dp), fontSize = 9.sp, color = Color.White.copy(alpha = 0.55f), textAlign = TextAlign.End, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
