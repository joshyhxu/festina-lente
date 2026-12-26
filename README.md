# Festina Lente

*Make haste, slowly.*

A public bucket list. Live at **https://joshyhxu.github.io/festina-lente**

## Changing the list from the site

Set up each device once:

1. Open the site, scroll to the bottom and press **Edit this list**.
2. Follow the link to GitHub. Under "Repository access" choose **Only select repositories** and pick `festina-lente`.
3. Press **Generate token**, copy it, and paste it into the site.

After that, on that device you can:

- **tick a box** to say when you did it (a day, a month or just a year) and add a line about it
- **Edit** an item to rename it, move it to another time of life, or plan a date
- mark something you've done as **one of the year's highlights** and add a photo, which puts it on the Highlights page
- **Rename** a time of life, or move it up the page
- **Add something**, or **Add something you've done** to the reverse bucket list
- **Undo** the change you just made

Visitors see the same page without any of those buttons. Each change is saved to `items.txt` and reaches visitors within a minute or two.

The key stays in that browser and is never part of the site. It lasts a year; then make a new one. If you lose a device, delete the key at https://github.com/settings/personal-access-tokens

Photos added on the site are made smaller and lose their location and camera details before they leave your device. Photos put straight into the `photos` folder keep them, so add photos from the site. A photo you remove leaves the site, but old versions stay in this repository's public history.

## Changing it by hand

Open [`items.txt`](items.txt) on GitHub, click the pencil, type, and click **Commit changes**. One item per line:

```
> 26 to 30
Japan  @2027-01  #Travel
Climb Ben Nevis  #UK  -- 2026-08-15  :: Fog all the way up
```

| Write | Meaning |
|---|---|
| `> 26 to 30` | a time of life; the items under it belong to it |
| `@2027-01` or `@2027` | when it's planned. Planned things are listed first and larger, and the soonest month opens the site |
| `#Travel` | what type of thing it is; becomes a filter. Use `-` for a space |
| `^` or `^surf.jpg` | one of that year's highlights, with its photo from the `photos` folder if it has one. Goes before the date |
| `-- 2026-08-15` | when you did it. `2026-08` or `2026` also work, and so does `2022-08 to 2022-09` |
| `:: a line` | a line about it, always last |
| `# ...` at the start of a line | a note to yourself, never shown |

Things you did that were never on the list go under `> Reverse bucket list`. The site shows them with everything you've ticked off, year by year.

Only the name is needed. A mistake can't blank the page: the worst that happens is that something shows up in the wrong place.

## Files

`index.html`, `style.css` and `app.js` are the site, with no build step. The typeface is Cardo, in `fonts/` with its licence. `items.json.old` is the original list and isn't used.

To run it locally: `python3 -m http.server 8000`, then open `http://localhost:8000`.
