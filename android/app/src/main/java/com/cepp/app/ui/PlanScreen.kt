package com.cepp.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.CeppViewModel
import com.cepp.app.MapRoute
import com.cepp.app.R
import com.cepp.app.data.*
import com.cepp.app.ui.theme.*

private class Option(val title: String, val note: String, val value: Int)

private val lengths = listOf(Option("A few hours", "About 3 hours", 3), Option("Half a day", "About 5 hours", 5), Option("The whole day", "About 9 hours", 9))
private val starts = listOf(Option("Morning", "Start at 09:00", 9), Option("Midday", "Start at 12:00", 12), Option("Afternoon", "Start at 15:00", 15))
private val legsOptions = listOf(Option("Happy to hike", "Valley trails are welcome", 0), Option("Take it easy", "No hiking; kids or tired legs", 1))
private val likeNotes = listOf("Cave churches, underground cities", "Panoramas and sunsets", "Valleys and trails", "A proper local meal or tasting")
private val questions = listOf("How much time do you have?", "When do you set off?", "What do you love?", "How are your legs?")

private fun clockText(minutes: Int) = "%02d:%02d".format(minutes / 60 % 24, minutes % 60)

/** One question per screen, then the route. */
@Composable
fun PlanScreen(vm: CeppViewModel, onClose: () -> Unit, onMap: (MapRoute) -> Unit, onAsk: (question: String, context: String) -> Unit) {
    var step by rememberSaveable { mutableIntStateOf(0) }
    var hours by rememberSaveable { mutableIntStateOf(5) }
    var startHour by rememberSaveable { mutableIntStateOf(9) }
    var likes by rememberSaveable { mutableStateOf("") }
    var easy by rememberSaveable { mutableStateOf(false) }
    val liked = likes.split(',').filter { it.isNotEmpty() }.toSet()
    val done = step == questions.size
    BackHandler(step > 0) { step-- }

    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 20.dp)) {
        Row(Modifier.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            RoundButton(R.drawable.ic_close, "Close planner", onClick = onClose)
            Row(Modifier.weight(1f).height(4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                questions.indices.forEach { Box(Modifier.weight(1f).fillMaxHeight().background(if (it < step) Red else Rule, CircleShape)) }
            }
            Label("Plan my day", 9.sp)
        }

        if (!done) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                Text(questions[step], fontWeight = FontWeight.SemiBold, fontSize = 34.sp, lineHeight = 37.sp, modifier = Modifier.padding(top = 24.dp, bottom = 24.dp))
                when (step) {
                    0 -> lengths.forEach { o -> Answer(o.title, o.note, hours == o.value) { hours = o.value; step++ } }
                    1 -> starts.forEach { o -> Answer(o.title, o.note, startHour == o.value) { startHour = o.value; step++ } }
                    2 -> dayLikes.forEachIndexed { i, like ->
                        Answer(like, likeNotes[i], like in liked) { likes = (if (like in liked) liked - like else liked + like).joinToString(",") }
                    }
                    else -> legsOptions.forEach { o -> Answer(o.title, o.note, easy == (o.value == 1)) { easy = o.value == 1; step++ } }
                }
            }
            Row(Modifier.padding(vertical = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (step > 0) BigButton("Back", Modifier.weight(1f), filled = false) { step-- }
                // single-choice steps advance on tap; only the multi-choice one needs a button
                if (step == 2) BigButton(if (liked.isEmpty()) "Surprise me" else "Next", Modifier.weight(2f)) { step++ }
            }
        } else {
            val stops = remember(vm.city, hours, startHour, likes, easy) {
                vm.city.dayRoute(DayPrefs(hours, startHour, liked, easy), vm.here, vm.legs)
            }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                Text("Your day", fontWeight = FontWeight.SemiBold, fontSize = 34.sp, modifier = Modifier.padding(top = 16.dp))
                if (stops.isEmpty()) {
                    Text("Nothing fits those answers. Try more time.", color = Muted, fontSize = 15.sp)
                } else {
                    Label("${stops.size} stops · until ${clockText(stops.last().arrive + stops.last().stay)} · ~${stops.sumOf { it.drive }} min driving", 9.sp, modifier = Modifier.padding(bottom = 20.dp))
                }
                stops.forEachIndexed { i, stop ->
                    Label((if (i == 0) "From the start · " else "") + "~${stop.drive} min drive", 8.sp, modifier = Modifier.padding(start = 8.dp, top = 8.dp, bottom = 8.dp))
                    Row(Modifier.fillMaxWidth().panel().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        stop.place.image?.let { AssetImage(it, Modifier.size(64.dp).clip(RoundedCornerShape(14.dp)), maxWidthPx = 200) }
                        Column(Modifier.weight(1f)) {
                            Text("${clockText(stop.arrive)} – ${clockText(stop.arrive + stop.stay)}", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 15.sp, color = Red)
                            Text(stop.place.name, fontSize = 15.sp, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold)
                            Text(stop.place.tip.ifEmpty { stop.place.summary }, fontSize = 12.sp, lineHeight = 17.sp, color = Muted, maxLines = 2)
                        }
                    }
                }
                if (stops.isNotEmpty()) Text("Times are estimates from the city file and road distances. Check opening hours.", fontSize = 12.sp, color = Muted, modifier = Modifier.padding(vertical = 14.dp))
            }
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (stops.isNotEmpty()) BigButton("Show on map", Modifier.weight(1f)) { onMap(MapRoute("Your day", stops.map { it.place })) }
                BigButton("Start over", Modifier.weight(1f), filled = false) { step = 0 }
            }
            if (stops.isNotEmpty()) {
                BigButton("Ask Cepp about this day", Modifier.fillMaxWidth().padding(top = 8.dp), filled = false) {
                    val plan = stops.joinToString("\n") { "- ${clockText(it.arrive)} ${it.place.name} (${it.stay} min, ${it.drive} min drive before). Tip: ${it.place.tip.take(120)}" }
                    onAsk("Walk me through my day plan and what to watch out for.", "THE TRAVELER'S PLAN (keep these stops and times):\n$plan")
                }
            }
            Spacer(Modifier.height(14.dp))
        }
    }
}

@Composable
private fun Answer(title: String, note: String, on: Boolean, onClick: () -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Row(
        Modifier.padding(bottom = 10.dp).fillMaxWidth().panel(shape).then(if (on) Modifier.border(2.dp, Ink, shape) else Modifier)
            .selectable(on, role = Role.Button, onClick = onClick).padding(20.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Text(note, fontSize = 13.sp, color = Muted)
        }
        Icon(painterResource(R.drawable.ic_check), null, Modifier.size(18.dp).alpha(if (on) 1f else 0f), tint = Red)
    }
}

@Composable
private fun BigButton(text: String, modifier: Modifier, filled: Boolean = true, onClick: () -> Unit) {
    Box(
        modifier.height(52.dp).clip(CircleShape).background(if (filled) Ink else Card).border(1.dp, if (filled) Ink else Rule, CircleShape)
            .clickable(role = Role.Button, onClick = onClick),
        Alignment.Center,
    ) {
        Text(text, color = if (filled) Color.White else Ink, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
    }
}
