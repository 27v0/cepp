package com.cepp.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.clickable
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.CeppViewModel
import com.cepp.app.MapRoute
import com.cepp.app.data.placesIn
import com.cepp.app.Message
import com.cepp.app.R
import com.cepp.app.ai.Origin
import com.cepp.app.ui.theme.*
import java.util.Locale

private val defaultStarters = listOf(
    "Where do locals eat testi kebab?",
    "Best spot for sunrise balloons tomorrow?",
    "I have 3 hours, what should I see?",
    "Is Derinkuyu worth it with kids?",
)

/** The chat: composer above the dock. */
@Composable
fun FriendScreen(vm: CeppViewModel, onClose: () -> Unit, onPlanDay: () -> Unit, onShowOnMap: (MapRoute) -> Unit) {
    val listState = rememberLazyListState()
    val fresh = vm.messages.isEmpty() || vm.starters != null
    // The answer being waited for or revealed
    val writing = vm.thinking && vm.messages.lastOrNull()?.fromUser == false
    // bottom-anchored list: the growing answer stays in view; a new message jumps back down
    LaunchedEffect(vm.messages.size) { listState.scrollToItem(0) }
    val keyboard = WindowInsets.ime.getBottom(LocalDensity.current) > 0

    Column(Modifier.fillMaxSize().systemBarsPadding().imePadding().padding(horizontal = 16.dp)) {
        Row(Modifier.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            RoundButton(R.drawable.ic_close, "Close chat", Modifier.background(Color.White, CircleShape), onClick = onClose)
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Cepp in ${vm.city.name}", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                val last = vm.messages.lastOrNull { !it.fromUser }?.origin
                val device = vm.deviceAi
                OriginMeta(last ?: if (device?.startsWith("On-device") == true) Origin.ON_DEVICE else Origin.CLOUD, last?.label ?: device ?: "Cloud")
            }
            if (vm.messages.isEmpty()) Spacer(Modifier.size(44.dp))
            else RoundButton(R.drawable.ic_square_pen, "New conversation", Modifier.background(Color.White, CircleShape), onClick = vm::newChat)
        }

        if (fresh) {
            Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.Bottom) {
                PlanCard(onPlanDay)
                Label("Or just ask", 9.sp, modifier = Modifier.padding(top = 20.dp, bottom = 10.dp))
                (vm.starters ?: if (vm.city.id.startsWith("cappadocia")) defaultStarters else listOf("What should I see first in ${vm.city.name}?", "Where do locals eat in ${vm.city.name}?", "I have half a day, plan it for me")).chunked(2).forEach { pair ->
                    Row(
                        Modifier.padding(bottom = 8.dp).height(IntrinsicSize.Min),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        pair.forEach { q ->
                            Text(
                                q,
                                Modifier.weight(1f).fillMaxHeight().panel(RoundedCornerShape(18.dp))
                                    .clickable { vm.send(q) }.padding(horizontal = 14.dp, vertical = 12.dp),
                                fontSize = 13.sp,
                                lineHeight = 18.sp,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    }
                }
            }
        } else {
            LazyColumn(
                Modifier.weight(1f).fillMaxWidth(),
                state = listState,
                reverseLayout = true,
                verticalArrangement = Arrangement.spacedBy(24.dp, Alignment.Bottom),
                contentPadding = PaddingValues(vertical = 12.dp),
            ) {
                if (vm.thinking && !writing) item { Label("Thinking about ${vm.city.name}…", 10.sp) }
                items(vm.messages.asReversed()) { message ->
                    val stops = if (message.origin == null) emptyList() else remember(message, vm.city) { vm.city.placesIn(message.text) }
                    Bubble(message, stops.size) { onShowOnMap(MapRoute(if (stops.size > 1) "From our chat" else stops[0].name, stops)) }
                }
            }
        }

        if (!fresh) {
            Row(
                Modifier.padding(top = 4.dp).height(36.dp).panel(CircleShape).clickable(role = Role.Button, onClick = onPlanDay).padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(painterResource(R.drawable.ic_calendar_days), null, Modifier.size(14.dp), tint = Red)
                Text("Plan my day", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }
        // Composer
        val canSend = vm.draft.isNotBlank() && !vm.thinking
        Row(
            Modifier
                // the dock stays on this page; the keyboard covers it
                .padding(top = 8.dp, bottom = if (keyboard) 14.dp else 76.dp)
                .shadow(8.dp, RoundedCornerShape(26.dp))
                .panel(RoundedCornerShape(26.dp))
                .padding(6.dp),
            verticalAlignment = Alignment.Bottom,
        ) {
            BasicTextField(
                value = vm.draft,
                onValueChange = { vm.draft = it },
                textStyle = LocalTextStyle.current.copy(fontSize = 16.sp, color = Ink),
                maxLines = 5,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { vm.send(vm.draft) }),
                modifier = Modifier.weight(1f).padding(horizontal = 10.dp, vertical = 8.dp),
                decorationBox = { field ->
                    if (vm.draft.isEmpty()) {
                        Text("Ask about ${vm.city.name}…", color = Muted, fontSize = 16.sp)
                    }
                    field()
                },
            )
                Box(
                    Modifier
                        .size(40.dp)
                        .alpha(if (canSend) 1f else 0.25f)
                        .clip(CircleShape)
                        .background(Ink)
                        .clickable(enabled = canSend, role = Role.Button) { vm.send(vm.draft) },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(painterResource(R.drawable.ic_arrow_up), "Send", Modifier.size(20.dp), tint = Color.White)
                }
        }
    }
}

/** The way into the step-by-step planner: its own feature, not a chat mode. */
@Composable
private fun PlanCard(onClick: () -> Unit) {
    Row(
        Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(Ink)
            .clickable(role = Role.Button, onClick = onClick).padding(22.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Label("4 quick questions · works offline", 9.sp, Color.White.copy(alpha = 0.6f))
            Text("Plan my day", fontWeight = FontWeight.SemiBold, fontSize = 29.sp, color = Color.White, modifier = Modifier.padding(top = 6.dp))
            Text("A route with stops, times and drives, made for you.", fontSize = 13.sp, lineHeight = 18.sp, color = Color.White.copy(alpha = 0.7f))
        }
        Box(Modifier.padding(start = 12.dp).size(48.dp).background(Red, CircleShape), Alignment.Center) {
            Icon(painterResource(R.drawable.ic_arrow_up_right), null, Modifier.size(22.dp), tint = Color.White)
        }
    }
}

@Composable
private fun OriginMeta(origin: Origin, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        val led = when (origin) {
            Origin.ON_DEVICE -> Color(0xFF1FBF5B)
            Origin.CLOUD -> Color(0xFF1A73E8)
            Origin.CITY_FILE -> LedOff
        }
        Box(Modifier.size(7.dp).background(led, CircleShape))
        Label(text, 8.sp)
    }
}

@Composable
private fun Bubble(message: Message, places: Int, onShowOnMap: () -> Unit) {
    if (message.fromUser) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
            Text(
                message.text,
                Modifier
                    .widthIn(max = 300.dp)
                    .background(Ink, RoundedCornerShape(22.dp))
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                color = Color.White,
                fontSize = 15.sp,
                textAlign = TextAlign.Start,
            )
        }
    } else {
        Column(Modifier.fillMaxWidth().panel(RoundedCornerShape(22.dp)).padding(16.dp)) {
            if (message.deepPlan) Label("Day plan", 9.sp, Red, Modifier.padding(bottom = 8.dp))
            SelectionContainer { FormattedText(message.text) }
            if (places > 0) {
                Row(
                    Modifier.padding(top = 12.dp).height(36.dp).clip(CircleShape).border(1.dp, Rule, CircleShape)
                        .clickable(role = Role.Button, onClick = onShowOnMap).padding(horizontal = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(painterResource(R.drawable.ic_map), null, Modifier.size(14.dp), tint = Ink)
                    Text("Show ${if (places > 1) "$places places" else "it"} on the map", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            }
            message.origin?.let {
                Spacer(Modifier.height(12.dp))
                OriginMeta(it, "${it.label} · ${String.format(Locale.US, "%.1f", message.seconds)}s")
            }
        }
    }
}

/** The little Markdown the model actually uses: bullets, headings, bold, italic. */
@Composable
private fun FormattedText(text: String) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        text.split('\n').map { it.trim() }.filter { it.isNotEmpty() }.forEach { line ->
            val bullet = Regex("^[-*•]\\s+").find(line)
            val heading = line.startsWith("#")
            val body = inline(line.substring(bullet?.value?.length ?: 0).trimStart('#', ' '))
            Row {
                if (bullet != null) Text("•", color = Red, modifier = Modifier.padding(start = 4.dp, end = 8.dp))
                Text(body, fontSize = 15.sp, lineHeight = 23.sp, fontWeight = if (heading) FontWeight.SemiBold else null)
            }
        }
    }
}

private fun inline(line: String): AnnotatedString = buildAnnotatedString {
    var from = 0
    Regex("\\*\\*(.+?)\\*\\*|\\*(.+?)\\*").findAll(line).forEach { m ->
        append(line.substring(from, m.range.first))
        val bold = m.groups[1]
        val style = if (bold != null) SpanStyle(fontWeight = FontWeight.SemiBold) else SpanStyle(fontStyle = FontStyle.Italic)
        withStyle(style) { append(bold?.value ?: m.groupValues[2]) }
        from = m.range.last + 1
    }
    append(line.substring(from))
}
