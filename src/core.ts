export type Input = Record<string, string | undefined>;

export function projectSpec() {
  return {
    maxBytes: 2 * 1024 * 1024,
    maxSections: 100,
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

export function overlapItem(line: string, draft = false): string {
  const text = line.trim();
  const marker = /^(?:[-*+•]|\d{1,9}[.)])\s+/.exec(text);
  if (draft && !marker) return '';
  let label = marker ? text.slice(marker[0].length) : text;
  if (draft) {
    // Strip pasted markers before formatting so bold quantities stay part of the item.
    label = label.replace(/^(?:[+•]|\d{1,9}[.)])\s+/, '');
    label = formatInline(label, 'text').trim().normalize();
  }
  return label.replace(/\s+/g, ' ');
}

export function firstScopeOverlap(input: Input) {
  const keys = (text = '') => new Set(text.split(/[\r\n]/).map(line => overlapItem(line).toLowerCase()));
  if (!input.excluded?.trim()) return null;
  const included = keys(input.included);
  const deliverables = keys(input.deliverables);
  for (const match of input.excluded.matchAll(/[^\r\n]+/g)) {
    const label = overlapItem(match[0]);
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

export function termKey(text: string): string {
  return text.trim().normalize().toLowerCase().replace(/\s+/g, ' ');
}

export type AvoidTerm = {line: number, literal: string, escaped: string};

export function parseAvoidTerms(text: string): AvoidTerm[] {
  if (text.includes('\0')) throw new Error('Use plain text for the phrase list.');
  const terms: AvoidTerm[] = [];
  const seen = new Set<string>();
  for (const [index, value] of text.split(/\r\n?|\n/).entries()) {
    const literal = termKey(value);
    if (!literal || seen.has(literal)) continue;
    if (terms.length === 100) throw new Error('Check up to 100 distinct phrases at a time.');
    seen.add(literal);
    terms.push({line: index + 1, literal, escaped: inline(literal)});
  }
  if (!terms.length) throw new Error('List at least one phrase to check.');
  return terms;
}

export function matchingTermLines(text: string, terms: readonly AvoidTerm[], inFence = false): number[] {
  const key = termKey(text);
  // Keep source matches, including literal Markdown. Code examples are never formatted.
  const visible = !inFence && (text.includes('**') || text.includes('\\'))
    ? termKey(formatInline(text, 'text')) : '';
  const termLines: number[] = [];
  for (const {line: termLine, literal, escaped} of terms) {
    if (key.includes(literal) || (escaped !== literal && key.includes(escaped)) || visible.includes(literal)) {
      termLines.push(termLine);
    }
  }
  return termLines;
}

export function draftPlaceholders(draft: string) {
  // Match inside sentences, but leave ordinary phrases like "to agree on dates" alone.
  return draft.matchAll(/(?<![\p{L}\p{M}\p{N}_])(?:tbd|tbc|to[ \t]+be[ \t]+(?:agreed|confirmed|decided|determined)|to[ \t]+agree(?=\.?[ \t]*$))(?![\p{L}\p{M}\p{N}_])/gimu);
}

// Keep source offsets for the editor and line ranges for excerpt review.
export function* draftComments(draft: string) {
  if (!draft.includes('<!--')) return;
  const readFence = createFenceReader();
  let opening: {index: number, line: number} | undefined;
  let line = 0;
  for (const row of draft.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    line++;
    const text = row[1]!;
    if (!opening && readFence(text)) continue;
    for (const marker of text.matchAll(/<!--|-->/g)) {
      const index = row.index + marker.index;
      if (marker[0] === '<!--') {
        opening ??= {index, line};
      } else if (opening) {
        yield {...opening, end: index + 3, lastLine: line, closed: true};
        opening = undefined;
      }
    }
  }
  // Select just the opener so editing it won't erase the rest of the draft.
  if (opening) yield {...opening, end: opening.index + 4, lastLine: line, closed: false};
}

// An omitted section can open a comment around a selected heading.
// Both the picker and CLI pass selected sections in draft order.
export function sectionInsideComment(draft: string, sections: readonly {line: number}[]) {
  let index = 0;
  for (const comment of draftComments(draft)) {
    while (sections[index] && sections[index]!.line <= comment.line) index++;
    const section = sections[index];
    if (!section) break;
    if (section.line <= comment.lastLine) return {line: section.line, opening: comment.line};
  }
}

export function firstDraftOverlap(draft: string) {
  return draftOverlaps(draft).next().value ?? null;
}

// Each pass over a draft tracks its own top-level Markdown code fences.
export function createFenceReader() {
  let marker = '';
  return (line: string) => {
    const run = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (!run) return marker ? 'code' : null;
    const delimiter = run[1]!;
    const rest = line.slice(run[0].length);
    if (marker) {
      if (!delimiter.startsWith(marker) || /[^ \t]/.test(rest)) return 'code';
      marker = '';
      return 'close';
    }
    if (delimiter[0] === '`' && rest.includes('`')) return null;
    marker = delimiter;
    return 'open';
  };
}

// The section picker and empty-section review use the same boundaries.
export function sectionHeading(line: string) {
  return /^ {0,3}(#{1,2})(?:[ \t]+([\s\S]*))?$/.exec(line);
}

// Keep headings distinct by position so the offline picker can show repeated titles.
export function draftSections(draft: string) {
  const {maxSections} = projectSpec();
  const lines = draft.split(/\r\n?|\n/);
  const sections: {title: string, line: number, text: string}[] = [];
  const readFence = createFenceReader();
  let openingLine = 0;
  let current: {title: string, start: number} | undefined;
  function finish(end: number) {
    if (!current) return;
    const {title, start} = current;
    while (end > start + 1 && !lines[end - 1]!.trim()) end--;
    sections.push({title, line: start + 1, text: lines.slice(start, end).join('\n')});
    current = undefined;
  }
  for (const [i, line] of lines.entries()) {
    const fence = readFence(line);
    if (fence === 'open') openingLine = i + 1;
    if (fence === 'close') openingLine = 0;
    if (fence) continue;
    const heading = sectionHeading(line);
    if (!heading) continue;
    finish(i);
    const title = heading[2]?.trim();
    if (heading[1] !== '##' || !title) continue;
    if (sections.length === maxSections) throw new Error(`Choose from a draft with up to ${maxSections} sections.`);
    current = {title, start: i};
  }
  if (openingLine) throw new Error(`Close the code block that starts on line ${openingLine} before selecting sections.`);
  finish(lines.length);
  return sections;
}

type Sections = ReturnType<typeof draftSections>;
type SectionChange = {
  kind: 'added' | 'removed' | 'edited' | 'repeated';
  before: Sections;
  after: Sections;
};

// Match by title across moves. Keep every occurrence when a pairing is ambiguous.
export function sectionChanges(before: Sections, after: Sections): SectionChange[] {
  const groups = new Map<string, {before: Sections, after: Sections}>();
  const drafts = {before, after};
  for (const side of ['before', 'after'] as const) {
    for (const section of drafts[side]) {
      const key = section.title.toLowerCase();
      let group = groups.get(key);
      if (!group) {
        group = {before: [], after: []};
        groups.set(key, group);
      }
      group[side].push(section);
    }
  }
  const changes: SectionChange[] = [];
  for (const {before, after} of groups.values()) {
    let kind: SectionChange['kind'];
    if (before.length > 1 || after.length > 1) kind = 'repeated';
    else if (!before.length) kind = 'added';
    else if (!after.length) kind = 'removed';
    else if (before[0]!.text !== after[0]!.text) kind = 'edited';
    else continue;
    changes.push({kind, before, after});
  }
  return changes;
}

export function* emptyDraftSections(draft: string) {
  if (!draft.includes('##')) return;
  const readFence = createFenceReader();
  let pending: {number: number, index: number, heading: string} | undefined;
  let number = 0;
  for (const match of draft.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    number++;
    const line = match[1]!;
    // A fenced example is content, even when it contains apparent headings.
    if (readFence(line)) {
      pending = undefined;
      continue;
    }
    const heading = sectionHeading(line);
    if (heading) {
      if (pending) yield pending;
      pending = heading[1] === '##' && heading[2]?.trim()
        ? {number, index: match.index, heading: line}
        : undefined;
    } else if (pending && !/^[-*+•]?$/.test(line.trim())) {
      pending = undefined;
    }
  }
  if (pending) yield pending;
}

export function* draftLines(draft: string) {
  const readFence = createFenceReader();
  let section = '';
  let sectionLine = 0;
  let number = 0;
  for (const match of draft.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    number++;
    const line = match[1]!;
    if (readFence(line)) continue;
    const heading = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/.exec(line);
    if (heading) {
      sectionLine = number;
      section = heading[1] === '##' ? (heading[2] ?? '').trim().toLowerCase() : '';
      continue;
    }
    if (line.trim()) yield {section, sectionLine, line, number, start: match.index};
  }
}

export function draftTimingMismatch(draft: string) {
  if (!/target launch window/i.test(draft)) return null;
  type Entry = {value: string, number: number, start: number, end: number};
  let launch: Entry | undefined;
  let timing: Entry | undefined;
  // Only compare the two single values generated by scope(). A schedule
  // with several milestones has no unambiguous counterpart in the brief.
  for (const {section, line, number, start} of draftLines(draft)) {
    let value;
    if (section === 'intake brief') {
      const label = /^[ \t]*[-*•][ \t]+target launch window[ \t]*:/i.exec(line);
      if (!label) continue;
      if (launch) return null;
      value = line.slice(label[0].length).trim();
    } else if (section === 'timing') {
      if (timing) return null;
      value = line.trim();
    } else continue;
    if (!value) return null;
    const end = start + line.trimEnd().length;
    const entry = {value, number, start: end - value.length, end};
    if (section === 'timing') timing = entry;
    else launch = entry;
  }
  const key = (text: string) => termKey(formatInline(text, 'text'));
  if (!launch || !timing || key(launch.value) === key(timing.value)) return null;
  return {launch, timing};
}

export function* draftDuplicates(draft: string) {
  if (!draft.includes('##')) return;
  const lists = new Set(['included work', 'deliverables', 'not included', 'assumptions']);
  const seen = new Map<string, {number: number, start: number, end: number}>();
  let heading = 0;
  for (const {section, sectionLine, line, number, start} of draftLines(draft)) {
    // A second heading with the same title still starts a separate list.
    if (heading !== sectionLine) {
      seen.clear();
      heading = sectionLine;
    }
    if (!lists.has(section)) continue;
    const label = overlapItem(line, true);
    if (!label) continue;
    const key = overlapKey(label);
    if (!key) continue;
    const repeat = {number, start, end: start + line.length};
    const first = seen.get(key);
    if (first) yield {first, repeat};
    else seen.set(key, repeat);
  }
}

export function* draftOverlaps(draft: string) {
  if (!/^ {0,3}##[ \t]+not included[ \t]*$/im.test(draft)) return;
  type Line = {section: string, start: number, end: number, number: number};
  // Scan both sides independently so sections can be moved or repeated.
  function* items(excluded: boolean) {
    for (const {section, line, number, start} of draftLines(draft)) {
      const relevant = excluded ? section === 'not included' : section === 'included work' || section === 'deliverables';
      if (!relevant) continue;
      const label = overlapItem(line, true);
      const key = overlapKey(label);
      if (!key) continue;
      yield {key, label, line: {section, number, start, end: start + line.length}};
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

export function openIntakeTopics(input: Input) {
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
  });
}

export function intakeQuestions(input: Input): string[] {
  return openIntakeTopics(input).map(([, question]) => question);
}

export function clean(value: unknown, field: string, required = false): string {
  if (typeof value !== 'string') { if (value == null && !required) return ''; throw new Error(`${field} must be text`); }
  const text=value.replace(/\r\n?/g,'\n').trim();if(text.length>8000)throw new Error(`${field} is too long`);if(required&&!text)throw new Error(`${field} is required`);return text;
}
export function inline(value: string): string {return value.replace(/\s+/g,' ').replace(/([\\`*_{}\[\]<>#!|]|^~(?=~~))/g,'\\$1');}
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
export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Draft checks and the printable document must interpret bold and escapes alike.
export function formatInline(line: string, output: 'html' | 'text'): string {
  const html = output === 'html';
  const escape = html ? escapeHtml : (value: string) => value;
  const parts: string[] = [];
  let opening = -1;
  let start = 0;
  for (const match of line.matchAll(/\\([\\`*_{}\[\]<>#!|]|~(?=~~))|\*\*/g)) {
    parts.push(escape(line.slice(start, match.index)));
    start = match.index + match[0].length;
    if (match[1]) {
      parts.push(escape(match[1]));
    } else if (opening === -1) {
      opening = parts.length;
      parts.push('**');
    } else {
      parts[opening] = html ? '<strong>' : '';
      parts.push(html ? '</strong>' : '');
      opening = -1;
    }
  }
  parts.push(escape(line.slice(start)));
  return parts.join('');
}

export function renderHtml(text: string): string {
  const formatLine = (line: string) => formatInline(line, 'html');
  const blocks: string[] = [];
  const readFence = createFenceReader();
  let codeStart = '';
  let group: 'ul' | 'p' | 'code' | null = null;
  let lines: string[] = [];
  function flush() {
    if (group === 'code') blocks.push(`<pre><code>${lines.join('\n')}</code></pre>`);
    else if (group) blocks.push(`<${group}>${lines.join('\n')}</${group}>`);
    group = null;
    lines = [];
  }
  for (const line of text.split(/\r\n?|\n/)) {
    const fence = readFence(line);
    if (fence) {
      if (fence === 'code') lines.push(escapeHtml(line));
      else {
        flush();
        if (fence === 'open') {
          group = 'code';
          codeStart = line;
        }
      }
      continue;
    }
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
  // An unmatched opener may be ordinary draft text. Keep it in full exports.
  if (group === 'code') lines.unshift(escapeHtml(codeStart));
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
p,li,h1,h2,pre{white-space:pre-wrap}
@page{margin:18mm}
@media print{body{padding:0;max-width:none;font-size:11pt}h1{font-size:21pt}h2{font-size:15pt;margin-top:1em}li{break-inside:avoid}}
</style>
</head><body><main>
${blocks.join('\n')}
</main></body></html>\n`;
}
export const checklist=['Confirm the project goal and intended audience.','List deliverables and explicit exclusions.','Identify stakeholders and existing assets.','Agree a launch window and any revision cap.','Record assumptions, pricing, and how change requests are handled.','Review the editable outline together before work begins.'];
