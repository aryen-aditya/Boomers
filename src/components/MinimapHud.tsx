import { useState } from 'react';
import { Map as MapIcon, ChevronDown, ChevronUp } from 'lucide-react';
import type { Destination, PlayerState } from '../types/game';
import { getRouteX } from '../data/destinations';
import { WORLD_WIDTH, WORLD_LENGTH } from '../world/terrain';

interface MinimapHudProps {
  destination: Destination;
  completedLandmarks: string[];
  nearbyLandmarkId: string | null;
  localPlayerId: string;
  localPos: { x: number; z: number };
  players: PlayerState[];
}

function toSvg(x: number, z: number) {
  return {
    x: Math.max(4, Math.min(WORLD_WIDTH - 4, x + WORLD_WIDTH / 2)),
    y: Math.max(4, Math.min(WORLD_LENGTH - 4, z + WORLD_LENGTH / 2)),
  };
}

const ROUTE_POLY = (() => {
  const pts: string[] = [];
  for (let z = 68; z >= -68; z -= 8) {
    const p = toSvg(getRouteX(z), z);
    pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  return pts.join(' ');
})();

export default function MinimapHud({
  destination,
  completedLandmarks,
  nearbyLandmarkId,
  localPlayerId,
  localPos,
  players,
}: MinimapHudProps) {
  const [collapsed, setCollapsed] = useState(false);
  const completedSet = new Set(completedLandmarks);
  const me = toSvg(localPos.x, localPos.z);
  const stopCount = destination.landmarks.length;

  return (
    <div className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-20 w-36 sm:w-40 rounded-2xl bg-slate-950/90 border border-slate-700/80 backdrop-blur-md shadow-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="w-full min-h-11 px-2.5 py-2 flex items-center justify-between gap-1.5 text-left hover:bg-slate-900/80 transition cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-100 truncate">
          <MapIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">{destination.place}</span>
        </span>
        {collapsed ? (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
      </button>

      {!collapsed && (
        <div className="px-2 pb-2 space-y-1.5">
          <svg
            viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_LENGTH}`}
            className="w-full max-h-44 sm:max-h-48 rounded-xl border border-slate-800 block"
            style={{ backgroundColor: destination.look.groundColor }}
            aria-label="Destination minimap"
          >
            {destination.look.waterColor && (
              <rect
                x="0"
                y="0"
                width="19"
                height={WORLD_LENGTH}
                fill={destination.look.waterColor}
                opacity="0.7"
              />
            )}

            <polyline
              points={ROUTE_POLY}
              fill="none"
              stroke={destination.look.pathColor}
              strokeWidth="4.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {destination.landmarks.map((lm) => {
              const p = toSvg(lm.x, lm.z);
              const isDone = completedSet.has(lm.id);
              const isNear = nearbyLandmarkId === lm.id;
              return (
                <g key={lm.id}>
                  <title>{`${lm.number}. ${lm.name}`}</title>
                  {isNear && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r="7"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="1.4"
                    />
                  )}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="4.8"
                    fill={isDone ? '#34d399' : '#f59e0b'}
                    stroke="#0f172a"
                    strokeWidth="1.2"
                  />
                  <text
                    x={p.x}
                    y={p.y + 0.4}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="5.2"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {isDone ? '✓' : lm.number}
                  </text>
                </g>
              );
            })}

            {players
              .filter((p) => p.id !== localPlayerId)
              .map((p) => {
                const pt = toSvg(p.x, p.y);
                return (
                  <circle
                    key={p.id}
                    cx={pt.x}
                    cy={pt.y}
                    r="3.2"
                    fill={p.color}
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                );
              })}

            <circle
              cx={me.x}
              cy={me.y}
              r="3.9"
              fill="#fbbf24"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </svg>

          <div className="flex items-center justify-center gap-2.5 text-[9px] text-slate-300">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Beacon
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Sparked
            </span>
          </div>

          <div className="text-center text-[10px] font-mono-badge text-slate-300">
            {stopCount} {stopCount === 1 ? 'stop' : 'stops'} /{' '}
            {completedLandmarks.length} sparked
          </div>
        </div>
      )}
    </div>
  );
}
