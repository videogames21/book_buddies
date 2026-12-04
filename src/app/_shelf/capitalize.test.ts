import { describe, expect, it } from "vitest";
import { capitalize, capitalizeList } from "./capitalize";

describe("capitalize", () => {
  it.each([
    ["picture book", "Picture Book"],
    ["non-fiction", "Non-Fiction"],
    ["funny/silly", "Funny/Silly"],
    ["spooky-but-safe", "Spooky-but-Safe"],
    ["reading with some help", "Reading with Some Help"],
    ["magic & mythical creatures", "Magic & Mythical Creatures"],
    ["comic/graphic novel", "Comic/Graphic Novel"],
    ["K-2", "K-2"],
    ["650L", "650L"],
    ["3rd grade", "3rd Grade"],
    ["kid's pick", "Kid's Pick"],
    ["élan", "Élan"],
  ])("%s becomes %s", (stored, shown) => {
    expect(capitalize(stored)).toBe(shown);
  });

  it("capitalizes each tag of a list, even one that starts with a joining word", () => {
    expect(capitalizeList(["fantasy", "the classics"])).toBe(
      "Fantasy, The Classics",
    );
  });
});
