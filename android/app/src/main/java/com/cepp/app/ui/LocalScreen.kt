package com.cepp.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.R
import com.cepp.app.data.City
import com.cepp.app.data.center
import com.cepp.app.data.distanceKm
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

@Composable
private fun Heading(eyebrow: String, title: String) {
    Label(eyebrow, 10.sp)
    Text(title, fontSize = 28.sp, lineHeight = 30.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 4.dp, bottom = 16.dp))
}

@Composable
fun LocalScreen(city: City, onSos: () -> Unit) {
    var active by rememberSaveable { mutableIntStateOf(0) }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding()
            .padding(horizontal = 16.dp).padding(top = 16.dp, bottom = 100.dp + dockBottomPadding()),
    ) {
        Heading("What your friend would tell you", "Like a local")

        city.local.withIndex().chunked(2).forEach { row ->
            Row(Modifier.padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { (i, section) ->
                    val look = topicLooks.indexOfFirst { it.first in section.title.lowercase() }.coerceAtLeast(0)
                    val shape = RoundedCornerShape(22.dp)
                    Box(
                        Modifier.weight(1f).height(104.dp)
                            .then(if (i == active) Modifier.border(2.dp, Ink, shape).padding(4.dp) else Modifier)
                            .clip(shape)
                            .selectable(i == active, role = Role.Tab) { active = i },
                    ) {
                        TopicArt(look, Modifier.fillMaxSize())
                        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.4f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.6f))))
                        Column(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.SpaceBetween) {
                            Box(Modifier.size(34.dp).background(Color.White.copy(alpha = 0.9f), CircleShape), Alignment.Center) {
                                Icon(painterResource(topicLooks[look].second), null, Modifier.size(18.dp), tint = Ink)
                            }
                            Row(verticalAlignment = Alignment.Bottom) {
                                Text(section.title, Modifier.weight(1f), color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                Text("${section.items.size}", color = Color.White.copy(alpha = 0.8f), fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 13.sp)
                            }
                        }
                    }
                }
            }
        }

        val section = city.local[active]
        Column(Modifier.fillMaxWidth().panel()) {
            section.items.forEachIndexed { i, item ->
                if (i > 0) HorizontalDivider(color = Rule)
                Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    val icon = itemIcons.firstOrNull { it.first.containsMatchIn(item.name) }?.second ?: R.drawable.ic_map_pinned
                    Box(Modifier.size(40.dp).background(Paper, CircleShape), Alignment.Center) {
                        Icon(painterResource(icon), null, Modifier.size(18.dp), tint = Ink)
                    }
                    Column {
                        if (item.name.isNotEmpty()) Text(item.name, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        Text(item.text, fontSize = 14.sp, lineHeight = 21.sp, color = Color(0xFF4A4A47), modifier = Modifier.padding(top = 4.dp))
                    }
                }
            }
            if ("getting around" in section.title.lowercase()) {
                HorizontalDivider(color = Rule)
                // TODO(step2): order by GPS position; until then, closest to the city centre
                val stands = remember(city) { city.taxiStands.sortedBy { distanceKm(city.center, it.coords) }.take(3) }
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Taxi stands", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Label("OpenStreetMap · offline", 9.sp)
                    stands.forEach { stand ->
                        Row(Modifier.fillMaxWidth().background(Paper, RoundedCornerShape(16.dp)).padding(16.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(stand.name, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                Text("${formatKm(distanceKm(city.center, stand.coords))} from the centre", fontFamily = SpaceMono, fontSize = 11.sp, color = Muted)
                            }
                            Label("Walk up", 8.sp)
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(40.dp))
        Heading("Saved when online · readable offline", "Tools you'll actually use")
        // TODO(step2): live rates, forecast and cloud briefings
        listOf("FX" to "Currency", "WX" to "Weather", "WEEK" to "This week", "NEWS" to "Local news").forEach { (code, title) ->
            Column(Modifier.padding(bottom = 10.dp).fillMaxWidth().panel().padding(20.dp)) {
                Text(code, fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 13.sp, color = Muted)
                Text(title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                Text("Nothing saved yet.", fontSize = 14.sp, color = Muted, modifier = Modifier.padding(top = 8.dp))
            }
        }

        Spacer(Modifier.height(30.dp))
        Heading("Works with zero signal", "Tools we hope you'll never need")
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Red).clickable(role = Role.Button, onClick = onSos).padding(24.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("SOS", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 44.sp, color = Color.White)
                Text("Emergency number, hospitals, and what to say to the operator.", color = Color.White.copy(alpha = 0.85f), fontSize = 14.sp)
            }
            Icon(painterResource(R.drawable.ic_shield_alert), null, Modifier.size(36.dp), tint = Color.White)
        }

        val context = LocalContext.current
        // One of each kind, preferring a real emergency department and a number you can call
        val nearby = remember(city) {
            listOf("hospital" to "Hospital", "pharmacy" to "Pharmacy", "police" to "Police / Jandarma").mapNotNull { (kind, label) ->
                city.help.filter { it.kind == kind }.minByOrNull {
                    distanceKm(city.center, it.coords) - (if (it.er) 3 else 0) - (if (it.phone != null) 2 else 0)
                }?.let { label to it }
            }
        }
        Column(Modifier.padding(top = 12.dp).fillMaxWidth().panel()) {
            Label("Closest to ${city.name} centre · OpenStreetMap", 9.sp, modifier = Modifier.padding(20.dp, 12.dp))
            nearby.forEach { (label, place) ->
                HorizontalDivider(color = Rule)
                Column(Modifier.padding(20.dp, 14.dp)) {
                    Label(if (place.er) "$label · Emergency dept." else label, 9.sp, Red)
                    Text(place.name, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Text(place.phone ?: "No number listed", fontFamily = SpaceMono, fontSize = 11.sp, color = Muted)
                    Box(
                        Modifier.padding(top = 10.dp).fillMaxWidth().height(44.dp).clip(CircleShape).background(Ink)
                            .clickable(role = Role.Button) { context.dial(place.phone ?: "112") },
                        Alignment.Center,
                    ) {
                        Text(if (place.phone != null) "Call" else "Call 112", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}
