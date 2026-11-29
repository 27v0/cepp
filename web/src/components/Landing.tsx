import { CeppLogo } from './CeppLogo';

const cta = 'inline-flex h-14 items-center justify-center rounded-full bg-[var(--ink)] px-8 text-base font-semibold text-white hover:bg-black';

const SECTIONS = [
  {
    img: 'home',
    alt: 'Cepp home screen: a suggestion for right now, the nearest place with a compass, popular routes and the SOS button',
    title: 'It speaks first',
    lede: 'Open it and there is already an idea for this hour, near where you stand.',
    body: 'Behind it is a city file checked by hand: places, routes, phrases and the things only a local would tell you. Cappadocia is the first city.',
  },
  {
    img: 'map',
    alt: 'Cepp offline map of Cappadocia with place pins and an ask box',
    title: 'The map stays when signal drops',
    lede: 'Save it once. Roads, places and your own position keep working.',
    body: 'Signal disappears in valleys, underground cities and thick stone walls. Ask for a quiet sunset spot and Cepp picks from places in the city file.',
  },
  {
    img: 'sos',
    alt: 'Cepp emergency card with the call button, nearest hospital, village name and GPS coordinates',
    title: 'Help, in words they understand',
    lede: 'Hold SOS to get your village, your coordinates and one sentence in Turkish.',
    body: 'The sentence comes with a pronunciation you can read out. Code supplies every number and name, the AI only phrases them, and a check rejects invented numbers and directions.',
  },
];

export function Landing() {
  return (
    <div className="min-h-screen text-[var(--ink)]">
      <header className="relative">
        <img src="/images/cappadocia-cover.jpg" alt="Painting of hot air balloons and fairy chimneys in Cappadocia" className="h-[52vh] min-h-[280px] w-full object-cover md:h-[68vh]" />
        <div className="absolute left-4 top-4 flex items-center gap-2.5 rounded-full bg-[var(--paper)] py-1.5 pl-1.5 pr-4 sm:left-8 sm:top-8">
          <CeppLogo className="h-8 w-8 rounded-full" variant="sky" />
          <span className="font-semibold">Cepp</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 sm:px-8">
        <section className="py-12 md:py-20">
          <h1 className="max-w-3xl text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] md:text-7xl">A friend who knows the city. In your pocket.</h1>
          <p className="mt-6 max-w-xl text-lg text-[var(--ink-2)]">
            A travel companion for the places where you need it and the signal gives up. No account, no store: it opens in your browser.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href="/app" className={cta}>Open Cepp</a>
            <span className="text-sm text-[var(--muted)]">On a phone, add it to your home screen to keep it.</span>
          </div>
        </section>

        {SECTIONS.map((s, i) => (
          <section key={s.img} className="grid items-center gap-8 border-t border-[var(--rule)] py-14 md:grid-cols-2 md:gap-16 md:py-20">
            <div className={i % 2 ? 'md:order-2' : ''}>
              <h2 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">{s.title}</h2>
              <p className="font-editorial mt-4 text-2xl leading-snug">{s.lede}</p>
              <p className="mt-4 max-w-md text-[var(--ink-2)]">{s.body}</p>
            </div>
            <img
              src={`/images/landing/${s.img}.jpg`}
              alt={s.alt}
              width={600}
              height={1298}
              loading="lazy"
              className="mx-auto h-auto w-[270px] rounded-[40px] border-[8px] border-[var(--ink)] shadow-[0_24px_50px_rgba(17,17,17,0.22)]"
            />
          </section>
        ))}

        <section className="border-t border-[var(--rule)] py-14 md:py-20">
          <h2 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">Where the thinking happens</h2>
          <p className="mt-4 max-w-2xl text-[var(--ink-2)]">Cepp uses Firebase AI Logic to run Gemini in two places and picks per task.</p>
          <dl className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="panel rounded-[22px] p-6">
              <dt className="flex items-center gap-2 font-semibold"><span className="led led-on" /> On your device</dt>
              <dd className="mt-2 text-[var(--ink-2)]">Gemini Nano, in browsers that offer it. It can answer without a connection, and what you ask stays on the device.</dd>
            </div>
            <div className="panel rounded-[22px] p-6">
              <dt className="flex items-center gap-2 font-semibold"><span className="led led-amber" /> In the cloud</dt>
              <dd className="mt-2 text-[var(--ink-2)]">Gemini, when you have signal and the device has no model or the question needs more. Without either, the city file still answers.</dd>
            </div>
          </dl>
          <a href="/app" className={`${cta} mt-10`}>Open Cepp</a>
        </section>
      </main>

      <footer className="border-t border-[var(--rule)] px-5 py-8 text-center text-sm text-[var(--muted)]">
        Built for #BuildHybridAI. Map data © OpenStreetMap contributors. <a href="/images/places/CREDITS.md" className="underline">Photo credits</a>
      </footer>
    </div>
  );
}
