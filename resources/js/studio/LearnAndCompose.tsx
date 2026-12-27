import { BookOpen, Music, Play, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { BEGINNER_LESSONS, CHORD_LIBRARY, chordToNotes } from './songs';
import type { ChordShape, GuitarNote, LessonDefinition, Song } from './types';

function ChordDiagramSvg({ chord }: { chord: ChordShape }) {
    const strings = 6;
    const frets = 4;
    const padX = 18;
    const padY = 24;
    const w = 112;
    const h = 112;
    const stepX = (w - padX * 2) / (strings - 1);
    const stepY = (h - padY - 12) / frets;

    return (
        <svg viewBox={`0 0 ${w} ${h}`} className="h-[118px] w-[118px] shrink-0">
            {/* Nut */}
            <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="#eef4f6" strokeWidth="3.5" />
            {/* Frets */}
            {Array.from({ length: frets }).map((_, f) => (
                <line
                    key={f}
                    x1={padX}
                    y1={padY + (f + 1) * stepY}
                    x2={w - padX}
                    y2={padY + (f + 1) * stepY}
                    stroke="#334a59"
                    strokeWidth="1.5"
                />
            ))}
            {/* Strings */}
            {Array.from({ length: strings }).map((_, s) => {
                const x = padX + s * stepX;
                const fretVal = chord.frets[s];
                const finger = chord.fingers[s];
                return (
                    <g key={s}>
                        <line x1={x} y1={padY} x2={x} y2={padY + frets * stepY} stroke="#5c7988" strokeWidth="1.4" />
                        {fretVal === null && (
                            <text x={x} y={padY - 7} textAnchor="middle" fill="#ff6b6b" fontSize="11" fontWeight="700">
                                ×
                            </text>
                        )}
                        {fretVal === 0 && (
                            <circle cx={x} cy={padY - 10} r="4" fill="none" stroke="#00e5c8" strokeWidth="1.8" />
                        )}
                        {fretVal !== null && fretVal > 0 && (
                            <g>
                                <circle cx={x} cy={padY + (fretVal - 0.5) * stepY} r="7.5" fill="#00e5c8" />
                                {finger && (
                                    <text
                                        x={x}
                                        y={padY + (fretVal - 0.5) * stepY + 3.5}
                                        textAnchor="middle"
                                        fill="#04050a"
                                        fontSize="10"
                                        fontWeight="800"
                                    >
                                        {finger}
                                    </text>
                                )}
                            </g>
                        )}
                    </g>
                );
            })}
        </svg>
    );
}

interface LearnPanelProps {
    onLoadLesson: (lesson: LessonDefinition, song: Song) => void;
    onPreviewChord: (chord: ChordShape) => void;
}

export function LearnPanel({ onLoadLesson, onPreviewChord }: LearnPanelProps) {
    const [activeLessonId, setActiveLessonId] = useState(BEGINNER_LESSONS[0].id);
    const [selectedChordId, setSelectedChordId] = useState(BEGINNER_LESSONS[0].chords[0]);

    const lesson = BEGINNER_LESSONS.find((l) => l.id === activeLessonId) ?? BEGINNER_LESSONS[0];
    const chord = CHORD_LIBRARY[selectedChordId] ?? CHORD_LIBRARY.Em;

    const handlePlayLesson = () => {
        const notes: GuitarNote[] = [];
        lesson.chords.forEach((symbol, barIdx) => {
            const shape = CHORD_LIBRARY[symbol];
            if (!shape) return;
            notes.push(...chordToNotes(shape, barIdx * 4, lesson.bpm, 3.6));
        });
        const song: Song = {
            id: `lesson-${lesson.id}`,
            title: lesson.title,
            artist: `Level ${lesson.level} Lesson`,
            bpm: lesson.bpm,
            durationMs: Math.round(lesson.chords.length * 4 * (60000 / lesson.bpm)),
            tuning: 'E A D G B E',
            notes,
            source: 'demo',
        };
        onLoadLesson(lesson, song);
    };

    return (
        <aside className="flex h-full w-[340px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0f1620] xl:w-[368px]">
            <div className="flex min-h-[64px] shrink-0 items-center gap-2 border-b border-white/[0.08] px-5">
                <BookOpen className="h-5 w-5 text-[#00e5c8]" />
                <h2 className="text-2xl font-extrabold text-[#eef4f6]">Learn</h2>
            </div>

            <div className="nf-scroll flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
                <div className="flex flex-col gap-2">
                    <div className="text-xs font-bold tracking-wider text-[#7f939c] uppercase">Beginner course</div>
                    {BEGINNER_LESSONS.map((item) => {
                        const active = item.id === lesson.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                    setActiveLessonId(item.id);
                                    setSelectedChordId(item.chords[0]);
                                }}
                                className={`flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition-all ${
                                    active
                                        ? 'bg-[#00e5c8]/15 shadow-[inset_0_0_0_2px_#00e5c8]'
                                        : 'bg-[#17202b] hover:bg-[#1d2835]'
                                }`}
                            >
                                <div>
                                    <div className="text-xs font-bold text-[#00e5c8]">Level {item.level}</div>
                                    <div className="text-sm font-bold text-[#eef4f6]">{item.title}</div>
                                    <div className="text-xs text-[#7f939c]">{item.subtitle}</div>
                                </div>
                                <span className="font-mono text-xs font-bold text-[#b4c3ca]">{item.bpm} BPM</span>
                            </button>
                        );
                    })}
                </div>

                {/* Active chord card */}
                <div className="flex items-center gap-3 rounded-[20px] bg-[#17202b] p-3.5">
                    <ChordDiagramSvg chord={chord} />
                    <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold tracking-wider text-[#00e5c8] uppercase">Grip</div>
                        <div className="text-3xl font-extrabold text-[#eef4f6]">{chord.symbol}</div>
                        <div className="text-xs font-semibold text-[#b4c3ca]">{chord.name}</div>
                        <p className="mt-1.5 text-xs leading-snug text-[#7f939c]">{chord.description}</p>
                    </div>
                </div>

                {/* Chord selector pills */}
                <div className="flex flex-wrap gap-2">
                    {lesson.chords.map((symbol) => {
                        const shape = CHORD_LIBRARY[symbol];
                        const active = symbol === selectedChordId;
                        return (
                            <button
                                key={symbol}
                                type="button"
                                onClick={() => {
                                    setSelectedChordId(symbol);
                                    if (shape) onPreviewChord(shape);
                                }}
                                className={`h-9 min-w-[52px] rounded-full px-3 text-sm font-bold transition-colors ${
                                    active
                                        ? 'bg-[#00e5c8] text-[#04050a]'
                                        : 'bg-[#17202b] text-[#b4c3ca] hover:bg-[#1d2835] hover:text-[#eef4f6]'
                                }`}
                            >
                                {symbol}
                            </button>
                        );
                    })}
                </div>

                {/* Strum pattern */}
                <div className="flex flex-col gap-2">
                    <div className="text-xs font-bold tracking-wider text-[#7f939c] uppercase">Strum pattern</div>
                    <div className="grid grid-cols-8 gap-1">
                        {lesson.strumPattern.map((dir, i) => (
                            <div
                                key={i}
                                className={`flex h-12 flex-col items-center justify-center rounded-lg font-mono text-xs font-bold ${
                                    dir === 'D'
                                        ? 'bg-[#00e5c8] text-[#04050a]'
                                        : dir === 'U'
                                          ? 'bg-[#1b353b] text-[#91dcec]'
                                          : 'bg-[#101821] text-[#5c7988]'
                                }`}
                            >
                                <span>{dir === 'D' ? '↓' : dir === 'U' ? '↑' : '·'}</span>
                                <span className="text-[10px] opacity-80">{i % 2 === 0 ? i / 2 + 1 : '&'}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-xl border border-[#00e5c8]/25 bg-[#00e5c8]/8 p-3 text-xs leading-relaxed text-[#b4c3ca]">
                    {lesson.tip}
                </div>

                <button
                    type="button"
                    onClick={handlePlayLesson}
                    className="mt-auto flex h-12 items-center justify-center gap-2 rounded-full bg-[#00e5c8] text-base font-extrabold text-[#04050a] shadow-[0_3px_0_#00a892] active:translate-y-[2px]"
                >
                    <Play className="h-4 w-4 fill-current" />
                    Play lesson on 3D guitar
                </button>
            </div>
        </aside>
    );
}

interface ComposerPanelProps {
    song: Song;
    onUpdateSong: (song: Song) => void;
    onPreviewNote: (stringNum: number, fret: number) => void;
    onSaveSong: (title: string) => Promise<void>;
}

const STRING_NAMES = ['e (1)', 'B (2)', 'G (3)', 'D (4)', 'A (5)', 'E (6)'];
const STEPS = 16;

export function ComposerPanel({ song, onUpdateSong, onPreviewNote, onSaveSong }: ComposerPanelProps) {
    const [selectedFret, setSelectedFret] = useState(5);
    const [saving, setSaving] = useState(false);
    const [savedNotice, setSavedNotice] = useState<string | null>(null);

    const stepMs = 60000 / Math.max(40, song.bpm) / 2;

    const findNoteAt = (stringNum: number, step: number) => {
        const targetMs = step * stepMs;
        return song.notes.find((n) => n.string === stringNum && Math.abs(n.timeMs - targetMs) < stepMs * 0.4);
    };

    const toggleCell = (stringNum: number, step: number) => {
        const existing = findNoteAt(stringNum, step);
        if (existing) {
            onUpdateSong({
                ...song,
                notes: song.notes.filter((n) => n.id !== existing.id),
            });
            return;
        }
        const newNote: GuitarNote = {
            id: `c-${Date.now()}-${stringNum}-${step}`,
            string: stringNum,
            fret: selectedFret,
            timeMs: Math.round(step * stepMs),
            durationMs: Math.round(stepMs * 1.35),
            velocity: 0.88,
            finger: selectedFret === 0 ? undefined : Math.min(4, Math.max(1, ((selectedFret - 1) % 4) + 1)),
        };
        const updated = [...song.notes, newNote].sort((a, b) => a.timeMs - b.timeMs);
        const maxEnd = updated.reduce((max, n) => Math.max(max, n.timeMs + n.durationMs), 4000);
        onUpdateSong({ ...song, notes: updated, durationMs: Math.max(song.durationMs, maxEnd) });
        onPreviewNote(stringNum, selectedFret);
    };

    const handleClear = () => {
        onUpdateSong({ ...song, notes: [], durationMs: Math.round(STEPS * stepMs) });
    };

    const handleSave = async () => {
        if (saving) return;
        setSaving(true);
        setSavedNotice(null);
        try {
            await onSaveSong(song.title);
            setSavedNotice('Saved to database');
        } catch {
            setSavedNotice('Failed to save');
        } finally {
            setSaving(false);
        }
    };

    return (
        <aside className="flex h-full w-[340px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0f1620] xl:w-[368px]">
            <div className="flex min-h-[64px] shrink-0 items-center gap-2 border-b border-white/[0.08] px-5">
                <Music className="h-5 w-5 text-[#00e5c8]" />
                <h2 className="text-2xl font-extrabold text-[#eef4f6]">Composer</h2>
            </div>

            <div className="nf-scroll flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
                <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-[#7f939c] uppercase">Song title</label>
                    <input
                        type="text"
                        value={song.title}
                        onChange={(e) => onUpdateSong({ ...song, title: e.target.value })}
                        className="h-10 rounded-xl bg-[#17202b] px-3 text-sm font-bold text-[#eef4f6] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] focus:shadow-[inset_0_0_0_2px_#00e5c8] focus:outline-none"
                    />
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex flex-1 flex-col gap-1">
                        <div className="flex justify-between text-xs font-bold text-[#b4c3ca]">
                            <span>Tempo</span>
                            <span className="font-mono text-[#00e5c8]">{song.bpm} BPM</span>
                        </div>
                        <input
                            type="range"
                            min={60}
                            max={200}
                            value={song.bpm}
                            onChange={(e) => onUpdateSong({ ...song, bpm: Number(e.target.value) })}
                            className="nf-range w-full"
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#b4c3ca]">
                        <span>Brush fret</span>
                        <span className="font-mono text-[#00e5c8]">Fret {selectedFret}</span>
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                        {[0, 2, 3, 5, 7, 8, 9, 10, 12, 14, 15, 17, 19, 21].map((f) => (
                            <button
                                key={f}
                                type="button"
                                onClick={() => setSelectedFret(f)}
                                className={`h-8 rounded-lg font-mono text-xs font-bold ${
                                    selectedFret === f
                                        ? 'bg-[#00e5c8] text-[#04050a]'
                                        : 'bg-[#17202b] text-[#b4c3ca] hover:bg-[#1d2835]'
                                }`}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                </div>

                {/* 6-string Step Sequencer Grid */}
                <div className="flex flex-col gap-1.5">
                    <div className="text-xs font-bold text-[#7f939c] uppercase">Click cells to add/remove notes</div>
                    <div className="nf-scroll overflow-x-auto rounded-xl border border-white/[0.08] bg-[#080d14] p-2">
                        <div className="flex flex-col gap-1" style={{ minWidth: 460 }}>
                            {STRING_NAMES.map((label, sIdx) => {
                                const stringNum = sIdx + 1;
                                return (
                                    <div key={label} className="flex items-center gap-1">
                                        <span className="w-10 shrink-0 font-mono text-[11px] font-bold text-[#7f939c]">
                                            {label}
                                        </span>
                                        {Array.from({ length: STEPS }).map((_, step) => {
                                            const note = findNoteAt(stringNum, step);
                                            return (
                                                <button
                                                    key={step}
                                                    type="button"
                                                    onClick={() => toggleCell(stringNum, step)}
                                                    className={`grid h-7 w-6 shrink-0 place-items-center rounded font-mono text-[11px] font-bold transition-colors ${
                                                        note
                                                            ? 'bg-[#00e5c8] text-[#04050a]'
                                                            : step % 4 === 0
                                                              ? 'bg-[#1b2938] text-[#548a9c] hover:bg-[#243648]'
                                                              : 'bg-[#121c26] text-transparent hover:bg-[#1d2a38]'
                                                    }`}
                                                >
                                                    {note ? note.fret : '·'}
                                                </button>
                                            );
                                        })}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="mt-auto flex flex-col gap-2">
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={handleClear}
                            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-[#17202b] px-4 text-sm font-bold text-[#b4c3ca] hover:bg-[#212c38] hover:text-[#ff6b6b]"
                        >
                            <Trash2 className="h-4 w-4" />
                            Clear
                        </button>
                        <button
                            type="button"
                            disabled={saving || song.notes.length === 0}
                            onClick={() => void handleSave()}
                            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#00e5c8] text-sm font-extrabold text-[#04050a] shadow-[0_3px_0_#00a892] disabled:opacity-40"
                        >
                            <Save className="h-4 w-4" />
                            {saving ? 'Saving…' : 'Save riff'}
                        </button>
                    </div>
                    {savedNotice && (
                        <div className="text-center text-xs font-semibold text-[#00e5c8]">{savedNotice}</div>
                    )}
                </div>
            </div>
        </aside>
    );
}
