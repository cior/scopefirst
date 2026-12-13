import {type AvoidTerm, parseAvoidTerms, matchingTermLines, createFenceReader, draftOverlaps, draftDuplicates, draftComments, draftPlaceholders, draftTimingMismatch, emptyDraftSections, inline, sectionHeading} from './core.js';
export {parseAvoidTerms};

const presets = {
  website: {
    goal: '[Describe the website audience and purpose]',
    included: '[List pages and included design work]',
    deliverables: '[List pages and handoff materials]',
  },
  webapp: {
    goal: '[Describe the users and problem]',
    included: '[List agreed workflows and integrations]',
    deliverables: '[List features and handoff materials]',
  },
  retainer: {
    goal: '[Describe the ongoing support objective]',
    included: '[List recurring services and service window]',
    deliverables: '[List recurring outputs and reporting cadence]',
  },
  audit: {
    goal: '[Describe the audit objective and boundaries]',
    included: '[List the systems and review activities]',
    deliverables: '[List findings and review materials]',
  },
};
const common = {
  excluded: '[List exclusions]',
  assumptions: '[List assumptions]',
  revisions: '[Agree revision cap]',
};

export function outlinePrompts(preset: string) {
  if (!Object.hasOwn(presets, preset)) throw new Error('Invalid preset');
  return {...presets[preset as keyof typeof presets], ...common};
}

// An editor may have removed the Markdown escapes added by scope().
const prompts = [...Object.values(presets), common]
  .flatMap(group => Object.values(group))
  .flatMap(prompt => [prompt, inline(prompt)]);
export const presetPattern = new RegExp(prompts.map(text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));

const nameFields = ['client', 'project'] as const;

export type Requirement = {requirement: number} | {referenceLine: number};

function requirementLabel(source: Requirement) {
  return 'requirement' in source ? `--require-section #${source.requirement}` : `reference line ${source.referenceLine}`;
}

type Finding =
  | {kind: 'avoided-name', line: number, fields: (typeof nameFields[number])[]}
  | {kind: 'avoided-term', line: number, termLines: number[]}
  | ({kind: 'missing-section'} & Requirement)
  | ({kind: 'duplicate-section', line: number, firstLine: number} & Requirement)
  | {kind: 'duplicate-item', line: number, firstLine: number}
  | {kind: 'empty-section', line: number}
  | {kind: 'unclosed-fence', line: number}
  | {kind: 'html-comment', line: number, count: number, unclosed: boolean}
  | {kind: 'placeholder', line: number, count: number}
  | {kind: 'preset', line: number}
  | {kind: 'timing', line: number, launchLine: number}
  | {kind: 'overlap', line: number, includedLine: number};

export type PhraseChecks = {terms: AvoidTerm[], names: AvoidTerm[]};

export function projectNames(fields: Record<string, string>) {
  // Keep one line per field so matches still identify the right field if the client is blank.
  const names = nameFields.map(field => fields[field]).join('\n');
  if (!names.trim()) throw new Error('--avoid-project needs a client or project name');
  return parseAvoidTerms(names);
}

export function phraseFindings(text: string, line: number, inFence: boolean, {terms, names}: PhraseChecks) {
  const findings: Finding[] = [];
  if (terms.length) {
    const termLines = matchingTermLines(text, terms, inFence);
    if (termLines.length) findings.push({kind: 'avoided-term', line, termLines});
  }
  if (names.length) {
    const matched = matchingTermLines(text, names, inFence);
    if (matched.length) findings.push({
      kind: 'avoided-name', line, fields: matched.map(index => nameFields[index - 1]!),
    });
  }
  return findings;
}

export function reviewDraft(draft: string, required: ReadonlyMap<string, Requirement> = new Map(),
  checks: PhraseChecks = {terms: [], names: []}, mode: 'all' | 'requested' = 'all'): Finding[] {
  if (!draft.trim() || draft.includes('\0')) throw new Error('Choose a nonblank text draft');
  const full = mode === 'all';
  const findings: Finding[] = [];
  const firstLines = new Map<Requirement, number>();
  const mismatch = full ? draftTimingMismatch(draft) : undefined;
  const emptySections = emptyDraftSections(draft);
  let empty = emptySections.next().value;
  const comments = draftComments(draft);
  let comment = full ? comments.next().value : undefined;
  const duplicates = draftDuplicates(draft);
  let duplicate = full ? duplicates.next().value : undefined;
  const overlaps = draftOverlaps(draft);
  let next = full ? overlaps.next().value : undefined;
  const readFence = createFenceReader();
  let opening: {line: number, index: number} | undefined;
  let line = 0;
  for (const text of draft.split(/\r\n?|\n/)) {
    line++;
    if (!text) continue;
    const fence = readFence(text);
    if (fence === 'open') opening = {line, index: findings.length};
    if (fence === 'close') opening = undefined;
    let requirement: Requirement | undefined;
    if (required.size && !fence) {
      const heading = sectionHeading(text);
      const title = heading?.[1] === '##' ? heading[2]?.trim().toLowerCase() : undefined;
      requirement = title ? required.get(title) : undefined;
      if (requirement !== undefined) {
        const firstLine = firstLines.get(requirement);
        if (firstLine === undefined) firstLines.set(requirement, line);
        else findings.push({kind: 'duplicate-section', ...requirement, line, firstLine});
      }
    }
    if (empty?.number === line) {
      if (full || requirement !== undefined) findings.push({kind: 'empty-section', line});
      empty = emptySections.next().value;
    }
    // Examples and headings are shared too.
    if (checks.terms.length || checks.names.length) {
      findings.push(...phraseFindings(text, line, !!fence, checks));
    }
    if (!full) continue;
    if (comment?.line === line) {
      let count = 0;
      let unclosed = false;
      while (comment?.line === line) {
        count++;
        unclosed = !comment.closed;
        comment = comments.next().value;
      }
      findings.push({kind: 'html-comment', line, count, unclosed});
    }
    let count = 0;
    for (const match of draftPlaceholders(text)) count++;
    if (count) findings.push({kind: 'placeholder', line, count});
    if (presetPattern.test(text)) {
      findings.push({kind: 'preset', line});
    }
    if (mismatch?.timing.number === line) {
      findings.push({kind: 'timing', line, launchLine: mismatch.launch.number});
    }
    if (duplicate?.repeat.number === line) {
      findings.push({kind: 'duplicate-item', line, firstLine: duplicate.first.number});
      duplicate = duplicates.next().value;
    }
    if (next && next.excluded.number === line) {
      findings.push({kind: 'overlap', line, includedLine: next.source.number});
      next = overlaps.next().value;
    }
  }
  if (opening) findings.splice(opening.index, 0, {kind: 'unclosed-fence', line: opening.line});
  for (const requirement of required.values()) {
    if (!firstLines.has(requirement)) findings.push({kind: 'missing-section', ...requirement});
  }
  return findings;
}

export function reviewText(findings: Finding[], checks?: PhraseChecks): string {
  if (!findings.length && checks) {
    const sources = [];
    const {names, terms} = checks;
    if (names.length) sources.push(names.length === 1 ? '1 saved name' : '2 saved names');
    if (terms.length) sources.push(`${terms.length} listed ${terms.length === 1 ? 'term' : 'terms'}`);
    if (sources.length) return `Checked ${sources.join(' and ')}. No matches or other review findings.\n`;
  }
  if (!findings.length) return 'No matching placeholders, HTML comments, preset prompts, empty sections, timing differences, repeated items, overlapping items or unclosed code blocks found.\n';
  return findings.map(finding => {
    if (finding.kind === 'missing-section') return `Missing section for ${requirementLabel(finding)}`;
    const prefix = 'Line ' + finding.line + ' — ';
    switch (finding.kind) {
      case 'avoided-name': return prefix + 'Matches --avoid-project ' + finding.fields.join(' and ') +
        (finding.fields.length === 1 ? ' name' : ' names');
      case 'avoided-term': return prefix + 'Matches --avoid-terms ' +
        (finding.termLines.length === 1 ? 'line ' : 'lines ') + finding.termLines.join(', ');
      case 'duplicate-section': return prefix + `Repeated heading for ${requirementLabel(finding)}, first seen on line ${finding.firstLine}`;
      case 'duplicate-item': return prefix + 'Repeated list item, first seen on line ' + finding.firstLine;
      case 'empty-section': return prefix + 'Empty section. Add content or remove the heading';
      case 'unclosed-fence': return prefix + 'Close the code block that starts here';
      case 'html-comment': return prefix + finding.count + ' possible HTML comment' +
        (finding.count === 1 ? '' : 's') + (finding.unclosed ? ' (unclosed)' : '') + '. Check for internal notes before sharing';
      case 'placeholder': return prefix + (finding.count === 1 ? '1 possible placeholder' : finding.count + ' possible placeholders');
      case 'preset': return prefix + 'Unedited preset prompt';
      case 'timing': return prefix + 'Timing differs from the target launch window on line ' + finding.launchLine;
      case 'overlap': return prefix + 'Excluded item also included on line ' + finding.includedLine;
    }
  }).join('\n') + '\n';
}
