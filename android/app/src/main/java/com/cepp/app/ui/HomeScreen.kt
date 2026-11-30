package com.cepp.app.ui

import androidx.compose.ui.layout.ContentScale
import androidx.compose.foundation.Image
import android.widget.Toast
import android.view.HapticFeedbackConstants
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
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
import androidx.compose.ui.draw.shadow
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
import com.cepp.app.Message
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
private val RoutesHeight = 114.dp
private val TitleHeight = 24.dp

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
        val essentials = row * 0.75f
        val tall = row * 2 + Gap
        // The top tiles take what is left, so the gap above the dock equals the 16dp under the hero.
        val dockClear = dockBottomPadding() + 60.dp + 16.dp // dock height + gap
        val top = maxOf(maxHeight - dockClear - (tall + 20.dp - Gap) - RoutesHeight - essentials - TitleHeight * 3 - Gap * 5, 150.dp)

        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(bottom = dockClear - Gap), // the grid is drawn Gap higher than laid out
        ) {
            // Hero runs 20dp past its two rows (its corners flare down beside the next tiles, drawn above it)
            Hero(vm, onOpen, Modifier.fillMaxWidth().height(tall + 20.dp))
            Column(Modifier.offset(y = -Gap).padding(horizontal = Gutter), verticalArrangement = Arrangement.spacedBy(Gap)) {
                SectionTitle("Where should we go?")
                Row(Modifier.height(top), horizontalArrangement = Arrangement.spacedBy(Gap)) {
                    NearestTile(city, vm.here, { place ->
                        vm.mapRoute = MapRoute(place.name, listOf(place))
                        onOpen("Map")
                    }, Modifier.width(half).fillMaxHeight())
                    FriendTile(city, vm.here, vm.suggestion, { idea ->
                        // the chat opens as the card shows it: Cepp's message, then our "Yes!"
                        val free = !vm.thinking
                        if (free) vm.messages.add(Message(false, idea))
                        onAsk(if (free) "" else vm.draft) // open the chat without leaving a draft behind
                        if (free) vm.send("Yes!", extra = "The traveler said yes to your last suggestion: \"$idea\" Tell them only how to do exactly that and what to know, in a few short lines.")
                    }, Modifier.width(half).fillMaxHeight())
                }
                val showRoute: (Route?) -> Unit = { route ->
                    vm.mapRoute = route?.let { MapRoute(it.title, it.stops) }
                    onOpen("Map")
                }
                SectionTitle("Popular routes") {
                    // null route: the map with every place
                    Box(Modifier.fillMaxHeight().clickable(onClickLabel = "All places on the map", role = Role.Button) { showRoute(null) }, Alignment.Center) {
                        Label("Explore all →", 8.sp, Red, bold = true)
                    }
                }
                RoutesTile(city, showRoute, Modifier.fillMaxWidth().height(RoutesHeight))
                SectionTitle("Essentials of the city")
                Row(Modifier.height(essentials), horizontalArrangement = Arrangement.spacedBy(Gap), verticalAlignment = Alignment.CenterVertically) {
                    TripTile(vm, onOpen, Modifier.weight(1f).fillMaxHeight())
                    SosButton({ onOpen("SOS") }, Modifier.size(minOf(col, essentials)))
                }
            }
        }
    }
}

@Composable
private fun SectionTitle(text: String, trailing: @Composable () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().height(TitleHeight).padding(horizontal = 4.dp), verticalAlignment = Alignment.Bottom) {
        Text(text, Modifier.weight(1f), fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
        trailing()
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
        }
        SwipeHint("Swipe up", Color.White, Modifier.align(Alignment.BottomEnd).padding(end = 38.dp, bottom = 86.dp))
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

@Composable
private fun FriendTile(city: City, here: LatLng?, idea: String?, onYes: (String) -> Unit, modifier: Modifier) {
    val rule = remember(city, here) { city.suggestion(LocalTime.now().hour, here) }
    val suggestion = if (idea == null) rule else rule.copy(text = idea)
    Column(
        modifier.panel().clickable(onClickLabel = "Answer yes to Cepp") { onYes(suggestion.text) }.padding(12.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            // Cepp's profile picture: the white mark on the painted sky
            Box(Modifier.size(24.dp).clip(CircleShape), Alignment.Center) {
                Image(painterResource(R.drawable.cepp_logo_sky), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                Icon(painterResource(R.drawable.ic_cepp), null, Modifier.size(15.dp), tint = Color.White)
            }
            Text("Cepp:", color = Ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
        // a message from Cepp, and our answer typed and waiting to be sent
        Text(
            suggestion.text,
            Modifier.weight(1f, fill = false) // large font: cut the text, not the row under it
                .padding(vertical = 4.dp)
                .background(Ink, RoundedCornerShape(18.dp, 18.dp, 18.dp, 4.dp))
                .padding(horizontal = 10.dp, vertical = 8.dp),
            color = Color.White,
            fontSize = 13.sp,
            lineHeight = 16.sp,
            maxLines = 5,
            overflow = TextOverflow.Ellipsis,
        )
        Row(
            Modifier.fillMaxWidth().border(1.dp, Ink.copy(alpha = 0.25f), CircleShape).padding(start = 14.dp, top = 3.dp, end = 3.dp, bottom = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Yes!", Modifier.weight(1f), color = Ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
            Box(Modifier.size(28.dp).background(Red, CircleShape), Alignment.Center) {
                Icon(painterResource(R.drawable.ic_arrow_up), null, Modifier.size(16.dp), tint = Color.White)
            }
        }
    }
}

@Composable
private fun NearestTile(city: City, here: LatLng?, onGo: (Place) -> Unit, modifier: Modifier) {
    // No fix yet: no distance, and the photo is the place closest to the city centre
    val place = remember(city, here) { city.places.minBy { distanceKm(here ?: city.center, it.coords) } }
    Box(modifier.clip(RoundedCornerShape(PanelRadius)).background(Ink).clickable(onClickLabel = "Show on map") { onGo(place) }) {
        place.image?.let { AssetImage(it, Modifier.fillMaxSize()) }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.3f), 0.4f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.9f))))
        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Label("Nearest", 9.sp, Color.White.copy(alpha = 0.8f))
            Column {
                Text(
                    here?.let { "${formatKm(distanceKm(it, place.coords))} ${compassShort(bearingDeg(it, place.coords))}" } ?: "-- km",
                    fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 20.sp, color = OnInk, maxLines = 1,
                )
                Text("Go to: ${place.name}", color = OnInk, fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
private fun RoutesTile(city: City, onRoute: (Route?) -> Unit, modifier: Modifier) {
    val cover = city.cover
    val routes = remember(city) { city.routes() }
    Column(modifier.panel().padding(start = 12.dp, top = 8.dp, bottom = 8.dp)) {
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
private fun TripTile(vm: CeppViewModel, onOpen: (String) -> Unit, modifier: Modifier) {
    val entries = vm.city.tripItems(vm.list)
    val done = entries.count { it.key in vm.done }
    Column(
        modifier.panel().clickable { onOpen("Trip") }.padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterVertically),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(entries.find { it.key !in vm.done }?.let { "Next · ${it.title}" } ?: "All done", Modifier.weight(1f).padding(end = 8.dp), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("$done", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 15.sp)
            Text("/${entries.size}", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 15.sp, color = Muted)
        }
        Row(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            entries.indices.forEach { Box(Modifier.weight(1f).fillMaxHeight().background(if (it < done) Red else Rule)) }
        }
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
                        Toast.makeText(view.context, "Press and hold for SOS", Toast.LENGTH_SHORT).show()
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
