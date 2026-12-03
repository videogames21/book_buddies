# Demo avatar art

The images in `public/avatars` come from Kenney Vleugels's Animal Pack Redux. The creator's OpenGameArt upload and the archive's `License.txt` identify the art as CC0 1.0. This demo set leaves the client's final art decision open under OI-40.

- [Creator's upload and source archive](https://opengameart.org/content/animal-pack-redux)
- [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- Source archive SHA-256: `03cc5aa8ae80fabd4c711040e7beee34b09f2373a05d9e871dccea00d289b651`

Each listed file comes from `PNG/Round/` in the archive. We center each original on a transparent square using its longer side, with no cropping or resampling. BookBuddies keeps the existing stored keys, filenames and key order.

All avatar views resolve the files through `avatarSrc`. The `?v=kenney-redux-1` suffix gives both direct images and Next.js-optimized variants a new cache key. Bump it when artwork changes again so a demo run uses the current assets without a manual cache clear.

| Existing avatar key | Source file |
| --- | --- |
| `1` | `bear.png` |
| `1-1` | `rabbit.png` |
| `2` | `giraffe.png` |
| `2-1` | `penguin.png` |
| `3` | `dog.png` |
| `3-1` | `owl.png` |
| `4` | `elephant.png` |
| `4-1` | `panda.png` |
| `5` | `crocodile.png` |
| `5-1` | `frog.png` |
| `6` | `duck.png` |
| `7` | `monkey.png` |
| `8` | `zebra.png` |
| `9` | `sloth.png` |
| `10` | `narwhal.png` |
| `11` | `cow.png` |
| `12` | `chick.png` |
| `13` | `horse.png` |
| `14` | `parrot.png` |
| `15` | `whale.png` |
