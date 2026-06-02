interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

interface McpToolExport {
  tools: McpToolDefinition[];
  callTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  meter?: { credits: number };
  cost?: Record<string, unknown>;
  provider?: string;
}

/**
 * UK Carbon Intensity MCP (National Grid ESO).
 *
 * Real-time and forecast carbon intensity of Great Britain's electricity grid.
 * - Intensity is gCO2/kWh, accompanied by an index band: very low | low | moderate | high | very high.
 * - Generation mix is the % share of each fuel (gas, coal, nuclear, wind, solar, hydro, biomass, imports, other).
 * - All times are UTC ISO8601 (suffix "Z"), reported in half-hourly settlement periods.
 * - Coverage is Great Britain (England, Scotland, Wales) — not Northern Ireland.
 * Keyless API. https://api.carbonintensity.org.uk
 */


const BASE = 'https://api.carbonintensity.org.uk';
const UA = 'pipeworx-mcp-carbon-intensity-uk/1.0 (+https://pipeworx.io)';

const tools: McpToolExport['tools'] = [
  {
    name: 'current_intensity',
    description:
      'Current national carbon intensity of Great Britain electricity for the live half-hour settlement period. Returns forecast + actual gCO2/kWh and an index band (very low → very high).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'intensity_forecast',
    description:
      'National carbon intensity (forecast + actual, gCO2/kWh) over a time window of half-hourly settlement periods. Use range="fw24h" for the 24h forecast forward from "from", range="pt24h" for the past 24h, or pass explicit "from"/"to" ISO8601 timestamps for a custom range. Alternatively pass "date" (YYYY-MM-DD) for a full UTC day.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start time, ISO8601 UTC e.g. "2026-06-02T12:00Z". Required unless using "date".' },
        range: { type: 'string', enum: ['fw24h', 'pt24h'], description: 'Forward 24h forecast or past 24h, relative to "from".' },
        to: { type: 'string', description: 'End time, ISO8601 UTC. Use with "from" for an explicit range (ignored if "range" is set).' },
        date: { type: 'string', description: 'A single UTC day, YYYY-MM-DD e.g. "2026-06-01". Returns all 48 settlement periods.' },
      },
    },
  },
  {
    name: 'generation_mix',
    description:
      'Generation fuel mix for Great Britain — % share per fuel (gas, coal, nuclear, wind, solar, hydro, biomass, imports, other). Omit args for the current half-hour, or pass "from"/"to" ISO8601 UTC for a range.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start time, ISO8601 UTC e.g. "2026-06-01T12:00Z".' },
        to: { type: 'string', description: 'End time, ISO8601 UTC. Required when "from" is given.' },
      },
    },
  },
  {
    name: 'regional_intensity',
    description:
      'Carbon intensity and generation mix for a specific GB region. Pass "postcode" (UK outcode, the first half of a postcode, e.g. "RG10") or "regionid" (1–17; e.g. 13 = London). Omit both for all regions at the current half-hour. Returns forecast gCO2/kWh + index band (regional figures are forecast-only, no actual).',
    inputSchema: {
      type: 'object',
      properties: {
        postcode: { type: 'string', description: 'UK outcode (first part of a postcode), e.g. "RG10". No spaces.' },
        regionid: { type: 'number', description: 'GB region id 1–17 (e.g. 13 = London, 18 = England, 19 = Scotland, 20 = Wales for national breakdowns).' },
      },
    },
  },
  {
    name: 'intensity_factors',
    description:
      'Carbon intensity factors (gCO2/kWh) used per fuel type — e.g. Coal 937, Gas (Combined Cycle) 394, Nuclear 0, Wind 0, Solar 0. These are the constants behind the headline intensity figures.',
    inputSchema: { type: 'object', properties: {} },
  },
];

async function callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'current_intensity':
      return ciGet('/intensity');

    case 'intensity_forecast': {
      const date = args.date as string | undefined;
      if (date && typeof date === 'string' && date.trim()) {
        return ciGet(`/intensity/date/${enc(date.trim())}`);
      }
      const from = reqStr(args, 'from', '"2026-06-02T12:00Z" (or pass "date")');
      const range = args.range as string | undefined;
      if (range === 'fw24h' || range === 'pt24h') {
        return ciGet(`/intensity/${enc(from)}/${range}`);
      }
      const to = args.to as string | undefined;
      if (to && typeof to === 'string' && to.trim()) {
        return ciGet(`/intensity/${enc(from)}/${enc(to.trim())}`);
      }
      throw new Error('Provide "range" ("fw24h"|"pt24h") or a "to" timestamp alongside "from" — or use "date".');
    }

    case 'generation_mix': {
      const from = args.from as string | undefined;
      if (from && typeof from === 'string' && from.trim()) {
        const to = reqStr(args, 'to', '"2026-06-01T14:00Z"');
        return ciGet(`/generation/${enc(from.trim())}/${enc(to)}`);
      }
      return ciGet('/generation');
    }

    case 'regional_intensity': {
      const postcode = args.postcode as string | undefined;
      if (postcode && typeof postcode === 'string' && postcode.trim()) {
        return ciGet(`/regional/postcode/${enc(postcode.trim())}`);
      }
      const regionid = args.regionid;
      if (regionid !== undefined && regionid !== null && `${regionid}`.trim() !== '') {
        const n = Number(regionid);
        if (!Number.isFinite(n)) throw new Error('"regionid" must be a number 1–17.');
        return ciGet(`/regional/regionid/${enc(String(Math.trunc(n)))}`);
      }
      return ciGet('/regional');
    }

    case 'intensity_factors':
      return ciGet('/intensity/factors');

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function ciGet(path: string): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, { headers: { Accept: 'application/json', 'User-Agent': UA } });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Carbon Intensity: ${res.status} ${body.slice(0, 200)}`);
  }
  return res.json();
}

function enc(s: string): string {
  return encodeURIComponent(s);
}

function reqStr(args: Record<string, unknown>, key: string, example: string): string {
  const v = args[key];
  if (typeof v !== 'string' || !v.trim()) throw new Error(`Required argument "${key}" is missing. Pass a string like ${example}.`);
  return v.trim();
}

export default { tools, callTool, meter: { credits: 1 } } satisfies McpToolExport;
