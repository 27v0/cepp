import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import { detectOnDeviceStatus, getFirebaseServices } from './firebase';
import type { FieldPack, GuideMessage, InferenceOrigin, Landmark } from '../types/cepp';

export interface HybridResult {
  text: string;
  inferenceSource: InferenceOrigin;
  latencyMs: number;
  modelLabel: string;
}

export interface TranslationResult {
  translated: string;
  phonetic: string;
  tip: string;
  inferenceSource: InferenceOrigin;
  latencyMs: number;
  modelLabel: string;
}

/** Never leave the traveler staring at a spinner: give up and fall back to the local pack. */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`Timed out after ${ms} ms`)), ms)),
  ]);
}

function buildCompactPackContext(pack: FieldPack, query: string, compact = false): string {
  const q = query.toLowerCase();
  // Rank landmarks by relevance to keep on-device prompt compact & fast
  const scored = pack.landmarks.map((l) => {
    let score = 0;
    if (q.includes(l.name.toLowerCase()) || q.includes(l.localName.toLowerCase())) score += 10;
    for (const tag of l.tags) {
      if (q.includes(tag.toLowerCase())) score += 3;
    }
    if (q.includes(l.category)) score += 2;
    return { landmark: l, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const topLandmarks = scored.slice(0, compact ? 2 : 4).map((s) => s.landmark);

  const landmarkText = topLandmarks
    .map((l) =>
      compact
        ? `- ${l.name} (${l.signalWarning}, ${l.duration}): ${l.summary} ${l.tips}`
        : `- ${l.name} (${l.localName}, ${l.category}, signal: ${l.signalWarning}, duration: ${l.duration}): ${l.summary} History: ${l.history} Tips: ${l.tips}`
    )
    .join('\n');

  // Local know-how from the hand-checked city file: only the sections this question touches
  const TOPICS: [RegExp, RegExp][] = [
    [/getting around/i, /(taxi|uber|bitaksi|bus|minibus|dolmu|get to|go to|airport|shuttle|scooter|atv|transport|ride|how (do|can) i get)/i],
    [/apps/i, /(app|deliver|order food|yemeksepeti|maps?\b|whatsapp|grocer)/i],
    [/money/i, /(money|cash|card|tip|atm|pass|museum|price|cost|pay|lira)/i],
    [/manners/i, /(mosque|dress|tea|çay|bargain|haggle|photo|polite|etiquette|custom)/i],
    [/fall for/i, /(scam|cheap|safe|water|guide|book|tour|trap|rip)/i],
  ];
  const localLines = (pack.local ?? [])
    .filter((sec) => TOPICS.some(([title, re]) => title.test(sec.title) && re.test(q)))
    .flatMap((sec) => sec.items.map((it) => `- [${sec.title}] ${it.name ? `${it.name}: ` : ''}${it.text}`));

  return [
    `Destination: ${pack.destination}, ${pack.country} (Emergency: ${pack.emergencyNumber}).`,
    pack.friendVoice && !compact ? `How a local sees it: ${pack.friendVoice}` : '',
    localLines.length ? `Local know-how (verified, use it):\n${localLines.join('\n')}` : '',
    compact ? '' : `Key Offline Safety Tips: ${pack.offlineTips.join(' ')}`,
    `Relevant Spots:\n${landmarkText}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function inferSourceFromResponse(
  rawResponse: unknown,
  fallbackOrigin: InferenceOrigin
): InferenceOrigin {
  const rec = rawResponse as { inferenceSource?: string } | undefined;
  if (rec?.inferenceSource === 'on_device') return 'on_device';
  if (rec?.inferenceSource === 'in_cloud') return 'in_cloud';
  return fallbackOrigin;
}

function localFallbackAnswer(pack: FieldPack, question: string): string {
  const q = question.toLowerCase();

  // 1. Score all landmarks by name, localName, tags, summary & category keywords
  const tokens = q.split(/[^a-zçğıöşü0-9]+/i).filter((t) => t.length >= 3);
  let bestLandmark: Landmark | undefined;
  let bestScore = 0;

  for (const l of pack.landmarks) {
    let score = 0;
    const haystack =
      `${l.name} ${l.localName} ${l.category} ${l.summary} ${l.history} ${l.tips} ${l.tags.join(' ')}`.toLowerCase();
    if (q.includes(l.name.toLowerCase()) || q.includes(l.localName.toLowerCase())) score += 20;
    for (const tok of tokens) {
      if (l.name.toLowerCase().includes(tok) || l.localName.toLowerCase().includes(tok)) score += 6;
      else if (l.tags.some((t) => t.toLowerCase().includes(tok))) score += 4;
      else if (haystack.includes(tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestLandmark = l;
    }
  }

  if (bestLandmark && bestScore >= 4) {
    return `**${bestLandmark.name}** (${bestLandmark.localName})\n\n${bestLandmark.summary}\n\n**History:** ${bestLandmark.history}\n\n**Field Tip (${bestLandmark.signalWarning} signal):** ${bestLandmark.tips}`;
  }

  // 2. Match emergency / practical survival intents
  if (/(emergency|sos|help|lost|acil|yardım|kaybol|112|police|ambulance)/i.test(q)) {
    return `**Emergency in ${pack.destination}**\n\n• **Emergency Number:** ${pack.emergencyNumber}\n• **Tip:** Open the **Tools** tab to grab your exact satellite GPS coordinates (works with zero mobile signal) and copy a bilingual SOS SMS.`;
  }

  if (/(balloon|balon|sunrise|gün doğumu|weather|wind)/i.test(q)) {
    return `**Hot-Air Balloons & Sunrise in ${pack.destination}**\n\n• Balloons launch at sunrise only when wind is calm (check civil aviation green-flag status the evening before).\n• Best sunrise viewpoints: **Love Valley** upper ridge, **Uçhisar Castle**, and **Rose & Red Valley** ridges.`;
  }

  if (/(money|cash|currency|lira|try|atm|card|para|kur)/i.test(q)) {
    return `**Currency in ${pack.destination} (${pack.currency})**\n\n• Keep small cash for village tea stops, dolmuş minibuses, and valley parking.\n• Open the **Tools** tab to use the **Offline Currency Converter** with cached exchange rates.`;
  }

  if (/(phrase|translate|turkish|say|language|çevir|türkçe|taxi|taksi)/i.test(q)) {
    const sample = pack.phrases
      .slice(0, 3)
      .map((p) => `• **${p.english}** → ${p.local} (*${p.phonetic}*)`)
      .join('\n');
    return `**Quick Offline ${pack.localLanguage} Phrases**\n\n${sample}\n\nOpen the **Phrasebook** tab for full-screen Show Cards and Face-to-Face mode.`;
  }

  return `**${pack.destination} Offline Field Pack** (${pack.landmarks.length} cached sites & ${pack.phrases.length} phrases ready with zero signal).\n\n**Key Field Tips:**\n• ${pack.offlineTips.slice(0, 3).join('\n• ')}\n\n*Try asking about a specific site (e.g. ${pack.landmarks.slice(0, 4).map((l) => l.name).join(', ')}), balloons, currency, or emergency help — or reconnect for Cloud Gemini.*`;
}

export async function askHybridGuide(
  pack: FieldPack,
  question: string,
  recentHistory: GuideMessage[],
  options: { forceCloud?: boolean; simulateOffline?: boolean; extraContext?: string } = {}
): Promise<HybridResult> {
  const start = performance.now();
  const { ai } = getFirebaseServices();
  const isOnline = !options.simulateOffline && navigator.onLine;
  const context = buildCompactPackContext(pack, question, !options.forceCloud);

  const historySnippet = recentHistory
    .slice(-2)
    .map((m) => `${m.role === 'user' ? 'User' : 'Cepp'}: ${m.text.slice(0, 140)}`)
    .join('\n');

  const prompt = [
    `You are Cepp: the traveler's friend who lives in ${pack.destination} and knows it inside out. Talk like a warm, honest local friend (not a brochure): give your real recommendation, say what to skip, mention timing and small insider tips.`,
    `Answer in the SAME language as the traveler's question (e.g., English, German, Spanish, French, Japanese, or Turkish) using the field pack below. Keep answers clear, practical, and scannable (short paragraphs or bullets).`,
    `Never invent phone numbers, prices, or business names that are not in the field pack; if unsure, say so and suggest asking the hotel.`,
    options.forceCloud
      ? `The traveler requested a DEEP CLOUD PLAN. Provide a structured, detailed itinerary with timing, logistics, and backup options.`
      : `Prioritize fast, accurate field guidance suitable for a traveler walking on-site.`,
    `\n--- FIELD PACK CONTEXT ---\n${context}`,
    options.extraContext ? `\n--- PLANNING DATA (computed by the app, trust it) ---\n${options.extraContext}` : '',
    historySnippet ? `\n--- RECENT CHAT ---\n${historySnippet}` : '',
    `\nTraveler question: ${question}`,
  ].join('\n');

  if (ai) {
    try {
      const nanoStatus = await detectOnDeviceStatus();

      // If offline and on-device model is not yet ready, avoid hanging forever waiting on download
      if (!isOnline && !options.forceCloud && nanoStatus !== 'available') {
        throw new Error(`On-device model status is "${nanoStatus}" while offline.`);
      }

      // Skip the SDK's own on-device probe when we already know there's no local model.
      const mode = options.forceCloud
        ? InferenceMode.ONLY_IN_CLOUD
        : !isOnline
          ? InferenceMode.ONLY_ON_DEVICE
          : nanoStatus === 'available'
            ? InferenceMode.PREFER_ON_DEVICE
            : InferenceMode.ONLY_IN_CLOUD;

      const model = getGenerativeModel(ai, {
        mode,
        inCloudParams: {
          model: options.forceCloud ? 'gemini-3.5-flash' : 'gemini-3.5-flash-lite',
        },
      });

      const result = await withTimeout(model.generateContent(prompt), options.forceCloud ? 45000 : options.extraContext ? 40000 : 20000);
      const response = result.response;
      const text = response.text();
      const origin = inferSourceFromResponse(
        response,
        mode === InferenceMode.ONLY_IN_CLOUD ? 'in_cloud' : 'on_device'
      );

      return {
        text,
        inferenceSource: origin,
        latencyMs: Math.round(performance.now() - start),
        modelLabel:
          origin === 'on_device'
            ? 'Gemini Nano (On-Device)'
            : options.forceCloud
              ? 'Gemini 3.5 Flash (Cloud)'
              : 'Gemini 3.5 Flash-Lite (Cloud)',
      };
    } catch (err) {
      console.warn('[Cepp] Firebase AI Logic call fell back to local pack:', err);
    }
  }

  // Try direct Chrome Prompt API only if on-device model is already available (prevents hanging)
  try {
    const nanoStatus = await detectOnDeviceStatus();
    const lm = (
      globalThis as unknown as {
        LanguageModel?: {
          create: (
            options?: Record<string, unknown>
          ) => Promise<{ prompt: (input: string) => Promise<string>; destroy?: () => void }>;
        };
      }
    ).LanguageModel;
    if (lm && !options.forceCloud && nanoStatus === 'available') {
      const session = await lm.create({
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      });
      const text = await session.prompt(prompt);
      session.destroy?.();
      return {
        text,
        inferenceSource: 'on_device',
        latencyMs: Math.round(performance.now() - start),
        modelLabel: 'Gemini Nano (On-Device)',
      };
    }
  } catch {
    // Fall through to cached field-pack answer
  }

  // No model at all: still hand back the plan skeleton we computed (road order + drive times)
  const roads = options.extraContext?.match(/ROAD DISTANCES[^\n]*\n([\s\S]*?)(\n\n|$)/)?.[1];
  return {
    text: roads
      ? `**Your list in road order** (no AI right now, so here is the efficient order and drive times; ask again when you have signal for a day-by-day plan):\n\n${roads}`
      : localFallbackAnswer(pack, question),
    inferenceSource: 'local_cache',
    latencyMs: Math.round(performance.now() - start),
    modelLabel: 'Offline Field Pack Cache',
  };
}

export async function translateWithHybridAI(
  pack: FieldPack,
  text: string,
  direction: 'to-local' | 'to-english',
  simulateOffline = false
): Promise<TranslationResult> {
  const start = performance.now();
  const { ai } = getFirebaseServices();
  const isOnline = !simulateOffline && navigator.onLine;

  const targetLang = direction === 'to-local' ? pack.localLanguage : 'English';
  const prompt = [
    `Translate the traveler's phrase into natural, polite ${targetLang}.`,
    `Return ONLY valid JSON with keys: "translated", "phonetic", "tip".`,
    `Phrase: "${text}"`,
  ].join('\n');

  const parseJson = (raw: string): { translated: string; phonetic: string; tip: string } => {
    const cleaned = raw.replace(/```json|```/g, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        return {
          translated: String(parsed.translated || raw),
          phonetic: String(parsed.phonetic || ''),
          tip: String(parsed.tip || ''),
        };
      } catch {
        // fallback below
      }
    }
    return { translated: cleaned, phonetic: '', tip: '' };
  };

  if (ai) {
    try {
      const nano = await detectOnDeviceStatus();
      const mode = !isOnline
        ? InferenceMode.ONLY_ON_DEVICE
        : nano === 'available'
          ? InferenceMode.PREFER_ON_DEVICE
          : InferenceMode.ONLY_IN_CLOUD;
      const model = getGenerativeModel(ai, {
        mode,
        inCloudParams: { model: 'gemini-3.5-flash-lite' },
      });
      const result = await withTimeout(model.generateContent(prompt), 15000);
      const raw = result.response.text();
      const origin = inferSourceFromResponse(result.response, 'on_device');
      const parsed = parseJson(raw);
      return {
        ...parsed,
        inferenceSource: origin,
        latencyMs: Math.round(performance.now() - start),
        modelLabel:
          origin === 'on_device' ? 'Gemini Nano (On-Device)' : 'Gemini 3.5 Flash-Lite (Cloud)',
      };
    } catch (err) {
      console.warn('[Cepp] Translation hybrid fallback:', err);
    }
  }

  // Fallback to matching built-in phrasebook
  const match = pack.phrases.find(
    (p) =>
      p.english.toLowerCase().includes(text.toLowerCase()) ||
      p.local.toLowerCase().includes(text.toLowerCase())
  );

  return {
    translated: match
      ? direction === 'to-local'
        ? match.local
        : match.english
      : `Offline phrasebook match unavailable for custom text on this device. Reconnect for Cloud Gemini or use Chrome with On-Device AI.`,
    phonetic: match?.phonetic || '',
    tip: match?.context || 'Built-in offline phrasebook match.',
    inferenceSource: 'local_cache',
    latencyMs: Math.round(performance.now() - start),
    modelLabel: 'Offline Phrasebook Cache',
  };
}

export async function polishFieldNoteOnDevice(
  pack: FieldPack,
  rawNote: string,
  landmarkName?: string,
  simulateOffline = false
): Promise<HybridResult> {
  const start = performance.now();
  const { ai } = getFirebaseServices();
  const isOnline = !simulateOffline && navigator.onLine;

  const prompt = `Clean up and summarize this quick traveler field note from ${landmarkName || pack.destination} into 2 crisp, vivid sentences for a travel journal. Keep all factual details.\n\nNote: ${rawNote}`;

  if (ai) {
    try {
      const mode = !isOnline ? InferenceMode.ONLY_ON_DEVICE : InferenceMode.PREFER_ON_DEVICE;
      const model = getGenerativeModel(ai, {
        mode,
        inCloudParams: { model: 'gemini-3.5-flash-lite' },
      });
      const result = await model.generateContent(prompt);
      const origin = inferSourceFromResponse(result.response, 'on_device');
      return {
        text: result.response.text().trim(),
        inferenceSource: origin,
        latencyMs: Math.round(performance.now() - start),
        modelLabel:
          origin === 'on_device' ? 'Gemini Nano (On-Device)' : 'Gemini 3.5 Flash-Lite (Cloud)',
      };
    } catch (err) {
      console.warn('[Cepp] Polish note fallback:', err);
    }
  }

  return {
    text: rawNote.trim(),
    inferenceSource: 'local_cache',
    latencyMs: Math.round(performance.now() - start),
    modelLabel: 'Saved Locally',
  };
}

export async function analyzeFieldPhotoInCloud(
  pack: FieldPack,
  imageDataUrl: string,
  mimeType: string,
  userNote: string,
  landmarkName?: string
): Promise<HybridResult> {
  const start = performance.now();
  const { ai } = getFirebaseServices();
  if (!ai) {
    throw new Error(
      'Firebase AI Logic is not configured yet. Add your Firebase keys to web/.env to run Cloud Multimodal photo analysis.'
    );
  }

  const base64Data = imageDataUrl.includes(',') ? imageDataUrl.split(',')[1] : imageDataUrl;

  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: 'gemini-3.5-flash' },
  });

  const prompt = [
    `You are Cepp, an expert cultural & travel guide for ${pack.destination}${landmarkName ? ` (near ${landmarkName})` : ''}.`,
    `Analyze this traveler's photo (it may be a landmark, fresco, rock formation, trail sign, or local menu).`,
    userNote ? `Traveler's note: "${userNote}"` : '',
    `Provide: (1) What is shown, (2) Historical/cultural significance or translation if text/menu, (3) One practical on-site tip. Keep it concise (4-6 sentences).`,
  ].join('\n');

  const result = await model.generateContent([
    prompt,
    {
      inlineData: {
        data: base64Data,
        mimeType: mimeType || 'image/jpeg',
      },
    },
  ]);

  return {
    text: result.response.text().trim(),
    inferenceSource: 'in_cloud',
    latencyMs: Math.round(performance.now() - start),
    modelLabel: 'Gemini 3.5 Flash (Cloud Multimodal)',
  };
}

export async function generateDestinationPackInCloud(
  destinationName: string
): Promise<FieldPack> {
  const { ai } = getFirebaseServices();
  if (!ai) {
    throw new Error(
      'Configure Firebase AI Logic in web/.env to generate new offline destination packs from Cloud Gemini.'
    );
  }

  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: 'gemini-3.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.4,
      },
    },
  });

  const prompt = `Create a compact, accurate Offline Travel Field Pack for "${destinationName}" designed to be cached locally and used offline by an on-device AI tour guide.
Return strictly valid JSON with this exact shape:
{
  "destination": "City or Region Name",
  "country": "Country",
  "localLanguage": "Primary Local Language",
  "tagline": "Short vivid 8-12 word tagline",
  "emergencyNumber": "Local emergency number",
  "currency": "Currency name & code",
  "offlineTips": ["3 practical offline/dead-zone/field safety tips"],
  "landmarks": [
    {
      "id": "slug-id",
      "name": "Landmark Name",
      "localName": "Local Script / Name",
      "category": "valley | underground | heritage | viewpoint | food | trail",
      "summary": "1-2 sentence summary",
      "history": "2-3 sentence historical context",
      "tips": "Practical on-site & signal tip",
      "signalWarning": "good | weak | dead-zone",
      "duration": "e.g. 1-2 hours",
      "coordinates": { "lat": 0.0, "lng": 0.0 },
      "tags": ["tag1", "tag2"]
    }
  ],
  "phrases": [
    {
      "id": "p-1",
      "category": "essentials | food | transport | emergency | etiquette",
      "english": "English phrase",
      "local": "Local translation",
      "phonetic": "Easy pronunciation",
      "context": "Short tip"
    }
  ]
}
Include 5 iconic landmarks (especially areas with weak/dead-zone signal if applicable) and 5 essential local phrases.`;

  const result = await model.generateContent(prompt);
  const raw = result.response.text().replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(raw);

  return {
    id: `${destinationName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    destination: parsed.destination || destinationName,
    country: parsed.country || '',
    localLanguage: parsed.localLanguage || 'Local Language',
    tagline: parsed.tagline || 'Offline-ready field pack generated by Cloud Gemini',
    emergencyNumber: parsed.emergencyNumber || '112 / 911',
    currency: parsed.currency || 'Local Currency',
    offlineTips: Array.isArray(parsed.offlineTips) ? parsed.offlineTips : [],
    landmarks: Array.isArray(parsed.landmarks) ? parsed.landmarks : [],
    phrases: Array.isArray(parsed.phrases) ? parsed.phrases : [],
    createdAt: Date.now(),
    source: 'cloud-generated',
  };
}

export interface LiveCityPulse {
  summary: string;
  highlights: string[];
  updatedAt: number;
  modelLabel: string;
}

export async function fetchLiveCityPulseInCloud(pack: FieldPack): Promise<LiveCityPulse> {
  const { ai } = getFirebaseServices();
  if (!ai) {
    throw new Error('Configure Firebase AI Logic to fetch live city updates.');
  }

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const prompt = `Today is ${today}. Give a concise, practical live traveler briefing for ${pack.destination}, ${pack.country}.
Include:
1) Current seasonal weather & daylight / outdoor condition tip${pack.id === 'cappadocia-tr' ? ' (including sunrise hot-air balloon flying conditions if relevant)' : ''}.
2) 3 short bullet points of timely local events, museum hours, or seasonal tips travelers should know right now.
Keep it under 120 words total. Return plain text with bullet points starting with "- ".`;

  // Try with Google Search Grounding first, fall back cleanly to standard Cloud Gemini 3.5 Flash
  try {
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: {
        model: 'gemini-3.5-flash',
        tools: [{ googleSearch: {} }],
      },
    });
    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim();
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    const highlights = lines
      .filter((l) => /^[-*•]\s+/.test(l))
      .map((l) => l.replace(/^[-*•]\s+/, ''));
    const summaryLines = lines.filter((l) => !/^[-*•]\s+/.test(l));
    return {
      summary: summaryLines.join(' ') || raw,
      highlights,
      updatedAt: Date.now(),
      modelLabel: 'Gemini 3.5 Flash + Google Search (Cloud)',
    };
  } catch {
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: 'gemini-3.5-flash' },
    });
    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim();
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    const highlights = lines
      .filter((l) => /^[-*•]\s+/.test(l))
      .map((l) => l.replace(/^[-*•]\s+/, ''));
    const summaryLines = lines.filter((l) => !/^[-*•]\s+/.test(l));
    return {
      summary: summaryLines.join(' ') || raw,
      highlights,
      updatedAt: Date.now(),
      modelLabel: 'Gemini 3.5 Flash (Cloud)',
    };
  }
}

export type BriefingKind = 'news' | 'events';

export interface CityBriefing {
  items: string[];
  updatedAt: number;
  modelLabel: string;
}

/** Cloud-only, search-grounded short lists. Cached by the caller so they still read offline. */
export async function fetchCityBriefingInCloud(
  pack: FieldPack,
  kind: BriefingKind
): Promise<CityBriefing> {
  const { ai } = getFirebaseServices();
  if (!ai) throw new Error('Connect Firebase AI Logic to fetch live updates.');

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const ask =
    kind === 'news'
      ? `Today is ${today}. List 4 current local news items or practical advisories a traveler in ${pack.destination}, ${pack.country} should know (road closures, weather alerts, strikes, site closures, balloon flight cancellations). One line each, under 20 words.`
      : `Today is ${today}. List 4 events, markets, festivals or special openings happening in or near ${pack.destination}, ${pack.country} in the next 7 days. Format each line as "Day — Event — Place". Under 20 words each. If you are not sure of an exact date, say "this week".`;
  const prompt = `${ask}\nReturn only the list, one item per line starting with "- ".`;

  const parse = (raw: string) =>
    raw
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^[-*•]\s+/.test(l))
      .map((l) => l.replace(/^[-*•]\s+/, '').replace(/\*\*/g, ''));

  try {
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: 'gemini-3.5-flash', tools: [{ googleSearch: {} }] },
    });
    const res = await model.generateContent(prompt);
    return { items: parse(res.response.text()), updatedAt: Date.now(), modelLabel: 'Gemini + Google Search' };
  } catch {
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: 'gemini-3.5-flash' },
    });
    const res = await model.generateContent(prompt);
    return { items: parse(res.response.text()), updatedAt: Date.now(), modelLabel: 'Gemini (Cloud)' };
  }
}

/**
 * One-line "right now" suggestion for the home screen. Prefers the on-device model,
 * falls back to cloud lite; the caller shows a rule-based line instantly meanwhile.
 */
export async function suggestNowHybrid(
  pack: FieldPack,
  context: string,
  simulateOffline = false
): Promise<{ text: string; inferenceSource: InferenceOrigin }> {
  const { ai } = getFirebaseServices();
  if (!ai) throw new Error('AI not configured');
  const isOnline = !simulateOffline && navigator.onLine;
  const nano = await detectOnDeviceStatus();
  if (!isOnline && nano !== 'available') throw new Error('No model available offline');
  const mode = !isOnline
    ? InferenceMode.ONLY_ON_DEVICE
    : nano === 'available'
      ? InferenceMode.PREFER_ON_DEVICE
      : InferenceMode.ONLY_IN_CLOUD;
  const model = getGenerativeModel(ai, { mode, inCloudParams: { model: 'gemini-3.5-flash-lite' } });
  const prompt = `You are the traveler's local friend in ${pack.destination}. Based on the situation below, suggest ONE thing to do right now.
Reply with a single casual sentence, max 22 words, no emoji, no quotes. Only suggest places or activities named in the situation below; never invent a restaurant, shop or venue name.

${context}`;
  const res = await withTimeout(model.generateContent(prompt), 12000);
  const text = res.response.text().trim().replace(/^["']|["']$/g, '').split('\n')[0];
  return { text, inferenceSource: inferSourceFromResponse(res.response, mode === InferenceMode.ONLY_IN_CLOUD ? 'in_cloud' : 'on_device') };
}

export interface PlacePick {
  ids: string[];
  note: string;
  inferenceSource: InferenceOrigin;
}

/** Keyword + nearness fallback so "ask the map" still answers with no model at all. */
function localPick(pack: FieldPack, request: string, kmFrom: (l: Landmark) => number | null): string[] {
  const toks = request.toLowerCase().split(/[^a-zçğıöşü0-9]+/i).filter((t) => t.length >= 3);
  const scored = pack.landmarks.map((l) => {
    const hay = `${l.name} ${l.localName} ${l.category} ${l.summary} ${l.tags.join(' ')}`.toLowerCase();
    const s = toks.reduce((n, t) => n + (hay.includes(t) ? 1 : 0), 0);
    return { l, s, km: kmFrom(l) ?? 0 };
  });
  const hits = scored.filter((x) => x.s > 0);
  return (hits.length ? hits.sort((a, b) => b.s - a.s || a.km - b.km) : scored.sort((a, b) => a.km - b.km))
    .slice(0, 3)
    .map((x) => x.l.id);
}

/**
 * "Ask the map": the model only CHOOSES from the hand-checked place list and returns ids;
 * distances, drive times and roads always come from our own data. Nano first, cloud lite, then rules.
 */
export async function pickPlacesHybrid(
  pack: FieldPack,
  request: string,
  kmFrom: (l: Landmark) => number | null,
  simulateOffline = false
): Promise<PlacePick> {
  const list = pack.landmarks
    .map((l) => {
      const km = kmFrom(l);
      return `${l.id} | ${l.name} | ${l.category} | ${l.duration}${km !== null ? ` | ${km.toFixed(0)} km away` : ''} | ${l.tags.join(', ')}`;
    })
    .join('\n');
  const prompt = `You are the traveler's local friend in ${pack.destination}. Pick 1 to 4 places from the list that best fit the request, in a sensible visiting order.
Reply ONLY with JSON: {"ids":["id1","id2"],"note":"one friendly sentence why, max 20 words"}. Write the note in the same language as the Request line (English if unsure). Use only ids from the list.

Places (id | name | category | time needed | distance | tags):
${list}

Request: ${request}`;

  const { ai } = getFirebaseServices();
  if (ai) {
    try {
      const isOnline = !simulateOffline && navigator.onLine;
      const nano = await detectOnDeviceStatus();
      if (!isOnline && nano !== 'available') throw new Error('No model offline');
      const mode = !isOnline
        ? InferenceMode.ONLY_ON_DEVICE
        : nano === 'available'
          ? InferenceMode.PREFER_ON_DEVICE
          : InferenceMode.ONLY_IN_CLOUD;
      const model = getGenerativeModel(ai, {
        mode,
        inCloudParams: { model: 'gemini-3.5-flash-lite', generationConfig: { responseMimeType: 'application/json' } },
      });
      const res = await withTimeout(model.generateContent(prompt), 15000);
      const json = JSON.parse(res.response.text().match(/\{[\s\S]*\}/)?.[0] ?? '{}') as { ids?: unknown; note?: unknown };
      const valid = new Set(pack.landmarks.map((l) => l.id));
      const ids = (Array.isArray(json.ids) ? json.ids : []).filter((x): x is string => typeof x === 'string' && valid.has(x));
      if (ids.length) {
        return {
          ids: [...new Set(ids)].slice(0, 4),
          note: typeof json.note === 'string' ? json.note : '',
          inferenceSource: inferSourceFromResponse(res.response, mode === InferenceMode.ONLY_IN_CLOUD ? 'in_cloud' : 'on_device'),
        };
      }
    } catch (err) {
      console.warn('[Cepp] map pick fell back to rules:', err);
    }
  }
  return { ids: localPick(pack, request, kmFrom), note: '', inferenceSource: 'local_cache' };
}

/** Quick starter questions about what the traveler just lingered on, so the chat opens on their interest. */
export function starterTemplates(seen: Landmark[]): string[] {
  const [a, b, c] = seen.map((l) => l.name.split('(')[0].trim());
  return [
    a && `Is ${a} worth it, and when should I go?`,
    a && b && `I liked ${a} and ${b}. Can I do both in one day?`,
    c && `What should I know before visiting ${c}?`,
    a && `What's good to eat near ${a}?`,
  ].filter((x): x is string => Boolean(x));
}

export async function startersHybrid(pack: FieldPack, seen: Landmark[], simulateOffline = false): Promise<string[]> {
  const { ai } = getFirebaseServices();
  if (!ai || !seen.length) throw new Error('no AI');
  const isOnline = !simulateOffline && navigator.onLine;
  const nano = await detectOnDeviceStatus();
  if (!isOnline && nano !== 'available') throw new Error('No model offline');
  const mode = !isOnline ? InferenceMode.ONLY_ON_DEVICE : nano === 'available' ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.ONLY_IN_CLOUD;
  const model = getGenerativeModel(ai, { mode, inCloudParams: { model: 'gemini-3.5-flash-lite' } });
  const list = seen.slice(0, 4).map((l, i) => `${i + 1}. ${l.name}: ${l.summary}`).join('\n');
  const prompt = `A traveler in ${pack.destination} just browsed photos and lingered longest on these places (most interest first):
${list}
Write 4 short questions (max 11 words each) THEY would ask a local friend next. At least two must be about place 1. Practical, specific, curious. English. One per line, no numbering, no quotes.`;
  const res = await withTimeout(model.generateContent(prompt), 10000);
  const qs = res.response
    .text()
    .split('\n')
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').replace(/^["']|["']$/g, '').trim())
    .filter((l) => l.length > 8 && l.length < 90)
    .slice(0, 4);
  if (qs.length < 2) throw new Error('weak answer');
  return qs;
}
