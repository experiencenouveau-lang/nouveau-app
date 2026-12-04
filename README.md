# Nouveau app (offline build, v0.1)

Offline-first web app (PWA) for Nouveau: EPUB reader, club and personal libraries, reading dashboard. Not deployed anywhere yet.

## Run it on your computer

Requires Node.js 18 or later (https://nodejs.org).

```
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173).

### Try it on your iPhone or iPad
1. Keep `npm run dev` running. Phone and computer on the same Wi-Fi.
2. Open the "Network" address it prints (for example http://192.168.1.20:5173) in Safari on the phone.
3. Offline mode and "Add to Home Screen" need HTTPS, so they only work fully once hosted. Everything else works over Wi-Fi.

### Production preview (closest to the real thing)
```
npm run build
npm run preview
```

## What's in v0.1
- Home: continue reading, minutes this week, day streak, this month's Nouveau book with the next session.
- Library: Nouveau (book of the month), League (placeholder), My books.
- Add a book: import a DRM-free EPUB (stored on the device only) or track a book read elsewhere by page.
- Reader: paginated, tap left/right or swipe to turn pages, arrow keys on desktop, contents, text size, light/sepia/dark, position and progress saved automatically, reading time counted while active.
- Quiz and reminders: placeholder screens for the next phases.

## Structure
- `src/lib/catalogue.ts`: book of the month and session dates (edit monthly).
- `src/lib/db.ts`: on-device storage (IndexedDB).
- `src/screens/`: Home, Library, BookDetail, Reader, Quiz, Settings.
- `src/styles.css`: V5 brand tokens (navy, orange accent, sky blue for progress and tags, Outfit and Fraunces).
