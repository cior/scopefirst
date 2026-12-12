export type Input = Record<string, string | undefined>;
export function isPlaceholder(answer: string): boolean {
  return /^(?:tbd|tbc|to agree|to be (?:agreed|confirmed|decided|determined))\.?$/i.test(answer);
}

export function firstScopeOverlap(input: Input) {
  const item = (line: string) => line.trim().replace(/^[-*•]\s+/, '').replace(/\s+/g, ' ');
  const keys = (text = '') => new Set(text.split(/[\r\n]/).map(line => item(line).toLowerCase()));
  if (!input.excluded?.trim()) return null;
  const included = keys(input.included);
  const deliverables = keys(input.deliverables);
  for (const match of input.excluded.matchAll(/[^\r\n]+/g)) {
    const label = item(match[0]);
    const key = label.toLowerCase();
    if (!key || key === 'n/a' || key === 'none' || isPlaceholder(key)) continue;
    const sources = [];
    if (included.has(key)) sources.push('What’s included?');
    if (deliverables.has(key)) sources.push('Deliverables');
    if (sources.length) {
      return {label, sources, start: match.index, end: match.index + match[0].length};
    }
  }
  return null;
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
export function renderHtml(text:string):string {const escaped=text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Project draft</title></head><body><pre>${escaped}</pre></body></html>\n`;}
export const checklist=['Confirm the project goal and intended audience.','List deliverables and explicit exclusions.','Identify stakeholders and existing assets.','Agree a launch window and any revision cap.','Record assumptions, pricing, and how change requests are handled.','Review the editable outline together before work begins.'];
