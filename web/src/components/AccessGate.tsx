import { useState } from 'react';
import { Lock } from 'lucide-react';
import { CeppLogo } from './CeppLogo';

interface AccessGateProps {
  expectedPasscode: string;
  onUnlock: () => void;
}

export function AccessGate({ expectedPasscode, onUnlock }: AccessGateProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() === expectedPasscode) {
      sessionStorage.setItem('cepp_preview_unlocked', '1');
      onUnlock();
    } else {
      setError(true);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-5 text-[#222222]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-6 rounded-[24px] border border-[#EBEBEB] bg-white p-8 shadow-[0_8px_30px_rgba(0,0,0,0.06)]"
      >
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#222222] text-white">
            <CeppLogo className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-[-0.03em] text-[#222222]">Cepp</h1>
          <p className="mt-1 text-xs text-[#6A6A6A]">
            Private preview — enter access code to continue.
          </p>
        </div>

        <div className="space-y-2">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8A8A]" />
            <input
              type="password"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(false);
              }}
              placeholder="Access code"
              autoFocus
              className="w-full rounded-full border border-[#DDDDDD] bg-[#FAFAFA] py-3 pl-10 pr-4 text-sm text-[#222222] focus:border-[#222222] focus:bg-white focus:outline-none"
            />
          </div>
          {error && (
            <p className="text-center text-xs font-medium text-[#B91C1C]">
              Incorrect access code.
            </p>
          )}
        </div>

        <button
          type="submit"
          className="w-full rounded-full bg-[#222222] py-3 text-xs font-semibold text-white transition hover:bg-[#3A3A3A]"
        >
          Unlock Preview
        </button>
      </form>
    </div>
  );
}
