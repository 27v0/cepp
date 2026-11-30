package com.cepp.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.graphics.Brush
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.ui.text.style.TextOverflow
import com.cepp.app.data.parseForecast
import com.cepp.app.data.parseRates
import com.cepp.app.data.weatherWord
import java.util.Locale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.R
import com.cepp.app.CeppViewModel
import com.cepp.app.data.City
import com.cepp.app.data.center
import com.cepp.app.data.LatLng
import com.cepp.app.data.distanceKm
import com.cepp.app.data.formatKm
import com.cepp.app.data.nearestHelp
import com.cepp.app.ui.theme.*

private val itemIcons = listOf(
    "minibus|bus" to R.drawable.ic_bus, "taxi" to R.drawable.ic_car, "ride app" to R.drawable.ic_smartphone,
    "airport|shuttle" to R.drawable.ic_plane, "scooter|atv" to R.drawable.ic_bike, "maps" to R.drawable.ic_map_pinned,
    "yemeksepeti|food" to R.drawable.ic_utensils, "trendyol|grocer" to R.drawable.ic_shopping_bag,
    "whatsapp" to R.drawable.ic_message_circle, "card|cash" to R.drawable.ic_credit_card, "tip" to R.drawable.ic_hand_coins,
    "pass" to R.drawable.ic_ticket, "atm" to R.drawable.ic_landmark, "mosque" to R.drawable.ic_footprints,
    "tea" to R.drawable.ic_coffee, "bargain" to R.drawable.ic_hand_coins, "photo" to R.drawable.ic_camera,
    "balloon" to R.drawable.ic_triangle_alert, "shop stop|tour" to R.drawable.ic_shopping_bag,
    "water" to R.drawable.ic_droplets, "guide" to R.drawable.ic_users,
).map { (pattern, icon) -> Regex(pattern, RegexOption.IGNORE_CASE) to icon }

private val topicLooks = listOf(
    "getting around" to R.drawable.ic_bus, "apps" to R.drawable.ic_smartphone, "money" to R.drawable.ic_wallet,
    "manners" to R.drawable.ic_coffee, "fall for" to R.drawable.ic_triangle_alert,
)

private enum class Sheet { FX, WEATHER }

/** Glance first (weather, money, emergencies), then the know-how folded up by topic. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LocalScreen(vm: CeppViewModel, onSos: () -> Unit) {
    val city = vm.city
    val here = vm.here
    // refresh rates and forecast whenever the page is opened with signal
    LaunchedEffect(city.id) { vm.loadTools() }
    val origin = here ?: city.center
    val context = LocalContext.current
    var open by rememberSaveable(city.id) { mutableIntStateOf(-1) }
    var sheet by remember { mutableStateOf<Sheet?>(null) }
    Column(
        Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp).padding(top = 16.dp, bottom = 100.dp + dockBottomPadding()),
    ) {
        Label(city.name, 10.sp)
        Text("Like a local", fontWeight = FontWeight.SemiBold, fontSize = 34.sp)

        val forecast = remember(vm.forecast) { vm.forecast?.let { parseForecast(it.body) } }
        val rates = remember(vm.rates) { vm.rates?.let { parseRates(it.body) }.orEmpty() }
        val code = city.currencyCode
        val base = if (code == "USD") "EUR" else "USD"
        val one = rates[base]?.let { from -> rates[code]?.let { String.format(Locale.US, "%.1f", it / from) } }
        Row(Modifier.padding(top = 12.dp).height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Glance("Weather", forecast?.let { "${it.now}°" } ?: "—", forecast?.let { weatherWord(it.code) } ?: "Connect once", Modifier.weight(1f)) { sheet = Sheet.WEATHER }
            Glance("1 $base in $code", one ?: "—", if (one == null) "Connect once" else "Tap to convert", Modifier.weight(1f)) { sheet = Sheet.FX }
        }

        // The things you need in a hurry, one tap each
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Quick("SOS", R.drawable.ic_shield_alert, Modifier.weight(1f), Red, Color.White, onSos)
            Quick("Call ${city.emergency.filter { it.isDigit() }.take(3).ifEmpty { "112" }}", R.drawable.ic_phone, Modifier.weight(1f), Ink, Color.White) {
                context.dial(city.emergency.filter { it.isDigit() }.take(3).ifEmpty { "112" })
            }
        }

        Label("Good to know", 10.sp, modifier = Modifier.padding(top = 28.dp, bottom = 10.dp))
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            city.local.forEachIndexed { i, section ->
                val look = topicLooks.indexOfFirst { it.first in section.title.lowercase() }.coerceAtLeast(0)
                val expanded = i == open
                // each topic is a slice of the painting from the home screen
                Box(
                    Modifier.fillMaxWidth().height(112.dp).clip(RoundedCornerShape(PanelRadius))
                        .clickable(onClickLabel = if (expanded) "Collapse" else "Expand", role = Role.Button) { open = if (expanded) -1 else i },
                ) {
                    AssetImage("images/topics/$look.jpg", Modifier.fillMaxSize())
                    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.25f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.72f))))
                    Box(Modifier.padding(12.dp).size(36.dp).background(Color.White.copy(alpha = 0.92f), CircleShape), Alignment.Center) {
                        Icon(painterResource(topicLooks[look].second), null, Modifier.size(18.dp), tint = Ink)
                    }
                    Row(Modifier.align(Alignment.BottomStart).padding(14.dp), verticalAlignment = Alignment.Bottom) {
                        Column(Modifier.weight(1f)) {
                            Text(section.title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                            Text(section.items.joinToString(" · ") { it.name }, fontSize = 12.sp, color = Color.White.copy(alpha = 0.85f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Icon(painterResource(R.drawable.ic_chevron_down), null, Modifier.padding(start = 10.dp).size(18.dp).rotate(if (expanded) 180f else 0f), tint = Color.White)
                    }
                }
                if (expanded) Column(Modifier.fillMaxWidth().panel().padding(top = 4.dp)) {
                    section.items.forEach { item ->
                        Row(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            val icon = itemIcons.firstOrNull { it.first.containsMatchIn(item.name) }?.second ?: R.drawable.ic_map_pinned
                            Icon(painterResource(icon), null, Modifier.padding(top = 2.dp).size(18.dp), tint = Red)
                            Column {
                                if (item.name.isNotEmpty()) Text(item.name, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                                Text(item.text, fontSize = 14.sp, lineHeight = 21.sp, color = Color(0xFF4A4A47))
                            }
                        }
                    }
                    if ("getting around" in section.title.lowercase()) {
                        city.taxiStands.sortedBy { distanceKm(origin, it.coords) }.take(3).forEach { stand ->
                            PlaceRow("Taxi stand · OpenStreetMap", stand.name, formatKm(distanceKm(origin, stand.coords)) + if (here == null) " from the centre" else " away", stand.phone) { context.dial(it) }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
            }
        }

        val nearby = listOf("hospital" to "Hospital", "pharmacy" to "Pharmacy", "police" to "Police / Jandarma")
            .mapNotNull { (kind, label) -> city.nearestHelp(origin, kind)?.let { label to it } }
        if (nearby.isNotEmpty()) {
            Label(if (here == null) "Help near the centre" else "Help near you", 10.sp, modifier = Modifier.padding(top = 28.dp, bottom = 10.dp))
            Column(Modifier.fillMaxWidth().panel().padding(vertical = 6.dp)) {
                nearby.forEach { (label, place) ->
                    PlaceRow(if (place.er) "$label · Emergency dept." else label, place.name, formatKm(distanceKm(origin, place.coords)) + " · " + (place.phone ?: "no number, calls 112"), place.phone ?: "112") { context.dial(it) }
                }
            }
        }

    }

    sheet?.let { which ->
        ModalBottomSheet({ sheet = null }, containerColor = Paper, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 16.dp)) {
                when (which) {
                    Sheet.FX -> CurrencyTool(vm)
                    Sheet.WEATHER -> WeatherTool(vm)
                }
            }
        }
    }
}

@Composable
private fun Glance(label: String, value: String, note: String, modifier: Modifier, onClick: () -> Unit) {
    Column(modifier.fillMaxHeight().panel().clickable(role = Role.Button, onClick = onClick).padding(16.dp)) {
        Label(label, 9.sp)
        Text(value, fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 36.sp, maxLines = 1)
        Text(note, fontSize = 12.sp, color = Muted, maxLines = 1)
    }
}

@Composable
private fun Quick(text: String, icon: Int, modifier: Modifier, background: Color, content: Color, onClick: () -> Unit) {
    Row(
        modifier.height(56.dp).clip(RoundedCornerShape(20.dp)).background(background).clickable(role = Role.Button, onClick = onClick),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(painterResource(icon), null, Modifier.size(18.dp), tint = content)
        Text(text, color = content, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 8.dp))
    }
}

/** A named spot with a call button when there is a number. */
@Composable
private fun PlaceRow(label: String, name: String, note: String, phone: String?, onCall: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Label(label, 8.sp, Red)
            Text(name, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(note, fontFamily = SpaceMono, fontSize = 11.sp, color = Muted)
        }
        if (phone != null) RoundButton(R.drawable.ic_phone, "Call $name", Modifier.padding(start = 12.dp)) { onCall(phone) }
    }
}
