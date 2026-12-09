import type { Options, Piece } from "@d0paminedriven/mimedown";
import { Fs } from "@d0paminedriven/fs";
import { MimeDown } from "@d0paminedriven/mimedown";

export interface RangedSpecsOptions {
  /** consulted by mimedown for text only; defaults to the url's last segment */
  fileName?: string;
  /** the first read; mimedown names any further range itself */
  firstBytes?: number;
  /** how many further ranges may be fetched */
  maxRounds?: number;
  /** for each request, body included */
  timeoutMs?: number;
  /** how many peaks a sound's envelope is cut into */
  peakCount?: number;
}

export interface RawSpecsOptions {
  /** consulted by mimedown for text only */
  fileName?: string;
  /** how many peaks a sound's envelope is cut into */
  peakCount?: number;
}

interface WholeSound {
  url: string;
  size: number | undefined;
  /** the bytes held from the start of the file */
  head: Uint8Array;
  /** the ranges fetched beyond the head */
  pieces: readonly Piece[];
  /** a film with no sound track: nothing is read */
  silent: boolean;
  mime: Options;
  peakCount: number;
  timeoutMs: number;
}

/**
 * What a remote file is and what it says of itself, from as few of its bytes as that takes.
 * The first read is a small range, kept by a `MimeDown` as the start of the file; mimedown then
 * names the range that would complete the answer (`needs`) and only that is fetched. Nothing is
 * written to disk and no file is held whole unless its facts need all of it (a PDF's page
 * count) or it has sound. No file is turned away for its size.
 *
 * A sound, and a film with a sound track, is read whole, since an envelope is cut from every
 * sample. What came of that is `sound`, inside `facts.audio` and `facts.video`; the same object
 * is beside `specs` too, where it is `undefined` for every other type.
 *
 * An HTTP status that is not a body comes back as `{ ok: false, status }`; a network failure
 * or a timeout throws.
 */
export class RangedSpecs extends Fs {
  constructor(cwd = process.cwd()) {
    super(cwd);
  }

  /** fills `target` from a response body after skipping `skip`, and says how many bytes landed; the rest of the body is never held */
  private async readInto(res: Response, skip: number, target: Uint8Array) {
    if (res.body === null) return 0;
    const reader = res.body.getReader();
    let seen = 0;
    let filled = 0;
    try {
      while (filled < target.byteLength) {
        const { done, value } = await reader.read();
        if (done) break;
        const from = Math.max(0, skip - seen);
        seen += value.byteLength;
        if (from >= value.byteLength) continue;
        const part = value.subarray(from, from + (target.byteLength - filled));
        target.set(part, filled);
        filled += part.byteLength;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    return filled;
  }

  /** the bytes of a remote file from `offset` on, as many as `target` holds, and the file's whole size when the server states it */
  private async fetchInto(
    url: string,
    offset: number,
    target: Uint8Array,
    timeoutMs: number
  ) {
    const res = await fetch(url, {
      headers: {
        Range: `bytes=${offset}-${offset + target.byteLength - 1}`,
        "Accept-Encoding": "identity"
      },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (res.status === 206) {
      const total = res.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
      return {
        ok: true,
        filled: await this.readInto(res, 0, target),
        size: total ? Number.parseInt(total, 10) : undefined
      } as const;
    }
    if (res.status === 200) {
      // the server ignored the range and is sending the whole file: take the window out of the stream
      const declared = res.headers.get("content-length");
      return {
        ok: true,
        filled: await this.readInto(res, offset, target),
        size:
          declared && /^\d+$/.test(declared)
            ? Number.parseInt(declared, 10)
            : undefined
      } as const;
    }
    await res.body?.cancel().catch(() => undefined);
    return { ok: false, status: res.status } as const;
  }

  /**
   * The whole file in one buffer, then the envelope of its sound. The bytes in hand are copied
   * in and only what lies between them is fetched. `specs` is the whole file's own answer, or
   * `undefined` when the file was not read whole.
   *
   * `sound.why` is mimedown's own reason when it could not make the envelope, or one of three
   * from here: `absent` (a film with no sound track), `unsized` (the server never gave the
   * size), `truncated` (the server sent less of the file than it said there was).
   */
  private async soundOf(read: WholeSound) {
    if (read.silent) {
      return {
        ok: true,
        fetched: 0,
        specs: undefined,
        sound: { ok: false, why: { type: "absent" } }
      } as const;
    }
    if (read.size === undefined) {
      return {
        ok: true,
        fetched: 0,
        specs: undefined,
        sound: { ok: false, why: { type: "unsized" } }
      } as const;
    }

    const whole = new Uint8Array(read.size);
    const held = Array.of<Piece>(
      { offset: 0, bytes: read.head },
      ...read.pieces,
      { offset: read.size, bytes: new Uint8Array() }
    ).toSorted((a, b) => a.offset - b.offset);
    let at = 0;
    let fetched = 0;
    for (const piece of held) {
      if (piece.offset > at) {
        const gap = await this.fetchInto(
          read.url,
          at,
          whole.subarray(at, piece.offset),
          read.timeoutMs
        );
        if (!gap.ok) return gap;
        fetched += gap.filled;
        if (gap.filled < piece.offset - at) {
          return {
            ok: true,
            fetched,
            specs: undefined,
            sound: { ok: false, why: { type: "truncated" } }
          } as const;
        }
      }
      whole.set(piece.bytes, piece.offset);
      at = Math.max(at, piece.offset + piece.bytes.byteLength);
    }

    const down = new MimeDown(whole, read.mime);
    const specs = await down.specsAsync();
    const outcome = await down.waveformAsync({ peakCount: read.peakCount });
    if (outcome.type !== "made") {
      return {
        ok: true,
        fetched,
        specs,
        sound: { ok: false, why: outcome.why }
      } as const;
    }
    return {
      ok: true,
      fetched,
      specs,
      sound: {
        ok: true,
        envelope: Array.from(outcome.waveform.envelope),
        durationMs: outcome.waveform.durationMs,
        channelCount: outcome.waveform.channelCount
      }
    } as const;
  }

  /**
   * `complete` is false when mimedown still wanted a range that was not fetched: the round
   * limit was reached, or it asked for the end of a file whose size the server never gave.
   * The specs are still whatever the bytes in hand could say.
   */
  public async specs(url: string, options?: RangedSpecsOptions) {
    const firstBytes = options?.firstBytes ?? 4096;
    const maxRounds = options?.maxRounds ?? 8;
    const timeoutMs = options?.timeoutMs ?? 60000;
    const peakCount = options?.peakCount ?? 1024;
    const mime = {
      fileName: options?.fileName ?? url.slice(url.lastIndexOf("/") + 1),
      retryOnUnknown: true
    } satisfies Options;

    const buffer = new Uint8Array(firstBytes);
    const first = await this.fetchInto(url, 0, buffer, timeoutMs);
    if (!first.ok) return first;

    const size = first.size;
    const head = buffer.subarray(0, first.filled);
    const down = new MimeDown(head, mime);
    const pieces = Array.of<Piece>();
    let bytesRead = first.filled;
    let rounds = 0;
    let specs = await down.specsFromRangesAsync(pieces, size);

    // ranging stops once the file is a sound of known size: all of it is read below
    while (
      specs.needs !== null &&
      rounds < maxRounds &&
      !(specs.facts.type === "audio" && size !== undefined)
    ) {
      const { offset, length, fromEnd } = specs.needs;
      if (fromEnd && size === undefined) break;
      const start =
        fromEnd && size !== undefined ? Math.max(0, size - offset) : offset;
      const want = size === undefined ? length : Math.min(length, size - start);
      if (want <= 0) break;

      const range = new Uint8Array(want);
      const next = await this.fetchInto(url, start, range, timeoutMs);
      if (!next.ok) return next;
      if (next.filled === 0) break;

      pieces.push({ offset: start, bytes: range.subarray(0, next.filled) });
      bytesRead += next.filled;
      rounds += 1;
      specs = await down.specsFromRangesAsync(pieces, size);
    }

    const ranged = specs;
    if (ranged.facts.type !== "audio" && ranged.facts.type !== "video") {
      return {
        ok: true,
        specs: { ...ranged, facts: ranged.facts },
        size,
        bytesRead,
        rounds,
        complete: ranged.needs === null,
        sound: undefined
      } as const;
    }

    const heard = await this.soundOf({
      url,
      size,
      head,
      pieces,
      silent: ranged.facts.type === "video" && !ranged.facts.video.hasAudio,
      mime,
      peakCount,
      timeoutMs
    });
    if (!heard.ok) return heard;

    const whole = heard.specs ?? ranged;
    if (whole.facts.type === "audio") {
      return {
        ok: true,
        specs: {
          ...whole,
          facts: {
            type: "audio",
            audio: { ...whole.facts.audio, sound: heard.sound }
          }
        },
        size,
        bytesRead: bytesRead + heard.fetched,
        rounds,
        complete: whole.needs === null,
        sound: heard.sound
      } as const;
    }
    if (whole.facts.type === "video") {
      return {
        ok: true,
        specs: {
          ...whole,
          facts: {
            type: "video",
            video: { ...whole.facts.video, sound: heard.sound }
          }
        },
        size,
        bytesRead: bytesRead + heard.fetched,
        rounds,
        complete: whole.needs === null,
        sound: heard.sound
      } as const;
    }
    return {
      ok: true,
      specs: { ...whole, facts: whole.facts },
      size,
      bytesRead: bytesRead + heard.fetched,
      rounds,
      complete: whole.needs === null,
      sound: undefined
    } as const;
  }

  /**
   * The same answer as `specs`, for a file already held whole: nothing is fetched, so there
   * is no failed arm and `complete` only says whether mimedown wanted bytes the buffer does
   * not have. A sound, and a film with a sound track, gets its envelope the same way, in
   * `facts.audio.sound` / `facts.video.sound` and beside `specs`; a film with no sound track
   * reads as `absent`.
   */
  public async specsRaw(bytes: Uint8Array, options?: RawSpecsOptions) {
    const peakCount = options?.peakCount ?? 1024;
    const mime = {
      fileName: options?.fileName,
      retryOnUnknown: true
    } satisfies Options;

    const size = bytes.byteLength;
    const down = new MimeDown(bytes, mime);
    const whole = await down.specsAsync();

    if (whole.facts.type === "audio") {
      const outcome = await down.waveformAsync({ peakCount });
      const sound =
        outcome.type === "made"
          ? ({
              ok: true,
              envelope: Array.from(outcome.waveform.envelope),
              durationMs: outcome.waveform.durationMs,
              channelCount: outcome.waveform.channelCount
            } as const)
          : ({ ok: false, why: outcome.why } as const);
      return {
        ok: true,
        specs: {
          ...whole,
          facts: {
            type: "audio",
            audio: { ...whole.facts.audio, sound }
          }
        },
        size,
        bytesRead: size,
        rounds: 0,
        complete: whole.needs === null,
        sound
      } as const;
    }
    if (whole.facts.type === "video") {
      let sound;
      if (whole.facts.video.hasAudio) {
        const outcome = await down.waveformAsync({ peakCount });
        sound =
          outcome.type === "made"
            ? ({
                ok: true,
                envelope: Array.from(outcome.waveform.envelope),
                durationMs: outcome.waveform.durationMs,
                channelCount: outcome.waveform.channelCount
              } as const)
            : ({ ok: false, why: outcome.why } as const);
      } else {
        sound = { ok: false, why: { type: "absent" } } as const;
      }
      return {
        ok: true,
        specs: {
          ...whole,
          facts: {
            type: "video",
            video: { ...whole.facts.video, sound }
          }
        },
        size,
        bytesRead: size,
        rounds: 0,
        complete: whole.needs === null,
        sound
      } as const;
    }
    return {
      ok: true,
      specs: { ...whole, facts: whole.facts },
      size,
      bytesRead: size,
      rounds: 0,
      complete: whole.needs === null,
      sound: undefined
    } as const;
  }
}
