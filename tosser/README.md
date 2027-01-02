# Tosser

Just toss your photos in.

Gets chosen photos from an iPhone to the mini PC, filed by diary event.

```
iPhone page (web/)  ->  private holding area (Vercel Blob)  ->  mini PC (pc/)
```

1. Pick photos on the phone page. It reads when and where each was taken and
   matches that to Google Calendar. Change any match before sending.
2. The mini PC checks once a minute, confirms each photo arrived intact, saves
   a clean JPG (no location, time or phone details inside) and then deletes
   the online copy. If the PC is off, photos wait.

## Where photos go

| Folder | What's in it |
|---|---|
| `Ready\<group>\<place>\<date>` | Events on the public list: fine to choose from for the blog |
| `Private\<place>\<date>` | Every other diary event, children's parties included |
| `Unsorted\<date>` | No matching event, or no time saved in the photo |
| `Could not convert` | The untouched original, if a photo could not be read |

Only events with "Pub Champions" in the title or location count as public to
begin with. Add more with `PUBLIC_EVENTS`. An event with an `SKP-` reference, or
with kids, children, school or nursery in its title, is always private.

Matching allows 90 minutes before an event and 60 after. All-day entries are
only ever suggested. Days marked AWAY never match.

## Setting up

### 1. Vercel

1. New project from this repo, **Root Directory** `tosser/web`.
2. **Storage -> Create -> Blob**, access **Private**, and connect it to the project
   with a read-write token. That adds `BLOB_READ_WRITE_TOKEN`.
3. Add these under **Settings -> Environment Variables**, then redeploy:

| Name | Value |
|---|---|
| `PHOTO_KEY` | A long random password, 16 characters or more |
| `CALENDAR_URLS` | Google Calendar -> Settings -> your calendar -> **Secret address in iCal format**. Several can be separated by spaces |
| `PUBLIC_EVENTS` | Optional, e.g. `[{"match":"Venue Name","group":"Club nights"}]` |

Live at https://tosser-lime.vercel.app (Vercel project `tosser`, store
`tosser-photos`). It is deployed from the command line, not from git, so after a
change run `vercel deploy --prod` in `web`.

The phone page must be reachable without a Vercel login, so use the production
address. Every request still needs the key.

### 2. Mini PC (Windows)

Copy the `pc` folder over and double-click **Install.cmd**. Paste the
`BLOB_READ_WRITE_TOKEN` when asked. It installs Node.js if needed and runs in
the background from start-up. Running it again updates it.

Program, settings and log: `C:\ProgramData\Tosser`.

### 3. iPhone

Open the page in Safari, **Share -> Add to Home Screen**, open it from there and
enter the key once. When choosing photos, tap **Options** and leave **Location**
on if you want it used to settle close calls.

### 4. Automatic sending (iPhone Shortcut)

Take photos as normal; a Shortcut called **Tosser** sends them each night. For
each photo from the last two days it first asks "is this wanted?", sending only
the time taken and file name. The photo itself is sent only if the answer is
yes, which means it was taken at a listed public event. Children's parties,
private events and everything else stay on the phone. Repeats are skipped.

Actions, in order:

1. **Find Photos** where *Media Type is Image*, *Is a Screenshot is off*, *Date
   Taken is in the last 2 days*
2. **Repeat with Each** of those photos
3. **Format Date**: *Repeat Item -> Date Taken*, format *Custom*,
   `yyyy-MM-dd'T'HH:mm:ssZZZZZ`
4. **Get Contents of URL** `https://tosser-lime.vercel.app/api/auto`, method
   *GET*, headers `x-photo-key` (your key), `x-taken` (*Formatted Date*),
   `x-name` (*Repeat Item -> Name*)
5. **If** *Contents of URL* contains `yes`
6. **Resize Image**: *Repeat Item*, longest edge 3000
7. **Convert Image** to JPEG, *Preserve Metadata* on
8. **Get Contents of URL**: same address and headers, method *POST*, request
   body *File*, the *Converted Image*
9. **End If**, **End Repeat**

Run it once by hand and choose *Always Allow*. Then on the iPhone: **Shortcuts ->
Automation -> + -> Time of Day**, 04:00, daily, *Run Immediately*, run Tosser.

## Auto-publishing

Not built, on purpose: photos are only filed. `autoPublish` in `config.json` is
there for later, but does nothing until a check for children is written and
passed to `mayAutoPublish` in `pc/filing.js`.

## Tests

`npm install && npm test` in `web` and in `pc`.
