import type { FieldPack } from '../types/cepp';
import { FaceToFaceTranslator } from './FaceToFaceTranslator';
import { TranslateTab } from './TranslateTab';

interface TalkTabProps {
  pack: FieldPack;
  simulateOffline: boolean;
}

/** Opens straight into a live conversation; phrasebook and cards sit below the fold. */
export function TalkTab({ pack, simulateOffline }: TalkTabProps) {
  return (
    <div className="space-y-12 -mt-1">
      <FaceToFaceTranslator pack={pack} simulateOffline={simulateOffline} />
      <section className="border-t hairline pt-10">
        <TranslateTab pack={pack} simulateOffline={simulateOffline} phrasebookOnly />
      </section>
    </div>
  );
}
