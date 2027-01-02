# Handover: finish Tosser on the MacBook

For a Claude session running **on Mark's MacBook**. Read `README.md` first for
what exists. Goal: take iPhone photos as normal, never open an app, never
wonder whether it is still working.

## The agreed design

```
iPhone -> iCloud Photos -> MacBook (Tosser picks event photos) -> Vercel Blob (permanent home) -> mini PC (backup copy)
```

- The MacBook does the choosing. Only photos matching a diary event are
  uploaded; the rest of the library never leaves it.
- Vercel Blob is the permanent home, not Cloudflare: it is already set up.
- The mini PC has no Apple login. That sync signed out before and died unnoticed.
- Any dropout must lose nothing, catch up by itself, and tell Mark once.

## Already working

- `web/`: live at https://tosser-lime.vercel.app. Diary matching, manual upload
  page, and `api/auto` (GET asks "is this photo wanted?", POST sends it;
  repeats are skipped). Tested against the real store with a made-up diary.
- `pc/`: Windows collector. Tested on Linux only, never on Windows.

## Check first, before building

1. iCloud Photos is on for both the iPhone and this Mac, and a photo taken today
   shows in Photos here. If not, stop and tell Mark: the design depends on it.
2. Whether originals are on the Mac or "Optimise Mac Storage" is on. If so,
   originals must be fetched from iCloud as needed.
3. `CALENDAR_URLS` is set on the Vercel project `tosser`. If not, Mark pastes the
   calendar's secret iCal address into Vercel himself, never into a chat.

## To build

1. **Mac sender.** A background job (launchd) that reads the Photos library
   read-only, looks back at least 30 days so a closed laptop catches up, and
   offers each photo to `api/auto`. Skip screenshots, videos and hidden photos.
   Keep the `PHOTO_KEY` in the Keychain. Uploads through `api/auto` must stay
   under 4.5 MB, so resize or upload direct to the store as the web page does.
   The server remembers what was sent; keep a local record too, so 30 days of
   photos are not asked about every run.
2. **Permanent storage.** Today the PC deletes online copies after filing. Keep
   them instead, under paths such as `events/<group>/<place>/<date>/<file>`, with
   location and other metadata removed. The PC copies down what it lacks and
   never deletes online. A deletion online must not delete the backup.
3. **Private events.** `api/auto` refuses these today, children's parties
   included. Keep it that way unless Mark asks otherwise.
4. **Check-ins and one alert.** Mac sender and PC collector each report in after
   a good run. A daily Vercel cron sends Mark ONE message if either has been
   quiet for 3 days, saying what to do, and nothing more until it recovers. An
   ordinary closed laptop for a day or two is not a fault. Ask Mark which
   channel he wants, then prove it by making it fire.
5. **Auto-publish** stays off. It needs a check for children first.

## Done means

- A real photo from a real diary event goes iPhone -> Mac -> Vercel -> mini PC
  with nobody pressing anything, and a photo from outside an event does not.
- The Mac is restarted and it still works. The Mac is offline, then catches up.
- The alert has been received on Mark's phone at least once.
- The Windows installer has been run on the real mini PC.
- `README.md` matches reality, the iPhone Shortcut section is removed, and this
  file is deleted.

This repository is public: no keys, diary links, venue contacts or photos in it.
