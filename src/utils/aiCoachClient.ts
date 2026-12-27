export interface LocalAIConfig {
  enabled: boolean;
  endpoint: string; // e.g. http://localhost:11434
  model: string; // e.g. pulseiq-coach
}

export interface CoachStatsPayload {
  acwr: number;
  acwrZone: string;
  sleepHours: number;
  energy: number;
  soreness: number;
  avgRecoveryPct: number;
  freshestSplit: string;
  pushPullRatio: number;
  quadHamRatio: number;
  consistencyPct: number;
  plateauLift: string | null;
}

const SYSTEM_PROMPT =
  'You are PulseIQ Coach, a concise, evidence-based strength and recovery coach. Given structured training statistics, reply with a short headline, intensity advice, and 3 actionable bullet points grounded strictly in the provided numbers.';

const STORAGE_KEY = 'pulseiq_local_ai_config';

export function loadLocalAIConfig(): LocalAIConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as LocalAIConfig;
  } catch {
    // ignore
  }
  return {
    enabled: false,
    endpoint: 'http://localhost:11434',
    model: 'pulseiq-coach',
  };
}

export function saveLocalAIConfig(cfg: LocalAIConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export async function queryFineTunedCoach(
  stats: CoachStatsPayload,
  cfg: LocalAIConfig
): Promise<string> {
  const base = cfg.endpoint.replace(/\/+$/, '');
  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cfg.model || 'pulseiq-coach',
      stream: false,
      options: { temperature: 0.3 },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Training stats:\n${JSON.stringify(stats)}` },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`Model server returned ${res.status}`);
  }

  const data = (await res.json()) as { message?: { content?: string }; response?: string };
  const text = data.message?.content ?? data.response;
  if (!text) throw new Error('Empty response from local model.');
  return text.trim();
}
