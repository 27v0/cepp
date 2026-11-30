import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ChevronDown } from 'lucide-react';
import { CeppLogo } from './CeppLogo';
import { Film } from './Film';
import { CAPPADOCIA_PACK } from '../data/cappadociaPack';

const APK_URL = 'https://github.com/27v0/cepp/releases/latest/download/cepp.apk';
const REPO_URL = 'https://github.com/27v0/cepp';
const TESTFLIGHT_URL = ''; // paste the public link once Beta App Review approves it

type InstallEvent = Event & { prompt: () => Promise<unknown> };
// Chrome fires this once, possibly before React mounts, so it is caught at module load.
let installEvent: InstallEvent | null = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e as InstallEvent;
  dispatchEvent(new Event('cepp-installable'));
});

const btn = 'inline-flex h-14 items-center justify-center rounded-full px-7 text-base font-semibold transition duration-200 hover:-translate-y-0.5 active:translate-y-0 motion-reduce:transform-none';
const btnInk = `${btn} bg-[var(--ink)] text-white hover:bg-black`;
const btnLine = `${btn} border border-[var(--ink)] hover:bg-white`;
const h2 = 'text-[40px] font-semibold leading-[1.02] tracking-[-0.04em] md:text-6xl';
// the two meanings of "local", written above and below the word
const gloss = 'absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium leading-5 tracking-normal text-[var(--ink-2)] md:text-[15px]';

const STEPS = [
  {
    img: 'home',
    alt: 'Cepp home screen with the nearest place, a suggestion for this afternoon, popular routes and the local tools button',
    title: 'It speaks first',
    body: 'Open it and there is already an idea for this hour, near where you stand. Behind it is a city file checked by hand: places, routes and phrases.',
  },
  {
    img: 'map',
    alt: 'Cepp map of Cappadocia with place pins and an ask box',
    title: 'The map stays when the signal drops',
    body: 'Save it once. Roads, places and your own position keep working in valleys and on empty roads. Ask for a quiet sunset spot and Cepp picks from the city file.',
  },
  {
    img: 'chat',
    alt: 'Cepp chat screen with a Plan my day button and suggested questions about Cappadocia',
    title: 'Ask like you would ask a friend',
    body: 'Where do locals eat? I have three hours, what should I see? Cepp answers from the city file, and Plan my day turns four quick questions into a route.',
  },
  {
    img: 'talk',
    alt: 'Cepp face-to-face translation screen, Turkish on the upper half turned toward the other person, English below',
    title: 'One phone, two languages',
    body: 'Put it between you. Your half reads your way up, theirs faces them. Speak or type, in English or Turkish.',
  },
  {
    img: 'local',
    alt: 'Cepp local screen with weather, exchange rate, SOS and tips on getting around, money, manners and scams',
    title: 'What a local would tell you',
    body: 'Getting around, which apps people really use, money, manners and the tricks not to fall for. The tips are written down, so they read without a signal.',
  },
  {
    img: 'sos',
    alt: 'Cepp emergency card with the 112 call button, nearest hospital and GPS coordinates',
    title: 'Help, in words they understand',
    body: 'Open SOS for the 112 call button, the nearest hospital, your GPS position and a Turkish sentence about where you are, to read out loud.',
  },
];

// Mirrors the routing in services/hybridAI.ts
function route(signal: boolean, model: boolean) {
  if (model) return signal
    ? { where: 'ON DEVICE', mode: 'PREFER_ON_DEVICE', led: 'led-on', text: 'Gemini Nano answers on your phone or laptop. Detailed trip plans still go to a larger cloud model.' }
    : { where: 'ON DEVICE', mode: 'ONLY_ON_DEVICE', led: 'led-on', text: 'No connection, no problem. Gemini Nano answers, and what you ask stays on the device.' };
  return signal
    ? { where: 'CLOUD', mode: 'ONLY_IN_CLOUD', led: 'led-amber', text: 'This device has no model, so Gemini in the cloud answers through Firebase AI Logic.' }
    : { where: 'CITY FILE', mode: 'NO MODEL', led: 'led-red', text: 'No signal and no model. Cepp answers from the hand-checked city file instead of guessing.' };
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex w-full items-center justify-between gap-4 rounded-full border border-white/20 py-3 pl-6 pr-3 text-left font-semibold hover:border-white/50">
      {label}
      <span className={`flex h-9 w-16 shrink-0 rounded-full p-1 transition-colors ${on ? 'bg-[#1fbf5b]' : 'bg-white/20'}`}>
        <span className={`h-7 w-7 rounded-full bg-white transition-transform ${on ? 'translate-x-7' : ''}`} />
      </span>
    </button>
  );
}

// a slab with real depth: stacked layers behind the screen, so the visible side follows the rotation
function Device({ children, className = '', inner }: { children: ReactNode; className?: string; inner?: Ref<HTMLDivElement> }) {
  return (
    <div ref={inner} className={`device ${className}`}>
      {Array.from({ length: 34 }, (_, i) => (
        <span key={i} className="device-side" style={{ transform: `translateZ(-${i + 1}px)` }} aria-hidden="true" />
      ))}
      <div className="device-face">{children}</div>
    </div>
  );
}

function Story() {
  const [active, setActive] = useState(0);
  const steps = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))),
      { rootMargin: '-50% 0px -50% 0px' },
    );
    steps.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  // the phone turns a little as the story scrolls past
  const box = useRef<HTMLElement>(null);
  const device = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let mx = 0, my = 0; // pointer, -0.5..0.5
    const tilt = () => {
      const r = box.current!.getBoundingClientRect();
      const t = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
      const wave = t * Math.PI * (STEPS.length - 1) / 2;
      const y = -16 * Math.cos(wave) + mx * 22;
      const x = 6 * Math.sin(wave) - my * 16;
      device.current!.style.transform = `rotateY(${y.toFixed(2)}deg) rotateX(${x.toFixed(2)}deg) rotateZ(${(3 * Math.cos(wave)).toFixed(2)}deg)`;
    };
    const point = (e: PointerEvent) => {
      mx = e.clientX / innerWidth - 0.5;
      my = e.clientY / innerHeight - 0.5;
      tilt();
    };
    tilt();
    addEventListener('scroll', tilt, { passive: true });
    addEventListener('pointermove', point, { passive: true });
    return () => {
      removeEventListener('scroll', tilt);
      removeEventListener('pointermove', point);
    };
  }, []);

  return (
    <section ref={box} id="how" className="overflow-x-clip mx-auto max-w-6xl px-5 sm:px-8 md:grid md:grid-cols-2 md:gap-16">
      <div>
        {STEPS.map((s, i) => (
          <div key={s.img} data-i={i} ref={(el) => { steps.current[i] = el; }} className="flex flex-col justify-center py-14 md:min-h-svh md:py-0">
            <span className="font-dot text-3xl text-[var(--red)]">{`0${i + 1}`}</span>
            <h2 className={`${h2} mt-3`}>{s.title}</h2>
            <p className="mt-5 max-w-md text-lg text-[var(--ink-2)]">{s.body}</p>
            <div className="mx-auto mt-10 w-[260px] [perspective:1100px] md:hidden">
              <Device className="phone-scroll">
                <img src={`/images/landing/${s.img}.jpg`} alt={s.alt} width={600} height={1214} loading="lazy" className="block h-auto w-full" />
              </Device>
            </div>
          </div>
        ))}
      </div>
      <div className="sticky top-0 hidden h-svh items-center justify-center [perspective:1400px] md:flex">
        <Device inner={device} className="h-[min(78svh,740px)] transition-transform duration-150 ease-out">
          <div className="relative aspect-[600/1214] h-full">
            {STEPS.map((s, i) => (
              <img
                key={s.img}
                src={`/images/landing/${s.img}.jpg`}
                alt={s.alt}
                aria-hidden={i !== active}
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 motion-reduce:transition-none ${i === active ? 'opacity-100' : 'opacity-0'}`}
              />
            ))}
          </div>
        </Device>
      </div>
    </section>
  );
}

function Hybrid() {
  const [signal, setSignal] = useState(true);
  const [model, setModel] = useState(true);
  const r = route(signal, model);
  return (
    <section id="hybrid" className="mx-3 rounded-[36px] bg-[var(--ink)] px-5 py-16 text-[#f2f1ec] sm:mx-6 md:px-14 md:py-24">
      <div className="mx-auto max-w-5xl">
        <h2 className={h2}>Where the thinking happens</h2>
        <p className="mt-5 max-w-xl text-lg text-white/70">Cepp runs Gemini on the device and in the cloud through Firebase AI Logic. Flip the switches to see who answers.</p>
        <div className="mt-12 grid gap-6 md:grid-cols-[1fr_1.4fr]">
          <div className="flex flex-col justify-center gap-3">
            <Toggle label="Signal" on={signal} set={setSignal} />
            <Toggle label="Model on the device" on={model} set={setModel} />
          </div>
          <div aria-live="polite" className="flex min-h-[260px] flex-col justify-between rounded-[28px] border border-white/15 bg-white/5 p-7">
            <div className="font-label flex items-center gap-2 text-xs text-white/60"><span className={`led ${r.led}`} />{r.mode}</div>
            <div className="font-dot my-5 text-5xl md:text-7xl">{r.where}</div>
            <p className="max-w-md text-white/75">{r.text}</p>
          </div>
        </div>
        <p className="mt-8 max-w-xl text-sm text-white/60">Places, phone numbers and distances come from the city file and OpenStreetMap, not from a model.</p>
      </div>
    </section>
  );
}

function Get() {
  const [canInstall, setCanInstall] = useState(!!installEvent);
  useEffect(() => {
    const on = () => setCanInstall(true);
    addEventListener('cepp-installable', on);
    return () => removeEventListener('cepp-installable', on);
  }, []);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const install = async () => {
    await installEvent?.prompt();
    installEvent = null; // a prompt can be used only once
    setCanInstall(false);
  };
  const card = 'panel flex flex-col items-start rounded-[28px] p-7';

  return (
    <section id="get" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8 md:py-28">
      <div className="flex items-end justify-between gap-8">
        <div>
          <h2 className={h2}>Put it in your pocket</h2>
          <p className="mt-5 max-w-md text-lg text-[var(--ink-2)]">Free, no account. Use it in the browser or install the app.</p>
        </div>
        <img src="/images/landing/qr.svg" alt="QR code that opens cepp.com.tr on your phone" width={144} height={144} className="hidden h-36 w-36 md:block" />
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <div className={card}>
          <h3 className="text-2xl font-semibold tracking-tight">Web app</h3>
          <p className="mt-3 flex-1 text-[var(--ink-2)]">
            {canInstall ? 'Install it from here. It gets its own icon and opens without the browser bar.'
              : ios ? 'In Safari, tap Share, then Add to Home Screen.'
              : 'Open it, then choose Install app or Add to Home Screen in your browser menu.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {canInstall && <button type="button" onClick={install} className={btnInk}>Install Cepp</button>}
            <a href="/app" className={canInstall ? btnLine : btnInk}>Open in browser</a>
          </div>
        </div>
        <div className={card}>
          <h3 className="text-2xl font-semibold tracking-tight">Android app</h3>
          <p className="mt-3 flex-1 text-[var(--ink-2)]">An APK for Android 8 and later. Your phone will ask you to allow installs from the browser. The on-device model needs a Gemini Nano phone; others use the cloud.</p>
          <a href={APK_URL} className={`${btnInk} mt-6`}>Download APK</a>
        </div>
        <div className={card}>
          <h3 className="text-2xl font-semibold tracking-tight">iPhone app</h3>
          <p className="mt-3 flex-1 text-[var(--ink-2)]">
            Chat, translation and SOS, through Apple’s TestFlight.{!TESTFLIGHT_URL && ' The public link is waiting for Apple’s review; until then use the web app.'}
          </p>
          {TESTFLIGHT_URL
            ? <a href={TESTFLIGHT_URL} className={`${btnInk} mt-6`}>Join on TestFlight</a>
            : <span className="font-label mt-6 flex h-14 items-center gap-2 text-xs text-[var(--muted)]"><span className="led led-amber" />In review</span>}
        </div>
      </div>
    </section>
  );
}

// Turkish "c" is /dʒ/ (as in jam), not "k" and not "ch" (that is "ç").
function DictionaryCard() {
  const num = 'font-dot text-[var(--red)]';
  return (
    <aside aria-label="How to say Cepp, and what it means" className="rounded-[36px] border border-[var(--rule)] bg-white p-7 text-lg leading-snug md:p-14 md:text-xl">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-7xl font-semibold tracking-[-0.04em] md:text-9xl">Cepp</span>
        <span className="text-2xl md:text-3xl">/dʒɛp/</span>
        <em className="text-[var(--muted)]">noun</em>
      </div>
      <p className="mt-1 text-[var(--ink-2)]">Say <b>“jep”</b>: a Turkish <em>c</em> sounds like the j in <em>jam</em>.</p>
      <ol className="mt-6 space-y-3 border-t border-[var(--ink)]/20 pt-6">
        <li className="flex gap-3"><span className={num}>1</span><span>From Turkish <em lang="tr">cep</em>, “pocket”, plus <em>app</em>.</span></li>
        <li className="flex gap-3"><span className={num}>2</span><span>A <em>local</em> friend: one who knows the city, and one that runs on your device.</span></li>
      </ol>
    </aside>
  );
}

function Region() {
  const [sent, setSent] = useState(false);
  const field = 'mt-1.5 w-full rounded-2xl border border-[var(--rule)] bg-white px-4 py-3 text-base';
  return (
    <section id="region" className="mx-auto max-w-6xl scroll-mt-24 px-5 sm:px-8">
      <div className="panel grid gap-10 rounded-[36px] p-6 md:grid-cols-2 md:p-14">
        <div>
          <h2 className={h2}>Know a place well? Add it.</h2>
          <p className="mt-5 max-w-md text-lg text-[var(--ink-2)]">I live in Cappadocia, so that is where the demo starts. New regions will be added together with people who know them: residents, guides, anyone who can check the facts on the ground.</p>
        </div>
        {/* shortcut: nothing is sent yet; wire to Resend once the design is settled */}
        <form className="grid gap-4 text-sm font-semibold" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
          <label>Your name<input name="name" autoComplete="name" required className={field} /></label>
          <label>Email<input name="email" type="email" autoComplete="email" required className={field} /></label>
          <label>Region and country<input name="region" required className={field} /></label>
          <label>How do you know it?<textarea name="how" rows={3} required className={field} /></label>
          <button type="submit" className={btnInk}>Apply with your region</button>
          <p role="status" className="font-normal text-[var(--ink-2)]">{sent ? 'Applications are not open yet, so nothing was sent. Please try again soon.' : ''}</p>
        </form>
      </div>
    </section>
  );
}

const PHOTOS = ['uchisar', 'goreme', 'love', 'pasabag', 'ihlara', 'derinkuyu'];

export function Landing() {
  // the QR code links to #get, which does not exist until React has rendered
  useEffect(() => { if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); }, []);
  const places = CAPPADOCIA_PACK.landmarks;
  const shown = places.filter((p) => PHOTOS.some((k) => p.image?.includes(k)));

  return (
    <div className="landing text-[var(--ink)]">
      <nav aria-label="Main" className="fixed inset-x-3 top-3 z-20 mx-auto flex max-w-2xl items-center justify-between rounded-full bg-white p-1.5 text-sm font-semibold text-[var(--ink)] shadow-[0_10px_30px_rgba(17,17,17,0.18)]">
        <a href="#top" className="flex items-center gap-2.5 pr-3"><CeppLogo className="h-11 w-11 rounded-full" />Cepp</a>
        <div className="hidden text-[var(--ink-2)] sm:flex">
          <a href="#how" className="px-3 py-3 hover:text-[var(--ink)]">How it works</a>
          <a href="#hybrid" className="px-3 py-3 hover:text-[var(--ink)]">Hybrid AI</a>
          <a href="#region" className="px-3 py-3 hover:text-[var(--ink)]">Your region</a>
        </div>
        <a href="#get" className="flex h-11 items-center rounded-full bg-[var(--ink)] px-5 text-white">Get Cepp</a>
      </nav>

      <header
        id="top"
        className="flex flex-col"
        onPointerMove={(e) => {
          // pointer position as -0.5..0.5, read by .local-3d and .gloss-* in CSS
          e.currentTarget.style.setProperty('--mx', String(e.clientX / innerWidth - 0.5));
          e.currentTarget.style.setProperty('--my', String(e.clientY / innerHeight - 0.5));
        }}
      >
        {/* the painting stays put while the next sheet slides over it */}
        <div className="sticky top-0 h-svh overflow-hidden">
          <img src="/images/cappadocia-cover.jpg" alt="Painting of hot air balloons, horses and fairy chimneys in Cappadocia at sunset" width={2752} height={1536} className="landing-hero absolute inset-0 h-full w-full object-cover" />
          {/* a soft light behind the text only, so the painting keeps its colour */}
          <div className="hero-light absolute inset-0" />
          <div className="landing-rise relative flex h-full flex-col px-4 pt-20 sm:px-8">
            <h1 className="pt-6 text-center text-[clamp(44px,7vw,96px)] max-[374px]:text-[36px] font-semibold leading-[0.95] tracking-[-0.05em]">
                Your{' '}
                <span className="relative mx-[0.07em] inline-block">
                  <span className={`${gloss} gloss-top bottom-full`}>(from around here)</span>
                  <em className="local-3d pr-[0.04em] text-[var(--red)]">local</em>
                  <span className={`${gloss} gloss-bottom top-full`}>(runs on your device)</span>
                </span>{' '}
                friend.
                <span className="mt-6 block md:mt-7">In your pocket.</span>
              </h1>
            <div className="mt-6 text-center md:mt-8">
              <p className="mx-auto max-w-xl text-base md:text-lg text-[var(--ink)]"><strong className="font-semibold text-[var(--ink)]">Built for dead zones:</strong> when the signal drops, Cepp keeps helping from your phone. Made for any place on earth, starting with our pilot region, Cappadocia.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <a href="/app" className={btnInk}>Open web app</a>
                <a href="#get" className={`${btnLine} bg-white/70`}>Download</a>
              </div>
            </div>
          </div>
          <a href="#meaning" aria-label="Scroll down" className="absolute bottom-6 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-white/80 shadow-[0_8px_24px_rgba(17,17,17,0.18)]">
            <ChevronDown className="scroll-cue h-6 w-6" />
          </a>
        </div>
        <section id="meaning" aria-label="What Cepp means" className="relative z-10 flex min-h-svh items-center rounded-t-[36px] cepp-pattern px-5 py-20 shadow-[0_-20px_50px_rgba(40,25,10,0.2)] sm:px-8">
          <div className="mx-auto w-full max-w-4xl">
            <DictionaryCard />
          </div>
        </section>
      </header>

      <main>
        <Film />
        {/* slides over the pinned scene */}
        <div className="relative z-10 -mt-[100svh] rounded-t-[36px] bg-[var(--paper)] shadow-[0_-20px_50px_rgba(40,25,10,0.25)]">
          <Story />
        </div>
        <Hybrid />

        <section className="py-20 md:py-28">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2 className={h2}>Cappadocia first. Then the world.</h2>
            <p className="mt-5 max-w-2xl text-lg text-[var(--ink-2)]">Cappadocia is our pilot region, with {places.length} places checked by hand. A city is one file of places, routes, phrases and emergency help, so the same app can grow to cities everywhere.</p>
          </div>
          <ul className="rail mt-10 px-5 sm:px-8" tabIndex={0} aria-label="Places in Cappadocia">
            {shown.map((p) => (
              <li key={p.id} className="group relative h-[380px] w-[280px] overflow-hidden rounded-[28px] md:h-[480px] md:w-[360px]">
                <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none" />
                <span className="absolute inset-x-3 bottom-3 rounded-full bg-[var(--paper)] px-4 py-2 text-sm font-semibold">{p.name}</span>
              </li>
            ))}
          </ul>
        </section>

        <Region />

        <Get />
      </main>

      <footer className="mx-auto max-w-6xl px-5 pb-8 sm:px-8">
        <DictionaryCard />
        <nav aria-label="Footer" className="mt-8 flex flex-wrap gap-x-6 text-[15px] font-semibold">
          <a href="/app" className="py-2 hover:underline">Web app</a>
          <a href="#get" className="py-2 hover:underline">Download</a>
          <a href="#region" className="py-2 hover:underline">Add your region</a>
          <a href="/privacy.html" className="py-2 hover:underline">Privacy</a>
          <a href={REPO_URL} className="py-2 hover:underline">Source code</a>
          <a href={`${REPO_URL}/issues`} className="py-2 hover:underline">Report a problem</a>
        </nav>
        <p className="mt-5 max-w-2xl text-sm text-[var(--ink-2)]">Cepp is a travel companion, not an emergency service. AI answers can be wrong, so check what matters. In an emergency in Turkey, call 112.</p>
        <p className="mt-3 text-sm text-[var(--muted)]">
          © 2026 Cepp. Code under the Apache License 2.0. Built for #BuildHybridAI. Map data © OpenStreetMap contributors. City descriptions partly adapted from Wikipedia (CC BY-SA 4.0). <a href="/images/places/CREDITS.md" className="underline">Photo credits</a>
        </p>
      </footer>
    </div>
  );
}
