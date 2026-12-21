import { useEffect, useState } from 'react';
import {
  Crosshair,
  Hand,
  Heart,
  Package,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import type { FeedEntry, InventoryItem, PlayerState, WorldPickup } from '../types/game';
import { getItemDisplayMeta, isGunKind } from '../realtime/combatLogic';

interface CombatHudProps {
  me: PlayerState | null;
  players: PlayerState[];
  nearbyPickup: WorldPickup | null;
  nearbyPlayer: PlayerState | null;
  feed: FeedEntry[];
  onAttack: () => void;
  onPickup: () => void;
  onGrabOrThrow: () => void;
  onBreakFree: () => void;
  onHeal: () => void;
  onEquipSlot: (itemId: string | null) => void;
  onRespawnNow: () => void;
  attackCooldown: boolean;
}

function ItemIcon({ kind }: { kind: InventoryItem['kind'] }) {
  if (kind === 'medkit' || kind === 'bandage') {
    return <Heart className="w-4 h-4" />;
  }
  if (kind === 'bat') {
    return <Swords className="w-4 h-4" />;
  }
  return <Crosshair className="w-4 h-4" />;
}

export default function CombatHud({
  me,
  players,
  nearbyPickup,
  nearbyPlayer,
  feed,
  onAttack,
  onPickup,
  onGrabOrThrow,
  onBreakFree,
  onHeal,
  onEquipSlot,
  onRespawnNow,
  attackCooldown,
}: CombatHudProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!me || me.alive) return;
    const t = setInterval(() => setNow(Date.now()), 120);
    return () => clearInterval(t);
  }, [me]);

  if (!me) return null;

  const hpPct = Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100));
  const hpColor =
    hpPct > 60
      ? 'from-emerald-400 to-lime-300'
      : hpPct > 30
        ? 'from-amber-400 to-yellow-300'
        : 'from-rose-500 to-red-400';

  const hasHeal = me.inventory.some(
    (it) => it.kind === 'medkit' || it.kind === 'bandage'
  );
  const canHeal = hasHeal && me.alive && me.hp < me.maxHp;
  const respawnLeftMs = me.respawnAt ? Math.max(0, me.respawnAt - now) : 0;
  const respawnSec = Math.ceil(respawnLeftMs / 1000);
  const recentFeed = feed.slice(-3);
  const carryingTarget = me.carryingId
    ? players.find((p) => p.id === me.carryingId) || null
    : null;
  const carriedByPlayer = me.carriedBy
    ? players.find((p) => p.id === me.carriedBy) || null
    : null;
  const equippedItem = me.inventory.find((it) => it.id === me.equippedId) || null;
  const hasGunEquipped = Boolean(equippedItem && isGunKind(equippedItem.kind));

  return (
    <>
      {/* Subtle Live Action Feed */}
      {recentFeed.length > 0 && (
        <div className="pointer-events-none absolute top-14 left-3 sm:left-4 z-20 flex flex-col gap-1 max-w-[230px] sm:max-w-xs">
          {recentFeed.map((entry) => (
            <div
              key={entry.id}
              className="px-2.5 py-1 rounded-lg bg-slate-950/70 backdrop-blur-md border border-slate-700/60 text-[11px] font-medium text-slate-100 shadow-lg truncate"
            >
              {entry.text}
            </div>
          ))}
        </div>
      )}

      {/* Carry / Held Status Banner */}
      {carryingTarget && me.alive && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-bold shadow-xl inline-flex items-center gap-2">
          <Hand className="w-3.5 h-3.5" />
          <span>Carrying {carryingTarget.name} — Press G to Throw!</span>
        </div>
      )}
      {carriedByPlayer && me.alive && (
        <button
          type="button"
          onClick={onBreakFree}
          className="absolute top-14 left-1/2 -translate-x-1/2 z-30 min-h-10 px-4 py-1.5 rounded-full bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold shadow-xl inline-flex items-center gap-2 cursor-pointer transition"
        >
          <span>Held by {carriedByPlayer.name} — Tap or Space to Escape!</span>
        </button>
      )}

      {/* Nearby Pickup Prompt */}
      {nearbyPickup && me.alive && (
        <button
          type="button"
          onClick={onPickup}
          className="absolute bottom-[104px] sm:bottom-24 left-1/2 -translate-x-1/2 z-25 min-h-10 px-3.5 py-1.5 rounded-full bg-slate-950/90 hover:bg-slate-900 border border-amber-400/70 text-amber-200 text-xs font-semibold shadow-xl shadow-amber-500/10 inline-flex items-center gap-2 transition-all duration-150 active:scale-95 cursor-pointer"
        >
          <Package className="w-3.5 h-3.5 text-amber-400" />
          <span>Pick up {nearbyPickup.name}</span>
          <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] text-slate-200">
            Q
          </kbd>
        </button>
      )}

      {/* Bottom-Center HP Bar + 4-Slot Hotbar */}
      <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 sm:gap-2 w-[min(92vw,340px)] pointer-events-none">
        {/* HP Bar */}
        <div className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950/82 backdrop-blur-md border border-slate-700/80 shadow-xl pointer-events-auto">
          <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
            <span className="inline-flex items-center gap-1 text-slate-200">
              <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
              HP
            </span>
            <span className="font-mono-badge text-slate-100">
              {Math.round(me.hp)} / {me.maxHp}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${hpColor} transition-all duration-200`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>

        {/* 4-Slot Inventory Hotbar */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {[0, 1, 2, 3].map((slotIdx) => {
            const item = me.inventory[slotIdx] || null;
            const isEquipped = item ? me.equippedId === item.id : false;
            const meta = item ? getItemDisplayMeta(item.kind) : null;
            return (
              <button
                key={slotIdx}
                type="button"
                onClick={() => onEquipSlot(item ? item.id : null)}
                className={`w-16 h-12 rounded-xl border backdrop-blur-md flex flex-col items-center justify-center px-1 transition cursor-pointer ${
                  isEquipped
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200 shadow-lg shadow-amber-500/20'
                    : item
                      ? 'bg-slate-950/80 border-slate-700 text-slate-200 hover:border-slate-500'
                      : 'bg-slate-950/55 border-slate-800/80 text-slate-500'
                }`}
                title={item ? `${item.name} (${meta?.shortLabel})` : `Empty slot ${slotIdx + 1}`}
              >
                {item ? (
                  <>
                    <div className="flex items-center gap-0.5">
                      <ItemIcon kind={item.kind} />
                      {isGunKind(item.kind) && typeof item.ammo === 'number' && (
                        <span className="text-[9px] font-mono-badge font-bold leading-none">
                          {item.ammo}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-medium leading-none mt-0.5 truncate max-w-full">
                      {item.name}
                    </span>
                  </>
                ) : (
                  <span className="text-[10px] font-mono-badge opacity-60">
                    {slotIdx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Buttons (Mobile-friendly + clickable on Desktop) */}
      {me.alive && (
        <div className="absolute bottom-20 right-3 sm:bottom-5 sm:right-5 z-20 flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {canHeal && (
              <button
                type="button"
                onClick={onHeal}
                aria-label="Use heal"
                className="min-w-12 min-h-12 px-3 rounded-2xl bg-emerald-500/90 hover:bg-emerald-400 active:scale-95 text-slate-950 font-bold text-xs shadow-xl inline-flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
              >
                <Heart className="w-4 h-4 fill-slate-950" />
                <span>Heal</span>
              </button>
            )}
            {nearbyPickup && !carryingTarget && (
              <button
                type="button"
                onClick={onPickup}
                aria-label="Pick up item"
                className="min-w-12 min-h-12 px-3 rounded-2xl bg-sky-500/90 hover:bg-sky-400 active:scale-95 text-slate-950 font-bold text-xs shadow-xl inline-flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Pick</span>
              </button>
            )}
            {carryingTarget ? (
              <button
                type="button"
                onClick={onGrabOrThrow}
                aria-label="Throw friend"
                className="min-w-14 min-h-14 px-3 rounded-2xl bg-rose-500 hover:bg-rose-400 active:scale-95 text-slate-950 font-bold text-xs shadow-xl inline-flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Throw</span>
              </button>
            ) : carriedByPlayer ? (
              <button
                type="button"
                onClick={onBreakFree}
                aria-label="Escape grab"
                className="min-w-14 min-h-14 px-3 rounded-2xl bg-sky-400 hover:bg-sky-300 active:scale-95 text-slate-950 font-bold text-xs shadow-xl inline-flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Escape</span>
              </button>
            ) : nearbyPlayer ? (
              <button
                type="button"
                onClick={onGrabOrThrow}
                aria-label="Grab friend"
                className="min-w-12 min-h-12 px-3 rounded-2xl bg-violet-500 hover:bg-violet-400 active:scale-95 text-slate-950 font-bold text-xs shadow-xl inline-flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Grab</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onAttack}
              disabled={attackCooldown || Boolean(carriedByPlayer)}
              aria-label={hasGunEquipped ? 'Shoot' : 'Attack'}
              className={`min-w-14 min-h-14 px-3.5 rounded-2xl font-bold text-xs shadow-xl inline-flex flex-col items-center justify-center gap-0.5 transition cursor-pointer active:scale-95 ${
                attackCooldown || carriedByPlayer
                  ? 'bg-slate-800/80 text-slate-400 border border-slate-700'
                  : hasGunEquipped
                    ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              {hasGunEquipped ? (
                <>
                  <Crosshair className="w-4 h-4" />
                  <span>Shoot</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Bonk</span>
                </>
              )}
            </button>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] text-slate-300 bg-slate-950/65 px-2 py-0.5 rounded-full border border-slate-800/80">
            <span>{hasGunEquipped ? 'F: Shoot' : 'F: Bonk'}</span>
            <span>•</span>
            <span>G: Grab/Throw</span>
            <span>•</span>
            <span>Q: Pick</span>
            <span>•</span>
            <span>H: Heal</span>
          </div>
        </div>
      )}

      {/* KO / Respawn Overlay */}
      {!me.alive && (
        <div className="absolute inset-0 z-40 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-slate-900/95 border border-rose-500/50 p-5 text-center shadow-2xl space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 mx-auto flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-rose-400" />
            </div>
            <h2 className="text-xl font-bold text-slate-100">Knocked Out!</h2>
            <p className="text-xs text-slate-300">
              You respawn with <span className="font-semibold text-amber-300">nothing</span> — grab fresh gear when you&apos;re back!
            </p>
            <button
              type="button"
              onClick={onRespawnNow}
              disabled={respawnLeftMs > 0}
              className={`w-full min-h-11 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                respawnLeftMs > 0
                  ? 'bg-slate-800 text-slate-400 border border-slate-700'
                  : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              {respawnLeftMs > 0 ? `Respawning in ${respawnSec}s...` : 'Respawn Now'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
