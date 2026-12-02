# Next Step

A small web app that helps a college student keep moving on one goal. It shows one step at a time, sized to the time and energy you have right now. If you get stuck or skip a day, the plan moves with you and nothing gets marked late.

I built it for my COMM 4940 independent study at RPI (Fall 2026). The research, wireframes, and usability tests are on the project site: https://jellydeveloper.github.io/Interaction-Design-in-the-Age-of-AI/

Live app: https://next-step-app-brown.vercel.app

## How it works

- `index.html` is the whole app: all the screens, plain HTML, CSS, and JavaScript. Your goals are saved in your browser (localStorage). There's no account.
- `api/ai.js` is the one server route, a Vercel function. It keeps the Claude API key off the phone, builds the prompt, and asks Claude for steps. There are four kinds of requests: `plan` (first steps), `adapt` (fit today's step to your time and energy), `smaller` (after "I'm stuck"), and `comeback` (after a few days away).
- `dev.mjs` runs it on your computer.

## Run it locally

```
npm install
FAKE_AI=1 node dev.mjs    # canned answers, no API key needed
```

Then open http://localhost:5173. To use the real AI, set `ANTHROPIC_API_KEY` and run `node dev.mjs` without `FAKE_AI`.

## Testing tools

Settings has a "For testing" box: show today's check-in, pretend you've been away 3 days, and start over.
