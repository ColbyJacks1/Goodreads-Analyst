# 📚 Goodreads Analyzer

**Discover what your reading history reveals about you.**

Upload your Goodreads export and get AI-powered insights, personalized book recommendations, and a humorous roast of your literary choices.

🔗 **[Try it live](https://goodreads-analyst.vercel.app)** | No signup required

---

## ✨ Features

- **📊 Reading Statistics** — Beautiful visualizations of your reading habits, genre distribution, rating patterns, and reading timeline
- **🔥 AI Literary Roast** — A playful, personalized roast of your reading choices
- **🧠 Reader Profile** — AI-inferred personality analysis (Myers-Briggs, Big Five) based on what you read
- **📖 Smart Recommendations** — Tell the AI what you're in the mood for and get personalized suggestions. Every pick is checked against your library and looked up on Open Library, so you never get a book you already have or one that does not exist
- **📅 Year in Review** — Detailed breakdown of any year, with AI-generated theme analysis
- **🎯 Demo Mode** — Try with sample data if you don't have Goodreads
- **🔗 Readwise Books import** — Connect a Readwise account instead of uploading a file. Brings in reading sessions too, for a "How you read" section

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| Charts | Recharts |
| AI | Google Gemini API |
| Book Data | Open Library API |
| Analytics | Vercel Analytics |
| Hosting | Vercel |

## 🚀 Getting Started

### Prerequisites

- Node.js 22 or newer
- A Google Gemini API key ([get one free](https://aistudio.google.com/app/apikey))

### Local Development

```bash
# Clone the repo
git clone https://github.com/ColbyJacks1/Goodreads-Analyst.git
cd Goodreads-Analyst

# Install dependencies
npm install

# Add your API key
echo "GOOGLE_GEMINI_API_KEY=your_key_here" > .env.local

# Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Testing without an API key (mock mode)

Mock mode returns canned demo answers instead of calling Gemini, so you can test the
whole upload flow locally. It never runs in production.

```bash
AI_MOCK=1 npm run dev
```

To check the error screens, make one or more features fail with a rate-limit error:

```bash
AI_MOCK=1 AI_MOCK_FAIL=roast,picks,profile,insights,recommend,year npm run dev
```

### Choosing the Gemini model

The app tries `gemini-helium` first and falls back to `gemini-3.5-flash-lite`.
Set `GEMINI_MODEL` to override it, as one id or a comma-separated list tried in order.

### Tests

```bash
npm test
```

### Getting Your Goodreads Data

1. Log into [Goodreads](https://www.goodreads.com)
2. Go to **My Books** → **Import and export** (left sidebar)
3. Click **Export Library**
4. Upload the downloaded CSV file to this app

### Importing from Readwise Books

Readwise Books users can click **Connect Readwise** on the home page instead. The app asks Readwise for read-only access, imports the library and reading sessions once, then cancels the token. There is also a **Use an access token instead** option that takes a token from [readwise.io/access_token](https://readwise.io/access_token).

Setup for the Connect button (uses the [Readwise Books API](https://readwise.io/books_api)):

- Register the app once at `https://readwise.io/o/register/` (OAuth dynamic client registration) with redirect URIs `https://<your-site>/api/readwise/callback` and `http://localhost:3000/api/readwise/callback`, and `token_endpoint_auth_method` set to `none`.
- Set `NEXT_PUBLIC_READWISE_CLIENT_ID` to the returned client id. If Readwise also returns a secret, set `READWISE_CLIENT_SECRET`.
- Without a client id the Connect button is hidden and only the token option shows.
- Preview deploys have changing URLs, so test them with the token option.

Testing without a Readwise account:

```bash
NEXT_PUBLIC_READWISE_MOCK=1 AI_MOCK=1 npm run dev
```

Connect Readwise then imports a made-up library from `lib/readwise/mock-data.ts`. In the token form, any token works except one starting with `bad`.

## 🔒 Privacy

Your data stays private:
- **Book data** is stored locally in your browser (localStorage)
- **AI analysis** sends titles, authors, ratings, dates and review text (shortened) to Google Gemini to generate insights
- **Free tier note:** the app uses Gemini's free API tier, and Google may use data sent through its free API to improve its products
- **No server storage** — we don't keep your library
- **Readwise** — the import runs through this app's server so the token never reaches browser code. The token lives in a 10-minute httpOnly cookie, is used once, then cancelled and deleted. Readwise data is passed straight to your browser and not kept

## 📁 Project Structure

```
app/
├── page.tsx              # Home/Upload
├── stats/                # Reading statistics
├── analyze/              # AI analysis tabs
├── recommendations/      # Book finder
├── year-review/          # Year in Review
└── api/                  # Serverless functions

components/
├── analysis/             # Roast, profile, insights cards
├── books/                # Book cards and lists
├── stats/                # Charts and stat cards
└── shared/               # Navigation, footer

lib/
├── types.ts              # TypeScript interfaces
├── csv-parser.ts         # Goodreads CSV parsing
├── stats.ts              # Statistics calculations
└── storage.ts            # localStorage helpers
```

## 🤝 Contributing

This is a hobby project, but suggestions and bug reports are welcome! Open an issue or reach out.

## 📄 License

MIT — use it however you'd like.

---

Built with ☕ and 📚 by [Colby](https://www.linkedin.com/in/colbyjackson/)
