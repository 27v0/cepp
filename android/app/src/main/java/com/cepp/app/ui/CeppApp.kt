package com.cepp.app.ui

import android.app.Activity
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.cepp.app.CeppViewModel
import com.cepp.app.R
import com.cepp.app.ui.theme.Ink
import com.cepp.app.ui.theme.Paper

const val HOME = "home"

private class Tab(val route: String, val label: String, val icon: Int)

private val tabs = listOf(
    Tab(HOME, "Home", R.drawable.ic_house),
    Tab("Map", "Map", R.drawable.ic_map),
    Tab("Friend", "Cepp", R.drawable.ic_cepp),
    Tab("Talk", "Talk", R.drawable.ic_languages),
    Tab("Local", "Local", R.drawable.ic_compass),
)

@Composable
fun CeppApp(vm: CeppViewModel) {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route ?: HOME
    val screen = entry?.arguments?.getString("name") ?: route

    // White status icons over the painted hero, dark ones on paper
    val view = LocalView.current
    SideEffect {
        val window = (view.context as Activity).window
        WindowCompat.getInsetsController(window, view).apply {
            isAppearanceLightStatusBars = screen != HOME && screen != "Discover" && screen != "SOS"
            isAppearanceLightNavigationBars = true
        }
        // let the paper show behind 3-button navigation instead of the system's white scrim
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
    }

    Box(Modifier.fillMaxSize().background(Paper).dotGrid()) {
        val ask: (String) -> Unit = { question ->
            vm.draft = question
            nav.open("Friend")
        }
        val home: () -> Unit = { nav.popBackStack() }
        NavHost(nav, startDestination = HOME) {
            composable(HOME) { HomeScreen(vm, onOpen = { nav.open(it) }, onAsk = ask) }
            composable("Friend") { FriendScreen(vm, home) }
            composable("Talk") { TalkScreen(vm) }
            composable("Local") { LocalScreen(vm.city, vm.here) { nav.open("SOS") } }
            composable("Discover") { DiscoverScreen(vm.city, vm.here, onClose = home, onMap = { nav.open("Map") }, onAsk = ask) }
            composable("Trip") {
                TripScreen(vm, onClose = home) { question, listText ->
                    nav.open("Friend")
                    vm.send(question, extra = listText)
                }
            }
            composable("SOS") { SosScreen(vm.city, vm.here, vm.accuracy, home) }
            composable("soon/{name}") { ComingNext(it.arguments?.getString("name").orEmpty(), home) }
        }
        // Keep scrolled content from showing through the system navigation buttons
        if (screen == "Talk" || screen == "Local") {
            Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().windowInsetsBottomHeight(WindowInsets.navigationBars).background(Paper))
        }
        // Full-screen screens have no dock, as in the PWA
        if (screen !in setOf("Friend", "Discover", "Trip", "SOS")) {
            Dock(screen, onSelect = { nav.open(it) }, Modifier.align(Alignment.BottomCenter))
        }
    }
}

private val built = setOf("Friend", "Talk", "Local", "Discover", "Trip", "SOS")

private fun NavHostController.open(name: String) {
    if (name == HOME) {
        popBackStack(HOME, inclusive = false)
    } else {
        navigate(if (name in built) name else "soon/$name") {
            popUpTo(HOME)
            launchSingleTop = true
        }
    }
}

/** Faint dot grid, like a device faceplate. */
private fun Modifier.dotGrid() = drawBehind {
    val step = 14.dp.toPx()
    var y = step / 2
    while (y < size.height) {
        var x = step / 2
        while (x < size.width) {
            drawCircle(Ink.copy(alpha = 0.07f), radius = 1.dp.toPx(), center = Offset(x, y))
            x += step
        }
        y += step
    }
}

/** The PWA's max(safe-area, 12px), plus breathing room so the dock never touches 3-button navigation. */
@Composable
fun dockBottomPadding() =
    maxOf(WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding() + 8.dp, 12.dp)

@Composable
private fun Dock(current: String, onSelect: (String) -> Unit, modifier: Modifier) {
    Row(
        modifier
            .padding(start = 16.dp, end = 16.dp, bottom = dockBottomPadding())
            .widthIn(max = 448.dp)
            .fillMaxWidth()
            .shadow(12.dp, CircleShape)
            .background(Ink, CircleShape)
            .padding(6.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        tabs.forEach { tab ->
            val active = tab.route == current
            val tint = if (active) Ink else Color.White.copy(alpha = 0.7f)
            Column(
                Modifier
                    .weight(1f)
                    .height(48.dp)
                    .clip(CircleShape)
                    .background(if (active) Paper else Color.Transparent)
                    .selectable(selected = active, role = Role.Tab) { onSelect(tab.route) },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Icon(painterResource(tab.icon), contentDescription = null, Modifier.size(18.dp), tint = tint)
                Label(tab.label, 9.sp, tint, Modifier.padding(top = 2.dp), bold = true)
            }
        }
    }
}

@Composable
private fun ComingNext(name: String, onBack: () -> Unit) {
    Box(Modifier.fillMaxSize().background(Paper).dotGrid()) {
        IconButton(onBack, Modifier.statusBarsPadding().padding(8.dp)) {
            Icon(painterResource(R.drawable.ic_close), contentDescription = "Back to Home", tint = Ink)
        }
        Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
            Label(name, 10.sp)
            Text("Coming next", fontSize = 28.sp, modifier = Modifier.padding(top = 8.dp))
        }
    }
}
