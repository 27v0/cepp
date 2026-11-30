package com.cepp.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.CeppViewModel
import com.cepp.app.R
import com.cepp.app.ui.theme.*

// Announced, not built: no city file yet, so painted art instead of photos
private val soon = listOf("Istanbul" to "Turkey", "Kyoto" to "Japan", "Marrakech" to "Morocco", "Cusco" to "Peru")

/** Full screen, one city per page; swipe sideways to browse. */
@Composable
fun CityScreen(vm: CeppViewModel, onClose: () -> Unit) {
    // only promise a map where one is bundled
    val assets = LocalContext.current.assets
    val maps = remember { assets.list("").orEmpty().toSet() }
    val pages = vm.cities.size + soon.size
    val pager = rememberPagerState(vm.cities.indexOf(vm.city).coerceAtLeast(0)) { pages }
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        HorizontalPager(pager) { page ->
            val city = vm.cities.getOrNull(page)
            val (name, country) = city?.let { it.name to it.country } ?: soon[page - vm.cities.size]
            Box(Modifier.fillMaxSize()) {
                if (city != null) AssetImage(city.cover, Modifier.fillMaxSize(), maxWidthPx = 1200)
                else TopicArt(page, Modifier.fillMaxSize())
                Box(
                    Modifier.fillMaxSize().background(
                        Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.4f), 0.4f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.85f)),
                    ),
                )
                Column(Modifier.align(Alignment.BottomStart).navigationBarsPadding().padding(24.dp).padding(bottom = 28.dp)) {
                    Label(country, 10.sp, Color.White.copy(alpha = 0.75f))
                    Text(name, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 44.sp, lineHeight = 46.sp)
                    Text(
                        city?.let { "${it.places.size} places" + if (it.mapFile in maps) " · offline map" else "" } ?: "Cepp is still packing for this one.",
                        color = Color.White.copy(alpha = 0.8f), fontSize = 14.sp, modifier = Modifier.padding(top = 6.dp),
                    )
                    Box(
                        Modifier.padding(top = 20.dp).fillMaxWidth().height(56.dp).clip(CircleShape)
                            .background(if (city != null) Color.White else Color.White.copy(alpha = 0.15f))
                            .clickable(enabled = city != null, role = Role.Button) {
                                vm.chooseCity(city!!)
                                onClose()
                            },
                        Alignment.Center,
                    ) {
                        Text(
                            if (city == null) "Coming soon" else if (city.id == vm.city.id) "You're here · continue" else "Explore",
                            color = if (city != null) Ink else Color.White.copy(alpha = 0.8f), fontSize = 16.sp, fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Label("Choose a city", 9.sp, Color.White, Modifier.background(Color.Black.copy(alpha = 0.4f), CircleShape).padding(12.dp, 8.dp))
            RoundButton(R.drawable.ic_close, "Close", Modifier.background(Color.Black.copy(alpha = 0.4f), CircleShape), tint = Color.White, border = Color.Transparent, onClick = onClose)
        }
        Row(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 18.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(pages) {
                Box(Modifier.size(6.dp).background(Color.White.copy(alpha = if (it == pager.currentPage) 1f else 0.35f), CircleShape))
            }
        }
    }
}
