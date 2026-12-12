export type Input = Record<string, string | undefined>;

export function projectSpec() {
  return {
    maxBytes: 2 * 1024 * 1024,
    fields: ['client', 'provider', 'project', 'goal', 'included', 'deliverables', 'excluded', 'timing',
      'price', 'assumptions', 'stakeholders', 'assets', 'revisions', 'change', 'impact', 'fee'],
    identityFields: ['client', 'provider', 'project'],
    multiLine: ['goal', 'included', 'deliverables', 'excluded', 'assumptions', 'change', 'impact'],
  };
}

export function parseProject(text: string) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (data?.format !== 'scopefirst' || data.version !== 1 || Object.keys(data).length !== 4) return null;
  const {fields, identityFields, multiLine} = projectSpec();
  const inputs = data.fields;
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs) || Object.keys(inputs).length !== fields.length) return null;
  for (const id of fields) {
    const value = inputs[id];
    if (typeof value !== 'string' || value.includes('\r')) return null;
    if (identityFields.includes(id) && value.length > 120) return null;
    if (!multiLine.includes(id) && value.includes('\n')) return null;
  }
  const draft: unknown = data.draft;
  if (draft !== null && (typeof draft !== 'string' || draft.includes('\r'))) return null;
  return {fields: inputs as Record<string, string>, draft};
}

export function isPlaceholder(answer: string): boolean {
  return /^(?:tbd|tbc|to agree|to be (?:agreed|confirmed|decided|determined))\.?$/i.test(answer);
}

export function overlapKey(label: string): string {
  const key = label.toLowerCase();
  return key === 'n/a' || key === 'none' || isPlaceholder(key) ? '' : key;
}

export function firstScopeOverlap(input: Input) {
  const item = (line: string) => line.trim().replace(/^[-*•]\s+/, '').replace(/\s+/g, ' ');
  const keys = (text = '') => new Set(text.split(/[\r\n]/).map(line => item(line).toLowerCase()));
  if (!input.excluded?.trim()) return null;
  const included = keys(input.included);
  const deliverables = keys(input.deliverables);
  for (const match of input.excluded.matchAll(/[^\r\n]+/g)) {
    const label = item(match[0]);
    const key = overlapKey(label);
    if (!key) continue;
    const sources = [];
    if (included.has(key)) sources.push('What’s included?');
    if (deliverables.has(key)) sources.push('Deliverables');
    if (sources.length) {
      return {label, sources, start: match.index, end: match.index + match[0].length};
    }
  }
  return null;
}

export function draftPlaceholders(draft: string) {
  // Match inside sentences, but leave ordinary phrases like "to agree on dates" alone.
  return draft.matchAll(/(?<![\p{L}\p{M}\p{N}_])(?:tbd|tbc|to[ \t]+be[ \t]+(?:agreed|confirmed|decided|determined)|to[ \t]+agree(?=\.?[ \t]*$))(?![\p{L}\p{M}\p{N}_])/gimu);
}

export function firstDraftOverlap(draft: string) {
  return draftOverlaps(draft).next().value ?? null;
}

export function* draftOverlaps(draft: string) {
  if (!/^##[ \t]+not included[ \t]*$/im.test(draft)) return;
  type Line = {section: string, start: number, end: number, number: number};
  // Scan both sides independently so sections can be moved or repeated.
  function* items(excluded: boolean) {
    let section = '';
    let number = 0;
    for (const match of draft.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
      number++;
      const line = match[1]!;
      const heading = /^(#{1,6})(?:[ \t]+(.*))?$/.exec(line);
      if (heading) {
        section = heading[1] === '##' ? (heading[2] ?? '').trim().toLowerCase() : '';
        continue;
      }
      const relevant = excluded ? section === 'not included' : section === 'included work' || section === 'deliverables';
      if (!relevant) continue;
      const bullet = /^[ \t]*[-*•][ \t]+(.+)$/.exec(line);
      if (!bullet) continue;
      // Generated drafts can retain a pasted bullet inside the "- " prefix.
      const label = bullet[1]!.trim().replace(/^•\s+/, '').replace(/\s+/g, ' ');
      const key = overlapKey(label);
      if (!key) continue;
      yield {key, label, line: {section, number, start: match.index, end: match.index + line.length}};
    }
  }
  const sources = new Map<string, Line>();
  for (const {key, line} of items(false)) {
    if (!sources.has(key)) sources.set(key, line);
  }
  if (!sources.size) return;
  for (const {key, label, line} of items(true)) {
    const source = sources.get(key);
    if (source) yield {label, source, excluded: line};
  }
}

export function intakeQuestions(input: Input): string[] {
  const prompts = [
    ['goal', 'Who is this project for, and what should it help them do?'],
    ['included', 'What work should we include in this phase?'],
    ['deliverables', 'What files or finished work do you need at handoff?'],
    ['excluded', 'What should we leave out of this phase?'],
    ['stakeholders', 'Who will give feedback and approve the work?'],
    ['assets', 'Which materials are ready, and who will supply the rest?'],
    ['timing', 'Which deadlines or milestones should we plan around?'],
    ['price', 'What budget range should we plan for?'],
    ['revisions', 'How many rounds of revisions should we include?'],
    ['assumptions', 'What dependencies or constraints could affect the work?'],
  ] as const;
  return prompts.filter(([field]) => {
    const answer = input[field]?.trim();
    return !answer || isPlaceholder(answer);
  }).map(([, question]) => question);
}

export function clean(value: unknown, field: string, required = false): string {
  if (typeof value !== 'string') { if (value == null && !required) return ''; throw new Error(`${field} must be text`); }
  const text=value.replace(/\r\n?/g,'\n').trim();if(text.length>8000)throw new Error(`${field} is too long`);if(required&&!text)throw new Error(`${field} is required`);return text;
}
export function inline(value: string): string {return value.replace(/\s+/g,' ').replace(/([\\`*_{}\[\]<>#!|])/g,'\\$1');}
export function bullets(value: string): string[] {return value.split('\n').map(x=>x.trim()).filter(Boolean).map(x=>`- ${inline(x.replace(/^[-*]\s+/,''))}`);}
export function normalize(input: Input): Record<string,string> {
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Input must be an object');
  const result:Record<string,string>={};
  for(const [key,label,required] of [['client','Client name',true],['provider','Your name or studio',true],['project','Project name',true],['goal','Project goal',true],['included','Included work',true],['deliverables','Deliverables',false],['excluded','Excluded work',false],['timing','Timing',false],['price','Budget or price',false],['assumptions','Assumptions',false],['stakeholders','Stakeholders',false],['assets','Existing assets',false],['revisions','Revision cap',false],['change','Requested change',false],['impact','Potential impact',false],['fee','Proposed fee',false]] as [string,string,boolean][]) result[key]=clean(input[key],label,required);
  return result;
}
export function scope(input: Input): string {
 const x=normalize(input);const out=[`# Project scope: ${inline(x.project!)}`,'',`Prepared for **${inline(x.client!)}** by **${inline(x.provider!)}**.`,'','Editable project outline for discussion, not a legal contract or legal advice. Review and agree the details with the client.','','## Intake brief','',`- Project goal: ${inline(x.goal!)}`];
 if(x.timing)out.push(`- Target launch window: ${inline(x.timing)}`);if(x.stakeholders)out.push(`- Stakeholders: ${inline(x.stakeholders)}`);if(x.assets)out.push(`- Existing assets: ${inline(x.assets)}`);
 out.push('','## Included work','',...bullets(x.included!));
 for(const [heading,value,list] of [['Deliverables',x.deliverables,true],['Not included',x.excluded,true],['Timing',x.timing,false],['Budget or price',x.price,false],['Assumptions',x.assumptions,true],['Revision cap',x.revisions,false]] as [string,string|undefined,boolean][])if(value)out.push('',`## ${heading}`,'',...(list?bullets(value):[inline(value)]));
 out.push('','## Next steps','','- Review the scope, clarify gaps, and agree how changes will be handled.','');return out.join('\n');
}
export function changeMessage(input: Input): string {
 const client=clean(input.client,'Client name',true),provider=clean(input.provider,'Your name or studio',true),change=clean(input.change,'Requested change',true),impact=clean(input.impact,'Potential impact'),fee=clean(input.fee,'Proposed fee');
 const out=['Subject: Proposed project change','',`Hi ${inline(client)},`,'','Thanks for the request. I understand the proposed change is:','',inline(change),''];if(impact)out.push('Potential impact to discuss:','',inline(impact),'');if(fee)out.push('Proposed fee to discuss:','',inline(fee),'');out.push('Let’s confirm the scope and any effect on timing or price before starting the additional work.','', 'Thanks,',inline(provider),'');return out.join('\n');
}
export function renderHtml(text: string): string {
  // Interpret only the formatting emitted by scope(). All draft text stays literal HTML text.
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function formatLine(line: string): string {
    const parts: string[] = [];
    let opening = -1;
    let start = 0;
    for (const match of line.matchAll(/\\([\\`*_{}\[\]<>#!|])|\*\*/g)) {
      parts.push(escape(line.slice(start, match.index)));
      start = match.index + match[0].length;
      if (match[1]) {
        parts.push(escape(match[1]));
      } else if (opening === -1) {
        opening = parts.length;
        parts.push('**');
      } else {
        parts[opening] = '<strong>';
        parts.push('</strong>');
        opening = -1;
      }
    }
    parts.push(escape(line.slice(start)));
    return parts.join('');
  }

  const blocks: string[] = [];
  let group: 'ul' | 'p' | null = null;
  let lines: string[] = [];
  function flush() {
    if (group) blocks.push(`<${group}>${lines.join('\n')}</${group}>`);
    group = null;
    lines = [];
  }
  for (const line of text.split(/\r\n?|\n/)) {
    const heading = /^(#{1,2}) (.+)$/.exec(line);
    if (!line.trim() || heading) {
      flush();
      if (heading) {
        const tag = heading[1] === '#' ? 'h1' : 'h2';
        blocks.push(`<${tag}>${formatLine(heading[2]!)}</${tag}>`);
      }
      continue;
    }
    const list = line.startsWith('- ');
    const next = list ? 'ul' : 'p';
    if (group !== next) flush();
    group = next;
    lines.push(list ? `<li>${formatLine(line.slice(2))}</li>` : formatLine(line));
  }
  flush();

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Project draft</title>
<style>
body{margin:0 auto;padding:clamp(1rem,5vw,4rem);max-width:70ch;color:#26372f;font:1rem/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2{color:#294c3d;font:normal 2.25rem/1.2 Georgia,serif;break-after:avoid}
h1{margin:0 0 1rem}
h2{margin:1.5em 0 .5em;border-bottom:1px solid #cedbd0;padding-bottom:.25em;font-size:1.5rem}
p,ul{margin:.5em 0 1em}
ul{padding-left:1.4em}
li+li{margin-top:.25em}
p,li,h1,h2{white-space:pre-wrap}
@page{margin:18mm}
@media print{body{padding:0;max-width:none;font-size:11pt}h1{font-size:21pt}h2{font-size:15pt;margin-top:1em}li{break-inside:avoid}}
</style>
</head><body><main>
${blocks.join('\n')}
</main></body></html>\n`;
}
export const checklist=['Confirm the project goal and intended audience.','List deliverables and explicit exclusions.','Identify stakeholders and existing assets.','Agree a launch window and any revision cap.','Record assumptions, pricing, and how change requests are handled.','Review the editable outline together before work begins.'];
