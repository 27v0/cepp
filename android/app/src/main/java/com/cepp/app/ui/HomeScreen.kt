package com.cepp.app.ui

import android.view.HapticFeedbackConstants
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.cepp.app.CeppViewModel
import com.cepp.app.MapRoute
import com.cepp.app.R
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.ui.zIndex
import com.cepp.app.data.*
import com.cepp.app.ui.theme.*
import java.time.LocalTime
import kotlinx.coroutines.launch

private val Gap = 10.dp
private val Gutter = 16.dp
private val HeroRadius = 26.dp
private val RoutesHeight = 144.dp

/**
 * The home is one bento "device face": 4 columns, 6 equal rows, no scrolling
 * (it only scrolls on screens too short for the 560dp minimum, like the PWA).
 */
@Composable
fun HomeScreen(vm: CeppViewModel, onOpen: (String) -> Unit, onAsk: (String) -> Unit) {
    val city = vm.city
    LaunchedEffect(city.id, vm.here != null, vm.done.size) { vm.refreshSuggestion() }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val gridHeight = maxOf(maxHeight - 100.dp - dockBottomPadding(), 560.dp)
        val row = (gridHeight - Gap * 5) / 6
        val col = (maxWidth - Gutter * 2 - Gap * 3) / 4
        val half = col * 2 + Gap
        val tall = row * 2 + Gap
        // The top tiles take what is left, so the gap above the dock equals the 16dp under the hero.
        val dockClear = dockBottomPadding() + 60.dp + 16.dp // dock height + gap
        val top = maxOf(maxHeight - dockClear - (tall + 20.dp - Gap) - RoutesHeight - row - Gap * 2, 160.dp)

        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(bottom = dockClear - Gap), // the grid is drawn Gap higher than laid out
        ) {
            // Hero runs 20dp past its two rows (its corners flare down beside the next tiles, drawn above it)
            Hero(vm, onOpen, Modifier.fillMaxWidth().height(tall + 20.dp))
            Column(Modifier.offset(y = -Gap).padding(horizontal = Gutter), verticalArrangement = Arrangement.spacedBy(Gap)) {
                Row(Modifier.height(top), horizontalArrangement = Arrangement.spacedBy(Gap)) {
                    NearestTile(city, vm.here, onAsk, Modifier.width(half).fillMaxHeight())
                    FriendTile(city, vm.here, vm.suggestion, onAsk, Modifier.width(half).fillMaxHeight())
                }
                RoutesTile(city, { route ->
                    vm.mapRoute = route?.let { MapRoute(it.title, it.stops) }
                    onOpen("Map")
                }, Modifier.fillMaxWidth().height(RoutesHeight))
                Row(Modifier.height(row), horizontalArrangement = Arrangement.spacedBy(Gap), verticalAlignment = Alignment.CenterVertically) {
                    TalkButton(onOpen, Modifier.size(minOf(col, row)))
                    TripTile(vm, onOpen, Modifier.width(half).fillMaxHeight())
                    SosButton({ onOpen("SOS") }, Modifier.size(minOf(col, row)))
                }
            }
        }
    }
}

private class FlaredBottom(private val radius: Dp) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val r = with(density) { radius.toPx() }
        val (w, h) = size
        return Outline.Generic(Path().apply {
            moveTo(0f, 0f)
            lineTo(w, 0f)
            lineTo(w, h)
            arcTo(Rect(w - 2 * r, h - r, w, h + r), 0f, -90f, false)
            lineTo(r, h - r)
            arcTo(Rect(0f, h - r, 2 * r, h + r), 270f, -90f, false)
            close()
        })
    }
}

@Composable
private fun Hero(vm: CeppViewModel, onOpen: (String) -> Unit, modifier: Modifier) {
    val city = vm.city
    val hour = remember { LocalTime.now().hour }
    val greeting = if (hour < 12) "Good morning" else if (hour < 18) "Good afternoon" else "Good evening"
    Box(modifier.clip(FlaredBottom(HeroRadius)).background(Color(0xFF2B2A27))) {
        AssetImage(city.cover, Modifier.fillMaxSize(), maxWidthPx = 2000)
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.35f), 0.5f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.7f)),
            ),
        )
        // the name is the city switcher
        Column(
            Modifier
                .align(Alignment.BottomStart)
                .padding(start = 20.dp, end = 130.dp, bottom = 42.dp)
                .clickable(onClickLabel = "Choose city", role = Role.Button) { onOpen("Cities") },
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(city.name, Modifier.weight(1f, fill = false), color = Color.White, fontSize = 34.sp, lineHeight = 34.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.03).em)
                Icon(painterResource(R.drawable.ic_chevron_down), null, Modifier.offset(y = 4.dp).size(24.dp), tint = Color.White)
            }
            Label("$greeting · ${city.country}", 9.sp, Color.White.copy(alpha = 0.75f), Modifier.padding(top = 6.dp))
        }
        Row(
            Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 20.dp, bottom = 42.dp)
                .height(36.dp)
                .clip(CircleShape)
                .background(Color.White)
                .clickable(role = Role.Button) { onOpen("Discover") }
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(painterResource(R.drawable.ic_play), null, Modifier.size(12.dp), tint = Ink)
            Label("Discover", 9.sp, Ink)
        }
    }
}

/** Dot-matrix "voice" glyph. Static: nothing is live until AI lands. */
@Composable
private fun DotWave(modifier: Modifier) {
    val heights = listOf(2, 4, 6, 3, 7, 5, 2, 6, 4, 3)
    Canvas(modifier) {
        val unit = minOf(size.width / 100f, size.height / 70f)
        val left = (size.width - 100 * unit) / 2
        val top = (size.height - 70 * unit) / 2
        heights.forEachIndexed { x, h ->
            for (y in 0 until 7) {
                val on = kotlin.math.abs(y - 3) < h / 2f + 0.01f
                drawCircle(Ink.copy(alpha = if (on) 1f else 0.12f), 3.4f * unit, Offset(left + (5 + x * 10) * unit, top + (5 + y * 10) * unit))
            }
        }
    }
}

@Composable
private fun FriendTile(city: City, here: LatLng?, idea: String?, onAsk: (String) -> Unit, modifier: Modifier) {
    val rule = remember(city, here) { city.suggestion(LocalTime.now().hour, here) }
    val suggestion = if (idea == null) rule else rule.copy(text = idea)
    Column(
        modifier.panel().clickable { onAsk("${suggestion.text} Tell me more: how do I get there and what should I know?") }.padding(16.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Label(suggestion.label, 9.sp)
            DotWave(Modifier.size(28.dp, 16.dp))
        }
        Text(
            suggestion.text,
            fontFamily = InstrumentSerif,
            fontSize = 19.sp,
            lineHeight = 22.sp,
            maxLines = 5,
            overflow = TextOverflow.Ellipsis,
        )
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(7.dp).background(LedOff, CircleShape))
            Label("Friend", 8.sp, modifier = Modifier.padding(start = 6.dp).weight(1f))
            Icon(painterResource(R.drawable.ic_arrow_up_right), null, Modifier.size(16.dp), tint = Ink)
        }
    }
}

@Composable
private fun NearestTile(city: City, here: LatLng?, onAsk: (String) -> Unit, modifier: Modifier) {
    // No fix yet: no distance and no direction, and the photo is the place closest to the city centre
    val place = remember(city, here) { city.places.minBy { distanceKm(here ?: city.center, it.coords) } }
    val bearing = here?.let { bearingDeg(it, place.coords) }
    Box(modifier.clip(RoundedCornerShape(PanelRadius)).background(Ink).clickable { onAsk("Tell me the story of ${place.name} (${place.localName}) and what I should watch out for on-site.") }) {
        place.image?.let { AssetImage(it, Modifier.fillMaxSize()) }
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.3f), Color.Black.copy(alpha = 0.45f), Color.Black.copy(alpha = 0.9f))),
            ),
        )
        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Label("Nearest", 9.sp, Color.White.copy(alpha = 0.8f))
            BoxWithConstraints(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                val dial = minOf(maxWidth, maxHeight) * 0.62f
                Box(Modifier.size(dial).background(Color.Black.copy(alpha = 0.2f), CircleShape).border(1.dp, Color.White.copy(alpha = 0.4f), CircleShape))
                val ring = dial * 0.6f
                listOf("N" to (0.dp to -ring), "E" to (ring to 0.dp), "S" to (0.dp to ring), "W" to (-ring to 0.dp)).forEach { (d, o) ->
                    Label(d, 8.sp, Color.White.copy(alpha = 0.75f), Modifier.offset(o.first, o.second))
                }
                Icon(
                    painterResource(R.drawable.ic_arrow_up),
                    bearing?.let { "Direction: ${compassWord(it)}" } ?: "No location yet",
                    Modifier.size(dial * 0.55f).rotate(bearing?.toFloat() ?: 0f),
                    tint = if (bearing == null) Color.White.copy(alpha = 0.3f) else Red,
                )
            }
            Column {
                Text(
                    if (here == null) "-- km" else "${formatKm(distanceKm(here, place.coords))} ${compassShort(bearing!!)}",
                    fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 20.sp, color = OnInk, maxLines = 1,
                )
                Text(place.name, color = OnInk, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
private fun RoutesTile(city: City, onRoute: (Route?) -> Unit, modifier: Modifier) {
    val cover = city.cover
    val routes = remember(city) { city.routes() }
    Column(modifier.panel().padding(start = 12.dp, bottom = 12.dp)) {
        Row(Modifier.fillMaxWidth().height(34.dp).padding(start = 4.dp, end = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Label("Popular routes", 8.sp)
            Spacer(Modifier.weight(1f))
            // null route: the map with every place
            Box(Modifier.fillMaxHeight().clickable(onClickLabel = "All places on the map", role = Role.Button) { onRoute(null) }, Alignment.Center) {
                Label("Explore all →", 8.sp, Red, bold = true)
            }
        }
        // runs to the card's right edge and fades there, so it reads as a sideways list
        val list = rememberLazyListState()
        Box {
            LazyRow(state = list, contentPadding = PaddingValues(start = 4.dp, end = 12.dp), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
                items(routes, key = { it.id }) { route ->
                    Column(
                        Modifier.fillMaxHeight().clip(RoundedCornerShape(12.dp)).clickable { onRoute(route) },
                        verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
                    ) {
                        Text(route.title, fontSize = 13.sp, lineHeight = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                        // photos stacked back to back, the first stop on top
                        Row(horizontalArrangement = Arrangement.spacedBy((-20).dp)) {
                            route.stops.take(3).forEachIndexed { i, stop ->
                                AssetImage(
                                    stop.image ?: cover,
                                    Modifier.zIndex(-i.toFloat()).size(56.dp).background(Card, CircleShape).padding(2.dp).clip(CircleShape),
                                    maxWidthPx = 240,
                                )
                            }
                        }
                        Label("${route.stops.size} stops", 7.sp)
                    }
                }
            }
            if (list.canScrollForward) {
                Box(Modifier.matchParentSize().wrapContentWidth(Alignment.End).width(44.dp).background(Brush.horizontalGradient(listOf(Card.copy(alpha = 0f), Card))))
            }
        }
    }
}

@Composable
private fun TalkButton(onOpen: (String) -> Unit, modifier: Modifier) {
    Column(
        modifier.panel(CircleShape)
            .clickable(onClickLabel = "Talk to locals") { onOpen("Talk") },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(painterResource(R.drawable.ic_languages), null, Modifier.size(20.dp), tint = Ink)
        Label("Talk", 7.sp, modifier = Modifier.padding(top = 2.dp))
    }
}

@Composable
private fun TripTile(vm: CeppViewModel, onOpen: (String) -> Unit, modifier: Modifier) {
    val title = vm.list.title
    val entries = vm.city.tripItems(vm.list)
    val done = entries.count { it.key in vm.done }
    Column(
        modifier.panel().clickable { onOpen("Trip") }.padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterVertically),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, Modifier.weight(1f), fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("$done", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 15.sp)
            Text("/${entries.size}", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 15.sp, color = Muted)
        }
        Row(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            entries.indices.forEach { Box(Modifier.weight(1f).fillMaxHeight().background(if (it < done) Red else Rule)) }
        }
        Text(entries.find { it.key !in vm.done }?.let { "Next · ${it.title}" } ?: "All done", fontSize = 11.sp, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Press and hold, so it can't fire from a stray tap. A ring fills while held. */
@Composable
private fun SosButton(onConfirm: () -> Unit, modifier: Modifier) {
    val progress = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    val view = LocalView.current
    Box(
        modifier
            .shadow(8.dp, CircleShape, ambientColor = Red, spotColor = Red)
            .background(Red, CircleShape)
            .drawBehind { drawArc(Color.White, -90f, 360f * progress.value, useCenter = true) }
            .pointerInput(Unit) {
                detectTapGestures(onPress = {
                    val hold = scope.launch {
                        progress.animateTo(1f, tween(900, easing = LinearEasing))
                        view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                        progress.snapTo(0f)
                        onConfirm()
                    }
                    tryAwaitRelease()
                    if (progress.value < 1f) {
                        hold.cancel()
                        progress.snapTo(0f)
                    }
                })
            }
            // TalkBack activation is already deliberate, like Enter on the web
            .semantics(mergeDescendants = true) {
                role = Role.Button
                contentDescription = "Emergency SOS card (press and hold)"
                onClick { onConfirm(); true }
            }
            .padding(3.dp),
    ) {
        Column(
            Modifier.fillMaxSize().background(Red, CircleShape),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text("SOS", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 16.sp, color = Color.White)
            Label("Hold", 6.sp, Color.White.copy(alpha = 0.75f), Modifier.padding(top = 4.dp))
        }
    }
}
