import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

// Scroll-driven scenes. Each one is pinned full screen and gets --p (0..1) while it scrolls past;
// all movement is CSS on --p (see "Film" in index.css).

/** visible between a and b of the scene's progress */
const cue = (a: number, b = 2) => ({ '--a': a, '--b': b }) as CSSProperties;

function Scene({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      // the first screen of travel is the sheet above pulling off, the last is the next one sliding on
      const p = Math.min(1, Math.max(0, (-r.top - innerHeight) / (r.height - 3 * innerHeight)));
      el.style.setProperty('--p', p.toFixed(3));
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
    };
  }, []);
  return (
    <section ref={ref} aria-label={label} className="film relative h-[500svh]">
      <div className="sticky top-0 h-svh overflow-hidden bg-[#2a1a12] text-white">{children}</div>
    </section>
  );
}

function Caption({ a, b, title, children }: { a: number; b?: number; title: string; children: ReactNode }) {
  return (
    <div className="cue absolute inset-x-4 bottom-5 mx-auto max-w-md rounded-[24px] bg-white p-5 text-[var(--ink)] md:inset-x-auto md:bottom-10 md:left-10" style={cue(a, b)}>
      <h2 className="text-2xl font-semibold tracking-[-0.03em] md:text-3xl">{title}</h2>
      <p className="mt-2 text-[15px] leading-snug text-[var(--ink-2)] md:text-base">{children}</p>
    </div>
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
          <span key={h} className="film-bar w-[1.8cqw] bg-current" style={{ height: `${h}cqw`, ...cue(0.28 - i * 0.06) }} />
        ))}
      </span>
    </div>
  );
}

function SignalScene() {
  return (
    <Scene label="The signal drops and Cepp switches to the model on the phone">
      {/* the painting and the hand share one box that always covers the screen, so they stay aligned */}
      <div className="film-stage">
        <img src="/images/landing/film/signal.jpg" alt="Surreal oil painting seen through your own eyes: your hand holds up a phone over Cappadocia, among floating fairy chimneys, balloons and a long-legged horse" className="h-full w-full" />
        {/* hand and phone, cut out of the same painting; position in % of the 2752x1536 original */}
        <div className="film-hand absolute left-[36.34%] top-[31.25%] h-[68.75%] w-[43.6%]">
          <img src="/images/landing/film/signal-hand.webp" alt="" className="h-full w-full" />
          <div className="film-screen absolute left-[17.71%] top-[2.65%] h-[63.83%] w-[27.88%] overflow-hidden text-white">
                        <StatusBar className="bg-black" />
            {/* the app takes over the whole display, status bar included */}
            <div className="cue absolute inset-0 bg-[var(--paper)] text-[var(--ink)]" style={cue(0.32)}>
              <StatusBar />
              <span className="absolute left-1/2 top-[2%] h-[3.6%] w-[30%] -translate-x-1/2 rounded-full bg-black" />
            </div>
            <div className="cue font-dot absolute inset-x-0 top-[34%] text-center text-[13cqw] text-[var(--red)]" style={cue(0.36, 0.62)}>NO SIGNAL</div>
            <div className="cue absolute inset-x-[6cqw] top-[24%] text-center text-[var(--ink)]" style={cue(0.66)}>
              <div className="font-dot text-[13cqw]">ON DEVICE</div>
              <p className="mt-[8cqw] rounded-[6cqw] bg-white p-[6cqw] text-left text-[7cqw] leading-snug">Still with you. Ask me anything about the valley.</p>
            </div>
            <div className="cue font-label absolute inset-x-[8cqw] bottom-[5%] flex items-center justify-center gap-[3cqw] rounded-full bg-white py-[3cqw] text-[6cqw] text-[var(--ink)]" style={cue(0.66)}>
              <span className="led led-on" />On device
            </div>
          </div>
        </div>
      </div>

      <Caption a={-1} b={0.3} title="Down in the valley">One more photo, and the signal starts to go.</Caption>
      <Caption a={0.36} b={0.62} title="No bars">Most apps stop here.</Caption>
      <Caption a={0.66} title="Cepp switches to the phone">On phones and browsers with an on-device model, Gemini Nano takes over. Without one, the hand-checked city file still answers.</Caption>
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
