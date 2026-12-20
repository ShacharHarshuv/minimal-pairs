import type { Drill } from "../../languages/index.ts";

/** Who recorded a clip; needed for sources where every file has its own author. */
export type ClipCredit = {
  author: string;
  license: string;
  licenseHref?: string;
  href: string;
};

export type Clip = {
  url: string;
  credit?: ClipCredit;
  /** Who recorded it, when the source says. Both sides of a pair must use the same speaker. */
  speaker?: string;
};

export const LEVELS = ["beginner", "intermediate", "advanced", "none"] as const;
export type Level = (typeof LEVELS)[number];

export type SourceSide = {
  word: string;
  pron: string;
  glosses: string[];
  /** Remote recordings. The build downloads them and converts them to MP3. */
  clips: Clip[];
  level: Level;
  /** IPA with the contrasting sound in <b>. Rendered as HTML, so never pass raw source text. */
  ipa: string;
  /** Letters that spell the sound, as [start, end], if not just the one at `position`. */
  highlight?: [number, number];
};

export type SourcePair = {
  /** Index where the contrasting sound is written (see `highlight`). */
  position: number;
  wordInitial: boolean;
  /** Same order as drill.contrast. */
  sides: [SourceSide, SourceSide];
};

/** Where a language's words and recordings come from. One per language. */
export type PairSource<D extends Drill = Drill> = {
  /** Credit line stored in each data file. */
  credit: string;
  /** Downloads what is missing (into data/, gitignored) and indexes it. Called once. */
  load(dataDir: string): Promise<void>;
  findPairs(drill: D): Promise<SourcePair[]>;
  /** How to fetch clips. Set a delay and concurrency 1 for hosts that rate-limit. */
  download?: {
    concurrency?: number;
    delayMs?: number;
  };
};

export function harderLevel(a: Level, b: Level): Level {
  return LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b;
}
