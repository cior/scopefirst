import {createFenceReader, draftOverlaps, draftPlaceholders, draftTimingMismatch, emptyDraftSections, inline} from './core.js';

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

type Finding =
  | {kind: 'empty-section', line: number}
  | {kind: 'unclosed-fence', line: number}
  | {kind: 'placeholder', line: number, count: number}
  | {kind: 'preset', line: number}
  | {kind: 'timing', line: number, launchLine: number}
  | {kind: 'overlap', line: number, includedLine: number};

export function reviewDraft(draft: string): Finding[] {
  if (!draft.trim() || draft.includes('\0')) throw new Error('Choose a nonblank text draft');
  const findings: Finding[] = [];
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
    if (empty?.number === line) {
      findings.push({kind: 'empty-section', line});
      empty = emptySections.next().value;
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
  return findings;
}

export function reviewText(findings: Finding[]): string {
  if (!findings.length) return 'No matching placeholders, preset prompts, empty sections, timing differences, overlapping items or unclosed code blocks found.\n';
  return findings.map(finding => {
    const prefix = 'Line ' + finding.line + ' — ';
    switch (finding.kind) {
      case 'empty-section': return prefix + 'Empty section. Add content or remove the heading';
      case 'unclosed-fence': return prefix + 'Close the code block that starts here';
      case 'placeholder': return prefix + (finding.count === 1 ? '1 possible placeholder' : finding.count + ' possible placeholders');
      case 'preset': return prefix + 'Unedited preset prompt';
      case 'timing': return prefix + 'Timing differs from the target launch window on line ' + finding.launchLine;
      case 'overlap': return prefix + 'Excluded item also included on line ' + finding.includedLine;
    }
  }).join('\n') + '\n';
}
