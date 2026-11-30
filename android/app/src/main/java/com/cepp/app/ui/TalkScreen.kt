package com.cepp.app.ui

import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.Canvas
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.LocalTextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import kotlinx.coroutines.launch
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.CeppViewModel
import com.cepp.app.R
import com.cepp.app.ai.Translation
import com.cepp.app.ai.Reply
import android.os.Build
import androidx.compose.foundation.shape.RoundedCornerShape
import com.cepp.app.ui.theme.*
import java.util.Locale

/** Face-to-face conversation, phrasebook below the fold. */
@Composable
fun TalkScreen(vm: CeppViewModel) {
    val city = vm.city
    var flipped by rememberSaveable { mutableStateOf(true) }
    val speak = rememberSpeaker()
    val localLocale = localeFor(city.localLanguage)
    val placeNames = remember(city) { ArrayList(city.places.map { it.localName.substringBefore(" (") } + city.name) }
    // What the traveler says is shown and read to the local, and the other way round
    val submit = { text: String, fromTraveler: Boolean ->
        vm.translatePhrase(text, toLocal = fromTraveler) { speak(it.text, if (fromTraveler) localLocale else Locale.US) }
    }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val stage = maxHeight
        val scroll = rememberScrollState()
        val scope = rememberCoroutineScope()
        val phrasesAt = with(LocalDensity.current) { stage.roundToPx() }
        Column(Modifier.fillMaxSize().verticalScroll(scroll)) {
            Column(Modifier.height(stage)) {
                Half(
                    city.localLanguage,
                    localLocale,
                    if (city.localLanguage == "Turkish") "Merhaba! Konuşmak için mikrofona dokunun." else "Tap the mic and say something.",
                    vm.forLocal,
                    loading = vm.translating == true,
                    onReplay = { speak(it, localLocale) },
                    onSubmit = { submit(it, false) },
                    Modifier.weight(1f).background(Card).statusBarsPadding().rotate(if (flipped) 180f else 0f),
                    biasing = placeNames,
                )
                Row(
                    Modifier.fillMaxWidth().background(Ink).padding(horizontal = 16.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val last = vm.forTraveler ?: vm.forLocal
                    Column(Modifier.clickable(onClickLabel = "Show phrasebook", role = Role.Button) { scope.launch { scroll.animateScrollTo(phrasesAt) } }.padding(vertical = 6.dp)) {
                        Label("Phrasebook ↓", 10.sp, Color.White)
                        last?.let { Text(it.origin.label, color = Color.White.copy(alpha = 0.6f), fontFamily = SpaceMono, fontSize = 9.sp) }
                    }
                    Row(
                        Modifier.height(36.dp).clip(CircleShape).border(1.dp, Color.White.copy(alpha = 0.3f), CircleShape)
                            .toggleable(flipped, role = Role.Switch) { flipped = it }.padding(horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(painterResource(R.drawable.ic_refresh_ccw), null, Modifier.size(14.dp), tint = Color.White)
                        Label(if (flipped) "Top faces them" else "Top faces you", 9.sp, Color.White)
                    }
                }
                Half(
                    "English",
                    Locale.US,
                    "Tap the mic and say something.",
                    vm.forTraveler,
                    loading = vm.translating == false,
                    onReplay = { speak(it, Locale.US) },
                    onSubmit = { submit(it, true) },
                    Modifier.weight(1f).padding(bottom = dockBottomPadding() + 60.dp), // clear of the dock
                    idle = { FaceToFace() },
                    onReply = {
                        vm.answerWith(it)
                        speak(it.local, localLocale)
                    },
                    biasing = placeNames,
                )
            }

            Column(Modifier.padding(horizontal = 16.dp).padding(top = 48.dp, bottom = 100.dp + dockBottomPadding())) {
                Label("Works with zero signal", 10.sp)
                Text("Phrasebook", fontSize = 28.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
                city.phrases.forEach { phrase ->
                    Row(
                        Modifier.padding(bottom = 10.dp).fillMaxWidth().panel().clickable(onClickLabel = "Read aloud") { speak(phrase.local, localLocale) }.padding(18.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                    Column(Modifier.weight(1f)) {
                        Label(phrase.category, 8.sp, Red)
                        Text(phrase.english, fontSize = 13.sp, color = Muted, modifier = Modifier.padding(top = 6.dp))
                        Text(phrase.local, fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 2.dp))
                        Text(phrase.phonetic, fontFamily = SpaceMono, fontSize = 11.sp, color = Muted, modifier = Modifier.padding(top = 4.dp))
                    }
                        Box(Modifier.size(40.dp).background(Paper, CircleShape), Alignment.Center) {
                            Icon(painterResource(R.drawable.ic_volume_2), null, Modifier.size(18.dp), tint = Ink)
                        }
                    }
                }
            }
        }
    }
}

private fun localeFor(language: String): Locale = Locale.forLanguageTag(
    mapOf("Turkish" to "tr-TR", "Arabic" to "ar-JO", "English" to "en-US")[language] ?: "en-US",
)

/** The phone's own voice; silently does nothing if it has none for that language. */
@Composable
fun rememberSpeaker(): (String, Locale) -> Unit {
    val context = LocalContext.current
    val tts = remember { TextToSpeech(context.applicationContext) {} }
    DisposableEffect(tts) { onDispose { tts.shutdown() } }
    return { text, locale ->
        tts.language = locale
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "cepp")
    }
}

/** One speaker's side: they talk or type here, and read the other one's translation here. */
@Composable
private fun Half(
    language: String,
    locale: Locale,
    hint: String,
    heard: Translation?,
    loading: Boolean,
    onReplay: (String) -> Unit,
    onSubmit: (String) -> Unit,
    modifier: Modifier,
    idle: (@Composable () -> Unit)? = null,
    onReply: (Reply) -> Unit = {},
    biasing: ArrayList<String> = arrayListOf(),
) {
    val focus = LocalFocusManager.current
    val context = LocalContext.current
    var typed by rememberSaveable { mutableStateOf("") }
    val listen = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let {
            typed = it
            onSubmit(it)
        }
    }
    val send = {
        focus.clearFocus()
        onSubmit(typed)
    }
    Column(modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 16.dp), verticalArrangement = Arrangement.SpaceBetween) {
        Label(language, 10.sp)
        Box(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()), Alignment.CenterStart) {
            when {
                loading -> Text("Translating…", color = Muted, fontSize = 14.sp)
                heard != null -> Column(Modifier.clickable(onClickLabel = "Read aloud") { onReplay(heard.text) }) {
                    val size = if (heard.replies.isEmpty()) 28 else 20
                    Text(heard.text, fontSize = size.sp, lineHeight = (size + 4).sp, fontWeight = FontWeight.SemiBold)
                    if (heard.phonetic.isNotEmpty()) {
                        Text("[${heard.phonetic}]", fontFamily = SpaceMono, fontSize = 12.sp, color = Muted, modifier = Modifier.padding(top = 4.dp))
                    }
                    heard.replies.forEach { reply ->
                        Text(
                            reply.english,
                            Modifier.padding(top = 6.dp).clip(RoundedCornerShape(18.dp)).background(Ink)
                                .clickable(onClickLabel = "Say this", role = Role.Button) { onReply(reply) }
                                .padding(horizontal = 14.dp, vertical = 8.dp),
                            color = Color.White,
                            fontSize = 13.sp,
                        )
                    }
                }
                idle != null -> idle()
                else -> Text(hint, fontWeight = FontWeight.SemiBold, fontSize = 22.sp, lineHeight = 26.sp, color = Muted)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(
                Modifier.size(56.dp).clip(CircleShape).background(Ink).clickable(role = Role.Button) {
                    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale.toLanguageTag())
                    // Android 13+: hint the names the recognizer would otherwise miss
                    if (Build.VERSION.SDK_INT >= 33) intent.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, biasing)
                    try {
                        listen.launch(intent)
                    } catch (e: ActivityNotFoundException) {
                        Toast.makeText(context, "This phone has no speech recognition. Type instead.", Toast.LENGTH_SHORT).show()
                    }
                },
                Alignment.Center,
            ) {
                Icon(painterResource(R.drawable.ic_mic), "Speak $language", Modifier.size(20.dp), tint = Color.White)
            }
            BasicTextField(
                value = typed,
                onValueChange = { typed = it },
                singleLine = true,
                textStyle = LocalTextStyle.current.copy(fontSize = 14.sp, color = Ink),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { send() }),
                modifier = Modifier.weight(1f),
                decorationBox = { field ->
                    Box(Modifier.height(48.dp).background(Paper, CircleShape).padding(horizontal = 16.dp), Alignment.CenterStart) {
                        if (typed.isEmpty()) Text("or type in $language", color = Muted, fontSize = 14.sp)
                        field()
                    }
                },
            )
            RoundButton(R.drawable.ic_send, "Translate", border = Ink) { send() }
        }
    }
}

/** The whole idea in one picture: two people, one phone between them. */
@Composable
private fun FaceToFace() {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Canvas(Modifier.size(220.dp, 92.dp)) {
            val u = size.width / 220f
            fun person(x: Float, color: Color) {
                drawCircle(color, 15 * u, Offset(x * u, 28 * u))
                drawArc(color, 180f, 180f, true, Offset((x - 27) * u, 50 * u), Size(54 * u, 60 * u))
            }
            fun bubble(x: Float, color: Color) {
                drawRoundRect(color, Offset(x * u, 4 * u), Size(32 * u, 20 * u), CornerRadius(10 * u))
                repeat(3) { drawCircle(Color.White, 2 * u, Offset((x + 9 + it * 7) * u, 14 * u)) }
            }
            person(30f, Ink)
            person(190f, Red)
            bubble(48f, Ink)
            bubble(140f, Red)
            // the phone on its side, half for each
            drawRoundRect(Ink, Offset(82 * u, 52 * u), Size(56 * u, 30 * u), CornerRadius(7 * u))
            drawRect(Color.White, Offset(87 * u, 55 * u), Size(22 * u, 24 * u))
            drawRect(Red, Offset(111 * u, 55 * u), Size(22 * u, 24 * u))
        }
        Text("Put the phone between you", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
        Text("Each of you taps the mic on your own half.", fontSize = 13.sp, color = Muted)
    }
}
