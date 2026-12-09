# Grid Project · Task pool

Next.js 16 + Supabase alkalmazás a stúdió taskjaihoz: pontozott taskok, pool, 60/40 bevételmegosztás, naptár,
Google Drive csatolmányok és Discord szinkron. Első hosting: **Vercel + Supabase**, később saját szerverre költöztethető.

## Mi van benne

| Terület | Tartalom |
|---|---|
| Belépés | Discord fiókkal. Opcionálisan csak a stúdió Discord szerverének tagjai léphetnek be (`DISCORD_REQUIRE_GUILD=true`). Első belépéskor 5 lépéses onboarding (név, teljes név, szakterület, bemutatkozás, portfólió, szabályok), utána **lead jóváhagyás** kell a hozzáféréshez. Az első belépő automatikusan jóváhagyott lead. |
| Jogosultság | Postgres RLS + atomikus RPC-k. Editor csak elvállalni és beküldeni tud, a bevételt nem látja, csak az editor keretet. |
| Taskok | Típus (Design / Unreal Engine / C++), formázott brief (Tiptap), pont, határidő, Figma link, csatolmányok, rövid szám (#42). |
| Drive | Taskonként saját mappa, feltöltés közvetlenül a böngészőből (bármekkora fájl), egy kattintásos letöltés jogosultság-ellenőrzéssel. |
| Discord | #task-pool üzenet „Elvállalom” gombbal (élőben frissül), #leads jóváhagyás/visszaküldés gombokkal, DM-ek, `/pool` `/sajat` `/pontjaim`, naptár → Discord események, szerepszinkron. |
| Naptár | Színes események, task-határidők, személyes feliratkozási link (Google/Apple/Outlook). |
| Pénzügy | Időszakok, bevétel, lead %, extra pontok, CSV export, nyomtatható kimutatás (PDF). |
| Egyéb | Napló (audit), kimenő webhookok (pl. n8n), verziókezelő webhook (Lore/Git), e-mail tartalék (Resend), telepíthető webapp, editor-előnézet leadeknek. |

Minden változás egy `outbox` eseménysorba kerül; a Supabase `pg_net`-tel azonnal meghívja a `/api/outbox/dispatch` végpontot,
ami kiküldi a Discord-, e-mail- és webhook-értesítéseket. Percenként egy `pg_cron` feladat újrapróbálja a sikerteleneket,
óránként egy másik a határidő-emlékeztetőket (48 óra, 24 óra, lejárt) rakja sorba.

---

## Telepítés lépésről lépésre

### 1. Supabase
1. Hozz létre egy projektet (régió: Frankfurt).
2. **SQL Editor** → másold be és futtasd a `supabase/migrations/0001_init.sql` tartalmát.
3. **Authentication → Providers → Discord**: kapcsold be, a Client ID / Secret a Discord alkalmazásodból jön (2. lépés).
4. **Authentication → URL Configuration**: Site URL = `https://portal.gridproject.hu`, Redirect URLs közé vedd fel:
   `https://portal.gridproject.hu/auth/callback` és fejlesztéshez `http://localhost:3000/auth/callback`.
5. **Project Settings → API**: jegyezd fel az URL-t, az `anon` és a `service_role` kulcsot.
6. A dispatcher bekötése (SQL Editorban, a titok egy általad generált hosszú véletlen szöveg):
   ```sql
   insert into public.internal_config (key, value) values
     ('dispatch_url', 'https://portal.gridproject.hu/api/outbox/dispatch'),
     ('dispatch_secret', 'IDE-EGY-HOSSZU-VELETLEN-TITOK');
   ```

### 2. Discord alkalmazás és bot
1. https://discord.com/developers/applications → **New Application** („Grid Project”).
2. **OAuth2**: Redirects közé: `https://<supabase-projekt>.supabase.co/auth/v1/callback`. A Client ID/Secret megy a Supabase Discord providerbe.
3. **Bot**: Reset Token → ez a `DISCORD_BOT_TOKEN`. Hívd meg a botot a szerveredre (OAuth2 → URL Generator: `bot` + `applications.commands`;
   jogok: Send Messages, Embed Links, Manage Events, Manage Roles ha kell a szerepszinkron).
4. **General Information**: Application ID → `DISCORD_APPLICATION_ID`, Public Key → `DISCORD_PUBLIC_KEY`.
5. Csatorna ID-k (Discordban fejlesztői mód → jobb klikk → ID másolása): `#task-pool` (Fórum típusú csatorna) → `DISCORD_POOL_FORUM_ID`, `#leads` → `DISCORD_LEADS_CHANNEL_ID`, szerver → `DISCORD_GUILD_ID`.
6. Telepítés után: **Interactions Endpoint URL** = `https://portal.gridproject.hu/api/discord/interactions`.
7. Perjeles parancsok regisztrálása (egyszer): `npm run discord:commands` (a három Discord változóval a környezetben).
8. Opcionális szerepszinkron: hozz létre „Lead” és „Editor” szerepet, az ID-k: `DISCORD_LEAD_ROLE_ID`, `DISCORD_EDITOR_ROLE_ID`
   (a bot szerepe legyen feljebb a listában ezeknél).

### 3. Google Drive
**A) Google Workspace (ajánlott):** Google Cloud Console → új projekt → Drive API engedélyezése → Service account létrehozása → kulcs (JSON).
Hozz létre egy **közös meghajtót** (Shared Drive), benne egy „Grid Project taskok” mappát, és add hozzá a szolgáltatásfiók e-mail címét *Tartalomkezelő* joggal.
`GOOGLE_DRIVE_MODE=workspace`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (a JSON `private_key` mezője), `GOOGLE_DRIVE_ROOT_FOLDER_ID` (a mappa URL-jének vége).
A szolgáltatásfióknak nincs saját tárhelye, ezért kell a közös meghajtó.

**B) Sima Gmail:** OAuth kliens (Web) a Cloud Console-ban, majd egyszeri refresh token kérése a stúdió fiókkal (pl. OAuth Playground, `https://www.googleapis.com/auth/drive` scope).
`GOOGLE_DRIVE_MODE=oauth`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `GOOGLE_DRIVE_ROOT_FOLDER_ID`.

> Nagy fájloknál a feltöltés a böngészőből közvetlenül a Drive-ra megy, a letöltés viszont a Vercelen keresztül streamelődik;
> néhány száz MB fölött a függvény időkorlátja szűk lehet.

### 4. Vercel
1. Vercel → **Add New Project** → importáld a `Fooderapp/grid-belsorendszer` repót (minden push a `main` ágra automatikusan élesít).
2. **Environment Variables**: az `.env.example` összes kitöltött változója (Production + Preview).
3. Deploy. **Settings → Domains** → `portal.gridproject.hu` hozzáadása.
4. A domainszolgáltatódnál: **CNAME** rekord, név `app`, érték a Vercel által mutatott cél (általában `cname.vercel-dns.com`).
5. Ellenőrizd a Vercel csomagodat: az ingyenes Hobby csomag a feltételei szerint nem kereskedelmi használatra való.

### 5. Első indulás
1. Lépj be elsőként Discorddal → automatikusan jóváhagyott lead leszel.
2. **Időszakok** → indíts egy időszakot a bevétellel.
3. Hívd meg a csapatot: belépnek Discorddal, kitöltik az onboardingot, a jelentkezés megjelenik a **Csapat** oldalon
   és a `#leads` csatornában. Jóváhagyás után Discord DM-et kapnak, és a várakozó oldal magától továbblép.
   A hozzáférés később vissza is vonható.
4. **Beállítások**: naptár-feliratkozás, webhookok (n8n), verziókezelő webhook URL.

### Opcionális
- **E-mail tartalék:** Resend fiók + ellenőrzött domain → `RESEND_API_KEY`, `EMAIL_FROM`. A felhasználók a Beállításokban kapcsolhatják be.
- **Figma előnézet:** `FIGMA_TOKEN` (személyes access token) – nélküle a nyilvános oEmbed előnézetet használja.
- **Verziókezelő:** `VCS_WEBHOOK_SECRET`; a Lore/Git webhook `POST /api/hooks/vcs`, fejléc `X-Grid-Secret`. Commit üzenetben `#42` → link a taskra; `#42 kész` → ellenőrzésre kerül.

## Hozzáférés-szabályozás röviden
- A Discord belépés csak azt igazolja, ki vagy; a hozzáférést a `profiles.status` dönti el: `onboarding` → `pending` → `approved` (vagy `rejected`).
- Amíg valaki nincs jóváhagyva, az adatbázis semmit nem ad ki neki (RLS), csak a saját profilját.
- Jóváhagyni, elutasítani és visszavonni csak lead tud: az appban (Csapat) vagy a `#leads` csatorna gombjaival.

## Fejlesztés
```bash
cp .env.example .env.local   # töltsd ki
npm install
npm run dev
```

## Saját szerverre költözés később
Szabványos Postgres + Next.js: a Supabase saját hostolású változata vagy sima Postgres + `next start` Docker Compose-ban, Caddy-vel.
Saját szerveren a Discord bot folyamatosan futhat (gateway), így a szerepek azonnal szinkronizálhatók és a Discord-szálak is tükrözhetők az appba.


## Task aktivitás és Discord fórumok

- Minden task egy Discord fórumposzt. Szabad állapotban a `#task-pool` fórumban van (`@everyone` értesítéssel), elvállalás után átkerül a vállaló saját kategóriájának `tasks` fórumába, amit csak ő és a leadek látnak. Ha nincs saját kategóriája, a bot létrehozza.
- A bot rangjának (Grid Project) kell: csatornák kezelése, szálak és posztok kezelése, webhookok kezelése, üzenetküldés szálakban, @everyone említése, fájlcsatolás. A személyes kategóriákba a bot rangját fel kell venni.
- A task panel Aktivitás fülén az események és a hozzászólások látszanak. A portálon írt hozzászólás webhookon azonnal megy a szálba; a Discordon írt üzenetek percenként szinkronizálódnak (`/api/discord/sync`, pg_cron `grid-discord-sync`).
- Rendszerüzenetek a szálban csendesek (SUPPRESS_NOTIFICATIONS); értesítést csak a gazdája kap javításra visszaküldéskor és jóváhagyáskor.
