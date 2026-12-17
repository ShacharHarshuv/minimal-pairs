export type WordSide = {
  word: string;
  pron: string;
  glosses: string[];
  audio: string[];
  level: string;
  ipa?: string;
  source?: string[];
};

export type Pair = {
  position: number;
  wordInitial: boolean;
  level: string;
  [contrast: string]: string | number | boolean | WordSide;
};

export type PairsData = {
  drillId?: string;
  contrast: [string, string];
  contrastPosition: string;
  source: string;
  pairs: Pair[];
};

export type Prefs = {
  level?: "all" | "easy";
  where?: "any" | "initial";
};

export type Side = WordSide & { key: string; src: string };

export type Round = {
  pair: Pair;
  target: string;
  sides: Side[];
  answer: number | null;
};
