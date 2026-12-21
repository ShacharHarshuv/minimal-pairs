/** Who recorded a clip, for sources where each file has its own author. */
export type ClipCredit = {
  author: string;
  license: string;
  licenseHref?: string;
  href: string;
};

export type WordSide = {
  word: string;
  pron: string;
  glosses: string[];
  audio: string[];
  level: string;
  ipa?: string;
  /** Letters to color, as [start, end]; default is the one at the pair's position. */
  highlight?: [number, number];
  source?: string[];
  /** Same order as `audio`. */
  credits?: ClipCredit[];
};

export type Pair = {
  position: number;
  wordInitial: boolean;
  /** False if two different people read the words. Missing: same speaker, or not known. */
  sameSpeaker?: boolean;
  level: string;
  [contrast: string]: string | number | boolean | WordSide | undefined;
};

export type PairsData = {
  drillId?: string;
  contrast: [string, string];
  contrastPosition?: string;
  source: string;
  pairs: Pair[];
};

export type Prefs = {
  level?: "all" | "easy";
  where?: "any" | "initial";
  voice?: "same" | "any";
};

export type Side = WordSide & { key: string; src: string; credit?: ClipCredit };

export type Round = {
  pair: Pair;
  target: string;
  sides: Side[];
  answer: number | null;
};
