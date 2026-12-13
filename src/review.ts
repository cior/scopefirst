import {createFenceReader, draftOverlaps, draftPlaceholders, draftTimingMismatch, emptyDraftSections, inline, sectionHeading} from './core.js';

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

function termKey(text: string): string {
  return text.trim().normalize().toLowerCase().replace(/\s+/g, ' ');
}

type AvoidTerm = {line: number, literal: string, escaped: string};

export function parseAvoidTerms(text: string): AvoidTerm[] {
  if (text.includes('\0')) throw new Error('Use a plain text file for --avoid-terms');
  const terms: AvoidTerm[] = [];
  const seen = new Set<string>();
  for (const [index, value] of text.split(/\r\n?|\n/).entries()) {
    const literal = termKey(value);
    if (!literal || seen.has(literal)) continue;
    if (terms.length === 100) throw new Error('Use up to 100 distinct terms in --avoid-terms');
    seen.add(literal);
    terms.push({line: index + 1, literal, escaped: inline(literal)});
  }
  if (!terms.length) throw new Error('List at least one term in --avoid-terms');
  return terms;
}

type Finding =
  | {kind: 'avoided-term', line: number, termLines: number[]}
  | {kind: 'missing-section', requirement: number}
  | {kind: 'duplicate-section', requirement: number, line: number, firstLine: number}
  | {kind: 'empty-section', line: number}
  | {kind: 'unclosed-fence', line: number}
  | {kind: 'placeholder', line: number, count: number}
  | {kind: 'preset', line: number}
  | {kind: 'timing', line: number, launchLine: number}
  | {kind: 'overlap', line: number, includedLine: number};

export function reviewDraft(draft: string, required: ReadonlyMap<string, number> = new Map(),
  terms: readonly AvoidTerm[] = []): Finding[] {
  if (!draft.trim() || draft.includes('\0')) throw new Error('Choose a nonblank text draft');
  const findings: Finding[] = [];
  const firstLines = new Map<number, number>();
  const mismatch = draftTimingMismatch(draft);
  const emptySections = emptyDraftSections(draft);
  let empty = emptySections.next().value;
  const overlaps = draftOverlaps(draft);
  let next = overlaps.next().value;
  const readFence = createFenceReader();
  let opening: {line: number, index: number} | undefined;
  let line = 0;
  for (const text of draft.split(/\r\n?|\n/)) {
    line++;
    if (!text) continue;
    const fence = readFence(text);
    if (fence === 'open') opening = {line, index: findings.length};
    if (fence === 'close') opening = undefined;
    if (required.size && !fence) {
      const heading = sectionHeading(text);
      const title = heading?.[1] === '##' ? heading[2]?.trim().toLowerCase() : undefined;
      const requirement = title ? required.get(title) : undefined;
      if (requirement !== undefined) {
        const firstLine = firstLines.get(requirement);
        if (firstLine === undefined) firstLines.set(requirement, line);
        else findings.push({kind: 'duplicate-section', requirement, line, firstLine});
      }
    }
    if (empty?.number === line) {
      findings.push({kind: 'empty-section', line});
      empty = emptySections.next().value;
    }
    // Examples and headings are shared too. Report only positions in the two files.
    if (terms.length) {
      const key = termKey(text);
      const termLines: number[] = [];
      for (const {line: termLine, literal, escaped} of terms) {
        if (key.includes(literal) || (escaped !== literal && key.includes(escaped))) termLines.push(termLine);
      }
      if (termLines.length) findings.push({kind: 'avoided-term', line, termLines});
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
    if (next && next.excluded.number === line) {
      findings.push({kind: 'overlap', line, includedLine: next.source.number});
      next = overlaps.next().value;
    }
  }
  if (opening) findings.splice(opening.index, 0, {kind: 'unclosed-fence', line: opening.line});
  for (const requirement of required.values()) {
    if (!firstLines.has(requirement)) findings.push({kind: 'missing-section', requirement});
  }
  return findings;
}

export function reviewText(findings: Finding[], termCount = 0): string {
  if (!findings.length && termCount) return `Checked ${termCount} listed ${termCount === 1 ? 'term' : 'terms'}. No matches or other review findings.\n`;
  if (!findings.length) return 'No matching placeholders, preset prompts, empty sections, timing differences, overlapping items or unclosed code blocks found.\n';
  return findings.map(finding => {
    if (finding.kind === 'missing-section') return `Missing section for --require-section #${finding.requirement}`;
    const prefix = 'Line ' + finding.line + ' — ';
    switch (finding.kind) {
      case 'avoided-term': return prefix + 'Matches --avoid-terms ' +
        (finding.termLines.length === 1 ? 'line ' : 'lines ') + finding.termLines.join(', ');
      case 'duplicate-section': return prefix + `Repeated heading for --require-section #${finding.requirement}, first seen on line ${finding.firstLine}`;
      case 'empty-section': return prefix + 'Empty section. Add content or remove the heading';
      case 'unclosed-fence': return prefix + 'Close the code block that starts here';
      case 'placeholder': return prefix + (finding.count === 1 ? '1 possible placeholder' : finding.count + ' possible placeholders');
      case 'preset': return prefix + 'Unedited preset prompt';
      case 'timing': return prefix + 'Timing differs from the target launch window on line ' + finding.launchLine;
      case 'overlap': return prefix + 'Excluded item also included on line ' + finding.includedLine;
    }
  }).join('\n') + '\n';
}
