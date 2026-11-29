package com.cepp.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import kotlin.math.abs
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.Velocity
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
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
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.drawscope.translate
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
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
import com.cepp.app.MapRoute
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
    val pager = rememberPagerState { tabs.size }
    val screen = entry?.arguments?.getString("name") ?: if (route == HOME) tabs[pager.currentPage].route else route

    // White status icons over the painted hero, dark ones on paper
    val view = LocalView.current
    SideEffect {
        val window = (view.context as Activity).window
        WindowCompat.getInsetsController(window, view).apply {
            isAppearanceLightStatusBars = screen != HOME && screen != "Discover" && screen != "SOS" && screen != "Cities"
            isAppearanceLightNavigationBars = true
        }
        // let the paper show behind 3-button navigation instead of the system's white scrim
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
    }

    BoxWithConstraints(Modifier.fillMaxSize().background(Paper).logoPattern()) {
        val scope = rememberCoroutineScope()
        val open: (String) -> Unit = { name ->
            val page = tabs.indexOfFirst { it.route == name }
            if (page < 0) {
                nav.open(name)
            } else {
                // slide between tabs; from a full-screen page just land there under its own transition
                val onTabs = route == HOME
                nav.popBackStack(HOME, inclusive = false)
                scope.launch { if (onTabs) pager.animateScrollToPage(page, animationSpec = tween(320)) else pager.scrollToPage(page) }
            }
        }
        val ask: (String) -> Unit = { question ->
            vm.draft = question
            open("Friend")
        }
        val back: () -> Unit = { nav.popBackStack() }
        // The home doesn't scroll, so the first swipe up pulls the Discover feed in from below
        val pull = remember { Animatable(0f) }
        val height = constraints.maxHeight.toFloat()
        val threshold = with(LocalDensity.current) { 110.dp.toPx() }
        val swipe = remember(height) {
            object : NestedScrollConnection {
                private fun drag(dy: Float) {
                    scope.launch { pull.snapTo((pull.value - dy).coerceIn(0f, height)) }
                }

                override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                    if (pull.value <= 0f || available.y <= 0f) return Offset.Zero
                    drag(available.y)
                    return Offset(0f, available.y)
                }

                override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                    if (source != NestedScrollSource.UserInput || available.y >= 0f) return Offset.Zero
                    drag(available.y)
                    return Offset(0f, available.y)
                }

                override suspend fun onPreFling(available: Velocity): Velocity {
                    if (pull.value <= 0f) return Velocity.Zero
                    val open = pull.value > threshold
                    scope.launch {
                        pull.animateTo(if (open) height else 0f, tween(280))
                        if (open) {
                            nav.open("Discover")
                            delay(100) // keep the cover up until the feed has drawn
                            pull.snapTo(0f)
                        }
                    }
                    return available
                }
            }
        }
        NavHost(
            nav,
            startDestination = HOME,
            enterTransition = { slideInHorizontally(tween(320)) { it } },
            exitTransition = { slideOutHorizontally(tween(320)) { -it } },
            popEnterTransition = { slideInHorizontally(tween(320)) { -it } },
            popExitTransition = { slideOutHorizontally(tween(320)) { it } },
        ) {
            composable(HOME, exitTransition = { if (targetState.destination.route == "Discover") ExitTransition.None else slideOutHorizontally(tween(320)) { -it } }) {
                BackHandler(pager.currentPage != 0) { open(HOME) }
                // The dock's tabs also swipe sideways; not from the map, which needs the drag to pan
                HorizontalPager(pager, userScrollEnabled = tabs[pager.currentPage].route != "Map") { page ->
                    when (tabs[page].route) {
                        HOME -> Box(Modifier.nestedScroll(swipe)) { HomeScreen(vm, onOpen = open, onAsk = ask) }
                        "Map" -> MapScreen(vm, ask)
                        "Friend" -> FriendScreen(vm, { open(HOME) }, onPlanDay = { nav.open("Plan") }) { route ->
                            vm.mapRoute = route
                            open("Map")
                        }
                        "Talk" -> NavBarBacked { TalkScreen(vm) }
                        else -> NavBarBacked { LocalScreen(vm) { nav.open("SOS") } }
                    }
                }
            }
            composable("Cities") { CityScreen(vm, back) }
            composable("Plan") {
                PlanScreen(vm, onClose = back, onMap = { route ->
                    vm.mapRoute = route
                    open("Map")
                }) { question, context ->
                    open("Friend")
                    vm.send(question, extra = context)
                }
            }
            composable("Discover", enterTransition = { EnterTransition.None }) {
                DiscoverScreen(vm.city, vm.here, onClose = back, onAsk = ask, onMap = { place ->
                    vm.mapRoute = MapRoute(place.name, listOf(place))
                    open("Map")
                }) { seen ->
                    vm.openStarters(seen)
                    open("Friend")
                }
            }
            composable("Trip") {
                TripScreen(vm, onClose = back) { question, listText ->
                    open("Friend")
                    vm.send(question, extra = listText)
                }
            }
            composable("SOS") { SosScreen(vm, back) }
            composable("soon/{name}") { ComingNext(it.arguments?.getString("name").orEmpty(), back) }
        }
        // Full-screen screens have no dock; between tabs it sinks away as the Cepp page slides in
        val friend = tabs.indexOfFirst { it.route == "Friend" }
        val resting = pager.settledPage == friend && pager.currentPage == friend && !pager.isScrollInProgress
        if (route == HOME && !resting) {
            val position = { pager.currentPage + pager.currentPageOffsetFraction }
            Dock(
                screen, position, onSelect = open,
                Modifier.align(Alignment.BottomCenter).graphicsLayer {
                    translationY = (1f - abs(position() - friend).coerceAtMost(1f)) * size.height * 1.5f
                },
            )
        }
        // Cover that follows the finger, drawn above the dock
        val first = vm.city.places.firstOrNull { it.image != null }?.image
        if (first != null) {
            val pulling by remember { derivedStateOf { pull.value > 0f } }
            if (pulling) {
                Box(Modifier.fillMaxSize().offset { IntOffset(0, (height - pull.value).toInt()) }.background(Color.Black)) {
                    AssetImage(first, Modifier.fillMaxSize())
                }
            }
        }
    }
}

private val built = setOf("Discover", "Trip", "SOS", "Plan", "Cities")

private fun NavHostController.open(name: String) {
    navigate(if (name in built) name else "soon/$name") {
        popUpTo(HOME)
        launchSingleTop = true
    }
}

/** Our mark, upright and faint, in rows that step sideways so it runs diagonally. */
@Composable
private fun Modifier.logoPattern(): Modifier {
    val logo = painterResource(R.drawable.ic_cepp)
    val grain = remember { ShaderBrush(ImageShader(paperGrain().asImageBitmap(), TileMode.Repeated, TileMode.Repeated)) }
    return drawBehind {
        drawRect(grain)
        val mark = Size(32.dp.toPx(), 36.8.dp.toPx())
        val dx = 80.dp.toPx()
        val dy = 60.dp.toPx()
        val tint = ColorFilter.tint(Ink)
        var row = 0
        while (row * dy < size.height) {
            var x = (row * dx * 0.375f) % dx - dx
            while (x < size.width) {
                translate(x, row * dy) { with(logo) { draw(mark, alpha = 0.06f, colorFilter = tint) } }
                x += dx
            }
            row++
        }
    }
}

/** The PWA's max(safe-area, 12px), plus breathing room so the dock never touches 3-button navigation. */
@Composable
fun dockBottomPadding() =
    maxOf(WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding() + 8.dp, 12.dp)

@Composable
private fun Dock(current: String, position: () -> Float, onSelect: (String) -> Unit, modifier: Modifier) {
    Row(
        modifier
            .padding(start = 16.dp, end = 16.dp, bottom = dockBottomPadding())
            .widthIn(max = 448.dp)
            .fillMaxWidth()
            .shadow(12.dp, CircleShape)
            .background(Ink, CircleShape)
            .padding(6.dp)
            // one highlight that slides with the pages
            .drawBehind {
                val gap = 4.dp.toPx()
                val width = (size.width - gap * (tabs.size - 1)) / tabs.size
                drawRoundRect(Paper, Offset(position() * (width + gap), 0f), Size(width, size.height), CornerRadius(size.height / 2))
            },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        tabs.forEachIndexed { i, tab ->
            val active = tab.route == current
            // colour follows the sliding highlight, so it never flips ahead of or behind it
            val tint = lerp(Ink, Color.White.copy(alpha = 0.7f), abs(position() - i).coerceAtMost(1f))
            Column(
                Modifier
                    .weight(1f)
                    .height(48.dp)
                    .clip(CircleShape)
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

/** Keeps scrolled content from showing through the system navigation buttons. */
@Composable
private fun NavBarBacked(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize()) {
        content()
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().windowInsetsBottomHeight(WindowInsets.navigationBars).background(Paper))
    }
}

@Composable
private fun ComingNext(name: String, onBack: () -> Unit) {
    Box(Modifier.fillMaxSize().background(Paper).logoPattern()) {
        IconButton(onBack, Modifier.statusBarsPadding().padding(8.dp)) {
            Icon(painterResource(R.drawable.ic_close), contentDescription = "Back to Home", tint = Ink)
        }
        Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
            Label(name, 10.sp)
            Text("Coming next", fontSize = 28.sp, modifier = Modifier.padding(top = 8.dp))
        }
    }
}
