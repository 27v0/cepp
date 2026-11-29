package com.cepp.app.ai

import android.util.Log
import com.cepp.app.data.City
import com.cepp.app.data.LatLng
import com.cepp.app.data.SosFacts
import com.cepp.app.data.checkDescription
import com.google.firebase.ai.type.Tool
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import com.cepp.app.data.center
import com.cepp.app.data.distanceKm
import com.cepp.app.data.Place
import com.google.firebase.Firebase
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.OnDeviceModelStatus
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject

// Port of askHybridGuide in web/src/services/hybridAI.ts. All inference goes through Firebase AI Logic.

enum class Origin(val label: String) { ON_DEVICE("On-device"), CLOUD("Cloud"), CITY_FILE("Saved city pack") }

data class Answer(val text: String, val origin: Origin)

private val topics = listOf(
    "getting around" to Regex("taxi|uber|bitaksi|bus|minibus|dolmu|get to|go to|airport|shuttle|scooter|atv|transport|ride|how (do|can) i get"),
    "apps" to Regex("app|deliver|order food|yemeksepeti|maps?\\b|whatsapp|grocer"),
    "money" to Regex("money|cash|card|tip|atm|pass|museum|price|cost|pay|lira"),
    "manners" to Regex("mosque|dress|tea|çay|bargain|haggle|photo|polite|etiquette|custom"),
    "fall for" to Regex("scam|cheap|safe|water|guide|book|tour|trap|rip"),
)

/** The places a question is most likely about, best first. */
private fun City.relevant(question: String): List<Pair<Place, Int>> {
    val q = question.lowercase()
    return places.map { p ->
        var score = if (p.name.lowercase() in q || p.localName.lowercase() in q) 10 else 0
        score += 3 * p.tags.count { it.lowercase() in q }
        if (p.category in q) score += 2
        p to score
    }.sortedByDescending { it.second }
}

fun City.prompt(question: String, history: List<Pair<Boolean, String>>, deepPlan: Boolean, extra: String? = null): String {
    val q = question.lowercase()
    val spots = relevant(question).take(if (deepPlan) 4 else 2).joinToString("\n") { (p, _) ->
        if (deepPlan) {
            "- ${p.name} (${p.localName}, ${p.category}, signal: ${p.signal}, duration: ${p.duration}): ${p.summary} History: ${p.history} Tips: ${p.tip}"
        } else {
            "- ${p.name} (${p.signal}, ${p.duration}): ${p.summary} ${p.tip}"
        }
    }
    val knowHow = local
        .filter { s -> topics.any { (title, re) -> title in s.title.lowercase() && re.containsMatchIn(q) } }
        .flatMap { s -> s.items.map { "- [${s.title}] ${it.name}: ${it.text}" } }
    return listOfNotNull(
        "You are Cepp: the traveler's friend who lives in $name and knows it inside out. Talk like a warm, honest local friend (not a brochure): give your real recommendation, say what to skip, mention timing and small insider tips.",
        "Answer in the SAME language as the traveler's question using the field pack below. Keep answers clear, practical, and scannable (short paragraphs or bullets).",
        "Never invent phone numbers, prices, or business names that are not in the field pack; if unsure, say so and suggest asking the hotel.",
        if (deepPlan) "The traveler requested a DEEP CLOUD PLAN. Provide a structured, detailed itinerary with timing, logistics, and backup options."
        else "Prioritize fast, accurate field guidance suitable for a traveler walking on-site.",
        "\n--- FIELD PACK CONTEXT ---",
        "Destination: $name, $country (Emergency: $emergency).",
        friendVoice.takeIf { deepPlan && it.isNotEmpty() }?.let { "How a local sees it: $it" },
        knowHow.takeIf { it.isNotEmpty() }?.let { "Local know-how (verified, use it):\n" + it.joinToString("\n") },
        if (deepPlan) "Key Offline Safety Tips: ${offlineTips.joinToString(" ")}" else null,
        "Relevant Spots:\n$spots",
        extra?.let { "\n--- THE TRAVELER'S LIST (plan every item not marked already done) ---\n$it" },
        history.takeLast(2).takeIf { it.isNotEmpty() }?.let { turns ->
            "\n--- RECENT CHAT ---\n" + turns.joinToString("\n") { (user, text) -> "${if (user) "User" else "Cepp"}: ${text.take(140)}" }
        },
        "\nTraveler question: $question",
    ).joinToString("\n")
}

/** No model and no signal: hand back what the hand-checked city file says. */
fun City.fileAnswer(question: String): String {
    val (place, score) = relevant(question).first()
    return if (score >= 3) {
        "**${place.name}** (${place.localName})\n\n${place.summary}\n\n**History:** ${place.history}\n\n**Tip:** ${place.tip}"
    } else {
        "**I can't reach the AI right now.** Here is what the saved city file says:\n\n" +
            offlineTips.take(3).joinToString("\n") { "- $it" }
    }
}

@OptIn(PublicPreviewAPI::class)
private fun model(deepPlan: Boolean) = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
    modelName = if (deepPlan) "gemini-3.5-flash" else "gemini-3.5-flash-lite",
    // Gemini Nano where the phone has it, cloud everywhere else; deep plans always use the cloud
    onDeviceConfig = OnDeviceConfig(mode = if (deepPlan) InferenceMode.ONLY_IN_CLOUD else InferenceMode.PREFER_ON_DEVICE),
)

/** Checks Gemini Nano at startup and downloads it in the background; reports a short status line. */
@OptIn(PublicPreviewAPI::class)
suspend fun prepareOnDevice(report: (String?) -> Unit) {
    try {
        val device = model(deepPlan = false).onDeviceExtension ?: return
        var status = device.checkStatus()
        Log.i("Cepp", "On-device model status: $status")
        if (status == OnDeviceModelStatus.DOWNLOADABLE) {
            report("Downloading on-device AI…")
            device.download().collect { Log.i("Cepp", "On-device download: ${it.javaClass.simpleName}") }
            status = device.checkStatus()
        }
        // DOWNLOADING started elsewhere: the next launch picks it up
        if (status == OnDeviceModelStatus.AVAILABLE) {
            val name = device.getModelName()
            Log.i("Cepp", "On-device model ready: $name")
            report("On-device ready · $name")
        } else {
            report(null)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Cepp", "On-device model not usable", e)
        report(null)
    }
}

@OptIn(PublicPreviewAPI::class)
suspend fun askFriend(
    city: City,
    question: String,
    history: List<Pair<Boolean, String>>,
    deepPlan: Boolean,
    extra: String? = null,
): Answer {
    try {
        val response = withTimeoutOrNull(if (deepPlan || extra != null) 45_000L else 20_000L) {
            model(deepPlan).generateContent(city.prompt(question, history, deepPlan, extra))
        }
        val text = response?.text
        if (!text.isNullOrBlank()) {
            val origin = if (response.inferenceSource == InferenceSource.ON_DEVICE) Origin.ON_DEVICE else Origin.CLOUD
            return Answer(text.trim(), origin)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Cepp", "AI call fell back to the city file", e)
    }
    return Answer(city.fileAnswer(question), Origin.CITY_FILE)
}

data class Translation(val text: String, val phonetic: String, val origin: Origin)

/** Port of translateWithHybridAI. Falls back to the phrasebook when no model answers. */
@OptIn(PublicPreviewAPI::class)
suspend fun translate(city: City, phrase: String, toLocal: Boolean): Translation {
    val prompt = listOf(
        "Translate the traveler's phrase into natural, polite ${if (toLocal) city.localLanguage else "English"}.",
        "Return ONLY valid JSON with keys: \"translated\", \"phonetic\", \"tip\".",
        "Phrase: \"$phrase\"",
    ).joinToString("\n")
    try {
        val response = withTimeoutOrNull(15_000L) { model(deepPlan = false).generateContent(prompt) }
        val raw = response?.text?.trim()
        if (!raw.isNullOrEmpty()) {
            val origin = if (response.inferenceSource == InferenceSource.ON_DEVICE) Origin.ON_DEVICE else Origin.CLOUD
            val json = runCatching { JSONObject(raw.substring(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) }.getOrNull()
            return Translation(
                json?.optString("translated")?.ifBlank { null } ?: raw,
                json?.optString("phonetic").orEmpty(),
                origin,
            )
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Cepp", "Translation fell back to the phrasebook", e)
    }
    val match = city.phrases.find { it.english.contains(phrase, true) || it.local.contains(phrase, true) }
    return Translation(
        match?.let { if (toLocal) it.local else it.english } ?: "No AI right now. Try the phrasebook below.",
        match?.phonetic.orEmpty(),
        Origin.CITY_FILE,
    )
}

/** Port of starterTemplates in web/src/services/hybridAI.ts. */
fun starterTemplates(seen: List<String>): List<String> {
    val names = seen.map { it.substringBefore('(').trim() }
    val a = names.getOrNull(0) ?: return emptyList()
    val b = names.getOrNull(1)
    val c = names.getOrNull(2)
    return listOfNotNull(
        "Is $a worth it, and when should I go?",
        b?.let { "I liked $a and $it. Can I do both in one day?" },
        c?.let { "What should I know before visiting $it?" },
        "What's good to eat near $a?",
    )
}

/** AI-written starters about what they lingered on; null keeps the templates. */
@OptIn(PublicPreviewAPI::class)
suspend fun startersFor(city: City, seen: List<Place>): List<String>? {
    val list = seen.take(4).mapIndexed { i, p -> "${i + 1}. ${p.name}: ${p.summary}" }.joinToString("\n")
    val prompt = "A traveler in ${city.name} just browsed photos and lingered longest on these places (most interest first):\n$list\n" +
        "Write 4 short questions (max 11 words each) THEY would ask a local friend next. At least two must be about place 1. " +
        "Practical, specific, curious. English. One per line, no numbering, no quotes."
    return try {
        withTimeoutOrNull(10_000) { model(false).generateContent(prompt).text }
            ?.lines()
            ?.map { it.trim().replace(Regex("^[-*•\\d.)\\s]+"), "").trim('"', '\'') }
            ?.filter { it.length in 9..89 }
            ?.take(4)
            ?.takeIf { it.size >= 2 }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Cepp", "starters failed", e)
        null
    }
}

data class PlacePick(val places: List<Place>, val note: String, val origin: Origin)

/** Port of pickPlacesHybrid: the model only chooses ids, everything shown comes from the city file. */
@OptIn(PublicPreviewAPI::class)
suspend fun pickPlaces(city: City, request: String, here: LatLng?): PlacePick {
    val list = city.places.joinToString("\n") { p ->
        val away = here?.let { " | ${Math.round(distanceKm(it, p.coords))} km away" }.orEmpty()
        "${p.id} | ${p.name} | ${p.category} | ${p.duration}$away | ${p.tags.joinToString(", ")}"
    }
    val prompt = "You are the traveler's local friend in ${city.name}. Pick 1 to 4 places from the list that best fit the request, in a sensible visiting order.\n" +
        "Reply ONLY with JSON: {\"ids\":[\"id1\",\"id2\"],\"note\":\"one friendly sentence why, max 20 words\"}. " +
        "Write the note in the same language as the Request line (English if unsure). Use only ids from the list.\n\n" +
        "Places (id | name | category | time needed | distance | tags):\n$list\n\nRequest: $request"
    try {
        val response = withTimeoutOrNull(15_000L) { model(deepPlan = false).generateContent(prompt) }
        val raw = response?.text
        if (raw != null) {
            val json = JSONObject(raw.substring(raw.indexOf('{'), raw.lastIndexOf('}') + 1))
            val ids = json.optJSONArray("ids")
            val places = (0 until (ids?.length() ?: 0))
                .mapNotNull { i -> city.places.find { it.id == ids!!.optString(i) } }
                .distinct()
                .take(4)
            if (places.isNotEmpty()) {
                val origin = if (response.inferenceSource == InferenceSource.ON_DEVICE) Origin.ON_DEVICE else Origin.CLOUD
                return PlacePick(places, json.optString("note"), origin)
            }
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Cepp", "Map pick fell back to rules", e)
    }
    // keyword match, else whatever is closest
    val matched = city.relevant(request).filter { it.second > 0 }.map { it.first }
    val places = matched.ifEmpty { city.places.sortedBy { distanceKm(here ?: city.center, it.coords) } }.take(3)
    return PlacePick(places, "", Origin.CITY_FILE)
}

/**
 * Turns the SOS facts into a sentence an operator understands. On-device when Nano exists, so the
 * location never leaves the phone; cloud lite otherwise. Null keeps the template sentences.
 */
@OptIn(PublicPreviewAPI::class)
suspend fun describeLocation(city: City, facts: SosFacts): Pair<String, Origin>? {
    // the direction and spelled-number checks only know Turkish so far
    if (city.localLanguage != "Turkish") return null
    val prompt = "A tourist in ${city.name} is calling the 112 emergency operator. Write what they should read out, in Turkish, first person, at most 3 short sentences and 45 words.\n" +
        "Give each PLACE with its \"say exactly\" phrase word for word, then the road. Add at most one short \"Looks like\" detail, without numbers, translated into Turkish. Every word must be Turkish except names.\n" +
        "Use ONLY the facts below. Do not add any number, name, direction or detail that is not in them. Write every number as digits, exactly as given. No GPS coordinates, no greeting.\n\n" +
        facts.lines.joinToString("\n")
    repeat(2) {
        try {
            val response = withTimeoutOrNull(12_000L) { model(deepPlan = false).generateContent(prompt) } ?: return null
            val text = response.text?.trim()?.trim('"', '“', '”').orEmpty()
            if (text.isNotEmpty() && checkDescription(text, facts)) {
                val origin = if (response.inferenceSource == InferenceSource.ON_DEVICE) Origin.ON_DEVICE else Origin.CLOUD
                return text to origin
            }
            Log.w("Cepp", "SOS description rejected by fact check: $text")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Cepp", "SOS description failed", e)
            return null
        }
    }
    return null
}

/** One-line "right now" idea for the home tile; null keeps the city file's time-of-day pick. */
@OptIn(PublicPreviewAPI::class)
suspend fun suggestNow(city: City, context: String): String? {
    val prompt = "You are the traveler's local friend in ${city.name}. Based on the situation below, suggest ONE thing to do right now.\n" +
        "Reply with a single casual sentence, max 18 words, no emoji, no quotes. Only suggest places or activities named in the situation below; never invent a restaurant, shop or venue name.\n\n$context"
    return try {
        withTimeoutOrNull(12_000L) { model(false).generateContent(prompt).text }
            ?.trim()?.lines()?.first()?.trim('"', '\'')?.takeIf { it.length > 8 }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Cepp", "suggestion failed", e)
        null
    }
}

/** Cloud only: live news and events need search grounding. Throws when it can't be fetched. */
@OptIn(PublicPreviewAPI::class)
suspend fun cityBriefing(city: City, news: Boolean): List<String> {
    val today = LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE, MMMM d, yyyy", Locale.US))
    val ask = if (news) {
        "Today is $today. List 4 current local news items or practical advisories a traveler in ${city.name}, ${city.country} should know (road closures, weather alerts, strikes, site closures). One line each, under 20 words."
    } else {
        "Today is $today. List 4 events, markets, festivals or special openings happening in or near ${city.name}, ${city.country} in the next 7 days. Format each line as \"Day — Event — Place\". Under 20 words each. If you are not sure of an exact date, say \"this week\"."
    }
    val prompt = "$ask\nReturn only the list, one item per line starting with \"- \"."
    // No fallback without search: an ungrounded model would make up today's news.
    val raw = withTimeoutOrNull(45_000L) {
        Firebase.ai(backend = GenerativeBackend.googleAI())
            .generativeModel(modelName = "gemini-3.5-flash", tools = listOf(Tool.googleSearch()))
            .generateContent(prompt).text
    }
    return raw.orEmpty().lines().map { it.trim() }.filter { Regex("^[-*•]\\s+").containsMatchIn(it) }
        .map { it.replace(Regex("^[-*•]\\s+"), "").replace("**", "") }
        .ifEmpty { error("No answer") }
}
