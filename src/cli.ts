#!/usr/bin/env node
import fs from 'node:fs';
import {scope, changeMessage, checklist, parseProject, projectSpec, renderHtml} from './core.js';
import {buildUi} from './ui.js';
const help=`scopefirst ui --out scopefirst-ui.html\nscopefirst export --project FILE [--format md|html] [--out FILE]\nscopefirst outline --preset website|webapp|retainer|audit --client NAME --agency NAME [--out FILE]\nscopefirst change --client NAME --agency NAME --item TEXT --impact TEXT [--fee TEXT]\nscopefirst checklist`;

function readDraft(file: string): string {
  const {maxBytes} = projectSpec();
  const info = fs.statSync(file);
  if (!info.isFile()) throw new Error('Choose a regular project file');
  if (info.size > maxBytes) throw new Error('Project files must be 2 MiB or smaller');
  const bytes = fs.readFileSync(file);
  if (bytes.length > maxBytes) throw new Error('Project files must be 2 MiB or smaller');
  const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  const project = parseProject(text);
  if (!project) throw new Error('Choose a valid Scopefirst v1 project file');
  if (!project.draft?.trim()) throw new Error('No saved scope. Create a scope and save the project first.');
  return project.draft;
}

try {
 const [command,...args]=process.argv.slice(2);if(!command||command==='--help'){console.log(help);}else{
 const allowed:Record<string,string[]>={ui:['out'],export:['project','format','out'],outline:['preset','client','agency','out'],change:['client','agency','item','impact','fee'],checklist:[]};if(!allowed[command])throw new Error('Unknown command');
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
 else if(command==='outline'){const preset=req('preset');if(!['website','webapp','retainer','audit'].includes(preset))throw new Error('Invalid preset');const prompts:Record<string,{goal:string;included:string;deliverables:string}>={website:{goal:'[Describe the website audience and purpose]',included:'[List pages and included design work]',deliverables:'[List pages and handoff materials]'},webapp:{goal:'[Describe the users and problem]',included:'[List agreed workflows and integrations]',deliverables:'[List features and handoff materials]'},retainer:{goal:'[Describe the ongoing support objective]',included:'[List recurring services and service window]',deliverables:'[List recurring outputs and reporting cadence]'},audit:{goal:'[Describe the audit objective and boundaries]',included:'[List the systems and review activities]',deliverables:'[List findings and review materials]'}};const selected=prompts[preset]!;write(scope({client:req('client'),provider:req('agency'),project:`${preset} project`,...selected,excluded:'[List exclusions]',assumptions:'[List assumptions]',revisions:'[Agree revision cap]'}));}
 else if(command==='change'){write(changeMessage({client:req('client'),provider:req('agency'),change:req('item'),impact:req('impact'),fee:flags.fee}));}
 }
}catch(error){console.error(`scopefirst: ${error instanceof Error?error.message:'Unexpected error'}`);process.exitCode=2;}
