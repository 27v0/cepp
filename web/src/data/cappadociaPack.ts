import type { FieldPack } from '../types/cepp';

export const CAPPADOCIA_PACK: FieldPack = {
  id: 'cappadocia-tr',
  destination: 'Cappadocia',
  country: 'Turkey',
  localLanguage: 'Turkish',
  tagline: 'Volcanic valleys, rock-cut churches & 8-level underground cities',
  emergencyNumber: '112 (Police, Ambulance, Gendarmerie / Jandarma)',
  currency: 'Turkish Lira (TRY / ₺)',
  offlineTips: [
    'Cellular signal drops completely inside Derinkuyu, Kaymaklı, Ihlara canyon floor, and deep Rose/Red Valley trails.',
    'Download your pack before heading into valleys; carry at least 1.5L of water in summer and sturdy grip shoes for volcanic tuff.',
    'Hot-air balloons fly at sunrise only when wind is calm; check civil aviation green-flag status the evening before.',
    'Keep small TRY cash for village tea stops, dolmuş minibuses, and valley parking.',
  ],
  landmarks: [
    {
      id: 'derinkuyu',
      name: 'Derinkuyu Underground City',
      localName: 'Derinkuyu Yeraltı Şehri',
      category: 'underground',
      summary:
        'The deepest excavated underground city in Cappadocia — reaching 85 meters below ground across 8 accessible levels.',
      history:
        'Soft volcanic tuff was first carved around the 8th–7th century BCE (Phrygian era) and vastly expanded by Byzantine Christians between the 6th and 10th centuries CE as a refuge during raids. Up to 20,000 people could shelter here with livestock, wineries, ventilation shafts, water wells, and a cruciform church on the deepest level.',
      tips:
        'Zero cell reception underground. Follow blue arrows down and red arrows up. Expect narrow, low stone tunnels; avoid if severely claustrophobic. Look for the massive rolling millstone doors that could only be opened from inside.',
      signalWarning: 'dead-zone',
      duration: '1–1.5 hours',
      coordinates: { lat: 38.3735, lng: 34.7351 },
      tags: ['underground', 'byzantine', 'dead-zone', 'history'],
    },
    {
      id: 'goreme-open-air',
      name: 'Göreme Open-Air Museum',
      localName: 'Göreme Açık Hava Müzesi',
      category: 'heritage',
      summary:
        'UNESCO World Heritage monastic complex featuring 10th–12th century rock-cut churches with vivid Byzantine frescoes.',
      history:
        'Developed as a major Byzantine monastic center after St. Basil the Great shaped monastic life in Cappadocia. Key churches include Elmalı (Apple), Yılanlı (Snake), Çarıklı (Sandals), and the Dark Church (Karanlık Kilise), whose lack of light preserved astonishingly vivid pigments.',
      tips:
        'Dark Church requires a small separate ticket — well worth it. Flash photography is strictly prohibited inside painted churches. Arrive at 08:00 opening to beat tour buses.',
      signalWarning: 'weak',
      duration: '1.5–2 hours',
      coordinates: { lat: 38.6406, lng: 34.8447 },
      tags: ['unesco', 'frescoes', 'churches', 'goreme'],
    },
    {
      id: 'rose-red-valley',
      name: 'Rose & Red Valley Trail',
      localName: 'Güllüdere & Kızılçukur Vadisi',
      category: 'trail',
      summary:
        'Cappadocia’s most dramatic volcanic canyon hike — glowing pink, rose, and ochre rock ridges at sunset.',
      history:
        'Carved by millennia of wind and water eroding compressed volcanic ash (ignimbrite) from Mount Erciyes and Mount Hasan. Hermits carved hidden dovecotes and chapels like Haçlı Kilise (Cross Church) high into the cliff walls.',
      tips:
        'Frequent signal dead-zones in the lower canyon. Start from Çavuşin or Meskendir trailhead ~2.5 hours before sunset and finish at Sunset Point. Bring a headlamp if staying past dusk.',
      signalWarning: 'dead-zone',
      duration: '2.5–3.5 hours',
      coordinates: { lat: 38.6594, lng: 34.8628 },
      tags: ['hiking', 'sunset', 'dead-zone', 'canyon'],
    },
    {
      id: 'ihlara-valley',
      name: 'Ihlara Valley',
      localName: 'Ihlara Vadisi',
      category: 'valley',
      summary:
        'A lush 14 km green gorge cut by the Melendiz River, lined with over 100 rock-hewn Byzantine churches.',
      history:
        'Formed by basalt and andesite lava flows from Mount Hasan. Early Christian monks settled along the fertile riverbanks from the 4th century onward; frescoes here show distinct Syrian and Eastern Mediterranean iconography.',
      tips:
        'No mobile signal along most of the canyon floor. Most hikers walk the 3.8 km stretch from the main Ihlara entrance (380 steps down) to Belisırma village for riverside lunch.',
      signalWarning: 'dead-zone',
      duration: '2–4 hours',
      coordinates: { lat: 38.2528, lng: 34.3029 },
      tags: ['river', 'hiking', 'dead-zone', 'churches'],
    },
    {
      id: 'love-valley',
      name: 'Love Valley',
      localName: 'Bağlıdere (Aşk Vadisi)',
      category: 'valley',
      summary:
        'Famous for towering 30–40 meter basalt-capped fairy chimneys rising from a quiet orchard valley.',
      history:
        'Harder basalt caps protected softer volcanic tuff underneath from erosion, creating tall conical pillars over millions of years. The valley floor is still dotted with apricot trees and grapevines.',
      tips:
        'Weak signal on the valley floor; good signal at the upper viewpoint. Walking from Göreme through the valley up toward Uçhisar takes ~2 hours.',
      signalWarning: 'weak',
      duration: '1.5–2 hours',
      coordinates: { lat: 38.6619, lng: 34.8199 },
      tags: ['fairy-chimneys', 'hiking', 'viewpoint'],
    },
    {
      id: 'uchisar-castle',
      name: 'Uçhisar Castle',
      localName: 'Uçhisar Kalesi',
      category: 'viewpoint',
      summary:
        'The highest natural volcanic rock citadel in Cappadocia with 360-degree panoramas over Pigeon Valley and Mount Erciyes.',
      history:
        'Used as a strategic lookout and defensive fortress from Roman through Byzantine and Ottoman times. Its interior is honeycombed with tunnels, cisterns, and rooms.',
      tips:
        'Good cell signal at the top. Pair it with a downhill hike through Pigeon Valley (Güvercinlik Vadisi) back to Göreme (4 km, ~1.5 hours).',
      signalWarning: 'good',
      duration: '1 hour',
      coordinates: { lat: 38.6305, lng: 34.8056 },
      tags: ['panorama', 'castle', 'sunset'],
    },
    {
      id: 'kaymakli',
      name: 'Kaymaklı Underground City',
      localName: 'Kaymaklı Yeraltı Şehri',
      category: 'underground',
      summary:
        'Wider, labyrinth-like underground complex with 4 open levels, copper-smelting hearths, and communal kitchens.',
      history:
        'Connected historically by defensive networks to nearby settlements; its wider tunnels and storage rooms show how families lived underground for weeks during invasions.',
      tips:
        'Complete signal dead-zone inside. Slightly wider passages than Derinkuyu, making it a bit easier if you dislike tight stairs.',
      signalWarning: 'dead-zone',
      duration: '1 hour',
      coordinates: { lat: 38.4601, lng: 34.7518 },
      tags: ['underground', 'dead-zone', 'history'],
    },
    {
      id: 'pasabag',
      name: 'Paşabağ (Monks Valley)',
      localName: 'Paşabağları Örenyeri',
      category: 'heritage',
      summary:
        'Iconic multi-headed fairy chimneys where St. Simeon’s hermitage chapel was carved inside a three-headed pillar.',
      history:
        'Hermits inspired by St. Simeon Stylites lived in solitude atop and inside these towering rock columns during the 5th–9th centuries.',
      tips:
        'Combined ticket often includes Zelve Open-Air Museum 1 km away — Zelve has three quiet valleys with almost zero crowds.',
      signalWarning: 'weak',
      duration: '1 hour',
      coordinates: { lat: 38.6785, lng: 34.8554 },
      tags: ['fairy-chimneys', 'hermitage', 'zelve'],
    },
  ],
  phrases: [
    {
      id: 'tr-1',
      category: 'essentials',
      english: 'Hello / Thank you very much',
      local: 'Merhaba / Çok teşekkür ederim',
      phonetic: 'mehr-HAH-bah / chohk teh-shek-KEWR eh-deh-reem',
    },
    {
      id: 'tr-2',
      category: 'essentials',
      english: 'Excuse me, how do I get to the trailhead / Göreme?',
      local: 'Affedersiniz, yürüyüş yoluna / Göreme’ye nasıl giderim?',
      phonetic: 'ahf-feh-DEHR-see-neez, yew-rew-YEWSH yoh-loo-nah / GUR-eh-meh-yeh nah-SUHL gee-deh-reem?',
    },
    {
      id: 'tr-3',
      category: 'transport',
      english: 'How much is a taxi to Göreme?',
      local: 'Göreme’ye taksi ne kadar tutar?',
      phonetic: 'GUR-eh-meh-yeh TAHK-see neh kah-DAHR too-tahr?',
      context: 'Ask before getting in or request the meter (taksimetre).',
    },
    {
      id: 'tr-4',
      category: 'food',
      english: 'I have a nut / gluten allergy. Does this contain it?',
      local: 'Fıstık / glüten alerjim var. Bunda var mı?',
      phonetic: 'fuhs-TUHK / glew-TEHN ah-lehr-JEEM vahr. boon-DAH vahr muh?',
      context: 'Essential for local stews (Testi Kebabı) and baklava.',
    },
    {
      id: 'tr-5',
      category: 'food',
      english: 'Can we have two Turkish teas and water, please?',
      local: 'İki çay ve su alabilir miyiz, lütfen?',
      phonetic: 'ee-KEE chahy veh soo ah-lah-bee-LEER mee-yeez, lewt-FEHN?',
    },
    {
      id: 'tr-6',
      category: 'emergency',
      english: 'I am lost on the valley trail and have no phone signal. Can you help?',
      local: 'Vadide yolumu kaybettim ve telefonum çekmiyor. Yardım edebilir misiniz?',
      phonetic: 'vah-dee-DEH yoh-loo-moo kahy-beht-TEEM veh teh-leh-foh-noom chehk-mee-yohr. yahr-DUHM eh-deh-bee-LEER mee-see-neez?',
    },
    {
      id: 'tr-7',
      category: 'etiquette',
      english: 'May I take a photo here?',
      local: 'Burada fotoğraf çekebilir miyim?',
      phonetic: 'boo-rah-DAH foh-toh-rahf cheh-keh-bee-LEER mee-yeem?',
    },
  ],
  createdAt: 1764200000000,
  source: 'built-in',
};
