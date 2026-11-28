interface CeppLogoProps {
  className?: string;
  variant?: 'sky' | 'monochrome';
}

const HEX_STAR_PATH =
  'M775.683 323.021C783.305 327.525 788 335.849 788 344.857V656.143C788 665.151 783.305 673.475 775.683 677.979L512.317 833.622C504.695 838.126 495.305 838.126 487.683 833.622L224.317 677.979C216.695 673.475 212 665.151 212 656.143V344.857C212 335.849 216.695 327.525 224.317 323.021L487.683 167.378C495.305 162.874 504.695 162.874 512.317 167.378L775.683 323.021ZM523.383 308.286C515.94 285.203 484.06 285.203 476.617 308.286L461.438 355.318C456.716 369.938 440.403 376.848 426.966 369.919L383.761 347.635C362.554 336.707 340.002 359.81 350.684 381.517L372.454 425.742C379.218 439.498 372.453 456.201 358.165 461.028L312.218 476.541C289.672 484.161 289.672 516.814 312.218 524.434L358.165 539.947C372.452 544.774 379.215 561.478 372.454 575.233L350.684 619.483C340.011 641.188 362.556 664.269 383.761 653.34L426.966 631.056C440.406 624.126 456.721 631.054 461.438 645.682L476.617 692.689C484.06 715.772 515.94 715.772 523.383 692.689L538.562 645.682C543.279 631.054 559.594 624.126 573.034 631.056L616.239 653.34C637.444 664.269 659.989 641.188 649.316 619.483L627.546 575.233C620.785 561.478 627.548 544.774 641.835 539.947L687.782 524.434C710.328 516.814 710.328 484.161 687.782 476.541L641.835 461.028C627.547 456.201 620.782 439.498 627.546 425.742L649.316 381.517C659.998 359.81 637.446 336.707 616.239 347.635L573.034 369.919C559.597 376.848 543.284 369.938 538.562 355.318L523.383 308.286Z';

export function CeppLogo({ className = 'h-7 w-7', variant = 'sky' }: CeppLogoProps) {
  if (variant === 'monochrome') {
    return (
      <svg
        viewBox="200 155 600 690"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path d={HEX_STAR_PATH} fillRule="evenodd" clipRule="evenodd" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 1000 1000"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id="ceppRoundedTile">
          <rect width="1000" height="1000" rx="220" />
        </clipPath>
        <filter id="ceppMarkShadow" x="150" y="120" width="700" height="780" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="14" stdDeviation="18" floodColor="#181818" floodOpacity="0.28" />
        </filter>
      </defs>
      <g clipPath="url(#ceppRoundedTile)">
        <image
          href="/images/cepp-logo-sky.jpg"
          x="0"
          y="0"
          width="1000"
          height="1000"
          preserveAspectRatio="xMidYMid slice"
        />
        <rect width="1000" height="1000" fill="#1A1A1A" fillOpacity="0.12" />
      </g>
      <path
        d={HEX_STAR_PATH}
        fillRule="evenodd"
        clipRule="evenodd"
        fill="#FFFFFF"
        filter="url(#ceppMarkShadow)"
      />
    </svg>
  );
}
