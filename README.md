# 📚 Goodreads Analyzer

**What does your bookshelf say about you?**

Upload your Goodreads export, or connect Readwise Books, and get a roast of your reading, a reader profile, reading stats, and book picks that are new to you.

🔗 **[Try it live](https://goodreads-analyst.vercel.app)** | No signup required. You can also try the demo library without a Goodreads account.

<p align="center">
  <a href="docs/roast-video.mp4?raw=true"><img src="docs/roast-video.webp" width="300" alt="Animated preview of the app roasting a sample library: a book called Infinite Jest gathers cobwebs on a to-read pile, then the reader card shows INFJ, The Philosophical Adventurer"></a>
  <br>
  <sub>A 25-second tour, made with the demo library. Click to download it with sound.</sub>
</p>

---

## ✨ What it does

- **🔥 Roast.** A playful roast of your reading choices.
- **🧠 Reader profile.** Your personality type, guessed from your books (Myers-Briggs and Big Five), plus ten guesses about you: age, politics, family, where you live, work, education and more.
- **💡 Insights.** A written summary of you as a reader, your main themes, how your reading has changed, patterns you may not have noticed, and areas to grow.
- **📖 Find books.** Book picks made for you, shown as cards, plus a box where you say what you're in the mood for. Mark a pick "Read it" or "Not for me" and it won't come back.
- **🔁 Try again, with a note.** Ask for a new version of the roast, profile, insights or picks, one at a time. Add a note such as "I'm 25, not 40" and the next answer takes it into account.
- **📊 Stats.** Books per year, ratings, genres, pace, fastest and slowest reads, and oldest and newest books.
- **⏱️ How you read.** If you connect Readwise, you also see the time of day you read, the weekday you read most, streaks, devices and time spent per book.
- **📅 Year review.** Pick any year to see its numbers month by month, your favorite books, and an AI-written story of that year.
- **📤 Share images.** Turn your profile or a year review into an image to post.

## 🛠️ How it's built

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 + shadcn/ui |
| AI | Google Gemini API |
| Book data | Open Library API, Readwise Books API |
| Tests | Vitest, run in CI with lint and build |
| Hosting | Vercel |

Parts of the code worth reading:

- **Picks that are real and new.** Every book the AI suggests is checked against your library and looked up on Open Library. Books you already have, or that Open Library can't find, are dropped. See `lib/ai/grounding.ts`.
- **Checked AI answers.** Each AI feature has a Zod schema, and answers that don't match it are retried or rejected. See `lib/ai/schemas.ts`.
- **Rewrites with history.** "Try again" sends the last answer and your note, so the new answer changes in the way you asked. See `lib/ai/rewrite.ts`.
- **Safe Readwise import.** The Readwise token never reaches browser code. See `app/api/readwise/`.
- **Prompt tuning.** `npm run eval` runs the real prompts on sample libraries and saves the answers for side-by-side review. See `scripts/eval-prompts.ts` and `evals/rubric.md`.

## 🔒 Where your data goes

- **Your library and AI answers** are stored in your browser (localStorage). Clear them any time from the home page.
- **AI analysis** sends titles, authors, ratings, dates and shortened review text to Google Gemini. A "Try again" note and the last answer are sent too.
- **Gemini free tier.** The app uses Gemini's free API tier. Google may use data sent through it to improve its products.
- **Open Library** gets book titles, authors and ISBNs so the app can find covers and genres and check picks.
- **No server storage.** The app's server doesn't save your library.
- **Readwise.** The token never reaches browser code. It lives in a 10-minute httpOnly cookie, is used once, then revoked and deleted. The server passes Readwise data straight to your browser and doesn't save it.

## 💻 Running locally

You need Node.js 22 or newer.

```bash
npm install
```

```bash
AI_MOCK=1 npm run dev
```

`AI_MOCK=1` uses canned answers, so no API key is needed. For real answers, put `GOOGLE_GEMINI_API_KEY` in `.env.local` and run `npm run dev`. Run the tests with `npm test`.

## 📄 License

MIT. Use it however you'd like.

---

Built with ☕ and 📚 by [Colby](https://www.linkedin.com/in/colbyjackson/)
