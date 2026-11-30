package com.cepp.app

import com.cepp.app.ai.starterTemplates
import com.cepp.app.ai.startersFor
import com.cepp.app.ai.pickPlaces
import android.util.Log
import com.cepp.app.ai.describeLocation
import com.cepp.app.ai.suggestNow
import com.cepp.app.data.*
import kotlinx.coroutines.CancellationException
import java.time.LocalTime
import android.Manifest
import android.annotation.SuppressLint
import android.app.Application
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.core.location.LocationListenerCompat
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.cepp.app.ai.Origin
import com.cepp.app.ai.askFriend
import com.cepp.app.ai.Translation
import com.cepp.app.ai.Reply
import com.cepp.app.ai.prepareOnDevice
import com.cepp.app.ai.translate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch

data class Message(
    val fromUser: Boolean,
    val text: String,
    val origin: Origin? = null,
    val seconds: Float = 0f,
    val deepPlan: Boolean = false,
)

/** What the map is drawing: a themed route, one place, or an AI pick (origin set). */
data class MapRoute(val title: String, val stops: List<Place>, val note: String = "", val origin: Origin? = null)

class CeppViewModel(app: Application) : AndroidViewModel(app) {
    // shortcut: three small files parsed on the main thread; move off it if the list grows
    val cities: List<City> = listOf("cappadocia.md", "cities/petra.md", "cities/zion.md")
        .map { path -> parseCity(app.assets.open(path).bufferedReader().use { it.readText() }) }
    private val prefs = app.getSharedPreferences("cepp", Context.MODE_PRIVATE)
    var city by mutableStateOf(cities.find { it.id == prefs.getString("city", null) } ?: cities.first())
        private set
    val legs: Map<String, Leg> = parseLegs(app.assets.open("map/roads.json").bufferedReader().use { it.readText() })

    fun chooseCity(next: City, byHand: Boolean = true) {
        if (byHand) prefs.edit().putString("city", next.id).apply()
        if (next.id == city.id) return
        newChat()
        draft = ""
        starters = null
        mapRoute = null
        forLocal = null
        forTraveler = null
        suggestion = null
        city = next
        mine = savedMine()
        loadTools()
    }

    // Chat. shortcut: history lives as long as the process; persist it when the app needs it across launches
    val messages = mutableStateListOf<Message>()
    var thinking by mutableStateOf(false)
        private set
    var draft by mutableStateOf("")
    private var job: Job? = null

    var deviceAi by mutableStateOf<String?>(null)
        private set

    /** Set after the Discover feed: the chat opens on starter questions even if there is history. */
    var starters by mutableStateOf<List<String>?>(null)
    private var startersJob: Job? = null

    fun openStarters(seen: List<Place>) {
        startersJob?.cancel()
        val templates = starterTemplates(seen.map { it.name })
        starters = templates.ifEmpty { null }
        if (seen.isNotEmpty()) startersJob = viewModelScope.launch {
            startersFor(city, seen)?.let { if (starters != null) starters = it }
        }
    }

    var mapRoute by mutableStateOf<MapRoute?>(null)
    var mapAsking by mutableStateOf(false)
        private set

    fun askMap(request: String) {
        if (mapAsking) return
        mapAsking = true
        viewModelScope.launch {
            try {
                val pick = pickPlaces(city, request, here)
                mapRoute = MapRoute(request, pick.places, pick.note, pick.origin)
            } finally {
                mapAsking = false
            }
        }
    }

    fun send(question: String, deepPlan: Boolean = false, extra: String? = null) {
        val text = question.trim()
        if (text.isEmpty() || thinking) return
        val history = messages.map { it.fromUser to it.text }
        starters = null
        messages.add(Message(true, text))
        draft = ""
        thinking = true
        job = viewModelScope.launch {
            val start = System.currentTimeMillis()
            val answer = askFriend(city, text, history, deepPlan, extra)
            val full = Message(false, answer.text, answer.origin, (System.currentTimeMillis() - start) / 1000f, deepPlan)
            // reveal word by word (about 2 s at most); origin and map button arrive with the last one
            val words = Regex("\\S+\\s*").findAll(full.text).map { it.range.last + 1 }.toList()
            messages.add(full.copy(text = "", origin = null))
            val step = maxOf(1, words.size / 60)
            for (i in step - 1 until words.size step step) {
                messages[messages.lastIndex] = full.copy(text = full.text.take(words[i]), origin = null)
                delay(33)
            }
            messages[messages.lastIndex] = full
            thinking = false
        }
    }

    fun newChat() {
        job?.cancel()
        thinking = false
        messages.clear()
    }

    // Face-to-face translation, one slot per speaker
    var translating by mutableStateOf<Boolean?>(null)
        private set
    var forLocal by mutableStateOf<Translation?>(null)
        private set
    var forTraveler by mutableStateOf<Translation?>(null)
        private set

    fun translatePhrase(phrase: String, toLocal: Boolean, spoken: (Translation) -> Unit) {
        if (phrase.isBlank() || translating != null) return
        translating = toLocal
        viewModelScope.launch {
            val result = translate(city, phrase.trim(), toLocal)
            if (toLocal) forLocal = result else forTraveler = result
            translating = null
            spoken(result)
        }
    }

    /** A suggested answer: shown to the local as if the traveler had said it. No second model call. */
    fun answerWith(reply: Reply) {
        val heard = forTraveler ?: return
        forLocal = Translation(reply.local, "", heard.origin)
        forTraveler = heard.copy(replies = emptyList())
    }

    // GPS: satellite based, works with no signal
    var here by mutableStateOf<LatLng?>(null)
        private set
    var accuracy by mutableStateOf(0f)
        private set
    private val locations = app.getSystemService(LocationManager::class.java)
    private val listener = LocationListenerCompat { fix: Location ->
        // keep a precise GPS fix over a rough network one
        if (here == null || fix.accuracy <= accuracy * 2 || fix.provider == LocationManager.GPS_PROVIDER) {
            here = LatLng(fix.latitude, fix.longitude)
            accuracy = fix.accuracy
            // GPS picks the city unless the traveler has chosen one
            if (!prefs.contains("city")) {
                cities.find { distanceKm(it.center, here!!) < 80 }?.let { chooseCity(it, byHand = false) }
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun startLocation() {
        val fine = ContextCompat.checkSelfPermission(getApplication(), Manifest.permission.ACCESS_FINE_LOCATION)
        val coarse = ContextCompat.checkSelfPermission(getApplication(), Manifest.permission.ACCESS_COARSE_LOCATION)
        if (fine != PackageManager.PERMISSION_GRANTED && coarse != PackageManager.PERMISSION_GRANTED) return
        stopLocation()
        listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
            .filter { it in locations.allProviders && (it != LocationManager.GPS_PROVIDER || fine == PackageManager.PERMISSION_GRANTED) }
            .forEach { provider ->
                locations.getLastKnownLocation(provider)?.let(listener::onLocationChanged)
                locations.requestLocationUpdates(provider, 5_000L, 10f, listener, Looper.getMainLooper())
            }
    }

    fun stopLocation() = locations.removeUpdates(listener)

    // Trip lists: ticks (with their time, for the wrap) and "My list" are stored on the phone
    var done by mutableStateOf(prefs.getStringSet("done", emptySet()).orEmpty().toSet())
        private set
    var listId by mutableStateOf(prefs.getString("list", null))
        private set
    private fun savedMine() = prefs.getString("mine_${city.id}", null)?.split('\n')?.filter { it.isNotEmpty() }
    private var mine by mutableStateOf(savedMine())

    private fun key(raw: String) = if (city.activities.any { it.id == raw }) "act:$raw" else "place:$raw"
    /** Every id in the city: what lists are built from. */
    val pool: List<String> get() = city.activities.map { it.id } + city.places.map { it.id }

    val lists: List<CityList>
        get() = listOfNotNull(mine?.let { CityList("mine", "My list", it, "Yours: add, remove, make it fit you.") }) +
            city.lists +
            city.routes().map { r -> CityList("theme:${r.id}", r.title, r.stops.map { it.id }) } +
            CityList("all", "Everything", pool, "Every place and thing to do in ${city.name}.")
    val list: CityList get() = lists.find { it.id == listId } ?: city.lists.firstOrNull() ?: lists.first()

    fun toggle(key: String) {
        val on = key !in done
        done = if (on) done + key else done - key
        prefs.edit().putStringSet("done", done).putLong("at_$key", if (on) System.currentTimeMillis() else 0L).apply()
    }

    fun checkedAt(key: String) = prefs.getLong("at_$key", 0L)

    fun choose(id: String) {
        listId = id
        prefs.edit().putString("list", id).apply()
    }

    /** Any edit turns the current list into "My list", so the ready-made ones stay intact. */
    fun edit(rawId: String, add: Boolean) {
        val next = list.ids.filter { it != rawId } + if (add) listOf(rawId) else emptyList()
        mine = next
        prefs.edit().putString("mine_${city.id}", next.joinToString("\n")).apply()
        choose("mine")
    }

    // Home tile: the on-device or cloud-lite model's idea for right now; the city file's pick until then
    var suggestion by mutableStateOf<String?>(null)
        private set
    private var suggestedFor = ""

    fun refreshSuggestion() {
        val hour = LocalTime.now().hour
        val origin = here ?: city.center
        val key = "${city.id}|$hour|${Math.round(origin.lat * 100)}|${Math.round(origin.lng * 100)}|${done.size}"
        if (key == suggestedFor) return
        suggestedFor = key
        val slot = city.suggestion(hour).label
        val nearby = city.places.sortedBy { distanceKm(origin, it.coords) }.take(5)
            .joinToString("; ") { "${it.name} (${formatKm(distanceKm(origin, it.coords))}, ${it.duration})" }
        val ticked = city.tripItems(CityList("", "", pool)).filter { it.key in done }.joinToString("; ") { it.title }
        val situation = "Local time: $hour:00 ($slot).\nClosest places: $nearby.\n" +
            (if (ticked.isEmpty()) "Nothing checked off yet." else "Already done: $ticked.") + "\n" +
            "Things to do here: ${city.activities.joinToString("; ") { "${it.title}${it.time?.let { t -> " (best: $t)" }.orEmpty()}" }}."
        val asked = city.id
        viewModelScope.launch {
            val text = suggestNow(city, situation)
            if (asked == city.id) suggestion = text
        }
    }

    // SOS: one AI-written sentence per opening, accepted only if it matches the map's values
    var sosLine by mutableStateOf<Pair<String, Origin>?>(null)
        private set
    var sosAddress by mutableStateOf<SosAddress?>(null)
        private set
    var sosWriting by mutableStateOf(false)
        private set
    private var sosJob: Job? = null
    private val sosMap by lazy { parseSosMap(getApplication<Application>().assets.open("map/cappadocia.sos.json").bufferedReader().use { it.readText() }) }

    fun describeSos() {
        sosJob?.cancel()
        sosLine = null
        sosAddress = null
        sosWriting = false
        val at = here ?: return
        // the call for help is Turkish and the baked map covers Cappadocia only
        if (city.localLanguage != "Turkish") return
        val fix = accuracy
        sosWriting = true
        sosJob = viewModelScope.launch {
            val address = withContext(Dispatchers.Default) { sosMap.address(at, fix) }
            sosAddress = address
            sosLine = address?.let { describeLocation(it) }
            sosWriting = false
        }
    }

    // Local tools: fetched when online, saved for when there is no signal
    var forecast by mutableStateOf<Saved?>(null)
        private set
    var rates by mutableStateOf<Saved?>(null)
        private set
    private fun saved(name: String) = prefs.getString(name, null)?.let { Saved(it, prefs.getLong("${name}_at", 0L)) }
    private fun save(name: String, body: String): Saved {
        val now = System.currentTimeMillis()
        prefs.edit().putString(name, body).putLong("${name}_at", now).apply()
        return Saved(body, now)
    }

    fun loadTools() {
        val c = city
        forecast = saved("wx_${c.id}")
        rates = saved("fx")
        viewModelScope.launch {
            download(forecastUrl(c.center))?.let { body ->
                if (parseForecast(body) != null) save("wx_${c.id}", body).also { if (city.id == c.id) forecast = it }
            }
        }
        viewModelScope.launch {
            download(RATES_URL)?.let { if (parseRates(it).isNotEmpty()) rates = save("fx", it) }
        }
    }

    init {
        viewModelScope.launch { prepareOnDevice { deviceAi = it } }
        loadTools()
    }
}
