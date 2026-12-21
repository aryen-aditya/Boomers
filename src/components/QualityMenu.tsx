import { X } from 'lucide-react';
import type { QualitySettings, QualityTier } from '../types/game';

interface QualityMenuProps {
  settings: QualitySettings;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  onChange: (next: QualitySettings) => void;
  onClose: () => void;
}

const TIERS: QualityTier[] = ['low', 'medium', 'high'];

export default function QualityMenu({
  settings,
  ambientEnabled,
  onToggleAmbient,
  onChange,
  onClose,
}: QualityMenuProps) {
  return (
    <div
      role="dialog"
      aria-label="Graphics settings"
      className="absolute right-3 top-14 z-50 w-72 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700 shadow-2xl p-4 space-y-3.5"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
          Graphics Settings
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close graphics settings"
          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs text-slate-400">Quality Tier</div>
        <div className="grid grid-cols-3 gap-1.5">
          {TIERS.map((t) => {
            const active = settings.tier === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() =>
                  onChange({
                    ...settings,
                    tier: t,
                    shadows: t !== 'low',
                    postProcessing: t !== 'low',
                  })
                }
                className={`min-h-11 rounded-xl text-xs font-semibold capitalize transition cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer min-h-11">
        <span>Soft Shadows</span>
        <input
          type="checkbox"
          checked={settings.shadows}
          onChange={(e) => onChange({ ...settings, shadows: e.target.checked })}
          className="w-4 h-4 accent-amber-400"
        />
      </label>

      <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer min-h-11">
        <span>Post-Processing (Bloom / AO)</span>
        <input
          type="checkbox"
          checked={settings.postProcessing}
          onChange={(e) =>
            onChange({ ...settings, postProcessing: e.target.checked })
          }
          className="w-4 h-4 accent-amber-400"
        />
      </label>

      <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer min-h-11">
        <span>Reduced Motion</span>
        <input
          type="checkbox"
          checked={settings.reducedMotion}
          onChange={(e) =>
            onChange({ ...settings, reducedMotion: e.target.checked })
          }
          className="w-4 h-4 accent-amber-400"
        />
      </label>

      <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer min-h-11 border-t border-slate-800 pt-2">
        <span>Ambient Soundscape</span>
        <input
          type="checkbox"
          checked={ambientEnabled}
          onChange={onToggleAmbient}
          className="w-4 h-4 accent-amber-400"
        />
      </label>
    </div>
  );
}
