import assert from "node:assert/strict";
import { test } from "node:test";
import { checkContent, hasLink } from "./moderation";

const allowed = [
  "A spicy record", "Spice Girls forever", "a suspicious mix", "despicable", "This is fucking great, holy shit!",
  "Peak krautrock", "Honky Tonk Women", "Doo Wop (That Thing)", "Cracker Island", "Van Dyke Parks", "Nazi Punks Fuck Off",
  "Japanese Breakfast", "Japandroids", "A raccoon in Pakistan", "He sniggered", "a chink in the armour", "Nipsey Hussle, RIP Nip",
  "So sad it makes you want to kill yourself", "10/10, 5 stars, 1975", "I'd kill you for that chorus", "Side A, B, C", "Björk é ótimo", "東京", "",
];
const blocked = [
  "nigger", "n1gg3r", "n i g g e r", "nig-ger", "NIGGGGER", "you faggots", "f4g", "f.a.g", "a spic", "SPICS!", "retarded",
  "kill yourself", "go KILL   yourself!!", "kys", "I hope you die", "I'll rape you", "sieg heil",
];

test("lets ordinary music talk and swearing through", () => {
  for (const text of allowed) assert.equal(checkContent(text), true, text);
});
test("blocks slurs, threats and harassment", () => {
  for (const text of blocked) assert.equal(checkContent(text), false, text);
});
test("holds names to a stricter list", () => {
  for (const name of ["spicylover", "nazir", "japanfan", "maceyballer", "Nipsey"]) assert.equal(checkContent(name, "name"), true, name);
  for (const name of ["nazi88", "xXniggerXx", "white_power", "kkk", "fag_99", "sieg_heil"]) assert.equal(checkContent(name, "name"), false, name);
});
test("spots links but not missing spaces or band names", () => {
  for (const t of ["http://x.co", "see HTTPS://spam.shop", "www.spam.biz", "cheap at spam.com!", "youtu.be/abc", "bit.ly/x"]) assert.equal(hasLink(t), true, t);
  for (const t of ["great album.Live version is better", "will.i.am", "I use last.fm", "R.E.M. and M.I.A.", "10/10", "album.De La Soul", "and/or", "vol.2"]) assert.equal(hasLink(t), false, t);
});
