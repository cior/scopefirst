#!/usr/bin/env node
import fs from 'node:fs';
import {scope, changeMessage, checklist, parseProject, projectSpec, draftSections, sectionChanges, renderHtml} from './core.js';
import {outlinePrompts, reviewDraft, reviewText} from './review.js';
import {buildUi} from './ui.js';
const help=`scopefirst ui --out scopefirst-ui.html\nscopefirst export --project FILE [--format md|html] [--out FILE]\nscopefirst excerpt (--markdown FILE | --project FILE) --section TITLE [--section TITLE ...] [--format md|html] [--out FILE]\nscopefirst compare (--before-markdown FILE | --before-project FILE) (--after-markdown FILE | --after-project FILE) [--format text|json]\nscopefirst review (--markdown FILE | --project FILE) [--require-section TITLE ...] [--format text|json]\nscopefirst outline --preset website|webapp|retainer|audit --client NAME --agency NAME [--out FILE]\nscopefirst change --client NAME --agency NAME --item TEXT --impact TEXT [--fee TEXT]\nscopefirst checklist`;

function readText(file: string, kind: 'Project' | 'Markdown'): string {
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

function readDraft(file: string): string {
  const project = parseProject(readText(file, 'Project'));
  if (!project) throw new Error('Choose a valid Scopefirst v1 project file');
  if (!project.draft?.trim()) throw new Error('No saved scope. Create a scope and save the project first.');
  return project.draft;
}

function comparisonReport(before: ReturnType<typeof draftSections>, after: ReturnType<typeof draftSections>) {
  if (!before.length && !after.length) throw new Error('Neither draft has named ## sections to compare');
  return sectionChanges(before, after).map(change => ({
    kind: change.kind,
    before: change.before.map(section => section.line),
    after: change.after.map(section => section.line),
  }));
}

function comparisonText(changes: ReturnType<typeof comparisonReport>) {
  const labels = {added: 'Added', removed: 'Removed', edited: 'Edited', repeated: 'Repeated heading'};
  const location = (side: string, lines: number[]) =>
    lines.length ? side + (lines.length === 1 ? ' line ' : ' lines ') + lines.join(', ') : '';
  const summary = changes.map(({kind, before, after}) =>
    labels[kind] + ' — ' + [location('before', before), location('after', after)].filter(Boolean).join(' → '));
  return 'Only named ## sections are compared. Order is ignored.\n'
    + (summary.length ? summary.join('\n') : 'No changes within named sections.') + '\n';
}

function excerpt(draft: string, selected: ReadonlyMap<string, number>): string {
  if (!draft.trim() || draft.includes('\0')) throw new Error('Choose a nonblank text draft');
  const sections = draftSections(draft);
  for (const [key, position] of selected) {
    const option = `--section #${position}`;
    const matches = sections.filter(section => section.title.toLowerCase() === key);
    if (!matches.length) throw new Error(`${option} has no matching ## heading`);
    if (matches.length > 1) {
      throw new Error(`${option} matches multiple headings on lines ${matches.map(s => s.line).join(', ')}. Choose by line in the offline page.`);
    }
  }
  return sections.filter(section => selected.has(section.title.toLowerCase())).map(section => section.text).join('\n\n');
}

try {
 const [command,...args]=process.argv.slice(2);if(!command||command==='--help'){console.log(help);}else{
 const allowed:Record<string,string[]>={ui:['out'],compare:['before-markdown','before-project','after-markdown','after-project','format'],review:['markdown','project','require-section','format'],export:['project','format','out'],excerpt:['markdown','project','section','format','out'],outline:['preset','client','agency','out'],change:['client','agency','item','impact','fee'],checklist:[]};if(!allowed[command])throw new Error('Unknown command');
 const flags: Record<string, string> = {};
 const titles = new Map<string, number>();
 for (let i = 0; i < args.length; i++) {
   const arg = args[i]!;
   const name = arg.slice(2);
   if (!arg.startsWith('--') || !allowed[command]!.includes(name) || Object.hasOwn(flags, name)) {
     throw new Error(`Invalid option: ${arg}`);
   }
   const value = args[++i];
   if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
   if (name === 'section' || name === 'require-section') {
     const key = value.trim().toLowerCase();
     const position = titles.size + 1;
     const option = `--${name} #${position}`;
     if (!key || /[\r\n]/.test(key)) throw new Error(`${option} needs a heading title on one line`);
     if (titles.has(key)) throw new Error(`${option} repeats an earlier selection`);
     titles.set(key, position);
   } else flags[name] = value;
 }
 const req=(name:string):string=>{const value=flags[name];if(!value?.trim())throw new Error(`--${name} is required`);return value;};
 const write=(text:string)=>{if(flags.out){fs.writeFileSync(flags.out,text,{flag:'wx',mode:0o600});console.log(`Wrote ${flags.out}`);}else process.stdout.write(text);};
 const inputDraft = (prefix = '') => {
   const markdown = prefix + 'markdown';
   const project = prefix + 'project';
   if (!!flags[markdown] === !!flags[project]) throw new Error(`Choose exactly one of --${markdown} or --${project}`);
   return flags[project] ? readDraft(req(project)) : readMarkdown(req(markdown), project);
 };
 if(command==='ui'){req('out');write(buildUi());}
 else if (command === 'export' || command === 'excerpt') {
   const format = flags.format ?? 'md';
   if (format !== 'md' && format !== 'html') throw new Error('Use --format md or html');
   if (command === 'excerpt' && !titles.size) throw new Error('Choose at least one --section TITLE');
   const draft = command === 'excerpt' ? excerpt(inputDraft(), titles) : readDraft(req('project'));
   write(format === 'html' ? renderHtml(draft) : draft);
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
   const sections = (side: 'before' | 'after') => {
     try {
       const draft = inputDraft(side + '-');
       if (!draft.trim() || draft.includes('\0')) throw new Error('Choose a nonblank text draft');
       return draftSections(draft);
     } catch (error) {
       throw new Error(`Check the ${side} draft. ${error instanceof Error ? error.message : 'Cannot read draft'}`);
     }
   };
   const changes = comparisonReport(sections('before'), sections('after'));
   write(format === 'json' ? JSON.stringify({changes}) + '\n' : comparisonText(changes));
   if (changes.length) process.exitCode = 1;
 }
 else if (command === 'review') {
   const format = flags.format ?? 'text';
   if (format !== 'text' && format !== 'json') throw new Error('Use --format text or json');
   const draft = inputDraft();
   const findings = reviewDraft(draft, titles);
   write(format === 'json' ? JSON.stringify({findings}) + '\n' : reviewText(findings));
   if (findings.length) process.exitCode = 1;
 }
 else if(command==='change'){write(changeMessage({client:req('client'),provider:req('agency'),change:req('item'),impact:req('impact'),fee:flags.fee}));}
 }
}catch(error){console.error(`scopefirst: ${error instanceof Error?error.message:'Unexpected error'}`);process.exitCode=2;}
