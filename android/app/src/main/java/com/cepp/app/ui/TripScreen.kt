package com.cepp.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.CeppViewModel
import com.cepp.app.R
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import com.cepp.app.data.CityList
import com.cepp.app.data.PlanPrefs
import com.cepp.app.data.parseForecast
import com.cepp.app.data.planContext
import com.cepp.app.data.weatherWord
import com.cepp.app.data.TripItem
import com.cepp.app.data.tripItems
import com.cepp.app.ui.theme.*

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TripScreen(vm: CeppViewModel, onClose: () -> Unit, onPlan: (question: String, listText: String) -> Unit) {
    val list = vm.list
    val items = vm.city.tripItems(list)
    val count = items.count { it.key in vm.done }
    var picking by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf(false) }
    var planning by remember { mutableStateOf(false) }
    var wrapping by remember { mutableStateOf(false) }
    val notIn = vm.city.tripItems(CityList("", "", vm.pool.filter { it !in list.ids }))

    Column(Modifier.fillMaxSize().systemBarsPadding()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
            Row(Modifier.padding(top = 16.dp)) {
                Column(Modifier.weight(1f)) {
                    Box {
                        Row(
                            Modifier.height(32.dp).panel(CircleShape).clickable { picking = true }.padding(horizontal = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Label(list.title, 10.sp, Ink)
                            Icon(painterResource(R.drawable.ic_chevron_down), null, Modifier.size(14.dp), tint = Ink)
                        }
                        DropdownMenu(picking, onDismissRequest = { picking = false }) {
                            vm.lists.forEach { l ->
                                DropdownMenuItem(text = { Text(l.title) }, onClick = { vm.choose(l.id); picking = false })
                            }
                        }
                    }
                    Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.Bottom) {
                        Text("$count", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 56.sp)
                        Text("/${items.size}", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 28.sp, color = Muted, modifier = Modifier.padding(bottom = 8.dp))
                    }
                    Text(list.blurb, fontSize = 14.sp, color = Color(0xFF4A4A47))
                }
                RoundButton(
                    if (editing) R.drawable.ic_check else R.drawable.ic_square_pen,
                    if (editing) "Done editing" else "Edit list",
                    Modifier.padding(end = 8.dp).background(Card, CircleShape),
                ) { editing = !editing }
                RoundButton(R.drawable.ic_close, "Close list", Modifier.background(Card, CircleShape), onClick = onClose)
            }
            FlowRow(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                // fills from the start, whichever row was ticked
                items.indices.forEach { Box(Modifier.size(10.dp).background(if (it < count) Red else Rule, CircleShape)) }
            }
            listOf("Things to do" to false, "Places to see" to true).forEach { (heading, places) ->
                val group = items.filter { it.isPlace == places }
                if (group.isNotEmpty()) Label(heading, 10.sp, modifier = Modifier.padding(top = 32.dp))
                group.forEachIndexed { i, item ->
                    Spacer(Modifier.height(if (i == 0) 10.dp else 8.dp))
                    if (editing) EditRow(item, "Remove") { vm.edit(item.key.substringAfter(':'), add = false) }
                    else TripRow(item, item.key in vm.done) { vm.toggle(item.key) }
                }
            }
            if (editing && notIn.isNotEmpty()) {
                Label("Add to this list", 10.sp, modifier = Modifier.padding(top = 32.dp))
                notIn.forEach { item -> Spacer(Modifier.height(8.dp)); EditRow(item, "Add") { vm.edit(item.key.substringAfter(':'), add = true) } }
            }
            Spacer(Modifier.height(24.dp))
        }
        Row(Modifier.padding(20.dp, 12.dp, 20.dp, 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                Modifier.weight(1f).height(56.dp).clip(CircleShape).background(Ink)
                    .clickable(enabled = items.isNotEmpty(), role = Role.Button) { planning = true },
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(painterResource(R.drawable.ic_cepp), null, Modifier.size(20.dp), tint = Color.White)
                Text("Plan it with Cepp", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 8.dp))
            }
            Column(
                Modifier.height(56.dp).panel(CircleShape).clickable(enabled = count > 0, role = Role.Button) { wrapping = true }.padding(horizontal = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Icon(painterResource(R.drawable.ic_sparkles), null, Modifier.size(18.dp), tint = if (count > 0) Red else Muted)
                Label("My recap", 7.sp)
            }
        }
    }

    if (wrapping) Wrapped(vm, items) { wrapping = false }

    if (planning) {
        PlanSheet(list.title, items.size, onDismiss = { planning = false }) { prefs ->
            planning = false
            val days = vm.forecast?.let { parseForecast(it.body) }?.days.orEmpty()
                .map { "- ${it.date}: ${weatherWord(it.code).lowercase()}, ${it.min}–${it.max}°C" }
            val open = items.filter { it.key !in vm.done }.ifEmpty { items }
            val loves = if (prefs.likes.isEmpty()) "" else ", I love ${prefs.likes.joinToString(", ").lowercase()}"
            onPlan(
                "Plan my \"${list.title}\" list: ${prefs.days} ${if (prefs.days == 1) "day" else "days"}, ${if (prefs.packed) "packed" else "relaxed"} pace$loves.",
                vm.city.planContext(open, prefs, vm.here, vm.legs, days),
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
private fun PlanSheet(title: String, stops: Int, onDismiss: () -> Unit, onPlan: (PlanPrefs) -> Unit) {
    var prefs by remember { mutableStateOf(PlanPrefs()) }
    ModalBottomSheet(onDismiss, containerColor = Paper, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 20.dp)) {
            Label("Plan $title · $stops stops", 10.sp)
            Text("How long, how fast, what do you love?", fontWeight = FontWeight.SemiBold, fontSize = 26.sp, lineHeight = 28.sp, modifier = Modifier.padding(top = 4.dp))
            Label("Days", 9.sp, modifier = Modifier.padding(top = 20.dp, bottom = 8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (1..4).forEach { d -> Chip("$d", prefs.days == d, Modifier.weight(1f)) { prefs = prefs.copy(days = d) } }
            }
            Label("Pace", 9.sp, modifier = Modifier.padding(top = 20.dp, bottom = 8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip("Relaxed", !prefs.packed, Modifier.weight(1f)) { prefs = prefs.copy(packed = false) }
                Chip("Packed", prefs.packed, Modifier.weight(1f)) { prefs = prefs.copy(packed = true) }
            }
            Label("You love", 9.sp, modifier = Modifier.padding(top = 20.dp, bottom = 8.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Food", "History", "Views", "Walks", "Photos", "Wine").forEach { like ->
                    val on = like in prefs.likes
                    Chip(like, on, color = Red) { prefs = prefs.copy(likes = if (on) prefs.likes - like else prefs.likes + like) }
                }
            }
            Text("Cepp orders your stops by real road distance, adds the saved forecast and builds the days.", fontSize = 12.sp, color = Muted, modifier = Modifier.padding(top = 20.dp))
            Box(
                Modifier.padding(top = 16.dp).fillMaxWidth().height(56.dp).clip(CircleShape).background(Ink)
                    .clickable(role = Role.Button) { onPlan(prefs) },
                Alignment.Center,
            ) { Text("Make my plan", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
        }
    }
}

@Composable
private fun EditRow(item: TripItem, action: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().panel(RoundedCornerShape(18.dp)).padding(12.dp, 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        item.image?.let { AssetImage(it, Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)), maxWidthPx = 160) }
        Text(item.title, Modifier.weight(1f), fontSize = 15.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold)
        Chip(action, action == "Add", onClick = onClick)
    }
}

@Composable
private fun TripRow(item: TripItem, done: Boolean, onToggle: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().panel(RoundedCornerShape(18.dp)).toggleable(done, role = Role.Checkbox) { onToggle() }.padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            Modifier.size(20.dp).background(if (done) Red else Color.Transparent, CircleShape).border(1.dp, if (done) Red else Muted, CircleShape),
            Alignment.Center,
        ) {
            if (done) Icon(painterResource(R.drawable.ic_check), null, Modifier.size(12.dp), tint = Color.White)
        }
        item.image?.let { AssetImage(it, Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)), maxWidthPx = 160) }
        Column(Modifier.weight(1f)) {
            Text(
                item.title, fontSize = 15.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold,
                color = if (done) Muted else Ink, textDecoration = if (done) TextDecoration.LineThrough else null,
            )
            Text(item.detail, fontSize = 12.sp, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}
