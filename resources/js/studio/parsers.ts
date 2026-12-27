import type { GuitarNote, Song } from './types';

// Standard tuning MIDI pitches: string 6 (low E2) .. string 1 (high E4)
export const STANDARD_STRING_MIDI = [64, 59, 55, 50, 45, 40]; // idx 0 = string 1 (E4), idx 5 = string 6 (E2)

export function stringFretToMidi(stringNum: number, fret: number): number {
    const base = STANDARD_STRING_MIDI[Math.max(0, Math.min(5, stringNum - 1))];
    return base + fret;
}

export function midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToBestStringFret(midi: number, preferredFret = 5): { string: number; fret: number } {
    let best = { string: 3, fret: 0, score: Infinity };
    for (let s = 1; s <= 6; s++) {
        const fret = midi - STANDARD_STRING_MIDI[s - 1];
        if (fret < 0 || fret > 24) continue;
        const score = Math.abs(fret - preferredFret) + (s === 6 ? 1 : 0);
        if (score < best.score) {
            best = { string: s, fret, score };
        }
    }
    return { string: best.string, fret: best.fret };
}

export function parseAsciiTab(text: string, title = 'Pasted Tab', bpm = 110): Song {
    const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => /^[eBGDAEebgdae]?\|/.test(line) || (/\|/.test(line) && /[0-9xX-]/.test(line)));

    const stepMs = 60000 / bpm / 2; // eighth-note grid
    const notes: GuitarNote[] = [];
    let groupOffset = 0;

    for (let i = 0; i < lines.length; i += 6) {
        const block = lines.slice(i, i + 6);
        if (block.length < 6) break;

        const bodies = block.map((line) => {
            const firstPipe = line.indexOf('|');
            const lastPipe = line.lastIndexOf('|');
            return lastPipe > firstPipe ? line.slice(firstPipe + 1, lastPipe) : line.slice(firstPipe + 1);
        });

        const maxLen = Math.max(...bodies.map((b) => b.length));
        let col = 0;
        let step = 0;

        while (col < maxLen) {
            let twoDigit = false;
            for (let s = 0; s < 6; s++) {
                const pair = bodies[s].slice(col, col + 2);
                if (/^\d{2}$/.test(pair)) {
                    twoDigit = true;
                    break;
                }
            }

            let foundAny = false;
            for (let s = 0; s < 6; s++) {
                const chunk = bodies[s].slice(col, col + (twoDigit ? 2 : 1));
                const match = chunk.match(/^\d{1,2}/);
                if (match) {
                    const fret = parseInt(match[0], 10);
                    if (fret >= 0 && fret <= 24) {
                        notes.push({
                            id: `tab-${notes.length}`,
                            string: s + 1,
                            fret,
                            timeMs: Math.round((groupOffset + step) * stepMs),
                            durationMs: Math.round(stepMs * 1.4),
                            velocity: 0.85,
                            finger: fret === 0 ? undefined : Math.min(4, Math.max(1, ((fret - 1) % 4) + 1)),
                        });
                        foundAny = true;
                    }
                }
            }

            col += twoDigit ? 2 : 1;
            if (foundAny || col % 2 === 0) {
                step += 1;
            }
        }

        groupOffset += step + 1;
    }

    const lastEnd = notes.reduce((max, n) => Math.max(max, n.timeMs + n.durationMs), 2000);
    return {
        id: `tab-${Date.now()}`,
        title: title.trim() || 'Pasted Tab',
        artist: 'Imported Tab',
        bpm,
        durationMs: Math.max(2000, lastEnd + 500),
        tuning: 'E A D G B E',
        notes: notes.sort((a, b) => a.timeMs - b.timeMs),
        source: 'imported',
    };
}

export function parseMidiFile(buffer: ArrayBuffer, filename: string): Song {
    const view = new DataView(buffer);
    let offset = 0;

    const readStr = (len: number) => {
        let out = '';
        for (let i = 0; i < len && offset + i < view.byteLength; i++) {
            out += String.fromCharCode(view.getUint8(offset + i));
        }
        offset += len;
        return out;
    };

    const readU32 = () => {
        const val = view.getUint32(offset);
        offset += 4;
        return val;
    };

    const readU16 = () => {
        const val = view.getUint16(offset);
        offset += 2;
        return val;
    };

    const readVarLen = () => {
        let value = 0;
        let byte = 0;
        do {
            if (offset >= view.byteLength) break;
            byte = view.getUint8(offset++);
            value = (value << 7) | (byte & 0x7f);
        } while (byte & 0x80);
        return value;
    };

    const headerId = readStr(4);
    if (headerId !== 'MThd') {
        throw new Error('Invalid MIDI file header');
    }

    const headerLen = readU32();
    readU16(); // format
    const numTracks = readU16();
    const division = readU16();
    offset = 8 + headerLen;

    const ticksPerQuarter = division & 0x7fff || 480;
    let microsecondsPerQuarter = 500000; // default 120 BPM
    const collected: GuitarNote[] = [];

    for (let track = 0; track < numTracks && offset + 8 <= view.byteLength; track++) {
        const id = readStr(4);
        const len = readU32();
        const end = Math.min(view.byteLength, offset + len);
        if (id !== 'MTrk') {
            offset = end;
            continue;
        }

        let tick = 0;
        let runningStatus = 0;
        const active = new Map<number, { startMs: number; velocity: number }>();

        while (offset < end) {
            const delta = readVarLen();
            tick += delta;
            const timeMs = (tick / ticksPerQuarter) * (microsecondsPerQuarter / 1000);

            if (offset >= end) break;
            let status = view.getUint8(offset);
            if (status < 0x80) {
                status = runningStatus;
            } else {
                offset++;
                if (status < 0xf0) runningStatus = status;
            }

            const eventType = status & 0xf0;
            if (eventType === 0x90) {
                const pitch = view.getUint8(offset++);
                const vel = view.getUint8(offset++);
                if (vel > 0) {
                    active.set(pitch, { startMs: timeMs, velocity: vel / 127 });
                } else {
                    const prev = active.get(pitch);
                    if (prev) {
                        const pos = midiToBestStringFret(pitch);
                        collected.push({
                            id: `m-${collected.length}`,
                            string: pos.string,
                            fret: pos.fret,
                            timeMs: Math.round(prev.startMs),
                            durationMs: Math.max(120, Math.round(timeMs - prev.startMs)),
                            velocity: prev.velocity,
                        });
                        active.delete(pitch);
                    }
                }
            } else if (eventType === 0x80) {
                const pitch = view.getUint8(offset++);
                offset++;
                const prev = active.get(pitch);
                if (prev) {
                    const pos = midiToBestStringFret(pitch);
                    collected.push({
                        id: `m-${collected.length}`,
                        string: pos.string,
                        fret: pos.fret,
                        timeMs: Math.round(prev.startMs),
                        durationMs: Math.max(120, Math.round(timeMs - prev.startMs)),
                        velocity: prev.velocity,
                    });
                    active.delete(pitch);
                }
            } else if (eventType === 0xa0 || eventType === 0xb0 || eventType === 0xe0) {
                offset += 2;
            } else if (eventType === 0xc0 || eventType === 0xd0) {
                offset += 1;
            } else if (status === 0xff) {
                const metaType = view.getUint8(offset++);
                const metaLen = readVarLen();
                if (metaType === 0x51 && metaLen === 3 && offset + 3 <= end) {
                    microsecondsPerQuarter =
                        (view.getUint8(offset) << 16) | (view.getUint8(offset + 1) << 8) | view.getUint8(offset + 2);
                }
                offset += metaLen;
            } else if (status === 0xf0 || status === 0xf7) {
                const sysexLen = readVarLen();
                offset += sysexLen;
            }
        }

        offset = end;
    }

    collected.sort((a, b) => a.timeMs - b.timeMs);
    const bpm = Math.round(60_000_000 / microsecondsPerQuarter);
    const lastEnd = collected.reduce((max, n) => Math.max(max, n.timeMs + n.durationMs), 2000);

    return {
        id: `midi-${Date.now()}`,
        title: filename.replace(/\.(mid|midi)$/i, ''),
        artist: 'MIDI Import',
        bpm: Math.max(40, Math.min(240, bpm || 120)),
        durationMs: Math.max(2000, lastEnd + 500),
        tuning: 'E A D G B E',
        notes: collected.slice(0, 1200),
        source: 'imported',
    };
}
