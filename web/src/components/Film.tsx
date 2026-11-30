import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

// Scroll-driven scenes. Each one is pinned full screen and gets --p (0..1) while it scrolls past;
// all movement is CSS on --p (see "Film" in index.css).

/** visible between a and b of the scene's progress */
const cue = (a: number, b = 2) => ({ '--a': a, '--b': b }) as CSSProperties;

// Cards sit beside the phone on wide screens, above or below it on narrow ones; a line joins each to its spot.
function aim(scene: HTMLElement) {
  const stage = scene.firstElementChild!.getBoundingClientRect();
  const wide = stage.width >= 1024;
  scene.querySelectorAll<HTMLElement>('[data-card]').forEach((card) => {
    const i = card.dataset.card;
    const dot = scene.querySelector(`[data-dot="${i}"]`)!.getBoundingClientRect();
    const x = dot.x + dot.width / 2 - stage.x;
    const y = dot.y + dot.height / 2 - stage.y;
    const w = wide ? 280 : Math.min(420, stage.width - 32);
    card.style.width = `${w}px`;
    const h = card.offsetHeight;
    const right = card.dataset.side === 'r';
    const left = wide ? stage.width / 2 + (right ? 190 : -190 - w) : (stage.width - w) / 2;
    const top = wide ? Math.min(stage.height - h - 20, Math.max(90, y - h / 2)) : y > stage.height * 0.55 ? 84 : stage.height - h - 16;
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    const line = scene.querySelector(`[data-line="${i}"]`)!;
    const from = wide ? [right ? left : left + w, top + h / 2] : [Math.min(left + w - 28, Math.max(left + 28, x)), top < y ? top + h : top];
    ['x1', 'y1', 'x2', 'y2'].forEach((k, n) => line.setAttribute(k, String([...from, x, y][n])));
  });
}

function Scene({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      // the first screen of travel is the sheet above pulling off, the last is the next one sliding on
      const p = Math.min(1, Math.max(0, (-r.top - innerHeight) / (r.height - 3 * innerHeight)));
      el.style.setProperty('--p', p.toFixed(3));
      aim(el);
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
    };
  }, []);
  // a re-rendered card starts unpositioned (top left) until the next scroll
  useEffect(() => aim(ref.current!));
  return (
    <section ref={ref} aria-label={label} className="film relative h-[900svh]">
      <div className="sticky top-0 h-svh overflow-hidden bg-[#2a1a12] text-white">{children}</div>
    </section>
  );
}

function StatusBar({ className = '' }: { className?: string }) {
  // the visitor's own clock, like the phone in their hand
  const clock = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const [time, setTime] = useState(clock);
  useEffect(() => {
    const id = setInterval(() => setTime(clock), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={`font-label absolute inset-x-0 top-0 flex h-[8%] items-center justify-between px-[9cqw] text-[6cqw] ${className}`}>
      <span>{time}</span>
      <span className="flex items-end gap-[1cqw]" aria-hidden="true">
        {[3, 4.5, 6, 7.5].map((h, i) => (
          <span key={h} className="film-bar w-[1.8cqw] bg-current" style={{ height: `${h}cqw`, ...cue(0.075 - i * 0.015) }} />
        ))}
      </span>
    </div>
  );
}

// Each note names one spot on the screen (x, y in % of the glass); one is visible per tenth of the scroll.
const NOTES: { x: number; y: number; side: 'l' | 'r'; title: string; text: string }[] = [
  { x: 84, y: 4, side: 'r', title: 'The bars go', text: 'Deep in a valley the signal drops. Cepp is built for exactly this moment.' },
  { x: 26, y: 45, side: 'l', title: 'Still knows where you are', text: 'Your GPS and the city file are on the phone, so the nearest place needs no network.' },
  { x: 62, y: 58, side: 'r', title: 'The route stays', text: 'Roads, stops and drive times are saved with the map. No signal, no waiting.' },
  { x: 50, y: 9, side: 'l', title: 'Real places only', text: 'Every stop comes from a city file checked by hand, so nothing here is made up.' },
  { x: 7, y: 64, side: 'l', title: 'Local AI translates', text: 'On a phone with an on-device model, the translation happens on the phone and the conversation stays there.' },
  { x: 72, y: 76, side: 'r', title: 'And helps you answer', text: 'Three replies you could give, ready in Turkish. Tap one and show it.' },
  { x: 6, y: 36, side: 'l', title: 'Then ask anything', text: 'A friend’s answer, grounded in the same city file: where to go, what to order, what to skip.' },
  { x: 62, y: 10, side: 'r', title: 'It says who answered', text: 'This one came from the cloud, with signal. Without it, the on-device model or the saved city file takes over.' },
  { x: 52, y: 35, side: 'l', title: 'SOS needs no signal', text: 'Your GPS position comes from the satellites, and 112 is one tap away.' },
  { x: 90, y: 49, side: 'r', title: 'Words they understand', text: 'An on-device model writes this Turkish sentence from the map, so your location never leaves the phone.' },
];
const at = (i: number) => cue(i === 0 ? -1 : i / 10 + 0.01, i === NOTES.length - 1 ? 2 : (i + 1) / 10 - 0.01);

// real screens from the Android app, under our own status bar
const SCREENS = ['home', 'route', 'talk', 'chat'];

function SignalScene() {
  return (
    <Scene label="What Cepp still does when the signal drops">
      {/* the painting and the hand share one box that always covers the screen, so they stay aligned */}
      <div className="film-stage">
        <img src="/images/landing/film/signal.jpg" alt="Surreal oil painting seen through your own eyes: your hand holds up a phone over Cappadocia, among floating fairy chimneys, balloons and a long-legged horse" className="h-full w-full" />
        {/* hand and phone, cut out of the same painting; position in % of the 2752x1536 original */}
        <div className="film-hand absolute left-[36.34%] top-[31.25%] h-[68.75%] w-[43.6%]">
          <img src="/images/landing/film/signal-hand.webp" alt="" className="h-full w-full" />
          <div className="film-screen absolute left-[17.71%] top-[2.65%] h-[63.83%] w-[27.88%] overflow-hidden bg-[var(--paper)] text-[var(--ink)]">
            {SCREENS.map((name, i) => (
              <div key={name} className="cue absolute inset-0 bg-[var(--paper)]" style={cue(i === 0 ? -1 : i * 0.2)}>
                <img src={`/images/landing/film/${name}.jpg`} alt="" className="absolute inset-x-0 bottom-0 h-[94%] w-full" />
              </div>
            ))}
            <StatusBar />
            <div className="cue font-dot absolute inset-x-[10cqw] top-[10%] rounded-full bg-white py-[3cqw] text-center text-[9cqw] text-[var(--red)] shadow-lg" style={cue(0.06, 0.19)}>NO SIGNAL</div>

            {/* a sample card; the sentence is a real one built from the map */}
            <div className="cue absolute inset-0 bg-[var(--red)] text-white" style={cue(0.8)}>
              <StatusBar />
              <div className="absolute inset-x-[6cqw] top-[10%] flex flex-col gap-[4cqw]">
                <div className="font-dot text-[18cqw] leading-none">SOS</div>
                <div className="font-dot rounded-[6cqw] bg-white px-[5cqw] py-[3cqw] text-[14cqw] leading-none text-[var(--red)]">112</div>
                <div className="font-dot text-[8cqw] leading-tight">38.64310<br />34.82890</div>
                <p lang="tr" className="rounded-[6cqw] bg-white p-[5cqw] text-[6.4cqw] font-semibold leading-snug text-[var(--ink)]">Yardıma ihtiyacım var. Nevşehir, Merkez, Göreme, Belediye Caddesi civarındayım.</p>
              </div>
            </div>
            <span className="absolute left-1/2 top-[2%] h-[3.6%] w-[30%] -translate-x-1/2 rounded-full bg-black" />
            {NOTES.map((n, i) => (
              <span key={n.title} data-dot={i} aria-hidden="true" className="callout absolute h-[7cqw] w-[7cqw] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.2cqw] border-white bg-[var(--red)] shadow-md" style={{ ...at(i), left: `${n.x}%`, top: `${n.y}%` }} />
            ))}
          </div>
        </div>
      </div>

      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
        {NOTES.map((n, i) => (
          <line key={n.title} data-line={i} className="callout" style={at(i)} stroke="#fff" strokeWidth="2" strokeDasharray="6 5" />
        ))}
      </svg>
      {NOTES.map((n, i) => (
        <div key={n.title} data-card={i} data-side={n.side} className="callout absolute rounded-[22px] bg-white p-4 text-[var(--ink)] shadow-[0_16px_40px_rgba(17,17,17,0.3)] md:p-5" style={at(i)}>
          <h2 className="text-xl font-semibold tracking-[-0.03em] md:text-2xl">{n.title}</h2>
          <p className="mt-1.5 text-[15px] leading-snug text-[var(--ink-2)]">{n.text}</p>
        </div>
      ))}
    </Scene>
  );
}

export function Film() {
  return (
    // pulled up under the sheet before it (36px short of its rounded corners), so it is already there when that sheet leaves
    <div id="story" className="relative -mt-[calc(100svh-36px)]">
      <SignalScene />
    </div>
  );
}
