package com.cepp.app.ui

import androidx.activity.compose.BackHandler
import android.content.Context
import android.content.Intent
import android.graphics.Shader
import android.graphics.Paint
import android.graphics.BitmapShader
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.view.Gravity
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.unit.Velocity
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
import org.json.JSONObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.layers.FillLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.Feature
import org.maplibre.geojson.LineString
import org.maplibre.geojson.MultiLineString
import org.maplibre.geojson.Point
import org.maplibre.geojson.Polygon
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
private fun offlineStyle(context: Context, file: String): String {
    val target = File(context.filesDir, file)
    context.assets.open(file).use { input ->
        if (target.length() != input.available().toLong()) target.outputStream().use { input.copyTo(it) }
    }
    return context.assets.open("map/style.json").bufferedReader().use { it.readText() }
        .replace("\"PMTILES\"", "\"pmtiles://file://${target.absolutePath}\"")
}

/** Real district outlines of the city, baked by web/scripts/city-area.mjs. */
internal class Area(val rings: List<List<Point>>, val borders: List<List<Point>>)

internal fun loadArea(context: Context, mapFile: String): Area? = runCatching {
    val json = JSONObject(context.assets.open("map/${mapFile.removeSuffix(".pmtiles")}.area.json").bufferedReader().use { it.readText() })
    fun lines(key: String) = json.getJSONArray(key).let { all ->
        List(all.length()) { i ->
            val line = all.getJSONArray(i)
            List(line.length()) { j -> line.getJSONArray(j).let { Point.fromLngLat(it.getDouble(0), it.getDouble(1)) } }
        }
    }
    Area(lines("rings"), lines("borders"))
}.getOrNull()

private fun Area.bounds() = LatLngBounds.Builder().includes(rings.flatten().map { GeoPoint(it.latitude(), it.longitude()) }).build()

/** One repeat of the app's background (see logoPattern): rows 60dp apart, each stepping 30dp sideways. */
internal fun logoTile(context: Context): Bitmap {
    val d = context.resources.displayMetrics.density
    val bitmap = Bitmap.createBitmap((80 * d).toInt(), (480 * d).toInt(), Bitmap.Config.ARGB_8888)
    bitmap.density = context.resources.displayMetrics.densityDpi
    val canvas = Canvas(bitmap)
    canvas.drawColor(Paper.toArgb())
    val grain = BitmapShader(paperGrain(), Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
    canvas.drawPaint(Paint().apply { shader = grain })
    val logo = context.getDrawable(R.drawable.ic_cepp)!!.mutate()
    logo.setTint(Ink.toArgb())
    logo.alpha = 15
    val rowHeight = bitmap.height / 8f
    repeat(8) { row ->
        val shift = (row * 3 % 8) * bitmap.width / 8
        for (x in listOf(shift - bitmap.width, shift)) {
            logo.setBounds(x, (row * rowHeight).toInt(), x + (32 * d).toInt(), (row * rowHeight + 36.8f * d).toInt())
            logo.draw(canvas)
        }
    }
    return bitmap
}

/** Covers everything outside the area with our pattern, like the edge of a game map. */
private fun maskOutside(style: Style, area: Area, tile: Bitmap) {
    style.addImage("logos", tile)
    val world = listOf(-180.0 to -85.0, 180.0 to -85.0, 180.0 to 85.0, -180.0 to 85.0, -180.0 to -85.0)
        .map { Point.fromLngLat(it.first, it.second) }
    style.addSource(GeoJsonSource("outside", Feature.fromGeometry(Polygon.fromLngLats(listOf(world) + area.rings))))
    style.addLayer(FillLayer("outside", "outside").withProperties(PropertyFactory.fillPattern("logos")))
    style.addSource(GeoJsonSource("borders", Feature.fromGeometry(MultiLineString.fromLngLats(area.borders))))
    style.addLayer(LineLayer("borders", "borders").withProperties(PropertyFactory.lineColor(0xFF8A877F.toInt()), PropertyFactory.lineWidth(1f), PropertyFactory.lineDasharray(arrayOf(3f, 2f))))
    style.addSource(GeoJsonSource("edge", Feature.fromGeometry(MultiLineString.fromLngLats(area.rings))))
    style.addLayer(LineLayer("edge", "edge").withProperties(PropertyFactory.lineColor(Ink.toArgb()), PropertyFactory.lineWidth(2.5f), PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND)))
}

/** [top] with the edges of two more cards peeking out under it. Swipe up (or tap an edge) for the list. */
@Composable
private fun CardStack(onOpen: () -> Unit, top: @Composable () -> Unit) {
    Box(Modifier.swipeVertically(up = onOpen)) {
        // deepest first, so each card covers the one below it
        listOf(2, 1).forEach { depth ->
            Box(
                Modifier.matchParentSize().padding(horizontal = (depth * 12).dp).offset(y = (depth * 9).dp)
                    .shadow(6.dp, RoundedCornerShape(PanelRadius)).background(Card, RoundedCornerShape(PanelRadius))
                    .border(1.dp, Rule, RoundedCornerShape(PanelRadius)),
            )
        }
        top()
        Box(
            Modifier.align(Alignment.BottomCenter).offset(y = 22.dp).fillMaxWidth().height(22.dp)
                .clickable(onClickLabel = "All places", role = Role.Button, onClick = onOpen)
                .semantics { contentDescription = "All places" },
        )
    }
    Spacer(Modifier.height(14.dp))
}

private fun Modifier.swipeVertically(up: () -> Unit = {}, down: () -> Unit = {}) = pointerInput(Unit) {
    var total = 0f
    detectVerticalDragGestures(
        onDragStart = { total = 0f },
        onDragEnd = {
            if (total < -40.dp.toPx()) up() else if (total > 40.dp.toPx()) down()
        },
    ) { change, amount ->
        change.consume()
        total += amount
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
    val file = city.mapFile?.takeIf { name -> remember(name) { name in context.assets.list("").orEmpty() } }
    if (file == null) {
        Box(Modifier.fillMaxSize().padding(32.dp), Alignment.Center) { Text("No offline map for ${city.name} yet.", color = Muted) }
        return
    }
    val road = remember(route) { route?.stops?.takeIf { it.size > 1 }?.let { roadPath(vm.legs, it) } }

    var selectedId by remember { mutableStateOf(city.places.minBy { distanceKm(city.center, it.coords) }.id) }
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
        val json = withContext(Dispatchers.IO) { offlineStyle(context, file) }
        mapView.getMapAsync { m ->
            m.uiSettings.compassGravity = Gravity.TOP or Gravity.END
            m.uiSettings.setCompassMargins(0, compassTop, with(density) { 16.dp.roundToPx() }, 0)
            m.addOnCameraMoveListener {
                frame++
                near = m.cameraPosition.zoom >= 12.0
            }
            val area = loadArea(context, file)
            // the camera can't wander off into the grey
            area?.let { m.setLatLngBoundsForCameraTarget(it.bounds()) }
            m.setMinZoomPreference(7.0)
            m.setStyle(Style.Builder().fromJson(json)) { loaded ->
                area?.let { maskOutside(loaded, it, logoTile(context)) }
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
        near = m.cameraPosition.zoom >= 12.0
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
            fit(m, road.coords, 290, 300)
        } else if (stops.size == 1) {
            m.moveCamera(CameraUpdateFactory.newLatLngZoom(stops.first().coords.geo(), 13.0))
            frame++
            near = true
        } else {
            // open on the cluster around town; far valleys are a pan or a list tap away
            val around = city.places.filter { distanceKm(city.center, it.coords) < 15 }.ifEmpty { city.places }
            fit(m, around.map { it.coords }, 110, 230)
        }
    }

    // back peels off the list, then the route, before leaving the map
    BackHandler(listOpen || route != null) { if (listOpen) listOpen = false else vm.mapRoute = null }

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
                CardStack(onOpen = { listOpen = true }) { PlaceCard(selected, vm.here, onAsk) { listOpen = true } }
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
        if (!asking) {
            focus.clearFocus()
            onAsk(text.trim().ifEmpty { "quiet sunset" }) // empty box: run the example it shows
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
                if (text.isEmpty()) Text(if (asking) "Finding places…" else "Ask Cepp: quiet sunset in $city?", color = Muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                field()
            },
        )
        Box(
            Modifier.size(36.dp).alpha(if (asking) 0.3f else 1f).clip(CircleShape).background(Ink)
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
        val context = LocalContext.current
        Row(
            Modifier.padding(top = 12.dp).fillMaxWidth().height(48.dp).clip(CircleShape).background(Red)
                .clickable(role = Role.Button) { context.directions(route.stops) },
            Arrangement.Center,
            Alignment.CenterVertically,
        ) {
            Icon(painterResource(R.drawable.ic_navigation), null, Modifier.size(16.dp), tint = Color.White)
            Text("Directions in Google Maps", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 8.dp))
        }
    }
}

/** Hands over to Google Maps, from where the traveler stands, through every stop in order. */
private fun Context.directions(stops: List<Place>) {
    fun point(p: Place) = "${p.coords.lat},${p.coords.lng}"
    val via = stops.dropLast(1).joinToString("%7C") { point(it) }
    val url = "https://www.google.com/maps/dir/?api=1&destination=${point(stops.last())}" + if (via.isEmpty()) "" else "&waypoints=$via"
    runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
}

private fun away(here: LatLng?, place: Place) =
    here?.let { "${formatKm(distanceKm(it, place.coords))} ${compassShort(bearingDeg(it, place.coords))}" }

@Composable
private fun PlaceCard(place: Place, here: LatLng?, onAsk: (String) -> Unit, onOpenList: () -> Unit) {
    val context = LocalContext.current
    Row(
        Modifier.fillMaxWidth().shadow(12.dp, RoundedCornerShape(PanelRadius)).panel().clickable(onClickLabel = "All places", onClick = onOpenList).padding(12.dp),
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
            context.directions(listOf(place))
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
    val close by rememberUpdatedState(onClose)
    val pullDown = remember {
        object : NestedScrollConnection {
            var pulled = 0f
            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                if (source == NestedScrollSource.UserInput) pulled += available.y.coerceAtLeast(0f)
                return Offset.Zero
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (pulled > 80f) close()
                pulled = 0f
                return Velocity.Zero
            }
        }
    }
    Column(Modifier.fillMaxWidth().heightIn(max = 380.dp).shadow(12.dp, RoundedCornerShape(PanelRadius)).panel().nestedScroll(pullDown)) {
        Row(Modifier.swipeVertically(down = { close() }).padding(start = 20.dp, end = 10.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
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
