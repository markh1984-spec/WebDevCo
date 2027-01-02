# Tosser

Just toss your photos in.

```
iPhone -> iCloud Photos -> MacBook (picks event photos) -> Tosser online (permanent home) -> mini PC (backup)
```

Take photos as normal. Every hour the MacBook asks Tosser when the listed public
events were, finds photos taken at them, and sends only those. They are cleaned
(no location, time or phone details inside), filed by event and kept online. The
mini PC copies down what it lacks every 10 minutes and never deletes anything.

If a machine is off, nothing is lost: the Mac looks back 30 days, and the mini
PC catches up. Neither machine has a login that can expire, beyond the Mac's own
Apple account.

## Where photos go

| Folder | What's in it |
|---|---|
| `Ready/<group>/<place>/<date>` | Listed public events: fine to choose from for the blog |
| `Private/<place>/<date>` | Other diary events, sent by hand from the web page |
| `Unsorted/<date>` | Sent by hand, with no matching event |

Events with "Pub Champions" in the title or location are public. `PUBLIC_EVENTS`
adds more. Anything with an `SKP-` reference, or kids, children, school or nursery
in its title, is always private and never sent automatically. Matching allows 90
minutes before and 60 after. All-day entries and days marked AWAY never match
automatically. Screenshots and pictures saved from chats are skipped.

The web page, https://tosser-lime.vercel.app, sends anything else by hand and
shows when each machine last worked.

## Setting up

**Online** (Vercel project `tosser`, private store `tosser-photos`): add
`CALENDAR_URLS`, the calendar's *Secret address in iCal format* from Google
Calendar's settings, then redeploy.

**MacBook**, in Terminal. iCloud Photos must be on for the iPhone and the Mac:

```bash
curl -fsSL https://raw.githubusercontent.com/markh1984-spec/WebDevCo/claude/lucid-johnson-gtx574/tosser/mac/install.sh | bash
```

**Mini PC**, in Terminal (Admin):

```powershell
irm https://raw.githubusercontent.com/markh1984-spec/WebDevCo/claude/lucid-johnson-gtx574/tosser/pc/install.ps1 | iex
```

Running either again updates it. Logs: `~/Library/Application Support/Tosser/tosser.log`
and `C:\ProgramData\Tosser\collector.log`. Photos: `C:\Tosser Photos`.

## Being told when it stops

Every morning `api/watch` checks that the Mac and mini PC have both worked in the
last 3 days and that the diary can be read. It sends one message per problem, then
stays quiet until that recovers. It needs `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
`ALERT_FROM` and `ALERT_TO`. Until they are set, problems are only logged.

## Settings on Vercel

`PHOTO_KEY`, `CALENDAR_URLS`, `PUBLIC_EVENTS` (e.g.
`[{"match":"Venue Name","group":"DJ nights"}]`), `CRON_SECRET`,
`BLOB_READ_WRITE_TOKEN`, and the alert settings above. Deployed from the command
line, not git: run `vercel deploy --prod` in `web` after a change.

## Auto-publishing

Not built, on purpose. `mayAutoPublish` in `web/lib/filing.js` always says no until
a check for children is written and passed to it.

## Tests

`npm test` in `web`. GitHub also runs both installers on a real Mac and a real
Windows machine after every change (`.github/workflows/tosser.yml`).
