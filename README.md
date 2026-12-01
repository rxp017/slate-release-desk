# SLATE · release desk for AI film & music studios

**The Studio Tool, option 2 (idea machine).** Describe a song or short film in a sentence. Slate returns a full YouTube release kit:

- 6 titles, each with a different angle (curiosity, emotion, search, bold claim, punchy, story) and a 70-character meter
- a description whose first two lines work as the hook above "show more"
- 8 hashtags, 4 thumbnail text options, and a pinned comment
- copy buttons on everything, "copy everything", download as `.txt`, and a history of past takes

**Live:** https://rxp017.github.io/slate-release-desk/

## How it works

Plain HTML, CSS and JavaScript. No build step, no framework, no sign-up, no API key.

1. The form builds a prompt with format, studio, topic, vibe, audience and language.
2. It calls the free public Pollinations text API (`text.pollinations.ai/openai`) straight from the browser and asks for strict JSON.
3. The reply is validated and normalised. If the model is busy or returns bad JSON, Slate retries once, then falls back to a built-in writer so the user always gets a kit (the UI says which writer was used).
4. Past takes are stored in `localStorage` on the user's device only.

## Run it

Open `index.html`, or `npx serve .`.

## What I would add next

- Let a studio save a voice guide (tone, banned words) and feed it into every prompt
- Pull the real video title from a YouTube URL and rewrite an existing upload
- A/B tracker: log which title won on CTR and learn the studio's winning angles
- Optional bring-your-own-key for Groq or Gemini for faster, more consistent output
