#!/usr/bin/env node
import fs from 'node:fs';
import {scope, changeMessage, checklist, parseProject, projectSpec, renderHtml} from './core.js';
import {outlinePrompts, reviewDraft, reviewText} from './review.js';
import {buildUi} from './ui.js';
const help=`scopefirst ui --out scopefirst-ui.html\nscopefirst export --project FILE [--format md|html] [--out FILE]\nscopefirst review (--markdown FILE | --project FILE) [--format text|json]\nscopefirst outline --preset website|webapp|retainer|audit --client NAME --agency NAME [--out FILE]\nscopefirst change --client NAME --agency NAME --item TEXT --impact TEXT [--fee TEXT]\nscopefirst checklist`;

function readText(file: string, kind: 'Project' | 'Markdown'): string {
  const {maxBytes} = projectSpec();
  const info = fs.statSync(file);
  if (!info.isFile()) throw new Error(`Choose a regular ${kind} file`);
  if (info.size > maxBytes) throw new Error(`${kind} files must be 2 MiB or smaller`);
  const bytes = fs.readFileSync(file);
  if (bytes.length > maxBytes) throw new Error(`${kind} files must be 2 MiB or smaller`);
  return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
}

function readMarkdown(file: string): string {
  const text = readText(file, 'Markdown');
  if (text.trimStart().startsWith('{') && parseProject(text)) {
    throw new Error('Use --project for a saved Scopefirst project');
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

try {
 const [command,...args]=process.argv.slice(2);if(!command||command==='--help'){console.log(help);}else{
 const allowed:Record<string,string[]>={ui:['out'],review:['markdown','project','format'],export:['project','format','out'],outline:['preset','client','agency','out'],change:['client','agency','item','impact','fee'],checklist:[]};if(!allowed[command])throw new Error('Unknown command');
 const flags:Record<string,string>={};for(let i=0;i<args.length;i++){const arg=args[i]!;if(!arg.startsWith('--')||!allowed[command]!.includes(arg.slice(2))||Object.hasOwn(flags,arg.slice(2)))throw new Error(`Invalid option: ${arg}`);const value=args[++i];if(!value||value.startsWith('--'))throw new Error(`Missing value for ${arg}`);flags[arg.slice(2)]=value;}
 const req=(name:string):string=>{const value=flags[name];if(!value?.trim())throw new Error(`--${name} is required`);return value;};
 const write=(text:string)=>{if(flags.out){fs.writeFileSync(flags.out,text,{flag:'wx',mode:0o600});console.log(`Wrote ${flags.out}`);}else process.stdout.write(text);};
 if(command==='ui'){req('out');write(buildUi());}
 else if (command === 'export') {
   const format = flags.format ?? 'md';
   if (format !== 'md' && format !== 'html') throw new Error('Use --format md or html');
   const draft = readDraft(req('project'));
   write(format === 'html' ? renderHtml(draft) : draft);
 }
 else if(command==='checklist'){write('# Scope-clarity checklist\n\n'+checklist.map(item=>`- [ ] ${item}`).join('\n')+'\n');}
 else if (command === 'outline') {
   const preset = req('preset');
   const prompts = outlinePrompts(preset);
   write(scope({client: req('client'), provider: req('agency'), project: preset + ' project', ...prompts}));
 }
 else if (command === 'review') {
   const format = flags.format ?? 'text';
   if (format !== 'text' && format !== 'json') throw new Error('Use --format text or json');
   if (!!flags.markdown === !!flags.project) throw new Error('Choose exactly one of --markdown or --project');
   const draft = flags.project ? readDraft(req('project')) : readMarkdown(req('markdown'));
   const findings = reviewDraft(draft);
   write(format === 'json' ? JSON.stringify({findings}) + '\n' : reviewText(findings));
   if (findings.length) process.exitCode = 1;
 }
 else if(command==='change'){write(changeMessage({client:req('client'),provider:req('agency'),change:req('item'),impact:req('impact'),fee:flags.fee}));}
 }
}catch(error){console.error(`scopefirst: ${error instanceof Error?error.message:'Unexpected error'}`);process.exitCode=2;}
