import fs from "node:fs";
import { trainAligner } from "../lib/align.ts";
const all: { word: string; sounds: string[] }[] = [];
for (const line of fs.readFileSync("data/cmudict/cmudict.dict", "utf-8").split("\n")) {
  const m = line.match(/^([a-z]+) (.+)$/); if (!m) continue;
  all.push({ word: m[1]!, sounds: m[2]!.replace(/\d/g, "").split(" ") });
}
const rank = new Map(fs.readFileSync("data/wiktionary-en/en_50k.txt","utf-8").split("\n").map((l,i)=>[l.split(" ")[0]!, i] as const));
const words = all.filter(w => rank.has(w.word)).sort((x,y)=>rank.get(x.word)!-rank.get(y.word)!);
let t = Date.now();
const a = trainAligner(words);
console.log("train ms", Date.now() - t, words.length);
const show = (w: string) => { const e = all.find(x => x.word === w)!;
  console.log(w, e.sounds.map((_, i) => { const r = a.lettersOf(w, e.sounds, i); return r ? `${e.sounds[i]}=${w.slice(...r)}` : `${e.sounds[i]}=?`; }).join(" ")); };
for (const w of process.argv.slice(2)) show(w);
for (const [x,y] of [["e",""],["z","Z"],["s","Z"],["k","K"],["t","T"],["c","S"],["h",""],["k",""],["u",""],["g",""],["gh",""],["ng","NG"],["ze","Z"],["e","IY"],["o","OW"],["a","EY"]]) console.log(x,y,a.given(x,y).toFixed(3));
