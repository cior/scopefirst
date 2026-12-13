#!/usr/bin/env node
import fs from 'node:fs';
import {scope, changeMessage, checklist, openIntakeTopics, parseProject, projectSpec, draftSections, sectionInsideComment, sectionChanges, renderHtml, createFenceReader} from './core.js';
import {type PhraseChecks, type Requirement, outlinePrompts, parseAvoidTerms, phraseFindings, projectNames, reviewDraft, reviewText} from './review.js';
import {buildUi} from './ui.js';
const topicNames: string[] = openIntakeTopics({}).map(([topic]) => topic);
const referenceOptions = ['require-from-markdown', 'require-from-project', 'require-from-intake'];
const referenceUsage = '[' + referenceOptions.map(option => '--' + option + ' FILE').join(' | ') + ']';
const help = `scopefirst ui --out scopefirst-ui.html
scopefirst questions --project FILE [--topic NAME ...] [--format text|json] [--out FILE]
  Topics: ${topicNames.join(', ')}
scopefirst export (--markdown FILE | --project FILE) [--require-section TITLE ...] ${referenceUsage} [--strict] [--avoid-terms FILE] [--avoid-project FILE] [--format md|html] [--out FILE]
  --require-section requires exactly one nonempty ## section with that title in the full export.
  For export and review, require every distinct ## title from one earlier draft or regenerated intake.
scopefirst sections (--markdown FILE | --project FILE) [--format text|json]
  List ## titles and draft line ranges. Use the first line with excerpt --section-at.
scopefirst excerpt (--markdown FILE | --project FILE) (--section TITLE | --section-at LINE TITLE) ... [--strict] [--avoid-terms FILE] [--avoid-project FILE] [--format md|html] [--out FILE]
  --strict blocks output if review finds problems in the selected Markdown.
scopefirst compare (--before-markdown FILE | --before-project FILE | --before-intake FILE) (--after-markdown FILE | --after-project FILE | --after-intake FILE) [--section TITLE ...] [--format text|json]
  Example: scopefirst compare --before-intake project.json --after-project project.json
scopefirst review (--markdown FILE | --project FILE) [--require-section TITLE ...] ${referenceUsage} [--avoid-terms FILE] [--avoid-project FILE] [--format text|json]
scopefirst outline --preset website|webapp|retainer|audit --client NAME --agency NAME [--out FILE]
scopefirst change --client NAME --agency NAME --item TEXT --impact TEXT [--fee TEXT] [--avoid-terms FILE] [--avoid-project FILE]
scopefirst checklist`;

function readText(file: string, kind: 'Project' | 'Markdown' | 'Term list'): string {
  const {maxBytes} = projectSpec();
  const info = fs.statSync(file);
  if (!info.isFile()) throw new Error(`Choose a regular ${kind} file`);
  if (info.size > maxBytes) throw new Error(`${kind} files must be 2 MiB or smaller`);
  const bytes = fs.readFileSync(file);
  if (bytes.length > maxBytes) throw new Error(`${kind} files must be 2 MiB or smaller`);
  return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
}

function readMarkdown(file: string, projectOption: string): string {
  const text = readText(file, 'Markdown');
  if (text.trimStart().startsWith('{') && parseProject(text)) {
    throw new Error(`Use --${projectOption} for a saved Scopefirst project`);
  }
  if (/^\s*<!doctype html>/i.test(text)) throw new Error('Choose Markdown instead of HTML');
  return text;
}

function readProject(file: string) {
  const project = parseProject(readText(file, 'Project'));
  if (!project) throw new Error('Choose a valid Scopefirst v1 project file');
  return project;
}

function readDraft(file: string): string {
  const project = readProject(file);
  if (!project.draft?.trim()) throw new Error('No saved scope. Create a scope and save the project first.');
  return project.draft;
}

function readIntakeScope(file: string): string {
  // Like the editor's Create scope action, skip validation of unrelated change notes.
  const {change, impact, fee, ...answers} = readProject(file).fields;
  return scope(answers);
}

function comparisonReport(
  before: ReturnType<typeof draftSections>, after: ReturnType<typeof draftSections>,
  titles: ReadonlyMap<string, number>,
) {
  if (!before.length && !after.length) throw new Error('Neither draft has named ## sections to compare');
  if (titles.size) {
    const available = new Set([...before, ...after].map(section => section.title.toLowerCase()));
    for (const [key, position] of titles) {
      if (!available.has(key)) throw new Error(`--section #${position} has no matching ## heading in either draft`);
    }
    before = before.filter(section => titles.has(section.title.toLowerCase()));
    after = after.filter(section => titles.has(section.title.toLowerCase()));
  }
  return sectionChanges(before, after).map(change => ({
    kind: change.kind,
    before: change.before.map(section => section.line),
    after: change.after.map(section => section.line),
  }));
}

function comparisonText(changes: ReturnType<typeof comparisonReport>, filtered: boolean) {
  const labels = {added: 'Added', removed: 'Removed', edited: 'Edited', repeated: 'Repeated heading'};
  const location = (side: string, lines: number[]) =>
    lines.length ? side + (lines.length === 1 ? ' line ' : ' lines ') + lines.join(', ') : '';
  const summary = changes.map(({kind, before, after}) =>
    labels[kind] + ' — ' + [location('before', before), location('after', after)].filter(Boolean).join(' → '));
  const scope = filtered ? 'selected' : 'named';
  return `Only ${scope} ## sections are compared. Order is ignored.\n`
    + (summary.length ? summary.join('\n') : `No changes within ${scope} sections.`) + '\n';
}

function headingKey(value: string | undefined, option: string): string {
  const key = value?.trim().toLowerCase();
  if (!key || value?.startsWith('--') || /[\r\n]/.test(key)) throw new Error(`${option} needs a heading title on one line`);
  return key;
}

function namedSections(draft: string) {
  if (!draft.trim() || draft.includes('\0')) throw new Error('Choose a nonblank text draft');
  return draftSections(draft);
}

function sectionList(draft: string) {
  const sections = namedSections(draft);
  const counts = new Map<string, number>();
  for (const {title} of sections) {
    const key = title.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return sections.map(({line, title, text}) => ({
    line, lastLine: line + text.split('\n').length - 1, title,
    repeated: counts.get(title.toLowerCase())! > 1,
  }));
}

function sectionListText(sections: ReturnType<typeof sectionList>) {
  if (!sections.length) return 'No named ## sections.\n';
  return sections.map(({line, lastLine, title, repeated}) => {
    const range = line === lastLine ? `Line ${line}` : `Lines ${line}–${lastLine}`;
    return `${range} — ${JSON.stringify(title)}${repeated ? ' (repeated)' : ''}\n`;
  }).join('');
}

function excerptSections(draft: string, titles: ReadonlyMap<string, number>, atLines: ReadonlyMap<number, string>) {
  const sections = namedSections(draft);
  const selected = new Set<number>();
  for (const [key, position] of titles) {
    const option = `--section #${position}`;
    const matches = sections.filter(section => section.title.toLowerCase() === key);
    if (!matches.length) throw new Error(`${option} has no matching ## heading`);
    if (matches.length > 1) {
      throw new Error(`${option} matches multiple headings on lines ${matches.map(s => s.line).join(', ')}. Use --section-at LINE TITLE instead.`);
    }
    selected.add(matches[0]!.line);
  }
  for (const [line, key] of atLines) {
    const match = sections.find(section => section.line === line);
    if (match?.title.toLowerCase() !== key) throw new Error(`--section-at has no matching ## heading on line ${line}`);
    if (selected.has(line)) throw new Error(`Line ${line} was selected by both --section and --section-at`);
    selected.add(line);
  }
  return sections.filter(section => selected.has(section.line));
}

type DraftPart = {line: number, text: string};

function strictExcerptReport(parts: DraftPart[], checks: PhraseChecks, source: string) {
  const inside = sectionInsideComment(source, parts);
  if (inside) {
    return `Line ${inside.line} — Selected section starts inside an HTML comment opened on line ${inside.opening}\n`;
  }
  // Leave gaps for omitted lines so cross-section findings point into the original draft.
  const lines: string[] = [];
  for (const {line, text} of parts) {
    lines.length = line - 1;
    for (const value of text.split('\n')) lines.push(value);
  }
  const findings = reviewDraft(lines.join('\n'), undefined, checks);
  if (findings.length) return reviewText(findings);
}

function firstTermMatch(parts: DraftPart[], checks: PhraseChecks) {
  if (!checks.terms.length && !checks.names.length) return;
  for (const {line, text} of parts) {
    const readFence = createFenceReader();
    for (const [offset, value] of text.split(/\r\n?|\n/).entries()) {
      if (!value) continue;
      const matches = phraseFindings(value, line + offset, !!readFence(value), checks);
      if (matches.length) return reviewText(matches);
    }
  }
}

try {
 const [command,...args]=process.argv.slice(2);if(!command||command==='--help'){console.log(help);}else{
 const allowed: Record<string, string[]> = {
   ui: ['out'],
   questions: ['project', 'topic', 'format', 'out'],
   compare: ['before-markdown', 'before-project', 'before-intake', 'after-markdown', 'after-project', 'after-intake', 'section', 'format'],
   review: ['markdown', 'project', 'require-section', ...referenceOptions, 'avoid-terms', 'avoid-project', 'format'],
   export: ['markdown', 'project', 'require-section', ...referenceOptions, 'strict', 'avoid-terms', 'avoid-project', 'format', 'out'],
   sections: ['markdown', 'project', 'format'],
   excerpt: ['markdown', 'project', 'section', 'section-at', 'strict', 'avoid-terms', 'avoid-project', 'format', 'out'],
   outline: ['preset', 'client', 'agency', 'out'],
   change: ['client', 'agency', 'item', 'impact', 'fee', 'avoid-terms', 'avoid-project'],
   checklist: [],
 };
 if (!Object.hasOwn(allowed, command)) throw new Error('Unknown command');
 const flags: Record<string, string> = {};
 const topics = new Set<string>();
 const titles = new Map<string, number>();
 const atLines = new Map<number, string>();
 for (let i = 0; i < args.length; i++) {
   const arg = args[i]!;
   const name = arg.slice(2);
   if (!arg.startsWith('--') || !allowed[command]!.includes(name) || Object.hasOwn(flags, name)) {
     throw new Error(`Invalid option: ${arg}`);
   }
   if (name === 'strict') {
     flags.strict = 'true';
     continue;
   }
   const value = args[++i];
   if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
   if (name === 'topic') {
     const topic = value.trim().toLowerCase();
     if (!topicNames.includes(topic)) throw new Error(`Choose --topic from ${topicNames.join(', ')}`);
     if (topics.has(topic)) throw new Error('--topic repeats an earlier selection');
     topics.add(topic);
   } else if (name === 'section-at') {
     const line = Number(value);
     if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(line)) throw new Error('--section-at needs a positive whole line number');
     if (atLines.has(line)) throw new Error(`--section-at repeats line ${line}`);
     atLines.set(line, headingKey(args[++i], arg));
   } else if (name === 'section' || name === 'require-section') {
     const position = titles.size + 1;
     const option = `--${name} #${position}`;
     const key = headingKey(value, option);
     if (titles.has(key)) throw new Error(`${option} repeats an earlier selection`);
     titles.set(key, position);
   } else flags[name] = value;
 }
 const req=(name:string):string=>{const value=flags[name];if(!value?.trim())throw new Error(`--${name} is required`);return value;};
 const write=(text:string)=>{if(flags.out){fs.writeFileSync(flags.out,text,{flag:'wx',mode:0o600});console.log(`Wrote ${flags.out}`);}else process.stdout.write(text);};
 const inputDraft = (prefix: '' | 'before-' | 'after-' | 'require-from-' = '') => {
   const markdown = prefix + 'markdown';
   const project = prefix + 'project';
   const intake = prefix + 'intake';
   const options = prefix ? [intake, markdown, project] : [markdown, project];
   if (options.filter(name => flags[name]).length !== 1) {
     const extra = prefix ? `--${intake}, ` : '';
     throw new Error(`Choose exactly one of ${extra}--${markdown} or --${project}`);
   }
   if (flags[intake]) return readIntakeScope(req(intake));
   return flags[project] ? readDraft(req(project)) : readMarkdown(req(markdown), project);
 };
 const sections = (side: 'before' | 'after' | 'reference') => {
   try {
     const draft = inputDraft(side === 'reference' ? 'require-from-' : `${side}-`);
     return namedSections(draft);
   } catch (error) {
     throw new Error(`Check the ${side} draft. ${error instanceof Error ? error.message : 'Cannot read draft'}`);
   }
 };
 const required = new Map<string, Requirement>();
 if (command === 'review' || command === 'export') {
   for (const [key, position] of titles) required.set(key, {requirement: position});
 }
 if (referenceOptions.some(option => flags[option])) {
   const reference = sections('reference');
   if (!reference.length) throw new Error('The reference draft has no named ## headings');
   for (const {title, line} of reference) {
     const key = title.toLowerCase();
     if (!required.has(key)) required.set(key, {referenceLine: line});
   }
 }
 const readChecks = (): PhraseChecks => {
   const checks: PhraseChecks = {terms: [], names: []};
   if (flags['avoid-terms']) {
     const text = readText(req('avoid-terms'), 'Term list');
     if (text.trimStart().startsWith('{') && parseProject(text)) {
       throw new Error('Use --avoid-project for a saved Scopefirst project');
     }
     checks.terms = parseAvoidTerms(text);
   }
   if (flags['avoid-project']) {
     checks.names = projectNames(readProject(req('avoid-project')).fields);
   }
   return checks;
 };
 if(command==='ui'){req('out');write(buildUi());}
 else if (command === 'questions') {
   const format = flags.format ?? 'text';
   if (format !== 'text' && format !== 'json') throw new Error('Use --format text or json');
   const {fields} = readProject(req('project'));
   const questions = openIntakeTopics(fields)
     .filter(([topic]) => !topics.size || topics.has(topic))
     .map(([topic, question]) => ({topic, question}));
   if (format === 'json') write(JSON.stringify({questions}) + '\n');
   else if (!questions.length) console.error('No open questions for these topics.');
   else write(questions.map(({question}, i) => `${i + 1}. ${question}\n`).join(''));
 }
 else if (command === 'sections') {
   const format = flags.format ?? 'text';
   if (format !== 'text' && format !== 'json') throw new Error('Use --format text or json');
   const list = sectionList(inputDraft());
   write(format === 'json' ? JSON.stringify({sections: list}) + '\n' : sectionListText(list));
 }
 else if (command === 'export' || command === 'excerpt') {
   const format = flags.format ?? 'md';
   if (format !== 'md' && format !== 'html') throw new Error('Use --format md or html');
   if (command === 'excerpt' && !titles.size && !atLines.size) throw new Error('Choose at least one --section TITLE or --section-at LINE TITLE');
   const source = inputDraft();
   // A full export includes the preamble. Reject likely project data even if the JSON is incomplete.
   if (command === 'export' && flags.markdown &&
       (!source.trim() || source.includes('\0') || /^\s*(?:\{\s*"|<!doctype\s+html\b|<html\b)/i.test(source))) {
     throw new Error('Choose a nonempty Markdown scope saved as UTF-8 text');
   }
   const parts = command === 'excerpt' ? excerptSections(source, titles, atLines) : [{line: 1, text: source}];
   const checks = readChecks();
   let match: string | undefined;
   if (command === 'export' && (flags.strict || required.size)) {
     const findings = reviewDraft(source, required, checks, flags.strict ? 'all' : 'requested');
     if (findings.length) match = reviewText(findings);
   } else if (flags.strict) {
     match = strictExcerptReport(parts, checks, source);
   } else {
     match = firstTermMatch(parts, checks);
   }
   if (match) {
     process.stderr.write('Export blocked. ' + match);
     process.exitCode = 1;
   } else {
     const draft = parts.map(part => part.text).join('\n\n');
     write(format === 'html' ? renderHtml(draft) : draft);
   }
 }
 else if(command==='checklist'){write('# Scope-clarity checklist\n\n'+checklist.map(item=>`- [ ] ${item}`).join('\n')+'\n');}
 else if (command === 'outline') {
   const preset = req('preset');
   const prompts = outlinePrompts(preset);
   write(scope({client: req('client'), provider: req('agency'), project: preset + ' project', ...prompts}));
 }
 else if (command === 'compare') {
   const format = flags.format ?? 'text';
   if (format !== 'text' && format !== 'json') throw new Error('Use --format text or json');
   const changes = comparisonReport(sections('before'), sections('after'), titles);
   write(format === 'json' ? JSON.stringify({changes}) + '\n' : comparisonText(changes, titles.size > 0));
   if (changes.length) process.exitCode = 1;
 }
 else if (command === 'review') {
   const format = flags.format ?? 'text';
   if (format !== 'text' && format !== 'json') throw new Error('Use --format text or json');
   const draft = inputDraft();
   const checks = readChecks();
   const findings = reviewDraft(draft, required, checks);
   write(format === 'json' ? JSON.stringify({findings}) + '\n' : reviewText(findings, checks));
   if (findings.length) process.exitCode = 1;
 }
 else if (command === 'change') {
   const message = changeMessage({client: req('client'), provider: req('agency'), change: req('item'), impact: req('impact'), fee: flags.fee});
   const match = firstTermMatch([{line: 1, text: message}], readChecks());
   if (match) {
     process.stderr.write('Message blocked. ' + match);
     process.exitCode = 1;
   } else write(message);
 }
 }
}catch(error){console.error(`scopefirst: ${error instanceof Error?error.message:'Unexpected error'}`);process.exitCode=2;}
