# Khmer Dub

Batch-dub Chinese videos into Khmer. Add many videos (or links), then press **Start auto-dub**.
Each video goes: Khmer text → Khmer voice → exported dubbed video, first to last.

## What you get

- **Queue tab**: add videos, a whole folder, or links; reorder, retry, remove; auto-dub with progress.
  Name a Khmer subtitle file like the video (`S01E01.mp4` + `S01E01.km.srt`) and it is used instead of translating.
- **Player**: live Khmer subtitles and the Khmer voice in sync with the video. Drag the **logo** and the
  **subtitle cover** (blur or solid box, hides the Chinese burned-in subtitles) right on the picture.
- **Timeline**: video thumbnails and waveform, a lines track, a Khmer voice track, and layer rows for the cover and logo.
  Click to seek, zoom, Fit, Follow.
- **Dialogue tab**: a table of every line (start, speaker, Chinese, Khmer, speed, voice status) with search,
  "N not in Khmer" filter, Add line, Regenerate voice (missing / selected / all), Translate again,
  bulk edit (speaker, speed, delete) and **Check my dub** (untranslated lines, missing voices, voices too long for their slot, overlaps).
- **Style tab**: Khmer subtitle size, position and colour; logo upload and size; subtitle cover; apply the same look to every video in the queue.
- **Project tab**: story background, characters (gender, age, relationships, tone) that steer the translation,
  step buttons (prepare, translate, generate voice, render), sound levels, downloads.
- **Log tab**: what the batch is doing.

## Stack

Next.js + React (apps/web), NestJS + BullMQ + Prisma/PostgreSQL (apps/api), Redis, ffmpeg, yt-dlp,
OpenAI Whisper (speech to text), Claude (translation), Azure Speech (Khmer voices).

## Run it

Install ffmpeg and yt-dlp on your machine (`brew install ffmpeg yt-dlp`, or `apt install ffmpeg` + the yt-dlp binary).
Khmer burned-in subtitles need a Khmer font installed (Noto Sans Khmer).

```bash
npm run infra                       # Postgres + Redis in Docker

cd apps/api
cp .env.example .env                # add OPENAI_API_KEY, ANTHROPIC_API_KEY, AZURE_SPEECH_KEY
npm install
npx prisma db push                  # creates the tables
npm run start:dev                   # http://localhost:4000

cd ../web
cp .env.example .env.local
npm install
npm run dev                         # http://localhost:3000
```

Or run the API in Docker (ffmpeg, yt-dlp and fonts included): `docker build -t khmer-dub-api apps/api`.

## Notes

- Files live in `apps/api/storage/<projectId>/`. Swap `common/paths.ts` for S3/MinIO when you deploy.
- The worker runs inside the API process. To scale, add a second entrypoint that imports only `PipelineModule`.
- Whisper does not tell speakers apart. Assign each line to a character in the Subtitles tab.
- Browsers play MP4/WebM best. For MKV/AVI the preview may not play, but dubbing and export still work.
- No login yet. Add auth (for example Auth.js + a Nest guard) before exposing this to other people.
- Only process videos you own or have permission to dub. Downloading from platforms can break their terms.
