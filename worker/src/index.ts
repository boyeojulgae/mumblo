// Mumblo report relay (Cloudflare Worker).
// The app's report form posts here, and this turns it into a GitHub issue on
// boyeojulgae/mumblo, so people without a GitHub account can report bugs and send ideas.
// New issues are then announced on Discord by the repo's issue-to-discord workflow.

export interface Env {
  GH_ISSUES_TOKEN: string; // fine-grained token: Issues read/write on boyeojulgae/mumblo only
  APP_KEY: string; // the app sends this, to turn away casual scripts (not a real secret)
  LIMITER?: { limit(o: { key: string }): Promise<{ success: boolean }> };
}

const REPO = 'boyeojulgae/mumblo';
const MAX_TITLE = 120;
const MAX_TEXT = 4000;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// Keep reports from pinging GitHub users or teams: "@name" becomes "@\u200bname"
const noMentions = (s: string) => s.replace(/@(?=[A-Za-z0-9-])/g, '@\u200b');
const clean = (v: unknown, max: number) => (typeof v === 'string' ? noMentions(v.replace(/\r/g, '').trim()).slice(0, max) : '');

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env);
    } catch (e) {
      console.error('report relay failed', e);
      return json(500, { error: 'internal error' });
    }
  },
};

async function handle(req: Request, env: Env): Promise<Response> {
    if (req.method !== 'POST' || new URL(req.url).pathname !== '/report') return json(404, { error: 'not found' });
    if (req.headers.get('x-mumblo-key') !== env.APP_KEY) return json(403, { error: 'forbidden' });

    // A few reports per address per minute at most
    const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
    if (env.LIMITER && !(await env.LIMITER.limit({ key: ip })).success) return json(429, { error: 'too many reports, try again later' });

    let data: Record<string, unknown>;
    try {
      data = await req.json();
    } catch {
      return json(400, { error: 'bad request' });
    }
    const kind = data.kind === 'idea' ? 'idea' : 'bug';
    const title = clean(data.title, MAX_TITLE);
    const body = clean(data.body, MAX_TEXT);
    if (!title || !body) return json(400, { error: 'title and body are required' });

    const res = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.GH_ISSUES_TOKEN}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'mumblo-report-relay',
        'x-github-api-version': '2022-11-28',
      },
      body: JSON.stringify({
        title: `${kind === 'bug' ? '[Bug]' : '[Idea]'} ${title}`,
        body: `${body}\n\n---\n_Sent from the app's report form (no GitHub account needed)._`,
        labels: [kind === 'bug' ? 'bug' : 'enhancement', 'from-app'],
      }),
    });
    if (!res.ok) return json(502, { error: `GitHub answered ${res.status}` });
    const issue = (await res.json()) as { number: number; html_url: string };
    return json(201, { number: issue.number, url: issue.html_url });
}
