import { useMemo } from 'react';
import type { GuitarNote, StudioConfig } from './types';

interface TabOverlayProps {
    notes: GuitarNote[];
    currentTimeMs: number;
    bpm: number;
    config: StudioConfig;
}

const STRING_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'];

export function TabOverlay({ notes, currentTimeMs, bpm, config }: TabOverlayProps) {
    const windowMs = useMemo(() => (60000 / Math.max(40, bpm)) * 6, [bpm]);
    const pastMs = windowMs * 0.24;

    const visibleNotes = useMemo(() => {
        const minT = currentTimeMs - pastMs;
        const maxT = currentTimeMs + (windowMs - pastMs);
        return notes.filter((n) => n.timeMs + n.durationMs >= minT && n.timeMs <= maxT);
    }, [notes, currentTimeMs, pastMs, windowMs]);

    if (!config.showTab) return null;

    const scale = config.tabScale / 100;
    const opacity = config.tabOpacity / 100;
    const playheadPct = (pastMs / windowMs) * 100;

    return (
        <div
            data-testid="marble-tab-overlay"
            className={`pointer-events-none absolute inset-x-3 z-[3] flex justify-center ${
                config.tabPosition === 'top' ? 'top-3' : 'bottom-3'
            }`}
            style={{ opacity }}
        >
            <div
                className="relative w-full max-w-[680px] overflow-hidden rounded-xl border border-white/10 bg-[#070d16]/85 px-3 py-2.5 shadow-2xl backdrop-blur-md"
                style={{
                    transform: `scale(${scale})`,
                    transformOrigin: config.tabPosition === 'top' ? 'top center' : 'bottom center',
                }}
            >
                <div className="relative flex flex-col gap-[5px]">
                    <div
                        className="absolute top-0 bottom-0 w-[2px] rounded-full"
                        style={{
                            left: `calc(22px + (100% - 26px) * ${playheadPct / 100})`,
                            background: config.noteColor,
                            boxShadow: `0 0 12px ${config.noteColor}`,
                        }}
                    />

                    {STRING_LABELS.map((label, sIdx) => {
                        const stringNum = sIdx + 1;
                        const rowNotes = visibleNotes.filter((n) => n.string === stringNum);
                        return (
                            <div key={label + stringNum} className="relative flex h-[16px] items-center">
                                <span className="w-[18px] shrink-0 font-mono text-[11px] font-bold text-[#7f939c]">
                                    {label}
                                </span>
                                <div className="relative h-[1px] flex-1 bg-white/15">
                                    {rowNotes.map((note) => {
                                        const pct = ((note.timeMs - (currentTimeMs - pastMs)) / windowMs) * 100;
                                        const active =
                                            currentTimeMs >= note.timeMs - 40 &&
                                            currentTimeMs <= note.timeMs + note.durationMs;
                                        return (
                                            <span
                                                key={note.id}
                                                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded px-1 font-mono text-[11px] leading-[15px] font-bold tabular-nums transition-transform duration-75"
                                                style={{
                                                    left: `${pct}%`,
                                                    backgroundColor: active ? config.noteColor : '#0f1620',
                                                    color: active ? '#04050a' : '#eef4f6',
                                                    border: active
                                                        ? `1px solid ${config.noteColor}`
                                                        : '1px solid rgba(255,255,255,0.16)',
                                                    boxShadow: active ? `0 0 10px ${config.noteColor}` : undefined,
                                                    transform: active
                                                        ? 'translate(-50%, -50%) scale(1.16)'
                                                        : 'translate(-50%, -50%) scale(1)',
                                                }}
                                            >
                                                {note.fret}
                                            </span>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
