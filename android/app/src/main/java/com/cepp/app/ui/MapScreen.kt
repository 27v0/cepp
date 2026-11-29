package com.cepp.app.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.Gravity
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.zIndex
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.cepp.app.CeppViewModel
import com.cepp.app.MapRoute
import com.cepp.app.R
import com.cepp.app.ai.Origin
import com.cepp.app.data.*
import com.cepp.app.ui.theme.*
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.Feature
import org.maplibre.geojson.LineString
import org.maplibre.geojson.Point
import org.maplibre.android.geometry.LatLng as GeoPoint

private fun LatLng.geo() = GeoPoint(lat, lng)

private fun categoryIcon(category: String) = when (category) {
    "underground" -> R.drawable.ic_layers
    "heritage" -> R.drawable.ic_landmark
    "viewpoint" -> R.drawable.ic_eye
    "food" -> R.drawable.ic_utensils
    "trail" -> R.drawable.ic_footprints
    else -> R.drawable.ic_mountain
}

private fun Place.shortName() = name.substringBefore('(').trim()

/** The bundled map file has to be a real file for MapLibre; copied out of the APK once. */
private fun offlineStyle(context: Context): String {
    val target = File(context.filesDir, "cappadocia.pmtiles")
    context.assets.open("cappadocia.pmtiles").use { input ->
        if (target.length() != input.available().toLong()) target.outputStream().use { input.copyTo(it) }
    }
    return context.assets.open("map/style.json").bufferedReader().use { it.readText() }
        .replace("\"PMTILES\"", "\"pmtiles://file://${target.absolutePath}\"")
}

private fun legs(context: Context): Map<String, Leg> {
    val json = JSONObject(context.assets.open("map/roads.json").bufferedReader().use { it.readText() }).getJSONObject("legs")
    return json.keys().asSequence().associateWith { key ->
        val leg = json.getJSONObject(key)
        Leg(leg.getDouble("km"), leg.getInt("min"), leg.getString("line"))
    }
}

/** Centres a child on a map coordinate; reading [frame] re-places it whenever the camera moves. */
private fun Modifier.at(map: MapLibreMap, point: LatLng, frame: () -> Int) = layout { measurable, constraints ->
    val child = measurable.measure(constraints.copy(minWidth = 0, minHeight = 0))
    layout(0, 0) {
        frame()
        val screen = map.projection.toScreenLocation(point.geo())
        child.place(screen.x.toInt() - child.width / 2, screen.y.toInt() - child.height / 2)
    }
}

/** The map is the screen: offline vector tiles, with Compose pins and cards floating on top. */
@Composable
fun MapScreen(vm: CeppViewModel, onAsk: (String) -> Unit) {
    val context = LocalContext.current
    val city = vm.city
    val density = LocalDensity.current
    val route = vm.mapRoute
    val roads = remember { legs(context) }
    val road = remember(route) { route?.stops?.takeIf { it.size > 1 }?.let { roadPath(roads, it) } }

    var selectedId by remember { mutableStateOf(city.places.first().id) }
    var listOpen by remember { mutableStateOf(false) }
    var map by remember { mutableStateOf<MapLibreMap?>(null) }
    var style by remember { mutableStateOf<Style?>(null) }
    var frame by remember { mutableIntStateOf(0) }
    var near by remember { mutableStateOf(false) }
    val selected = city.places.first { it.id == selectedId }

    val mapView = remember {
        MapLibre.getInstance(context)
        // texture mode keeps the map inside Compose's drawing order during screen transitions
        MapView(context, MapLibreMapOptions.createFromAttributes(context).textureMode(true).logoEnabled(false).attributionEnabled(false))
            .apply { onCreate(null) }
    }
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> mapView.onStart()
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                Lifecycle.Event.ON_STOP -> mapView.onStop()
                else -> {}
            }
        }
        owner.lifecycle.addObserver(observer)
        onDispose {
            owner.lifecycle.removeObserver(observer)
            mapView.onPause()
            mapView.onStop()
            mapView.onDestroy()
        }
    }

    val compassTop = WindowInsets.statusBars.getTop(density) + with(density) { 74.dp.roundToPx() }
    LaunchedEffect(Unit) {
        val json = withContext(Dispatchers.IO) { offlineStyle(context) }
        mapView.getMapAsync { m ->
            m.uiSettings.compassGravity = Gravity.TOP or Gravity.END
            m.uiSettings.setCompassMargins(0, compassTop, with(density) { 16.dp.roundToPx() }, 0)
            m.addOnCameraMoveListener {
                frame++
                near = m.cameraPosition.zoom >= 11.3
            }
            m.setStyle(Style.Builder().fromJson(json)) { loaded ->
                map = m
                style = loaded
            }
        }
    }

    fun fit(m: MapLibreMap, points: List<LatLng>, top: Int, bottom: Int) {
        val bounds = LatLngBounds.Builder().includes(points.map { it.geo() }).build()
        fun px(dp: Int) = with(density) { dp.dp.roundToPx() }
        m.moveCamera(CameraUpdateFactory.newLatLngBounds(bounds, px(50), px(top), px(50), px(bottom)))
        frame++
        near = m.cameraPosition.zoom >= 11.3
    }

    fun flyTo(place: Place) {
        selectedId = place.id
        map?.animateCamera(CameraUpdateFactory.newLatLngZoom(place.coords.geo(), 13.0))
    }

    // Draw the route (or frame the whole city) once the style is in
    LaunchedEffect(style, route) {
        val m = map ?: return@LaunchedEffect
        val s = style ?: return@LaunchedEffect
        s.removeLayer("route")
        s.removeSource("route")
        val stops = route?.stops.orEmpty()
        if (stops.isNotEmpty()) selectedId = stops.first().id
        if (road != null) {
            val line = LineString.fromLngLats(road.coords.map { Point.fromLngLat(it.lng, it.lat) })
            s.addSource(GeoJsonSource("route", Feature.fromGeometry(line)))
            s.addLayer(
                LineLayer("route", "route").withProperties(
                    PropertyFactory.lineColor(Red.toArgb()),
                    PropertyFactory.lineWidth(if (road.allRoads) 4f else 3f),
                    PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
                    *if (road.allRoads) emptyArray() else arrayOf(PropertyFactory.lineDasharray(arrayOf(0.5f, 2f))),
                ),
            )
            fit(m, road.coords, 230, 300)
        } else if (stops.size == 1) {
            m.moveCamera(CameraUpdateFactory.newLatLngZoom(stops.first().coords.geo(), 13.0))
            frame++
            near = true
        } else {
            fit(m, city.places.map { it.coords }, 110, 230)
        }
    }

    Box(Modifier.fillMaxSize().background(Paper)) {
        AndroidView({ mapView }, Modifier.fillMaxSize())

        map?.let { m ->
            city.places.forEach { place ->
                val stop = route?.stops?.indexOfFirst { it.id == place.id }?.plus(1) ?: 0
                key(place.id) {
                    Pin(
                        place, stop,
                        selected = place.id == selectedId,
                        label = near || place.id == selectedId,
                        dim = route != null && stop == 0,
                        Modifier.zIndex(if (place.id == selectedId) 1f else 0f).at(m, place.coords) { frame },
                    ) { selectedId = place.id }
                }
            }
            vm.here?.let { here ->
                Box(
                    Modifier.at(m, here) { frame }.size(16.dp).shadow(4.dp, CircleShape)
                        .background(Color(0xFF1A73E8), CircleShape).border(3.dp, Color.White, CircleShape)
                        .semantics { contentDescription = "You are here" },
                )
            }
        }

        Box(Modifier.zIndex(2f).statusBarsPadding().padding(horizontal = 16.dp, vertical = 10.dp)) {
            if (route != null) RouteCard(route, road, selectedId, ::flyTo) { vm.mapRoute = null }
            else AskBar(city.name, vm.mapAsking, vm::askMap)
        }

        Column(
            Modifier.zIndex(2f).align(Alignment.BottomCenter).padding(start = 16.dp, end = 16.dp, bottom = dockBottomPadding() + 68.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (listOpen) {
                PlaceList(city, vm.here, onClose = { listOpen = false }) {
                    flyTo(it)
                    listOpen = false
                }
            } else {
                // OpenStreetMap's licence asks for this to stay visible
                Label("© OpenStreetMap · Protomaps", 7.sp, Muted, Modifier.align(Alignment.End))
                PlaceCard(selected, vm.here, onAsk)
                Row(
                    Modifier.height(40.dp).shadow(8.dp, CircleShape).clip(CircleShape).background(Ink)
                        .clickable(role = Role.Button) { listOpen = true }.padding(horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(painterResource(R.drawable.ic_list), null, Modifier.size(14.dp), tint = Color.White)
                    Label("All ${city.places.size} places", 9.sp, Color.White)
                }
            }
        }
    }
}

@Composable
private fun Pin(place: Place, stop: Int, selected: Boolean, label: Boolean, dim: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val content = if (selected) Color.White else Ink
    Row(
        modifier
            .alpha(if (dim && !selected) 0.45f else 1f)
            .shadow(6.dp, CircleShape)
            .background(if (selected) Red else Color.White, CircleShape)
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = place.name }
            .padding(3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(if (selected) 34.dp else 24.dp), Alignment.Center) {
            when {
                stop > 0 -> Text("$stop", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 13.sp, color = content)
                selected && place.image != null -> AssetImage(place.image, Modifier.fillMaxSize().clip(CircleShape), maxWidthPx = 160)
                else -> Icon(painterResource(categoryIcon(place.category)), null, Modifier.size(14.dp), tint = content)
            }
        }
        if (label) Text(place.shortName(), Modifier.padding(start = 4.dp, end = 8.dp), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = content, maxLines = 1)
    }
}

@Composable
private fun AskBar(city: String, asking: Boolean, onAsk: (String) -> Unit) {
    var text by remember { mutableStateOf("") }
    val focus = LocalFocusManager.current
    val send = {
        if (text.isNotBlank() && !asking) {
            focus.clearFocus()
            onAsk(text.trim())
        }
    }
    Row(
        Modifier.fillMaxWidth().height(48.dp).shadow(8.dp, CircleShape).background(Card, CircleShape).padding(start = 16.dp, end = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(7.dp).background(Color(0xFF1FBF5B), CircleShape))
        BasicTextField(
            value = text,
            onValueChange = { text = it },
            singleLine = true,
            textStyle = LocalTextStyle.current.copy(fontSize = 14.sp, color = Ink),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { send() }),
            modifier = Modifier.weight(1f).padding(horizontal = 10.dp),
            decorationBox = { field ->
                if (text.isEmpty()) Text(if (asking) "Finding places…" else "Ask your friend: quiet sunset in $city?", color = Muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                field()
            },
        )
        Box(
            Modifier.size(36.dp).alpha(if (text.isNotBlank() && !asking) 1f else 0.3f).clip(CircleShape).background(Ink)
                .clickable(role = Role.Button, onClick = send),
            Alignment.Center,
        ) {
            Icon(painterResource(R.drawable.ic_sparkles), "Find places", Modifier.size(16.dp), tint = Color.White)
        }
    }
}

@Composable
private fun RouteCard(route: MapRoute, road: RoadPath?, selectedId: String, onStop: (Place) -> Unit, onClose: () -> Unit) {
    Column(Modifier.fillMaxWidth().shadow(12.dp, RoundedCornerShape(PanelRadius)).background(Ink, RoundedCornerShape(PanelRadius)).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                val kind = when (route.origin) {
                    null -> "Route"
                    Origin.ON_DEVICE -> "On-device AI"
                    Origin.CLOUD -> "Cloud AI"
                    Origin.CITY_FILE -> "Offline rules"
                }
                val drive = if (road?.allRoads == true) " · ${road.km} km · ~${road.min} min drive" else ""
                Label("$kind · ${route.stops.size} ${if (route.stops.size == 1) "stop" else "stops"}$drive", 8.sp, Color.White.copy(alpha = 0.6f))
                Text(route.title, color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (route.note.isNotEmpty()) Text(route.note, color = Color.White.copy(alpha = 0.75f), fontSize = 12.sp, lineHeight = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            RoundButton(R.drawable.ic_close, "Close route", Modifier.padding(start = 12.dp), tint = Color.White, border = Color.White.copy(alpha = 0.3f), onClick = onClose)
        }
        Row(Modifier.padding(top = 12.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            route.stops.forEachIndexed { i, place ->
                val on = place.id == selectedId
                val content = if (on) Ink else Color.White
                Row(
                    Modifier.height(36.dp).clip(CircleShape).background(if (on) Color.White else Color.White.copy(alpha = 0.1f))
                        .clickable(role = Role.Button) { onStop(place) }.padding(horizontal = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text("${i + 1}", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 13.sp, color = content)
                    Text(place.shortName(), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = content, maxLines = 1)
                }
            }
        }
    }
}

private fun away(here: LatLng?, place: Place) =
    here?.let { "${formatKm(distanceKm(it, place.coords))} ${compassShort(bearingDeg(it, place.coords))}" }

@Composable
private fun PlaceCard(place: Place, here: LatLng?, onAsk: (String) -> Unit) {
    val context = LocalContext.current
    Row(
        Modifier.fillMaxWidth().shadow(12.dp, RoundedCornerShape(PanelRadius)).panel().padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        place.image?.let { AssetImage(it, Modifier.size(64.dp).clip(RoundedCornerShape(16.dp)), maxWidthPx = 320) }
        Column(Modifier.weight(1f)) {
            Label(listOfNotNull(away(here, place), place.category).joinToString(" · "), 8.sp)
            Text(place.name, fontSize = 15.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(place.summary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        RoundButton(R.drawable.ic_navigation, "Directions to ${place.name}") {
            val url = "https://www.google.com/maps/dir/?api=1&destination=${place.coords.lat},${place.coords.lng}"
            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
        }
        Box(
            Modifier.height(40.dp).clip(CircleShape).background(Ink)
                .clickable(role = Role.Button) { onAsk("Tell me the story of ${place.name} (${place.localName}) and what I should watch out for on-site.") }
                .padding(horizontal = 14.dp),
            Alignment.Center,
        ) {
            Text("Ask", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun PlaceList(city: City, here: LatLng?, onClose: () -> Unit, onPick: (Place) -> Unit) {
    val sorted = if (here == null) city.places else city.places.sortedBy { distanceKm(here, it.coords) }
    Column(Modifier.fillMaxWidth().heightIn(max = 380.dp).shadow(12.dp, RoundedCornerShape(PanelRadius)).panel()) {
        Row(Modifier.padding(start = 20.dp, end = 10.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Label(if (here != null) "Closest first · GPS" else "All places", 9.sp, modifier = Modifier.weight(1f))
            RoundButton(R.drawable.ic_close, "Close list", onClick = onClose)
        }
        Column(Modifier.verticalScroll(rememberScrollState())) {
            sorted.forEach { place ->
                Row(
                    Modifier.fillMaxWidth().clickable { onPick(place) }.padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    place.image?.let { AssetImage(it, Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)), maxWidthPx = 160) }
                    Column(Modifier.weight(1f)) {
                        Text(place.name, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(place.localName, fontSize = 12.sp, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    away(here, place)?.let { Text(it, fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 13.sp) }
                }
            }
        }
    }
}
