import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';import {JSDOM,VirtualConsole} from 'jsdom';import {scope,changeMessage,renderHtml} from '../dist/core.js';
const run=(...args)=>spawnSync(process.execPath,['dist/cli.js',...args],{encoding:'utf8'});
const sample={client:'Acme Bakery',provider:'Northwind Studio',project:'Bakery website',goal:'Explain hours',included:'Home page\nContact page',excluded:'Online ordering',stakeholders:'Project contact',assets:'Logo',revisions:'Two rounds',change:'Add ordering',impact:'Discuss timing'};
test('scope includes intake, exclusions, revision cap, and legal-status label',()=>{const text=scope(sample);assert.match(text,/not a legal contract or legal advice/);assert.match(text,/Project contact/);assert.match(text,/## Revision cap\n\nTwo rounds/);assert.match(text,/## Not included\n\n- Online ordering/);});
test('input validation, escaping, and change output',()=>{assert.throws(()=>scope({...sample,included:''}),/required/);assert.throws(()=>changeMessage({...sample,change:''}),/required/);assert.match(scope({...sample,client:'<script>'}),/\\<script\\>/);assert.ok(!renderHtml('<script>').includes('<script>'));assert.match(changeMessage(sample),/Discuss timing/);assert.doesNotMatch(changeMessage(sample),/\$\d/);});
test('CLI supports all requested commands and refuses overwrite',t=>{const temp=fs.mkdtempSync(path.join(os.tmpdir(),'scopefirst-'));t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));const out=path.join(temp,'draft.md');let x=run('outline','--preset','website','--client','Acme Bakery','--agency','Northwind Studio','--out',out);assert.equal(x.status,0,x.stderr);assert.match(fs.readFileSync(out,'utf8'),/List pages and handoff materials/);assert.equal(run('outline','--preset','website','--client','Acme Bakery','--agency','Northwind Studio','--out',out).status,2);assert.match(run('change','--client','Acme Bakery','--agency','Northwind Studio','--item','Add ordering','--impact','Discuss timing').stdout,/Add ordering/);assert.match(run('checklist').stdout,/stakeholders/i);assert.equal(run('outline','--preset','nope','--client','A','--agency','B').status,2);});
test('generated offline UI handles input, escaping, copy, downloads, and stale resets',async t=>{const temp=fs.mkdtempSync(path.join(os.tmpdir(),'scopefirst-ui-'));t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));const out=path.join(temp,'ui.html');const result=run('ui','--out',out);assert.equal(result.status,0,result.stderr);assert.equal(run('ui','--out',out).status,2);assert.equal(run('ui').status,2);const page=fs.readFileSync(out,'utf8');assert.match(page,/connect-src 'none'/);assert.doesNotMatch(page,/(?:src|href)="https?:/i);const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));const dom=new JSDOM(page,{runScripts:'dangerously',virtualConsole:vc,url:'https://example.invalid'});t.after(()=>dom.window.close());const d=dom.window.document;const form=d.querySelector('#form');form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));assert.match(d.querySelector('#form-status').textContent,/required/);for(const [k,v] of Object.entries({client:'<script>hello</script>',provider:'Northwind Studio',project:'Website',goal:'Describe hours',included:'Page',stakeholders:'Team',assets:'Logo',revisions:'Two'}))d.querySelector('#'+k).value=v;form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(d.querySelector('#results').hidden,false);assert.match(d.querySelector('#scope-output').value,/Team/);assert.match(d.querySelector('#scope-output').value,/Two/);assert.equal(d.querySelectorAll('script').length,1);d.querySelector('#change').value='Add ordering';d.querySelector('#impact').value='Discuss timing';d.querySelector('#fee').value='To agree';d.querySelector('#make-change').click();assert.match(d.querySelector('#change-output').value,/To agree/);let copied='';Object.defineProperty(dom.window.navigator,'clipboard',{value:{writeText:async v=>{copied=v;}}});d.querySelector('#copy-change').click();await new Promise(r=>setImmediate(r));assert.match(copied,/Add ordering/);const downloads=[];const contents=[];dom.window.Blob=class {constructor(parts){this.parts=parts;}};dom.window.URL.createObjectURL=blob=>{contents.push(blob.parts.join(''));return 'blob:test';};dom.window.URL.revokeObjectURL=()=>{};dom.window.HTMLAnchorElement.prototype.click=function(){downloads.push(this.download)};d.querySelector('#scope-output').value+='\nManual edit';d.querySelector('#scope-output').dispatchEvent(new dom.window.Event('input',{bubbles:true}));d.querySelector('#download').click();d.querySelector('#download-html').click();assert.deepEqual(downloads,['project-scope.md','project-scope.html']);assert.ok(contents.every(content=>content.includes('Manual edit')));form.dispatchEvent(new dom.window.Event('input',{bubbles:true}));assert.equal(d.querySelector('#results').hidden,true);assert.deepEqual(errors,[]);});

test('checklist includes ownership of decisions and scope boundaries',()=>{const result=run('checklist');assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/stakeholders/i);assert.match(result.stdout,/exclusions/i);assert.match(result.stdout,/revision cap/i);});
test('all supported presets run and use distinct prompts',()=>{const outputs=new Set();for(const preset of ['website','webapp','retainer','audit']){const result=run('outline','--preset',preset,'--client','Acme Bakery','--agency','Northwind Studio');assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/not a legal contract or legal advice/);outputs.add(result.stdout);}assert.equal(outputs.size,4);});
test('unknown preset returns a clear error',()=>{const result=run('outline','--preset','unknown','--client','Acme Bakery','--agency','Northwind Studio');assert.equal(result.status,2);assert.match(result.stderr,/Invalid preset/);});
test('change command includes only the supplied fee and impact',()=>{const result=run('change','--client','Acme Bakery','--agency','Northwind Studio','--item','Add online ordering page','--impact','+1 week','--fee','$600');assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/\+1 week/);assert.match(result.stdout,/\$600/);});

const intake = {
  goal: 'Show opening hours', included: 'Home page', deliverables: 'Page designs',
  excluded: 'Ordering', stakeholders: 'Store manager', assets: 'Logo',
  timing: 'April', price: 'Fixed fee', revisions: 'Two rounds', assumptions: 'Copy supplied',
};

test('each open topic produces exactly one question without repeating answers', async () => {
  const {intakeQuestions} = await import('../dist/core.js');
  const all = intakeQuestions({});
  assert.equal(new Set(all).size, 10);
  assert.deepEqual(intakeQuestions(intake), []);
  const individual = Object.keys(intake).map(key => {
    const questions = intakeQuestions({...intake, [key]: '  \n '});
    assert.equal(questions.length, 1);
    return questions[0];
  });
  assert.deepEqual(individual, all);
  for (const placeholder of [' TBD ', 'Tbc.', 'To agree', 'to be agreed', 'TO BE CONFIRMED']) {
    assert.deepEqual(intakeQuestions({...intake, price: placeholder}), ['What budget range should we plan for?']);
  }
  assert.deepEqual(intakeQuestions({...intake, price: 'Fixed fee, travel TBD', revisions: '0', assets: 'N/A'}), []);
});

for (const standalone of [false, true]) {
  test(`client questions in the ${standalone ? 'offline bundle' : 'source page'} work before scope creation`, async t => {
    const {buildUi} = await import('../dist/ui.js');
    const page = standalone ? buildUi() : fs.readFileSync('index.html', 'utf8');
    const dom = new JSDOM(page, {runScripts: 'dangerously'});
    t.after(() => dom.window.close());
    const {window} = dom;
    if (!standalone) {
      for (const file of ['src/core.js', 'src/app.js']) window.eval(fs.readFileSync(file, 'utf8'));
    }
    const get = id => window.document.getElementById(id);
    const fill = (id, value) => {
      get(id).value = value;
      get(id).dispatchEvent(new window.Event('input', {bubbles: true}));
    };
    const output = get('question-output');
    const copy = get('copy-questions');
    copy.closest('details').open = true;
    assert.equal(get('question-count').textContent, '10 open');
    const initial = output.value;
    fill('client', 'Synthetic client');
    fill('change', 'Synthetic change');
    assert.equal(output.value, initial);
    for (const [key, value] of Object.entries({...intake, price: 'TBD', revisions: ''})) fill(key, value);
    assert.equal(output.value, '1. What budget range should we plan for?\n2. How many rounds of revisions should we include?');
    copy.click();
    assert.equal(output.selectionStart, 0);
    assert.equal(output.selectionEnd, output.value.length);
    assert.match(get('question-status').textContent, /keyboard/);
    assert.equal(get('form-status').textContent, '');

    fill('price', 'Synthetic budget');
    assert.equal(get('question-status').textContent, '');
    let copied;
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async value => { copied = value; }}});
    copy.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copied, '1. How many rounds of revisions should we include?');
    assert.match(get('question-status').textContent, /Copied/);
    fill('provider', 'Sample studio');
    fill('project', 'Store site');
    get('form').requestSubmit();
    assert.equal(get('results').hidden, false);
    assert.doesNotMatch(get('scope-output').value, /How many rounds/);
    fill('revisions', 'One round');
    assert.equal(output.value, '');
    assert.ok(copy.hidden && output.hidden);
    assert.match(get('question-status').textContent, /All ten/);
    fill('timing', '');
    assert.ok(!copy.hidden && !output.hidden);
    assert.match(output.value, /deadlines/);
    copy.click();
    fill('timing', 'May');
    await new Promise(resolve => setImmediate(resolve));
    assert.match(get('question-status').textContent, /All ten/);
  });
}
