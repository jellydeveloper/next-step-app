// The one server route. It keeps the Claude API key off the phone.
// The browser sends what the person typed; this builds the prompt and asks Claude.
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the Vercel env

const SYSTEM = `You help a college student make progress on one personal goal by suggesting small next steps.
Write like a friendly, plain-spoken person: short, concrete, everyday words. No jargon, no hype, no emojis, no exclamation marks.
Each step is one action the person can start right away and finish in one sitting.
Start from where they actually are, not from zero.
Never mention deadlines, being behind, streaks, productivity, or guilt.
You help them plan what to do next. You never do the work for them: don't solve the problem, write the answer, or teach the subject.
Rules for every step:
- Only use details the person gave. Don't assume they have files, notes, colors, or materials they didn't mention.
- Never turn the work into organizing, sorting, collecting, or prep. The step is always a piece of the real work.
- Don't say "yesterday", "today", or "tomorrow" in a step. It could be done on any day.
- The "Done when ..." has to match the size of the step. A 25-minute step can't be done after two minutes of work.
- One piece of work per step. Don't chain several tasks ("sort, then wash, then fold").
- "text" is the step itself, written as an instruction, at most 12 words.
- "detail" starts with the first physical move (open the file, pick up the book) and ends with what counts as done ("Done when ...").
- Keep "detail" short: one or two sentences, or at most 3 short lines when the step is split into parts.`;

const STEP = {
  type: "object",
  properties: {
    text: { type: "string" },
    detail: { type: "string" },
    minutes: { type: "integer" },
    energy: { type: "string", enum: ["low", "okay", "good"] },
  },
  required: ["text", "detail", "minutes", "energy"],
  additionalProperties: false,
};
const ONE = { type: "object", properties: { step: STEP }, required: ["step"], additionalProperties: false };
const MANY = {
  type: "object",
  properties: { steps: { type: "array", items: STEP } },
  required: ["steps"],
  additionalProperties: false,
};

const clip = (v, n = 400) => String(v ?? "").slice(0, n).trim();
const list = (a) => (Array.isArray(a) ? a.slice(0, 20).map((s) => `- ${clip(s, 160)}`).join("\n") : "") || "(none)";

function build(kind, b) {
  const goal = clip(b.goal, 200);
  if (!goal) return null;
  const mins = [15, 30, 60].includes(b.minutes) ? b.minutes : 30;
  switch (kind) {
    case "plan":
      return {
        schema: MANY,
        prompt: `Goal: ${goal}
Where they are with it: ${clip(b.where) || "(not said)"}
Time on a normal day: ${b.minutes === "varies" ? "it changes day to day" : mins + " minutes"}
Steps already done:\n${list(b.done)}
Steps already planned:\n${list(b.planned)}

Suggest the next 4 steps, in order. The first one should be small and easy to start today.
Each step must fit in ${b.minutes === "varies" ? 30 : mins} minutes or less. Don't repeat steps already done or planned.`,
      };
    case "smaller":
      return {
        schema: ONE,
        prompt: `Goal: ${goal}
The step they were on: ${clip(b.step, 200)}
${b.note ? `Where they got stuck, in their words: "${clip(b.note)}"` : "They didn't say where they got stuck."}
${b.reason ? `Also: ${clip(b.reason, 120)}` : ""}
${b.avoid ? `Don't suggest this again, they wanted a different way: ${clip(b.avoid, 200)}` : ""}

Suggest the next thing they can do: one smaller version of that step that gets around what they're stuck on.
- If what's blocking them is a simple action (run a command, open a file, find a setting), say exactly what to do.
- If they're stuck on understanding something (a math problem, a concept, why something works), don't solve it, don't give the method or the answer, and don't explain the subject. Point them to where the help is: which part of their notes or textbook to reread, which worked example to look at, or who to ask (office hours, a TA, a classmate). Done is when they've looked or asked, not when it's solved.
It should take about ${Math.min(10, mins)} minutes or less and work on low energy. It's fine if one sentence or one tiny thing counts as done.`,
      };
    case "adapt": {
      const en = ["low", "okay", "good"].includes(b.energy) ? b.energy : "okay";
      const energy = {
        low: "LOW. Keep the exact same task at an easier level: a gentler pace, the most familiar part first, a rough pass instead of a polished one. Low energy changes how hard it is, not how long. No blank-page writing, no hard choices. Don't swap in a different task, and don't turn it into organizing, sorting, collecting, or prep.",
        okay: "OKAY. Normal work on the step.",
        good: "GOOD. Point them at the hardest, most valuable part of the step: writing or making something new, deciding, recalling from memory, practice problems.",
      }[en];
      return {
        schema: ONE,
        prompt: `Goal: ${goal}
Today's planned step: ${clip(b.step, 200)}
${b.detail ? `Its detail: ${clip(b.detail, 200)}` : ""}

Right now they have ${mins === 60 ? "about 1 hour" : `about ${mins} minutes`}. Their energy is ${energy}
Rewrite today's step for right now. Stay on the same piece of work; don't pull in the next step of their plan.

Energy changes how hard the work is. Time changes how much of it.
If this kind of work can grow (more reps, more pages, more problems, a longer session), size it to use most of the ${mins} minutes. Grow it with more of the real work (the next section, more problems, more of the pile, a longer practice), not by repeating one small thing over and over. Repeating is fine only when repetition is the practice itself, like reps or drilling a chord change, and then say how many rounds or minutes. If it's a fixed task that's honestly done sooner (send one email, book one appointment), keep it at its real length and never pad it with filler.
Only if the work itself takes 25 minutes or more, split it into 2 or 3 short parts: write "detail" as one part per line, each starting with its minutes, like "15 min: read sections 1 and 2"${en === "low" ? ", and include one short break as its own line" : ""}, with "Done when ..." at the end of the last line. Otherwise keep "detail" to one or two sentences, ending with "Done when ...". Don't split a short task into pieces.
Set "minutes" to the real total and "energy" to "${en}".`,
      };
    }
    case "comeback":
      return {
        schema: ONE,
        prompt: `Goal: ${goal}
They've been away for ${Math.max(2, Math.min(60, Number(b.days) || 2))} days.
The step they were on: ${clip(b.step, 200)}
${b.note ? `Their own note from last time: "${clip(b.note)}"` : "They left no note."}

Suggest one easy way back in: about 5 minutes, low energy, connected to the step they were on${b.note ? " and to their note" : ""}.
Don't talk about the time away.`,
      };
    default:
      return null;
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const job = build(body?.kind, body ?? {});
  if (!job) return Response.json({ error: "bad request" }, { status: 400 });

  try {
    // Fallbacks: if a safety check ever declines, the server retries on another model by itself.
    const msg = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: job.schema } },
      system: SYSTEM,
      messages: [{ role: "user", content: job.prompt }],
    });
    if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens") {
      return Response.json({ error: msg.stop_reason }, { status: 502 });
    }
    const text = msg.content.find((c) => c.type === "text")?.text;
    return Response.json(JSON.parse(text));
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return Response.json({ error: "busy" }, { status: 429 });
    if (err instanceof Anthropic.APIError) {
      console.error("Claude API error", err.status, err.message);
      return Response.json({ error: "ai" }, { status: 502 });
    }
    console.error(err);
    return Response.json({ error: "server" }, { status: 500 });
  }
}
