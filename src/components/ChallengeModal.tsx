import { useEffect } from 'react';
import { Sparkles, Users, CheckCircle2, ExternalLink, X } from 'lucide-react';
import type { ChallengeState, PlayerState } from '../types/game';

interface ChallengeModalProps {
  challenge: ChallengeState;
  players: PlayerState[];
  localPlayerId: string;
  onVote: (optionIndex: number) => void;
  onResolveNow: () => void;
  onClose: () => void;
}

export default function ChallengeModal({
  challenge,
  players,
  localPlayerId,
  onVote,
  onResolveNow,
  onClose,
}: ChallengeModalProps) {
  const votes = challenge.votes || {};
  const myVote = votes[localPlayerId];
  const totalVotes = Object.keys(votes).length;
  const totalPlayers = Math.max(1, players.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (!challenge.resolved && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < challenge.options.length) onVote(idx);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [challenge.resolved, challenge.options.length, onVote, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="challenge-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl shadow-black/70 p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-mono-badge font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              {challenge.type} - +{challenge.sparkReward}% Spark
            </div>
            <h2
              id="challenge-title"
              className="text-lg sm:text-xl font-bold text-slate-100"
            >
              {challenge.landmarkName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-11 min-w-11 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white inline-flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
          {challenge.prompt}
        </p>

        <div className="space-y-2">
          {challenge.options.map((opt, idx) => {
            const voters = players.filter((p) => votes[p.id] === idx);
            const isMine = myVote === idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={challenge.resolved}
                onClick={() => onVote(idx)}
                className={`w-full text-left min-h-12 px-3.5 py-2.5 rounded-xl border transition flex items-center justify-between gap-3 ${
                  isMine
                    ? 'bg-amber-400/15 border-amber-400 text-white'
                    : 'bg-slate-950/80 border-slate-800 hover:border-slate-600 text-slate-200'
                } ${challenge.resolved ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-slate-800 text-xs font-mono-badge font-bold text-amber-400 flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-medium">{opt}</span>
                </div>

                {voters.length > 0 && (
                  <div className="flex items-center -space-x-1.5 shrink-0">
                    {voters.map((v) => (
                      <span
                        key={v.id}
                        title={v.name}
                        className="w-6 h-6 rounded-full border-2 border-slate-900 text-[10px] font-bold text-slate-950 flex items-center justify-center"
                        style={{ backgroundColor: v.color }}
                      >
                        {v.name.slice(0, 1).toUpperCase()}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {challenge.resolved ? (
          <div className="rounded-xl bg-emerald-400/10 border border-emerald-400/30 p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {challenge.landmarkName} sparked! +{challenge.sparkReward}% added to Group Spark.
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-11 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-sm transition cursor-pointer"
              >
                Keep Exploring
              </button>
              <a
                href={challenge.bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-11 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition"
              >
                View Activity
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono-badge">
              <Users className="w-3.5 h-3.5" />
              <span>
                {totalVotes}/{totalPlayers} crew voted
              </span>
            </div>

            {totalVotes > 0 && (
              <button
                type="button"
                onClick={onResolveNow}
                className="min-h-11 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition cursor-pointer"
              >
                Resolve now
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
