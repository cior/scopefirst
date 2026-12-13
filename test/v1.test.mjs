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

test('HTML formats generated scopes and restores literal punctuation in answers', t => {
  const client = 'A & B **design** <studio>';
  const project = 'Plan #1 [draft] | file_name!';
  const item = 'Guide \\ **sample** {v1} <em>notes</em> &amp;';
  const html = renderHtml(scope({...sample, client, project, included: item + '\nContact page'}));
  const dom = new JSDOM(html);
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  assert.equal(doc.querySelector('h1').textContent, 'Project scope: ' + project);
  assert.deepEqual([...doc.querySelectorAll('strong')].map(el => el.textContent), [client, sample.provider]);
  const heading = [...doc.querySelectorAll('h2')].find(el => el.textContent === 'Included work');
  assert.deepEqual([...heading.nextElementSibling.querySelectorAll('li')].map(el => el.textContent),
    [item, 'Contact page']);
  assert.equal(doc.querySelector('em, studio, script, pre'), null);
  assert.match(doc.querySelector('style').textContent, /@media print/);
  assert.match(doc.querySelector('style').textContent, /overflow-wrap:anywhere/);
});

test('HTML keeps edited line breaks, unmatched bold markers and literal markup', t => {
  const literal = '<img src="example.png"> [Notes](notes.html) </main><script>text</script>';
  const text = '# Title\r\nFirst line\rSecond **unfinished\n- **One**\n- Two\n## Notes\n' + literal;
  const dom = new JSDOM(renderHtml(text));
  t.after(() => dom.window.close());
  const main = dom.window.document.querySelector('main');
  assert.deepEqual([...main.children].map(el => el.tagName), ['H1', 'P', 'UL', 'H2', 'P']);
  assert.equal(main.querySelector('p').textContent, 'First line\nSecond **unfinished');
  assert.equal(main.querySelector('li strong').textContent, 'One');
  assert.equal(main.lastElementChild.textContent, literal);
  assert.equal(dom.window.document.querySelector('img, a, script, [src], [href]'), null);
});

test('HTML preserves unmatched opening lines and generated answers that resemble fences', t => {
  const draft = '~~~notes <example>\n\n## Work\n- **Example**';
  const dom = new JSDOM(renderHtml(draft));
  const generated = new JSDOM(renderHtml(scope({...sample, timing: '~~~May', price: 'Fixed'})));
  t.after(() => { dom.window.close(); generated.window.close(); });
  assert.equal(dom.window.document.querySelector('pre').textContent, draft);
  const main = generated.window.document.querySelector('main');
  assert.equal(main.querySelector('pre'), null);
  assert.match(main.textContent, /~~~May/);
  assert.match(main.textContent, /Fixed/);
});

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

test('overlap uses whole list items and returns the original exclusion range', async () => {
  const {firstScopeOverlap} = await import('../dist/core.js');
  const included = '- Logo design\n* Home page';
  const deliverables = 'Logo  design\nStyle guide';
  assert.equal(firstScopeOverlap({included, deliverables}), null);
  assert.equal(firstScopeOverlap({included, deliverables, excluded: 'Logo\nHome page copy\nStyle guides'}), null);
  const blanks = '\n   \nN/A\nNone\nTBC.\nTBD\nTo be agreed';
  assert.equal(firstScopeOverlap({included: blanks, deliverables: blanks, excluded: blanks}), null);
  const prefix = '📦 Packaging\r\n\r\n';
  const line = '  • LOGO\tdesign  ';
  const excluded = prefix + line + '\r\nStyle guide';
  assert.deepEqual(firstScopeOverlap({included, deliverables, excluded}), {
    label: 'LOGO design', sources: ['What’s included?', 'Deliverables'],
    start: prefix.length, end: prefix.length + line.length,
  });
});

test('empty sections use picker boundaries, preserve offsets and treat examples as content', async () => {
  const {emptyDraftSections} = await import('../dist/core.js');
  const lines = ['# 📦', '   ## Work', ' ', '\t-', '*', '+', '•', '## Work', '### Details', '- Page',
    '## Example', '~~~md', '## Sample', '~~~', '## Timing', '# Appendix', 'Notes', '##', '    ## Code',
    '## Notes', 'N/A', '## Final'];
  for (const separator of ['\n', '\r\n', '\r']) {
    const draft = lines.join(separator);
    const empty = [...emptyDraftSections(draft)];
    assert.deepEqual(empty.map(entry => entry.number), [2, 15, 22]);
    for (const {number, index, heading} of empty) {
      assert.equal(heading, lines[number - 1]);
      assert.equal(draft.slice(index, index + heading.length), heading);
    }
  }
});

test('timing differences point to just the two values even after moving sections', async () => {
  const {draftTimingMismatch} = await import('../dist/core.js');
  const lines = ['# 📅 Launch', '## TIMING', '', '  June 12  ', '## Intake brief', ' * Target launch window:  May 10  '];
  for (const separator of ['\n', '\r\n', '\r']) {
    const draft = lines.join(separator);
    const {launch, timing} = draftTimingMismatch(draft);
    assert.equal(launch.number, 6);
    assert.equal(timing.number, 4);
    assert.equal(draft.slice(launch.start, launch.end), 'May 10');
    assert.equal(draft.slice(timing.start, timing.end), 'June 12');
  }
});

test('timing review skips matching, missing and ambiguous schedules', async () => {
  const {draftTimingMismatch} = await import('../dist/core.js');
  const brief = '## Intake brief\n- Target launch window: May 10\n';
  const timing = '## Timing\nJune 12\n';
  for (const draft of [
    scope({...sample, timing: 'May [tentative]'}), brief, timing,
    brief + '## Timing\n**May** 10',
    '## Intake brief\n- Target launch window: May \\[tentative\\]\n## Timing\nMay [tentative]',
    brief + '## Timing\n  MAY\t 10  ', brief + '## Timing\n\n## Notes\nJune 12',
    brief + timing + 'July 3', brief + timing + timing, brief + brief + timing,
    '## Notes\n- Target launch window: May 10\n' + timing,
    '## Intake brief\n- Target launch window:  \n' + timing,
  ]) assert.equal(draftTimingMismatch(draft), null, draft);
});

test('repeated items stay within one heading and skip examples, quantities and placeholders', async () => {
  const {draftDuplicates} = await import('../dist/core.js');
  const skipped = ['- None', '* N/A', '+ TBD', '• To be confirmed.', '-', 'Logo'];
  const lines = ['# 📦', '## Included work', '- Logo', '## Deliverables', '- Logo', '- 2 pages',
    '- 3 pages', '- Logo design', '## Deliverables', '1) Logo', ...skipped, ...skipped,
    '~~~', '- Logo', '## Timing', '~~~', '  + **LOGO** ', '### Notes', '- Logo', '- Logo',
    '## Budget', '- Fee', '- Fee', '## ASSUMPTIONS', '- Ready', '• ready'];
  for (const separator of ['\n', '\r\n', '\r']) {
    const draft = lines.join(separator);
    const pairs = [...draftDuplicates(draft)];
    assert.deepEqual(pairs.map(({first, repeat}) => [first.number, repeat.number]),
      [[10, lines.indexOf('  + **LOGO** ') + 1], [lines.length - 1, lines.length]]);
    for (const {first, repeat} of pairs) {
      for (const range of [first, repeat]) {
        assert.equal(draft.slice(range.start, range.end), lines[range.number - 1]);
      }
    }
  }
  const generated = scope({...sample, included: '• Home page\n2. HOME page'});
  assert.equal([...draftDuplicates(generated)].length, 1);
});

test('draft overlap compares visible labels once and preserves literal stars and quantities', async () => {
  const {draftOverlaps, draftDuplicates, firstScopeOverlap} = await import('../dist/core.js');
  const inputs = {...sample, included: '**Logo**', excluded: 'Logo'};
  assert.equal(firstScopeOverlap(inputs), null);
  assert.deepEqual([...draftOverlaps(scope(inputs))], []);
  assert.deepEqual([...draftDuplicates(scope({...inputs, included: '**Logo**\nLogo'}))], []);
  const draft = ['## Included work', '- **Style** guide', '- File\\_name', '- **TBD**',
    '- **2** pages', '- **Logo', '- \\*\\*Badge\\*\\*', '## Not included',
    '- Style **GUIDE**', '- file_name', '- **TBD**', '- pages', '- Logo', '- Badge',
    '- Cafe\u0301', '## Deliverables', '- Café'].join('\r\n');
  assert.deepEqual([...draftOverlaps(draft)].map(({source, excluded, label}) =>
    [source.number, excluded.number, label]), [[2, 9, 'Style GUIDE'], [3, 10, 'file_name'], [17, 15, 'Café']]);
});

test('draft overlap uses the first matching exclusion even when sections move or repeat', async () => {
  const {firstDraftOverlap} = await import('../dist/core.js');
  const lines = ['# 📦', '## Not included', '  • Home\tPAGE  ', '- Logo', '', '## Deliverables',
    '- Logo', '## INCLUDED WORK', '* Home page', '## Deliverables', '- Home page'];
  for (const separator of ['\n', '\r\n']) {
    const draft = lines.join(separator);
    const match = firstDraftOverlap(draft);
    assert.equal(match.label, 'Home PAGE');
    assert.equal(match.source.section, 'included work');
    assert.equal(match.source.number, 9);
    assert.equal(match.excluded.number, 3);
    for (const line of [match.source, match.excluded]) {
      assert.equal(draft.slice(line.start, line.end), lines[line.number - 1]);
    }
  }
});

test('draft overlap ignores unrelated headings, prose, partial items and placeholders', async () => {
  const {firstDraftOverlap} = await import('../dist/core.js');
  const skip = ['- N/A', '- none', '- TBD.', '- TBC', '- To be confirmed', '-   '];
  const draft = ['## Included work', ...skip, '- Logo', 'Home page', '### Notes', '- Banner',
    '## Deliverables', '- Guide', '# Appendix', '- Photo', '## Not included', ...skip,
    '- Logo design', '- Home page', '- Banner', 'Guide', '- Photo', '## Timing', '- Logo'];
  assert.equal(firstDraftOverlap(draft.join('\n')), null);
});

test('draft overlap recognizes pasted bullets inside generated list items', async () => {
  const {firstDraftOverlap} = await import('../dist/core.js');
  const draft = scope({...sample, included: '• Home page', excluded: 'Home page'});
  const {source, excluded} = firstDraftOverlap(draft);
  assert.equal(draft.slice(source.start, source.end), '- • Home page');
  assert.equal(draft.slice(excluded.start, excluded.end), '- Home page');
});

test('overlap distinguishes list numbering from quantities, versions and unmarked prose', async () => {
  const {firstScopeOverlap, firstDraftOverlap} = await import('../dist/core.js');
  const items = ['2 pages', '1.5 hours', '3)Logo', '1.Logo', '+Logo', '1234567890. Logo'];
  const excluded = 'pages\nhours\nLogo';
  assert.equal(firstScopeOverlap({included: items.join('\n'), excluded}), null);
  const draft = ['## Included work', ...items.map(item => '- ' + item), 'Logo', '2. None',
    '   ### Notes', '4. Logo', '## Not included', '+ pages', '1) hours', '- Logo', '+ none'];
  assert.equal(firstDraftOverlap(draft.join('\n')), null);
});

async function openUi(t, standalone) {
  const {buildUi} = await import('../dist/ui.js');
  const page = standalone ? buildUi() : fs.readFileSync('index.html', 'utf8');
  const dom = new JSDOM(page, {runScripts: 'dangerously'});
  t.after(() => dom.window.close());
  const {window} = dom;
  window.TextDecoder ??= TextDecoder; // jsdom does not provide the browser decoder.
  if (!standalone) {
    for (const file of ['src/core.js', 'src/app.js']) window.eval(fs.readFileSync(file, 'utf8'));
  }
  const get = id => window.document.getElementById(id);
  const fill = (id, value) => {
    get(id).value = value;
    get(id).dispatchEvent(new window.Event('input', {bubbles: true}));
  };
  return {window, get, fill};
}

function projectFiles({window, get}) {
  const downloads = [];
  window.URL.createObjectURL = blob => {
    downloads.push({blob});
    return 'blob:test';
  };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function() { downloads.at(-1).name = this.download; };
  async function save(id = 'save-project') {
    const index = downloads.length;
    get(id).click();
    const {blob, name} = downloads[index];
    const text = await new Promise((resolve, reject) => {
      const reader = new window.FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    return {text, name, type: blob.type};
  }
  async function open(text, name = 'project.json') {
    get('open-project').click();
    const picker = get('project-file');
    const file = new window.File([text], name);
    Object.defineProperty(picker, 'files', {value: [file], configurable: true});
    const button = get('open-project');
    const ready = new Promise(resolve => {
      const observer = new window.MutationObserver(() => {
        if (!button.disabled) {
          observer.disconnect();
          resolve();
        }
      });
      observer.observe(button, {attributes: true, attributeFilter: ['disabled']});
      picker.dispatchEvent(new window.Event('change'));
      if (!button.disabled) {
        observer.disconnect();
        resolve();
      }
    });
    await ready;
  }
  return {save, open, downloads};
}

function chooseSaved(ui, text, name = 'earlier.md') {
  return chooseFile(ui, 'saved-file', text, name);
}

function chooseFile({window, get}, id, text, name) {
  const picker = get(id);
  const file = new window.File([text], name);
  Object.defineProperty(picker, 'files', {value: [file], configurable: true});
  const Reader = window.FileReader;
  let finished;
  window.FileReader = class extends Reader {
    constructor() {
      super();
      finished = new Promise(resolve => {
        for (const event of ['load', 'error', 'abort']) {
          this.addEventListener(event, () => resolve(event));
        }
      });
    }
  };
  try {
    picker.dispatchEvent(new window.Event('change'));
    return finished;
  } finally {
    window.FileReader = Reader;
  }
}

async function expandDetails(panel) {
  const ready = new Promise(resolve => panel.addEventListener('toggle', resolve, {once: true}));
  panel.open = true;
  await ready;
}

async function showSections(get) {
  await expandDetails(get('excerpt'));
  return [...get('excerpt-options').querySelectorAll('input')];
}

for (const standalone of [false, true]) {
  const page = standalone ? 'offline bundle' : 'source page';

  function checkUnsaved({window, get}, expected) {
    assert.equal(get('unsaved').textContent, expected);
    const event = new window.Event('beforeunload', {cancelable: true});
    window.dispatchEvent(event);
    assert.equal(event.defaultPrevented, Boolean(expected));
  }

  test(page + ' tracks project changes through edits, exports, undo and failed saves', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, downloads} = projectFiles(ui);
    checkUnsaved(ui, '');
    fill('fee', 'Private note');
    checkUnsaved(ui, 'Unsaved project');
    fill('fee', '');
    checkUnsaved(ui, '');
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    await save();
    checkUnsaved(ui, '');
    get('form').requestSubmit();
    checkUnsaved(ui, 'Unsaved project');
    await save('download');
    checkUnsaved(ui, 'Unsaved project');
    await save();
    const original = get('scope-output').value;
    fill('scope-output', original.replace('Two rounds', 'Three rounds'));
    get('compare-intake').click();
    get('saved-sections').querySelector('.restore').click();
    checkUnsaved(ui, '');
    get('undo-restore').click();
    checkUnsaved(ui, 'Unsaved project');
    fill('scope-output', original);
    checkUnsaved(ui, '');
    fill('impact', 'é'.repeat(1024 * 1024));
    get('save-project').click();
    assert.equal(downloads.length, 3);
    assert.match(get('project-status').textContent, /2 MiB/);
    checkUnsaved(ui, 'Unsaved project');
  });

  test(page + ' protects the previous draft separately from the project download', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, downloads} = projectFiles(ui);
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    const edited = '## Handoff\nEarlier wording 📦\n';
    fill('scope-output', edited);
    fill('timing', 'July');
    checkUnsaved(ui, 'Unsaved project and previous scope');
    get('form').requestSubmit();
    const project = await save();
    assert.doesNotMatch(project.text, /Earlier wording/);
    checkUnsaved(ui, 'Unsaved previous scope');
    const old = await save('download-previous');
    assert.equal(old.name, 'previous-scope.md');
    assert.equal(old.text, edited);
    checkUnsaved(ui, '');
    fill('scope-output', 'Another edit');
    fill('timing', 'August');
    checkUnsaved(ui, 'Unsaved project and previous scope');
    get('clear-previous').click();
    checkUnsaved(ui, 'Unsaved project');
    get('download-previous').click();
    assert.equal(downloads.length, 2);
  });

  test(page + ' resets the warning only on confirmed open and distinguishes Markdown from a project', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open, save} = projectFiles(ui);
    fill('included', 'Artwork');
    get('reuse-included').click();
    const template = await save('save-template');
    checkUnsaved(ui, 'Unsaved project');
    await open('Draft', 'scope.md');
    get('cancel-project').click();
    checkUnsaved(ui, 'Unsaved project');
    await open('Draft', 'scope.md');
    get('replace-project').click();
    checkUnsaved(ui, '');
    fill('scope-output', 'New wording');
    await save('download-html');
    checkUnsaved(ui, 'Unsaved project');
    await save('download');
    checkUnsaved(ui, '');
    await open(template.text);
    get('fill-blanks').click();
    checkUnsaved(ui, 'Unsaved project');
    await open(template.text);
    get('replace-project').click();
    checkUnsaved(ui, '');
  });

  test(page + ' starts blank only after confirmation and clears both drafts and review data', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, downloads} = projectFiles(ui);
    const inputs = {...sample, ...intake, fee: 'Prior quote'};
    for (const [key, value] of Object.entries(inputs)) fill(key, value);
    get('form').requestSubmit();
    fill('scope-output', 'Earlier draft');
    fill('timing', 'July');
    get('form').requestSubmit();
    fill('scope-output', '## Handoff\nCurrent wording');
    fill('required-titles', 'Handoff');
    fill('phrases', 'Old wording');
    get('compare-intake').click();
    get('make-change').click();
    get('reuse-revisions').click();
    assert.ok(get('saved-output').value && get('change-output').value);
    get('new-project').click();
    assert.equal(get('keep-revisions').checked, false);
    get('keep-revisions').click();
    get('cancel-project').click();
    assert.equal(get('scope-output').value, '## Handoff\nCurrent wording');
    assert.equal(get('previous-output').value, 'Earlier draft');
    assert.equal(get('fee').value, inputs.fee);
    assert.ok(get('reuse-revisions').checked);
    checkUnsaved(ui, 'Unsaved project and previous scope');

    get('new-project').click();
    assert.equal(get('keep-revisions').checked, false);
    get('replace-project').click();
    assert.equal(window.document.activeElement, get('client'));
    assert.equal(downloads.length, 0);
    for (const id of [...Object.keys(inputs), 'previous-output', 'scope-output', 'required-titles', 'phrases', 'saved-output', 'change-output']) {
      assert.equal(get(id).value, '', id);
    }
    assert.ok(get('previous').hidden && get('results').hidden && get('project-confirm').hidden);
    assert.equal(get('keep-options').childElementCount, 0);
    assert.equal(get('preview-revisions').textContent, '');
    assert.equal(get('question-count').textContent, '10 open');
    checkUnsaved(ui, '');
    const file = JSON.parse((await save()).text);
    assert.equal(file.draft, null);
    assert.ok(Object.values(file.fields).every(value => value === ''));
  });

  test(page + ' carries only explicitly previewed answers into an unsaved new intake', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open, downloads} = projectFiles(ui);
    const inputs = {...sample, ...intake, fee: 'Prior quote', deliverables: '  Files\n<em>Guide</em>  '};
    for (const [key, value] of Object.entries(inputs)) fill(key, value);
    await open('Old preview', 'draft.md');
    get('new-project').click();
    assert.ok(get('markdown-preview').hidden);
    assert.equal(get('incoming-draft').value, '');
    assert.deepEqual([...get('keep-options').querySelectorAll('input')].map(box => box.id),
      ['keep-included', 'keep-deliverables', 'keep-excluded', 'keep-revisions', 'keep-assumptions']);
    get('keep-deliverables').click();
    assert.equal(get('keep-deliverables-preview').textContent, inputs.deliverables);
    assert.equal(get('keep-deliverables-preview').childElementCount, 0);
    get('keep-included').click();
    get('keep-included').click();
    get('keep-revisions').click();
    get('replace-project').click();
    assert.equal(downloads.length, 0);
    assert.equal(get('question-count').textContent, '8 open');
    checkUnsaved(ui, 'Unsaved project');
    const blank = Object.fromEntries(Object.keys(inputs).map(key => [key, '']));
    const expected = {...blank, deliverables: inputs.deliverables, revisions: inputs.revisions};
    assert.deepEqual(JSON.parse((await save()).text), {format: 'scopefirst', version: 1, fields: expected, draft: null});
    checkUnsaved(ui, '');
    await open('Next draft', 'next.md');
    assert.equal(get('replace-project').textContent, 'Replace current work');
    get('replace-project').click();
    assert.equal(get('scope-output').value, 'Next draft');
  });

  test(page + ' reviews names in selected template answers before generating a scope', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save} = projectFiles(ui);
    const clientLine = '  📦 OLD   Cafe\u0301 files  ';
    const projectLine = 'Publish [site_2]';
    const answer = ['Design', '', clientLine, 'Old Café again', projectLine].join('\n');
    fill('client', ' Old Café ');
    fill('project', '[Site_2]');
    fill('deliverables', answer);
    get('template').open = true;
    const warnings = get('reuse-deliverables-names');
    assert.equal(warnings.childElementCount, 0);
    get('reuse-deliverables').click();
    assert.deepEqual([...warnings.children].map(button => button.textContent),
      ['Review client name on line 3', 'Review project name on line 5']);
    const firstButton = warnings.firstElementChild;
    fill('revisions', 'Two rounds');
    assert.equal(warnings.firstElementChild, firstButton);
    const field = get('deliverables');
    for (const [index, line] of [clientLine, projectLine].entries()) {
      warnings.children[index].click();
      assert.ok(field.closest('details').open);
      assert.equal(window.document.activeElement, field);
      assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), line);
    }
    const template = JSON.parse((await save('save-template')).text);
    assert.deepEqual(Object.values(template.fields).filter(Boolean), [answer]);
    assert.equal(template.draft, null);
    fill('deliverables', 'Standard files');
    assert.ok(!get('reuse-deliverables').checked);
    assert.equal(warnings.childElementCount, 0);
    get('reuse-deliverables').click();
    assert.equal(warnings.childElementCount, 0);
  });

  test(page + ' groups names on one line and clears review buttons when reuse is canceled', async t => {
    const {get, fill, window} = await openUi(t, standalone);
    const line = 'Launch site for Acme Bakery';
    fill('included', line);
    fill('provider', 'Acme Bakery');
    get('reuse-included').click();
    assert.equal(get('reuse-included-names').childElementCount, 0);
    fill('client', 'Acme Bakery');
    fill('project', 'Launch site');
    get('new-project').click();
    const warnings = get('keep-included-names');
    get('keep-included').click();
    assert.equal(warnings.childElementCount, 1);
    assert.equal(warnings.textContent, 'Review client and project names on line 1');
    warnings.firstElementChild.click();
    assert.equal(window.document.activeElement, get('included'));
    assert.equal(get('included').selectionEnd, line.length);
    assert.ok(!get('project-confirm').hidden);
    get('keep-included').click();
    assert.equal(warnings.childElementCount, 0);
    get('keep-included').click();
    get('cancel-project').click();
    assert.equal(get('keep-included-names'), null);
    assert.equal(get('included').value, line);
    get('reuse-included').click();
    assert.equal(get('reuse-included-names').childElementCount, 1);
    fill('client', 'Another client');
    assert.equal(get('reuse-included-names').childElementCount, 0);
  });

  test(page + ' rejects stale or oversized new project selections without replacing work', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    fill('client', 'Current client');
    get('new-project').click();
    assert.ok(get('new-answers').hidden);
    fill('included', 'Design');
    assert.ok(get('project-confirm').hidden);
    get('new-project').click();
    get('keep-included').click();
    fill('fee', 'Edited quote');
    assert.ok(get('project-confirm').hidden);
    get('replace-project').click();
    assert.equal(get('fee').value, 'Edited quote');
    fill('included', 'é'.repeat(1024 * 1024));
    get('new-project').click();
    get('keep-included').click();
    get('replace-project').click();
    assert.match(get('project-status').textContent, /2 MiB/);
    assert.equal(get('client').value, 'Current client');
    checkUnsaved(ui, 'Unsaved project');
    get('keep-included').click();
    assert.doesNotMatch(get('project-status').textContent, /2 MiB/);
    get('replace-project').click();
    assert.equal(get('included').value, '');
    checkUnsaved(ui, '');
  });

  test(page + ' selects both copies of repeated items and refreshes after edits', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save} = projectFiles(ui);
    const draft = '# 📦\n## Deliverables\n- Style guide\n1. STYLE  GUIDE\n+ Style **guide**';
    await open(draft, 'scope.md');
    get('replace-project').click();
    const field = get('scope-output');
    const message = get('duplicate-message');
    const next = get('next-duplicate');
    const selected = () => field.value.slice(field.selectionStart, field.selectionEnd);
    assert.ok(!get('duplicate-review').hidden && !next.hidden);
    assert.match(message.textContent, /1 of 2.*Line 4 repeats line 3/);
    get('select-first').click();
    assert.equal(selected(), '- Style guide');
    next.click();
    assert.match(message.textContent, /2 of 2.*Line 5 repeats line 3/);
    get('select-repeat').click();
    assert.equal(window.document.activeElement, field);
    assert.equal(selected(), '+ Style **guide**');
    next.click();
    get('select-repeat').click();
    assert.equal(selected(), '1. STYLE  GUIDE');
    assert.equal((await save('download')).text, draft);
    assert.doesNotMatch((await save()).text + (await save('download-html')).text, /repeats line/);
    fill('scope-output', draft.replace('- Style guide', '- Logo'));
    assert.ok(next.hidden);
    assert.match(message.textContent, /^Line 5 repeats line 4/);
    fill('scope-output', field.value.replace('1. STYLE  GUIDE', '1. Cover'));
    assert.ok(get('duplicate-review').hidden);
    assert.equal(message.textContent, '');
  });

  test(page + ' selects empty headings in turn and clears the warning after edits', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save} = projectFiles(ui);
    const draft = '# 📦\n## Deliverables\n- \n## Timing\nFriday\n## Revision cap';
    await open(draft, 'scope.md');
    get('replace-project').click();
    const field = get('scope-output');
    const count = get('empty-section-count');
    const review = get('empty-section-review');
    assert.ok(!review.hidden);
    assert.equal(count.textContent, '2 empty sections');
    field.setSelectionRange(0, 0);
    for (const expected of ['## Deliverables', '## Revision cap', '## Deliverables']) {
      get('next-empty-section').click();
      assert.equal(window.document.activeElement, field);
      assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), expected);
    }
    assert.equal((await save('download')).text, draft);
    assert.doesNotMatch((await save()).text + (await save('download-html')).text, /empty section/i);
    fill('scope-output', draft + '\nOne round');
    assert.equal(count.textContent, '1 empty section');
    fill('scope-output', field.value.replace('- ', '- Logo'));
    assert.ok(review.hidden);
    assert.equal(count.textContent, '');
  });

  test(page + ' cycles through lines containing old names and keeps the phrase list out of exports', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save} = projectFiles(ui);
    const heading = '## 📦 Old Cafe\u0301';
    const example = 'OLD\tCAFÉ \\[id\\_7\\] [id_7]';
    const draft = [heading, '', '~~~', example, '~~~', 'Studio One'].join('\n');
    await open(draft, 'scope.md');
    get('replace-project').click();
    await expandDetails(get('phrase-review'));
    const field = get('scope-output');
    const status = get('phrase-status');
    const location = get('phrase-location');
    const next = get('next-phrase');
    fill('phrases', ' Old  Café \n\n[id_7]\nOLD CAFÉ\nStudio.*\nList-only label');
    assert.equal(status.textContent, '2 matching lines');
    assert.ok(!next.hidden);
    for (const [text, message] of [
      [heading, 'Draft line 1 matches list line 1.'],
      [example, 'Draft line 4 matches list lines 1, 3.'],
      [heading, 'Draft line 1 matches list line 1.'],
    ]) {
      next.click();
      assert.equal(window.document.activeElement, field);
      assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), text);
      assert.equal(location.textContent, message);
    }
    checkUnsaved(ui, '');
    assert.equal((await save('download')).text, draft);
    assert.doesNotMatch((await save()).text + (await save('download-html')).text, /List-only label/);
    fill('scope-output', '\\[id\\_7\\]');
    assert.equal(status.textContent, '1 matching line');
    assert.equal(location.textContent, '');
    fill('scope-output', 'Old\nCafé');
    assert.equal(status.textContent, '0 matching lines');
    assert.ok(next.hidden);
    await open('## Different', 'another.md');
    get('replace-project').click();
    assert.equal(get('phrases').value, '');
    assert.equal(status.textContent, '');
    assert.ok(!get('phrase-review').open);
  });

  test(page + ' appends local phrase lists and checks exports without saving the list', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open, save, downloads} = projectFiles(ui);
    await open('## Work\n- **Old** Café', 'scope.md');
    get('replace-project').click();
    fill('phrases', 'First label');
    get('block-phrases').click();
    const reading = chooseFile(ui, 'phrase-file', '\uFEFFFirst LABEL\r\n\r\nOld Cafe\u0301\rExtra label', 'terms.TXT');
    get('download').click();
    assert.match(get('phrase-location').textContent, /blocked.*finish loading/);
    assert.equal(await reading, 'load');
    assert.equal(get('phrases').value, 'First label\nFirst LABEL\n\nOld Cafe\u0301\nExtra label');
    assert.match(get('phrase-file-status').textContent, /3 distinct phrases/);
    assert.equal(get('phrase-status').textContent, '1 matching line');
    get('download-html').click();
    assert.equal(get('phrase-location').textContent, 'Sharing blocked. Draft line 2 matches list line 4.');
    assert.equal(downloads.length, 0);
    checkUnsaved(ui, '');
    assert.doesNotMatch((await save()).text, /label|terms\.TXT/i);
    get('clear-phrases').click();
    await chooseFile(ui, 'phrase-file', '\nOld Café\r\nOLD CAFÉ', 'terms.TXT');
    assert.ok(!get('block-phrases').checked);
    get('next-phrase').click();
    assert.equal(get('phrase-location').textContent, 'Draft line 2 matches list line 2.');
    assert.equal((await save('download')).text, '## Work\n- **Old** Café');
  });

  test(page + ' checks names from an earlier project without opening it or copying other fields', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open, downloads} = projectFiles(ui);
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    const earlier = (await save()).text;
    await open('## Work\n- **Acme** Bakery\n- Northwind Studio\n- Add ordering', 'current.md');
    get('replace-project').click();
    const current = (await save()).text;
    fill('phrases', 'Other label');
    get('block-phrases').click();
    assert.ok(get('phrase-file').accept.split(',').includes('.json'));
    const reading = chooseFile(ui, 'phrase-file', earlier, 'earlier.JSON');
    const before = downloads.length;
    get('download').click();
    assert.match(get('phrase-location').textContent, /blocked.*finish loading/);
    await reading;
    assert.equal(get('phrases').value, 'Other label\nAcme Bakery\nBakery website');
    assert.match(get('phrase-file-status').textContent, /3 distinct phrases/);
    assert.equal(get('phrase-status').textContent, '1 matching line');
    get('download-html').click();
    assert.equal(get('phrase-location').textContent, 'Sharing blocked. Draft line 2 matches list line 2.');
    assert.equal(downloads.length, before);
    checkUnsaved(ui, '');
    assert.equal((await save()).text, current);
  });

  test(page + ' imports only new names and keeps the original list on project errors', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save} = projectFiles(ui);
    const project = JSON.parse((await save()).text);
    const file = (client, title) => JSON.stringify({...project, fields: {...project.fields, client, project: title}});
    fill('phrases', 'Café North');
    get('block-phrases').click();
    await chooseFile(ui, 'phrase-file', file('CAFE\u0301  north', ' Spring menu '), 'names.json');
    await chooseFile(ui, 'phrase-file', file(' ', 'Summer menu'), 'next.json');
    const expected = 'Café North\nSpring menu\nSummer menu';
    assert.equal(get('phrases').value, expected);
    for (const [text, name, error] of [
      [file('Spring menu', ''), 'duplicate.json', /already listed/],
      [file('', ' '), 'empty.json', /no client or project name/],
      [file('Old client', 'Old project'), 'renamed.txt', /\.json extension/],
      [file('Old client', 'Bad\0title'), 'invalid.json', /plain text/],
      [file('Old client', 'Two\nlines'), 'invalid.json', /valid Scopefirst/],
      ['{"fields":{"client":"Old client"}}', 'partial.json', /valid Scopefirst/],
    ]) {
      await chooseFile(ui, 'phrase-file', text, name);
      assert.match(get('phrase-file-status').textContent, error);
      assert.equal(get('phrases').value, expected);
      assert.ok(get('block-phrases').checked);
    }
    const existing = Array.from({length: 99}, (_, i) => 'Term ' + i).join('\n');
    fill('phrases', existing);
    await chooseFile(ui, 'phrase-file', file('First', 'Second'), 'names.json');
    assert.match(get('phrase-file-status').textContent, /100 distinct/);
    assert.equal(get('phrases').value, existing);
  });

  test(page + ' rejects invalid phrase files and oversized combinations without partial changes', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    fill('phrases', 'Existing\n');
    get('block-phrases').click();
    const hundred = Array.from({length: 100}, (_, i) => 'Label ' + i).join('\n');
    for (const [text, name, error] of [
      ['Other', 'notes.md', /\.txt/], [Buffer.from([0xff]), 'list.txt', /UTF-8/],
      ['\n \t', 'list.txt', /at least one/], ['Bad\0text', 'list.txt', /plain text/],
      [hundred, 'list.txt', /100 distinct/], ['x'.repeat(2 ** 21), 'list.txt', /combined list/],
      ['x'.repeat(2 ** 21 + 1), 'list.txt', /2 MiB/],
    ]) {
      await chooseFile(ui, 'phrase-file', text, name);
      assert.match(get('phrase-file-status').textContent, error);
      assert.equal(get('phrases').value, 'Existing\n');
      assert.ok(get('block-phrases').checked);
    }
    await chooseFile(ui, 'phrase-file', 'New', 'list.txt');
    assert.equal(get('phrases').value, 'Existing\nNew');
  });

  test(page + ' cancels pending phrase imports on edits, clear, another file or project change', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const read = () => chooseFile(ui, 'phrase-file', 'Stale', 'list.txt');
    let reading = read();
    fill('phrases', 'Typed');
    assert.equal(await reading, 'abort');
    reading = read();
    const latest = chooseFile(ui, 'phrase-file', 'Latest', 'new.txt');
    assert.equal(await reading, 'abort');
    assert.equal(await latest, 'load');
    assert.equal(get('phrases').value, 'Typed\nLatest');
    reading = read();
    get('clear-phrases').click();
    assert.equal(await reading, 'abort');
    assert.equal(get('phrase-file-status').textContent, '');
    reading = read();
    fill('client', 'New client');
    assert.equal(await reading, 'abort');
    assert.equal(get('phrases').value, '');
    assert.equal(get('phrase-file-status').textContent, '');
  });

  test(page + ' finds a name split by bold text and selects the original Markdown line', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open, downloads} = projectFiles(ui);
    const line = '- **Old**   Studio handoff';
    const example = ['## Work', '~~~', line, '~~~'].join('\n');
    await open(example + '\n' + line, 'scope.md');
    get('replace-project').click();
    fill('phrases', 'Old studio\nhandoff notes');
    assert.equal(get('phrase-status').textContent, '1 matching line');
    get('next-phrase').click();
    const field = get('scope-output');
    assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), line);
    assert.equal(get('phrase-location').textContent, 'Draft line 5 matches list line 1.');
    get('block-phrases').click();
    get('download-html').click();
    assert.equal(get('phrase-location').textContent, 'Sharing blocked. Draft line 5 matches list line 1.');
    const [work] = await showSections(get);
    work.click();
    get('excerpt-md').click();
    assert.equal(get('phrase-location').textContent, 'Sharing blocked. Selection line 5 matches list line 1.');
    assert.equal(downloads.length, 0);
    fill('scope-output', example);
    assert.equal(get('phrase-status').textContent, '0 matching lines');
  });

  test(page + ' checks client messages independently of the scope and refreshes warnings on edits', async t => {
    const {get, fill, window} = await openUi(t, standalone);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('phrases', 'Old Café\n\n[id_7]');
    fill('impact', 'Discuss OLD   Cafe\u0301 [id_7]');
    get('make-change').click();
    const message = get('change-output');
    const status = get('message-phrase-status');
    const warning = 'Message line 11 matches list lines 1, 3.';
    assert.equal(status.textContent, warning);
    assert.equal(get('phrase-status').textContent, '0 matching lines');
    get('copy-change').click();
    assert.deepEqual(copied, [message.value]);
    get('block-phrases').click();
    get('copy-change').click();
    assert.equal(get('phrase-location').textContent, 'Sharing blocked. ' + warning);
    assert.equal(window.document.activeElement, get('phrase-location'));
    get('copy-scope').click();
    assert.deepEqual(copied, [message.value, get('scope-output').value]);
    fill('impact', 'Discuss timing');
    assert.equal(status.textContent, '');
    assert.equal(get('phrase-location').textContent, '');
    get('make-change').click();
    fill('phrases', 'Northwind Studio');
    assert.match(status.textContent, /^Message line \d+ matches list line 1\.$/);
    get('copy-change').click();
    assert.equal(copied.length, 2);
    fill('phrases', 'Home page');
    assert.equal(status.textContent, '');
    assert.equal(get('phrase-status').textContent, '1 matching line');
    get('copy-change').click();
    assert.equal(copied.length, 3);
    assert.equal(copied.at(-1), changeMessage(sample));
  });

  test(page + ' prevents message copy with missing, pending or matching phrase lists', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    get('make-change').click();
    get('block-phrases').click();
    const notice = get('phrase-location');
    get('copy-change').click();
    assert.match(notice.textContent, /blocked.*at least one phrase/);
    fill('phrases', 'Unused');
    const reading = chooseFile(ui, 'phrase-file', 'Add ordering', 'terms.txt');
    get('copy-change').click();
    assert.match(notice.textContent, /blocked.*finish loading/);
    await reading;
    assert.equal(get('message-phrase-status').textContent, 'Message line 7 matches list line 2.');
    get('copy-change').click();
    assert.equal(window.document.activeElement, notice);
    assert.equal(get('action-status').textContent, '');
    get('clear-phrases').click();
    assert.equal(get('message-phrase-status').textContent, '');
    get('copy-change').click();
    assert.equal(window.document.activeElement, get('change-output'));
    assert.match(get('action-status').textContent, /keyboard/);
  });

  test(page + ' blocks matching scope exports and checks only selected Markdown for excerpts', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save, downloads} = projectFiles(ui);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    const clean = '## Deliverables\nPage designs';
    const draft = '# Outline\n\n' + clean + '\n\n## Budget\n~~~\nOld  Cafe\u0301 \\[id\\_7\\]\n~~~';
    await open(clean, 'scope.md');
    get('replace-project').click();
    fill('scope-output', draft);
    fill('phrases', 'OLD CAFÉ\nList-only label\n[id_7]');
    get('block-phrases').click();
    const notice = get('phrase-location');
    for (const id of ['copy-scope', 'download', 'download-html']) {
      get('phrase-review').open = false;
      get(id).click();
      assert.ok(get('phrase-review').open);
      assert.equal(window.document.activeElement, notice);
      assert.equal(notice.textContent, 'Sharing blocked. Draft line 8 matches list lines 1, 3.');
    }
    checkUnsaved(ui, 'Unsaved project');
    const [work, budget] = await showSections(get);
    work.click();
    budget.click();
    for (const id of ['copy-excerpt', 'excerpt-md', 'excerpt-html']) {
      get(id).click();
      assert.equal(notice.textContent, 'Sharing blocked. Selection line 6 matches list lines 1, 3.');
    }
    assert.deepEqual(copied, []);
    assert.equal(downloads.length, 0);
    assert.equal(get('scope-output').value, draft);
    budget.click();
    assert.equal(notice.textContent, '');
    get('copy-excerpt').click();
    assert.deepEqual(copied, [clean]);
    assert.equal((await save('excerpt-md')).text, clean);
    assert.equal((await save('excerpt-html')).text, renderHtml(clean));
    checkUnsaved(ui, 'Unsaved project');
    const project = (await save()).text;
    assert.doesNotMatch(project, /List-only label|block-phrases/);
    assert.equal(JSON.parse(project).draft, draft);
    await open(project);
    get('replace-project').click();
    assert.ok(!get('block-phrases').checked);
    assert.equal(get('phrases').value, '');
  });

  test(page + ' requires a valid list while blocking and rechecks edits before sharing', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save, downloads} = projectFiles(ui);
    await open('## Work\nPage', 'scope.md');
    get('replace-project').click();
    const [work] = await showSections(get);
    work.click();
    get('block-phrases').click();
    get('download').click();
    assert.match(get('phrase-location').textContent, /blocked.*at least one phrase/);
    fill('phrases', Array.from({length: 101}, (_, i) => 'Label ' + i).join('\n'));
    get('excerpt-html').click();
    assert.match(get('phrase-location').textContent, /blocked.*100 distinct/);
    fill('phrases', 'page');
    get('copy-excerpt').click();
    assert.equal(window.document.activeElement, get('phrase-location'));
    assert.match(get('phrase-location').textContent, /blocked.*Selection line 2/);
    assert.equal(downloads.length, 0);
    const edited = '## Work\nLogo';
    fill('scope-output', edited);
    assert.equal((await save('download')).text, edited);
    checkUnsaved(ui, '');
    fill('phrases', 'Logo');
    get('download').click();
    assert.equal(downloads.length, 1);
    get('clear-phrases').click();
    assert.ok(!get('block-phrases').checked);
    assert.equal((await save('download')).text, edited);
  });

  test(page + ' resets stale phrase results and retains the list only within a project', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const status = get('phrase-status');
    const list = get('phrases');
    const block = get('block-phrases');
    assert.ok(!block.checked);
    block.click();
    fill('phrases', 'bakery');
    fill('goal', 'Updated goal');
    get('form').requestSubmit();
    assert.ok(block.checked);
    assert.equal(list.value, 'bakery');
    assert.equal(status.textContent, '2 matching lines');
    get('next-phrase').click();
    fill('phrases', Array.from({length: 101}, (_, i) => 'Phrase ' + i).join('\n'));
    assert.match(status.textContent, /100 distinct phrases/);
    assert.ok(get('next-phrase').hidden);
    assert.equal(get('phrase-location').textContent, '');
    get('clear-phrases').click();
    assert.equal(list.value, '');
    assert.equal(status.textContent, '');
    fill('phrases', 'bakery');
    block.click();
    fill('client', 'New client');
    assert.ok(!block.checked);
    assert.equal(list.value, '');
    assert.equal(status.textContent, '');
  });

  test(page + ' checks required titles and selects repeated sections without changing the draft', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save} = projectFiles(ui);
    const draft = '# 📦\n## Timing\nMay\n\n  ## TIMING  \nJune\n~~~\n## Revision cap\n~~~\n### Revision cap';
    await open(draft, 'scope.md');
    get('replace-project').click();
    await expandDetails(get('required-review'));
    const field = get('scope-output');
    const status = get('required-status');
    const findings = get('required-findings');
    get('use-headings').click();
    assert.equal(get('required-titles').value, 'Timing');
    assert.equal(status.textContent, '0 missing · 1 repeated');
    fill('required-titles', ' timing \n\nTiming\nRevision cap\n<em>Internal only</em>');
    assert.equal(status.textContent, '2 missing · 1 repeated');
    assert.match(findings.textContent, /Missing · Revision cap/);
    assert.match(findings.textContent, /Missing · <em>Internal only<\/em>/);
    assert.equal(findings.querySelector('em'), null);
    const buttons = [...findings.querySelectorAll('button')];
    assert.deepEqual(buttons.map(b => b.textContent), ['Select current section · line 2', 'Select current section · line 5']);
    for (const [i, expected] of ['## Timing\nMay', draft.slice(draft.indexOf('  ##'))].entries()) {
      buttons[i].click();
      assert.equal(window.document.activeElement, field);
      assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), expected);
    }
    checkUnsaved(ui, '');
    assert.equal((await save('download')).text, draft);
    assert.doesNotMatch((await save()).text + (await save('download-html')).text, /Internal only/);
    fill('required-titles', 'Timing\nRevision cap');
    fill('scope-output', '## Revision cap\nOne round\n## Timing');
    assert.equal(status.textContent, '2 of 2 present once');
    assert.equal(findings.textContent, '');
    assert.equal(get('empty-section-count').textContent, '1 empty section');
    await open('## Other', 'other.md');
    get('replace-project').click();
    assert.equal(get('required-titles').value, '');
    assert.equal(status.textContent, '');
    assert.ok(!get('required-review').open);
  });

  test(page + ' can require nonempty sections for full scope copies and downloads only', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save, downloads} = projectFiles(ui);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    const work = '## Work\nLogo';
    await open(work, 'scope.md');
    get('replace-project').click();
    fill('required-titles', ' Work \nWORK\nTiming');
    get('block-required').click();
    const notice = get('required-blocked');
    for (const [id, extra, issue] of [
      ['copy-scope', '\n~~~\n## Timing\n~~~', 'Missing'],
      ['download', '\n## Timing\nMay\n## TIMING\nJune', 'Repeated'],
      ['download-html', '\n## Timing\n- \n•', 'Empty'],
    ]) {
      fill('scope-output', work + extra);
      assert.ok(notice.hidden);
      get('required-review').open = false;
      get(id).click();
      assert.ok(get('required-review').open);
      assert.equal(window.document.activeElement, notice);
      assert.match(notice.textContent, /Full scope blocked/);
      assert.ok(get('required-findings').textContent.startsWith(issue + ' · Timing'));
    }
    assert.deepEqual(copied, []);
    assert.equal(downloads.length, 0);
    get('required-findings').querySelector('button').click();
    const field = get('scope-output');
    assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), '## Timing\n- \n•');
    const [first] = await showSections(get);
    first.click();
    assert.equal((await save('excerpt-md')).text, work);
    const project = (await save()).text;
    assert.doesNotMatch(project, /block-required|WORK/);
    assert.equal(JSON.parse(project).draft, field.value);
    const complete = work + '\n## Timing\nMay\n## Optional';
    fill('scope-output', complete);
    assert.ok(notice.hidden);
    get('copy-scope').click();
    assert.deepEqual(copied, [complete]);
    assert.equal((await save('download')).text, complete);
    assert.equal((await save('download-html')).text, renderHtml(complete));
    await open(project);
    get('replace-project').click();
    assert.ok(!get('block-required').checked);
  });

  test(page + ' rechecks required titles at export and keeps phrase blocking independent', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open, save, downloads} = projectFiles(ui);
    const draft = '## Work\nLogo';
    await open(draft, 'scope.md');
    get('replace-project').click();
    get('block-required').click();
    const notice = get('required-blocked');
    get('download').click();
    assert.match(notice.textContent, /at least one required title/);
    fill('required-titles', Array.from({length: 101}, (_, i) => String(i)).join('\n'));
    get('download').click();
    assert.match(notice.textContent, /100 titles/);
    fill('required-titles', 'Work');
    get('scope-output').value = draft + '\n~~~';
    get('download').click();
    assert.match(notice.textContent, /Check paused/);
    assert.match(get('required-findings').textContent, /line 3/);
    fill('scope-output', draft);
    fill('phrases', 'Logo');
    get('block-phrases').click();
    get('download').click();
    assert.match(get('phrase-location').textContent, /Sharing blocked/);
    assert.equal(downloads.length, 0);
    get('clear-titles').click();
    assert.ok(!get('block-required').checked && get('block-phrases').checked);
    get('clear-phrases').click();
    assert.equal((await save('download')).text, draft);
  });

  test(page + ' adds only distinct reference headings and keeps checking after the comparison closes', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save} = projectFiles(ui);
    const draft = '## Timing\nJune\n## Timing\nJuly';
    await open(draft, 'current.md');
    get('replace-project').click();
    const original = (await save()).text;
    const add = get('add-headings');
    const titles = get('required-titles');
    const notice = get('heading-status');
    assert.ok(add.hidden);
    fill('required-titles', '  timing  \nCustom\n');
    const earlier = JSON.parse(original);
    earlier.fields.change = '## Private note';
    earlier.draft = '# Title\n## Timing\nMay\n## Revision cap\nOne round\n## REVISION CAP\n### Detail\n~~~\n## Example\n~~~';
    await chooseSaved(ui, JSON.stringify(earlier), 'earlier.json');
    assert.ok(!add.hidden);
    add.click();
    assert.ok(get('required-review').open);
    assert.equal(window.document.activeElement, titles);
    assert.equal(titles.value, '  timing  \nCustom\nRevision cap');
    assert.match(notice.textContent, /Added 1 title/);
    assert.equal(get('required-status').textContent, '2 missing · 1 repeated');
    add.click();
    assert.match(notice.textContent, /already listed/);
    get('clear-saved').click();
    assert.ok(add.hidden && notice.hidden);
    assert.equal(titles.value, '  timing  \nCustom\nRevision cap');
    assert.equal(get('scope-output').value, draft);
    checkUnsaved(ui, '');
    assert.equal((await save()).text, original);
    fill('scope-output', '## Timing\nJune\n## Custom\n## Revision cap');
    assert.equal(get('required-status').textContent, '3 of 3 present once');
  });

  test(page + ' checks deleted intake sections and rejects unusable reference lists without partial additions', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', scope(sample).replace('## Revision cap', '## Terms'));
    get('compare-intake').click();
    const add = get('add-headings');
    const titles = get('required-titles');
    const notice = get('heading-status');
    add.click();
    assert.equal(get('required-findings').textContent, 'Missing · Revision cap');
    get('clear-titles').click();
    assert.ok(notice.hidden);
    const existing = Array.from({length: 99}, (_, i) => 'Item ' + i).join('\n');
    fill('required-titles', existing);
    for (const [text, reason] of [
      ['## First\n## Second', /exceeds 100/],
      ['## First\n~~~\n## Example', /line 2/],
      ['# Title\n### Detail', /no named/],
      ['## First\n'.repeat(101), /100 sections/],
    ]) {
      await chooseSaved(ui, text);
      add.click();
      assert.match(notice.textContent, reason);
      assert.equal(titles.value, existing);
    }
    await chooseSaved(ui, '## First\n## Item 0');
    add.click();
    assert.equal(titles.value, existing + '\nFirst');
    assert.equal(get('required-status').textContent, '100 missing · 0 repeated');
    fill('required-titles', 'First');
    assert.ok(notice.hidden);
  });

  test(page + ' keeps a heading list across regeneration and pauses on incomplete or oversized drafts', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const titles = get('required-titles');
    const status = get('required-status');
    const findings = get('required-findings');
    get('use-headings').click();
    const original = titles.value;
    assert.match(original, /Revision cap/);
    fill('revisions', '');
    get('form').requestSubmit();
    assert.equal(titles.value, original);
    assert.equal(findings.textContent, 'Missing · Revision cap');
    fill('scope-output', '## Timing\n~~~\n## Revision cap');
    assert.equal(status.textContent, 'Check paused');
    assert.match(findings.textContent, /line 2/);
    assert.doesNotMatch(findings.textContent, /Missing/);
    fill('scope-output', '## Title\n'.repeat(101));
    assert.match(findings.textContent, /100 sections/);
    fill('scope-output', '## Title\nText');
    fill('required-titles', Array.from({length: 101}, (_, i) => String(i)).join('\n'));
    assert.match(status.textContent, /100 titles/);
    assert.equal(findings.textContent, '');
    get('clear-titles').click();
    assert.equal(status.textContent, '');
    assert.ok(!get('use-headings').hidden);
    get('use-headings').click();
    assert.equal(status.textContent, '1 of 1 present once');
    fill('client', 'Another client');
    assert.equal(titles.value, '');
    assert.equal(status.textContent, '');
  });

  test(page + ' copies and exports just the selected draft sections in document order', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, downloads} = projectFiles(ui);
    for (const [id, value] of Object.entries({...sample, price: 'Internal price', timing: 'Week one'})) fill(id, value);
    get('form').requestSubmit();
    const draft = get('scope-output').value.replace('Home page', 'Edited page');
    fill('scope-output', draft);
    const boxes = await showSections(get);
    assert.ok(boxes.every(box => !box.checked));
    assert.ok(get('excerpt-result').hidden);
    const select = name => boxes.find(box => box.labels[0].textContent.startsWith(name)).click();
    select('Timing');
    select('Included work');
    const expected = '## Included work\n\n- Edited page\n- Contact page\n\n## Timing\n\nWeek one';
    const preview = get('excerpt-output');
    assert.ok(preview.readOnly && !get('excerpt-result').hidden);
    assert.equal(preview.value, expected);
    let copied;
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
    get('copy-excerpt').click();
    assert.equal(copied, expected);
    const md = await save('excerpt-md');
    assert.equal(md.name, 'scope-selection.md');
    assert.equal(md.text, expected);
    const html = await save('excerpt-html');
    assert.equal(html.name, 'scope-selection.html');
    assert.equal(html.text, renderHtml(expected));
    assert.equal((await save('download')).text, draft);
    assert.equal(JSON.parse((await save()).text).draft, draft);
    select('Included work');
    assert.equal(preview.value, '## Timing\n\nWeek one');
    select('Timing');
    assert.equal(preview.value, '');
    assert.ok(get('excerpt-result').hidden);
    const total = downloads.length;
    get('excerpt-md').click();
    get('excerpt-html').click();
    assert.equal(downloads.length, total);
  });

  test(page + ' keeps fenced examples intact without sharing adjacent sections', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save} = projectFiles(ui);
    const example = ['## Example', '- **Literal** <em>text</em>', '```', '~~~~', '```` extra', '# Still code'];
    const section = ['## Deliverables', '- Guide', '  ````md', ...example, '   `````\t', '- Files'];
    fill('scope-output', [...section, '## Budget', 'Private'].join('\n'));
    const boxes = await showSections(get);
    assert.deepEqual(boxes.map(box => box.labels[0].textContent), ['Deliverables · line 1', 'Budget · line 12']);
    boxes[0].click();
    assert.equal(get('excerpt-output').value, section.join('\n'));
    assert.equal((await save('excerpt-md')).text, section.join('\n'));
    const dom = new JSDOM((await save('excerpt-html')).text);
    t.after(() => dom.window.close());
    const main = dom.window.document.querySelector('main');
    assert.equal(main.querySelector('pre code').textContent, example.join('\n'));
    assert.equal(main.querySelectorAll('h1,h2').length, 1);
    assert.equal(main.querySelector('em,strong'), null);
    assert.doesNotMatch(main.textContent, /Private/);
  });

  test(page + ' asks for a missing fence before offering sections and recovers after editing', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, downloads} = projectFiles(ui);
    const draft = '## Work\n~~~text\n## Sample\n- Example\n## Budget\nPrivate';
    fill('scope-output', draft);
    assert.equal((await showSections(get)).length, 0);
    assert.match(get('excerpt-count').textContent, /code block.*line 2/);
    get('excerpt-md').click();
    assert.equal(downloads.length, 0);
    assert.equal((await save('download')).text, draft);
    fill('scope-output', draft.replace('## Budget', '~~~~\n## Budget'));
    const boxes = await showSections(get);
    assert.equal(boxes.length, 2);
    boxes[0].click();
    assert.equal(get('excerpt-output').value, '## Work\n~~~text\n## Sample\n- Example\n~~~~');
  });

  test(page + ' separates repeated headings, respects title boundaries and discards stale selections', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open, save} = projectFiles(ui);
    const draft = ['# Title', '## Work', 'Old', '## Work', 'New', '### Detail', '<em>Literal</em>',
      '  ## Budget', 'Private', '## <b>Timing</b>', 'Friday', '# Appendix', 'Other'];
    await open(draft.join('\r\n'), 'scope.md');
    get('replace-project').click();
    const boxes = await showSections(get);
    assert.equal(boxes.length, 4);
    assert.equal(boxes[1].labels[0].textContent, 'Work · line 4');
    assert.equal(get('excerpt-options').querySelector('b'), null);
    boxes[1].click();
    boxes[3].click();
    const preview = get('excerpt-output');
    assert.equal(preview.value, '## Work\nNew\n### Detail\n<em>Literal</em>\n\n## <b>Timing</b>\nFriday');
    const html = (await save('excerpt-html')).text;
    assert.match(html, /&lt;b&gt;Timing&lt;\/b&gt;/);
    assert.doesNotMatch(html, /Old|Private|Appendix|Other/);
    fill('scope-output', '## Work\nDifferent');
    assert.ok(!get('excerpt').open && get('excerpt-result').hidden);
    assert.equal(preview.value, '');
    const [next] = await showSections(get);
    assert.ok(!next.checked);
    next.click();
    await open('No headings', 'other.md');
    get('replace-project').click();
    assert.equal(preview.value, '');
    assert.equal((await showSections(get)).length, 0);
    assert.match(get('excerpt-count').textContent, /Add a heading/);
    fill('scope-output', '## Section\n'.repeat(101));
    assert.equal((await showSections(get)).length, 0);
    assert.match(get('excerpt-count').textContent, /100 sections/);
  });

  test(page + ' selects differing dates in the draft without changing intake or exporting warnings', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, open} = projectFiles(ui);
    const warning = get('timing-review');
    const draft = get('scope-output');
    for (const [id, value] of Object.entries({...sample, timing: 'May 10'})) fill(id, value);
    get('form').requestSubmit();
    assert.ok(warning.hidden);
    fill('scope-output', draft.value.replace('## Timing\n\nMay 10', '## Timing\n\n**May** 10'));
    assert.ok(warning.hidden);
    const edited = draft.value.replace('**May** 10', '**June** 12');
    fill('scope-output', edited);
    assert.ok(!warning.hidden);
    assert.match(get('timing-message').textContent, /Timing on line \d+ differs .*line 10\./);
    for (const [button, value] of [['select-launch', 'May 10'], ['select-timing', '**June** 12']]) {
      get(button).click();
      assert.equal(window.document.activeElement, draft);
      assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), value);
    }
    assert.equal(get('timing').value, 'May 10');
    assert.equal((await save('download')).text, edited);
    const project = await save();
    assert.doesNotMatch(project.text + (await save('download-html')).text, /differs from the target/);
    fill('scope-output', edited.replace('May 10', 'June 12'));
    assert.ok(warning.hidden);
    assert.equal(get('timing-message').textContent, '');
    await open(project.text);
    get('replace-project').click();
    assert.ok(!warning.hidden);
    get('form').requestSubmit();
    assert.ok(warning.hidden);
  });

  test(page + ' copies either date within the draft and can undo the exact replacement', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save} = projectFiles(ui);
    for (const [id, value] of Object.entries({...sample, timing: 'April'})) fill(id, value);
    get('form').requestSubmit();
    const draft = get('scope-output');
    const selected = () => draft.value.slice(draft.selectionStart, draft.selectionEnd);
    const original = '# 📅 May 10\n## Timing\n  **June** 12  \n## Intake brief\n * Target launch window:  May 10  \n';
    fill('scope-output', original);
    assert.match(get('timing-message').textContent, /launch window says “May 10”.*Timing says “\*\*June\*\* 12”/);
    const [timing] = await showSections(get);
    timing.click();
    assert.ok(get('excerpt-output').value.includes('June'));
    get('use-timing').click();
    assert.equal(draft.value, original.replace('window:  May 10', 'window:  **June** 12'));
    assert.equal(window.document.activeElement, draft);
    assert.equal(selected(), '**June** 12');
    assert.ok(get('timing-review').hidden);
    assert.equal(get('excerpt-output').value, '');
    const project = JSON.parse((await save()).text);
    assert.equal(project.draft, draft.value);
    assert.equal(project.fields.timing, 'April');
    const undo = get('undo-restore');
    assert.equal(undo.textContent, 'Undo timing update');
    undo.click();
    assert.equal(draft.value, original);
    assert.equal(draft.selectionStart, original.lastIndexOf('May 10'));
    assert.equal(selected(), 'May 10');
    assert.equal(get('restore-status').textContent, 'Timing update undone.');
    assert.ok(!get('timing-review').hidden && !get('use-launch').hidden);
    get('use-launch').click();
    assert.equal(draft.value, original.replace('**June** 12', 'May 10'));
    assert.equal(draft.selectionStart, original.indexOf('**June** 12'));
    assert.equal(selected(), 'May 10');
    assert.ok(get('timing-review').hidden);
    fill('scope-output', draft.value + 'More details');
    assert.ok(undo.hidden);
    undo.click();
    assert.ok(draft.value.endsWith('More details'));
  });

  test(page + ' avoids creating headings or fences and leaves ambiguous timing alone', async t => {
    const {get, fill} = await openUi(t, standalone);
    const draft = get('scope-output');
    for (const value of ['## New heading', '~~~example', '```']) {
      const text = '## Intake brief\n- Target launch window: ' + value + '\n## Timing\nMay';
      fill('scope-output', text);
      assert.ok(!get('timing-review').hidden && get('use-launch').hidden);
      get('use-launch').click();
      assert.equal(draft.value, text);
      get('use-timing').click();
      assert.equal(draft.value, text.replace(value, 'May'));
      fill('scope-output', text + '\nJune');
      assert.ok(get('timing-review').hidden);
      get('use-timing').click();
      assert.equal(draft.value, text + '\nJune');
    }
  });

  test(page + ' previews Markdown, then opens only the draft with a fresh intake', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, open} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Earlier edits');
    get('form').requestSubmit();
    get('make-change').click();
    await chooseSaved(ui, 'Earlier reference');
    const original = get('scope-output').value;
    const draft = '# 📦\n<em>Timing TBD</em>\n## Included work\n- Logo\n## Not included\n- Logo\n';
    await open('\uFEFF' + draft.replaceAll('\n', '\r\n'), '<b>Draft</b>.MD');
    assert.ok(!get('project-confirm').hidden && !get('markdown-preview').hidden);
    assert.ok(get('incoming-draft').readOnly && get('template-fill').hidden);
    assert.equal(get('incoming-draft').value, draft);
    assert.equal(get('project-status').querySelector('b'), null);
    assert.equal(get('scope-output').value, original);
    get('cancel-project').click();
    assert.equal(get('incoming-draft').value, '');
    assert.equal(get('previous-output').value, 'Earlier edits');
    assert.equal(get('saved-output').value, 'Earlier reference');
    assert.equal(get('change').value, sample.change);

    await open(draft, 'scope.md');
    get('replace-project').click();
    assert.equal(window.document.activeElement, get('scope-output'));
    assert.equal(get('scope-output').value, draft);
    assert.equal(get('incoming-draft').value, '');
    assert.ok(!get('results').hidden && !get('draft-only').hidden);
    assert.ok(!get('draft-overlap').hidden && !get('placeholder-review').hidden);
    assert.equal(get('question-count').textContent, '10 open');
    for (const id of ['previous-output', 'saved-output', 'change-output']) assert.equal(get(id).value, '');
    const edited = draft.replace('TBD', 'May');
    fill('scope-output', edited);
    assert.equal((await save('download')).text, edited);
    const html = (await save('download-html')).text;
    assert.match(html, /&lt;em&gt;Timing May&lt;\/em&gt;/);
    assert.doesNotMatch(html, /Acme|Add ordering|Earlier/);
    const file = await save();
    assert.ok(Object.values(JSON.parse(file.text).fields).every(value => value === ''));
    fill('client', 'Different project');
    assert.ok(get('results').hidden);
    await open(file.text);
    get('replace-project').click();
    assert.equal(get('scope-output').value, edited);
    assert.ok(!get('draft-only').hidden);
  });

  test(page + ' rejects invalid Markdown and cancels pending imports on edits', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    fill('change', 'Keep this private');
    const project = await save();
    for (const text of [project.text, '  ', 'a\0b', '<!doctype html><html>', '<html lang="en">',
      new Uint8Array([0xc3, 0x28]), 'é'.repeat(1024 * 1024 + 1)]) {
      await open(text, 'wrong.md');
      assert.ok(get('project-confirm').hidden && get('markdown-preview').hidden);
      assert.equal(get('incoming-draft').value, '');
      assert.doesNotMatch(get('project-status').textContent, /Keep this private/);
      assert.equal(get('change').value, 'Keep this private');
    }
    const reading = open('Draft in progress', 'scope.md');
    fill('goal', 'First edit');
    await reading;
    assert.ok(get('project-confirm').hidden);
    await open('Preview', 'scope.md');
    fill('goal', 'Second edit');
    assert.ok(get('project-confirm').hidden);
    get('replace-project').click();
    assert.equal(get('goal').value, 'Second edit');
    assert.equal(get('incoming-draft').value, '');
  });

  test(page + ' selects intact outline prompts with or without Markdown escapes', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open} = projectFiles(ui);
    const draft = get('scope-output');
    const next = () => {
      get('next-preset').click();
      return draft.value.slice(draft.selectionStart, draft.selectionEnd);
    };
    for (const preset of ['website', 'webapp', 'retainer', 'audit']) {
      const outline = run('outline', '--preset', preset, '--client', 'Example', '--agency', 'Studio');
      assert.equal(outline.status, 0);
      await open(outline.stdout, 'outline.md');
      get('replace-project').click();
      assert.equal(get('preset-count').textContent, '6 unedited preset prompts');
      const prompts = outline.stdout.match(/\\\[.+?\\\]/g);
      for (const prompt of prompts) assert.equal(next(), prompt);
      assert.equal(next(), prompts[0]);
    }
    fill('scope-output', '📦 [List assumptions] [List exclusions] TBD');
    draft.setSelectionRange(0, 0);
    assert.equal(next(), '[List assumptions]');
    assert.equal(next(), '[List exclusions]');
    assert.equal(get('placeholder-count').textContent, '1 possible placeholder');
    fill('scope-output', '[List exclusions]');
    assert.equal(get('preset-count').textContent, '1 unedited preset prompt');
    fill('scope-output', '[List actual exclusions]');
    assert.ok(get('preset-review').hidden);
  });

  test(page + ' restores one intake section without regenerating the edited or previous draft', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save} = projectFiles(ui);
    const answers = {...sample, price: 'Internal estimate', fee: 'Private change fee'};
    for (const [id, value] of Object.entries(answers)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Earlier manual draft');
    get('form').requestSubmit();
    const current = '## Revision cap\nThree rounds\n\n## Timing\nFriday';
    fill('scope-output', current);
    const project = await save();
    get('compare-scopes').click();
    const intake = get('compare-intake');
    assert.ok(!intake.hidden);
    intake.click();
    const reference = get('saved-output');
    assert.ok(reference.readOnly && !reference.hidden);
    assert.equal(reference.value, scope(answers));
    assert.doesNotMatch(reference.value, /Private change fee|Add ordering|Discuss timing/);
    assert.match(get('saved-lines').textContent, /Removed · intake line/);
    assert.match(get('changed-lines').textContent, /Earlier manual draft/);
    assert.equal((await save()).text, project.text);
    assert.equal((await save('download')).text, current);
    const panel = get('saved-sections');
    const restore = panel.querySelector('.restore');
    assert.match(restore.textContent, /with intake section/);
    const lines = restore.parentElement.querySelector('details');
    await expandDetails(lines);
    assert.match(lines.textContent, /Removed · intake line/);
    assert.doesNotMatch(lines.textContent, /Private change fee|Internal estimate/);
    restore.click();
    const restored = '## Revision cap\n\nTwo rounds\n\n## Timing\nFriday';
    assert.equal((await save('download')).text, restored);
    assert.equal((await save('download-html')).text, renderHtml(restored));
    assert.equal(get('previous-output').value, 'Earlier manual draft');
    assert.ok(!get('compare-saved').hidden);
    get('compare-saved').click();
    assert.doesNotMatch(panel.textContent, /Revision cap/);
    assert.match(panel.textContent, /Restore intake section/);
    get('undo-restore').click();
    assert.equal(get('scope-output').value, current);
    get('clear-saved').click();
    assert.equal(window.document.activeElement, intake);
    assert.equal(reference.value, '');
  });

  test(page + ' rebuilds the intake reference on reopen and clears it when switching sources or projects', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const project = JSON.parse((await save()).text);
    project.fields.revisions = 'Four rounds';
    project.draft = '## Revision cap\nOne round';
    await open(JSON.stringify(project));
    get('replace-project').click();
    const intake = get('compare-intake');
    const reference = get('saved-output');
    assert.ok(!intake.hidden);
    const reading = chooseSaved(ui, 'Pending comparison');
    intake.click();
    assert.equal(await reading, 'abort');
    assert.equal(reference.value, scope(project.fields));
    assert.equal(get('scope-output').value, project.draft);
    const stale = get('saved-sections').querySelector('.restore');
    await chooseSaved(ui, '## Revision cap\nThree rounds');
    assert.match(get('saved-sections').textContent, /with saved section/);
    stale.click();
    assert.equal(get('scope-output').value, project.draft);
    intake.click();
    fill('revisions', 'Five rounds');
    assert.equal(reference.value, '');
    assert.equal(get('previous-output').value, project.draft);
    get('form').requestSubmit();
    intake.click();
    assert.match(reference.value, /Five rounds/);
    assert.match(get('saved-status').textContent, /identical/);
    project.fields.goal = '';
    for (const [text, name] of [[JSON.stringify(project), 'partial.json'], ['Plain draft', 'scope.md']]) {
      await open(text, name);
      get('replace-project').click();
      assert.ok(intake.hidden);
      intake.click();
      assert.equal(reference.value + get('saved-name').textContent, '');
      assert.ok(reference.hidden);
    }
  });

  test(page + ' compares saved Markdown without replacing either draft or exporting the file', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, open} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Prior edit');
    get('form').requestSubmit();
    const current = '📦 Delivery\nTwo rounds\n';
    fill('scope-output', current);
    get('compare-scopes').click();
    const project = await save();
    get('saved-scope').open = true;
    const saved = get('saved-output');
    const status = get('saved-status');
    const rows = get('saved-lines');
    const old = '📦 Delivery\n<em>One round</em>\n';
    await chooseSaved(ui, old.replaceAll('\n', '\r\n'), '<b>Export</b>.MD');
    assert.ok(saved.readOnly && !saved.hidden);
    assert.equal(saved.value, old);
    assert.equal(get('saved-name').textContent, '<b>Export</b>.MD');
    assert.equal(get('saved-scope').querySelector('b, em'), null);
    assert.match(status.textContent, /1 removed · 1 added/);
    assert.match(rows.firstChild.textContent, /Removed · saved line 2/);
    for (const [row, field, expected] of [
      [rows.firstChild, saved, '<em>One round</em>'],
      [rows.querySelector('.added'), get('scope-output'), 'Two rounds'],
    ]) {
      row.click();
      assert.equal(window.document.activeElement, field);
      assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), expected);
    }
    assert.equal(get('previous-output').value, 'Prior edit');
    assert.match(get('changed-lines').textContent, /Prior edit/);
    assert.equal((await save()).text, project.text);
    assert.equal((await save('download')).text, current);
    assert.equal((await save('download-html')).text, renderHtml(current));

    fill('scope-output', 'Revised');
    assert.equal(rows.children.length, 0);
    assert.ok(!get('compare-saved').hidden);
    fill('scope-output', old);
    get('compare-saved').click();
    assert.match(status.textContent, /identical/);
    assert.ok(get('compare-saved').hidden);
    await open(project.text);
    get('replace-project').click();
    assert.ok(saved.hidden && !get('saved-scope').open);
    assert.equal(saved.value + status.textContent + get('saved-name').textContent, '');
    assert.equal(get('scope-output').value, current);
  });

  test(page + ' compares only the edited draft of a saved project and restores one section', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Keep previous edits');
    get('form').requestSubmit();
    const current = '## Timing\nJune\n\n## Revision cap\nTwo rounds';
    fill('scope-output', current);
    const original = JSON.parse((await save()).text);
    const draft = '## Revision cap\nOne round\n\n## Timing\nMay';
    const fields = {...original.fields, timing: 'Unused schedule', change: 'Private note', client: 'Other client'};
    const reference = JSON.stringify({...original, fields, draft});
    assert.match(get('saved-file').accept, /\.json/);
    await chooseSaved(ui, reference, 'earlier.JSON');
    assert.ok(get('saved-output').readOnly && !get('saved-output').hidden);
    assert.equal(get('saved-output').value, draft);
    assert.doesNotMatch(get('saved-scope').textContent, /Unused schedule|Private note|Other client/);
    assert.match(get('saved-lines').textContent, /May/);
    assert.deepEqual(JSON.parse((await save()).text), original);
    const timing = [...get('saved-sections').querySelectorAll('li')].find(item => item.textContent.includes('Timing'));
    timing.querySelector('.restore').click();
    const restored = current.replace('June', 'May');
    assert.equal((await save('download')).text, restored);
    assert.equal((await save('download-html')).text, renderHtml(restored));
    assert.deepEqual(JSON.parse((await save()).text), {...original, draft: restored});
    assert.equal(get('previous-output').value, 'Keep previous edits');
    get('compare-saved').click();
    assert.doesNotMatch(get('saved-sections').textContent, /Timing/);
    get('undo-restore').click();
    assert.equal(get('scope-output').value, current);
    const reading = chooseSaved(ui, reference, 'pending.json');
    await chooseSaved(ui, 'Newer selection');
    assert.equal(await reading, 'abort');
    assert.equal(get('saved-output').value, 'Newer selection');
  });

  test(page + ' rejects invalid comparisons without exposing project fields or stale restore actions', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const original = await save();
    const data = JSON.parse(original.text);
    data.fields.change = 'Private note';
    const file = JSON.stringify(data);
    for (const [text, name, error] of [
      [file, 'renamed.md', /Markdown/],
      [JSON.stringify({...data, version: 2}), 'future.json', /valid Scopefirst/],
      [file.slice(0, -1), 'partial.json', /valid Scopefirst/],
      [new Uint8Array([0xc3, 0x28]), 'invalid.md', /UTF-8/],
      ['x'.repeat(2 * 1024 * 1024 + 1), 'large.json', /2 MiB/],
      ...[null, '  \n', 'a\0b'].map(draft => [JSON.stringify({...data, draft}), 'empty.json', /nonempty text draft/]),
    ]) {
      await chooseSaved(ui, '## Timing\nBefore');
      assert.ok(get('saved-sections').childElementCount);
      await chooseSaved(ui, text, name);
      assert.match(get('saved-status').textContent, error);
      assert.equal(get('saved-output').value + get('saved-name').textContent, '');
      assert.equal(get('saved-sections').childElementCount + get('saved-lines').childElementCount, 0);
      assert.ok(get('saved-output').hidden && get('compare-saved').hidden);
      assert.doesNotMatch(get('saved-scope').textContent, /Private note/);
    }
    assert.equal((await save()).text, original.text);
  });

  test(page + ' compares named sections across moves and selects whole sections in either draft', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const example = '## Example\n~~~\n## Timing\n~~~';
    const old = '## Timing\nMay\n### Review\nWeek one';
    const revised = '## Timing\nJune';
    const saved = ['# 📦 Earlier', example, old, '## <em>Fee</em>\nOld price'].join('\n\n');
    const current = ['# 📦 Current', revised, example, '## Support\nOne week'].join('\n');
    fill('scope-output', current);
    get('saved-scope').open = true;
    await chooseSaved(ui, saved.replaceAll('\n', '\r\n'));
    const panel = get('saved-sections');
    assert.deepEqual([...panel.querySelectorAll('strong')].map(el => el.textContent),
      ['Edited · Timing', 'Removed · <em>Fee</em>', 'Added · Support']);
    assert.equal(panel.querySelector('em'), null);
    assert.doesNotMatch(panel.textContent, /Old price|Example/);
    const buttons = panel.querySelectorAll('button.link');
    assert.equal(buttons.length, 4);
    assert.equal(panel.querySelectorAll('.restore').length, 1);
    for (const [index, id, expected] of [
      [0, 'saved-output', old], [1, 'scope-output', revised],
      [2, 'saved-output', '## <em>Fee</em>\nOld price'], [3, 'scope-output', '## Support\nOne week'],
    ]) {
      buttons[index].click();
      const field = get(id);
      assert.equal(window.document.activeElement, field);
      assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), expected);
    }
    assert.equal((await save('download')).text, current);
    assert.doesNotMatch((await save()).text, /Old price|<em>|Section changes/);
    fill('scope-output', [old, example, '## <em>Fee</em>\nOld price'].join('\n'));
    assert.equal(panel.textContent, '');
    get('compare-saved').click();
    assert.match(panel.textContent, /No changes within named sections/);
    assert.match(get('saved-status').textContent, /removed/);
    get('clear-saved').click();
    assert.equal(panel.textContent, '');
  });

  test(page + ' copies only selected section changes and discards stale summaries', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const current = '## Same\nUnchanged\n## Timing\nJune\n## Internal\nNew fee\n## Support\nOne week';
    fill('scope-output', current);
    const project = await save();
    await chooseSaved(ui, '## Timing\nMay\n## Same\nUnchanged\n## <em>Work</em>\nOld text\n## Internal\nOld fee\n## Fee\nA\n## FEE\nB');
    const panel = get('saved-sections');
    const boxes = [...panel.querySelectorAll('input[type=checkbox]')];
    assert.deepEqual(boxes.map(box => box.parentElement.textContent),
      ['Edited · Timing', 'Removed · <em>Work</em>', 'Edited · Internal', 'Added · Support']);
    assert.ok(boxes.every(box => !box.checked));
    const summary = panel.querySelector('.change-summary');
    const preview = summary.querySelector('textarea');
    const button = summary.querySelector('button');
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    assert.ok(summary.hidden && preview.readOnly);
    button.click();
    boxes[3].click();
    boxes[1].click();
    boxes[0].click();
    assert.ok(!summary.hidden);
    const expected = '- Edited · Timing\n- Removed · <em>Work</em>\n- Added · Support';
    assert.equal(preview.value, expected);
    button.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(summary.textContent, /Copied/);
    checkUnsaved(ui, '');
    assert.equal((await save()).text, project.text);
    assert.equal((await save('download')).text, current);
    for (const box of boxes) if (box.checked) box.click();
    assert.ok(summary.hidden);
    assert.equal(preview.value, '');
    assert.doesNotMatch(summary.textContent, /Copied/);
    boxes[2].click();
    fill('scope-output', current + ' longer');
    assert.ok(!summary.isConnected);
    button.click();
    assert.deepEqual(copied, [expected]);
    get('compare-saved').click();
    assert.equal(panel.querySelector('input:checked'), null);
    assert.ok(panel.querySelector('.change-summary').hidden);
  });

  test(page + ' previews checked additions and edits in draft order without carrying over other sections', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save, downloads} = projectFiles(ui);
    const support = '## Support\nOne week\n### Hours\nWeekdays';
    const timing = '## Timing\nJune';
    const current = [support, '## Budget\nNew fee', timing, '## Work\nSame'].join('\n');
    await open(current, 'current.md');
    get('replace-project').click();
    const [, budget] = await showSections(get);
    budget.click();
    await chooseSaved(ui, '## Timing\nMay\n## Notes\nEarlier notes\n## Budget\nOld fee\n## Work\nSame');
    const panel = get('saved-sections');
    const [edited, removed, , added] = panel.querySelectorAll('.change-option input');
    const button = panel.querySelector('.preview-changes');
    const preview = get('excerpt-output');
    removed.click();
    assert.ok(button.disabled);
    button.click();
    assert.equal(preview.value, '## Budget\nNew fee');
    edited.click();
    added.click();
    button.click();
    assert.ok(get('excerpt').open);
    assert.equal(window.document.activeElement, preview);
    assert.equal(downloads.length, 0);
    const expected = support + '\n\n' + timing;
    assert.equal(preview.value, expected);
    assert.equal(get('excerpt-count').textContent, '2 of 4 selected');
    assert.equal((await save('excerpt-md')).text, expected);
    added.click();
    assert.equal(preview.value, expected);
    button.click();
    assert.equal(preview.value, timing);
    assert.equal((await save('excerpt-html')).text, renderHtml(timing));
    assert.equal(get('scope-output').value, current);
    fill('scope-output', '## Other\nDifferent wording');
    button.click();
    assert.ok(!get('excerpt').open);
    assert.equal(preview.value, '');
  });

  test(page + ' keeps sharing checks and manual adjustments for previews from previous and intake comparisons', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {downloads, save} = projectFiles(ui);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    for (const [id, value] of Object.entries({...sample, timing: 'April'})) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', '## Timing\nMay');
    get('form').requestSubmit();
    fill('scope-output', '## Notes\nInternal\n## Timing\nJune or TBD\n## Support\nOne week');
    get('block-placeholders').click();
    get('compare-scopes').click();
    get('compare-intake').click();
    for (const id of ['previous-sections', 'saved-sections']) {
      const panel = get(id);
      for (const label of panel.querySelectorAll('.change-option')) {
        if (['Edited · Timing', 'Added · Support'].includes(label.textContent)) label.querySelector('input').click();
      }
      panel.querySelector('.preview-changes').click();
      assert.equal(get('excerpt-output').value, '## Timing\nJune or TBD\n\n## Support\nOne week');
      get('copy-excerpt').click();
      get('excerpt-html').click();
      assert.match(get('placeholder-blocked').textContent, /blocked.*draft line 4/);
      get('excerpt-options').querySelector('input:checked').click();
      assert.equal(get('excerpt-output').value, '## Support\nOne week');
    }
    assert.deepEqual(copied, []);
    assert.equal(downloads.length, 0);
    assert.equal((await save('excerpt-md')).text, '## Support\nOne week');
  });

  test(page + ' checks removed titles in the selected summary even when the draft has no matches', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    await projectFiles(ui).open('## Timing\nJune', 'current.md');
    get('replace-project').click();
    fill('phrases', 'Old Studio\n\nStudio');
    await chooseSaved(ui, '## Timing\nMay for Old Studio\n## **Old** Studio\nEarlier notes');
    const panel = get('saved-sections');
    const [timing, removed] = panel.querySelectorAll('input[type=checkbox]');
    const summary = panel.querySelector('.change-summary');
    const button = summary.querySelector('button');
    const warning = get(button.getAttribute('aria-describedby'));
    timing.click();
    assert.equal(warning.textContent, '');
    removed.click();
    assert.equal(get('phrase-status').textContent, '0 matching lines');
    const match = 'Summary line 2 matches list lines 1, 3.';
    assert.equal(warning.textContent, match);
    button.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(summary.textContent, /Copied/);
    get('block-phrases').click();
    button.click();
    assert.equal(warning.textContent, 'Sharing blocked. ' + match);
    assert.doesNotMatch(summary.textContent, /Copied/);
    timing.click();
    assert.equal(warning.textContent, 'Summary line 1 matches list lines 1, 3.');
    timing.click();
    removed.click();
    assert.equal(warning.textContent, '');
    button.click();
    assert.deepEqual(copied, ['- Edited · Timing\n- Removed · **Old** Studio', '- Edited · Timing']);
  });

  test(page + ' rechecks both comparison summaries on phrase edits and imports before copying', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', '## Timing\nMay');
    get('form').requestSubmit();
    fill('scope-output', '## Timing\nJune');
    get('compare-scopes').click();
    get('compare-intake').click();
    const previous = get('previous-sections');
    const intake = get('saved-sections');
    for (const panel of [previous, intake]) panel.querySelector('input').click();
    const button = previous.querySelector('.change-summary button');
    const warning = previous.querySelector('.summary-warning');
    const other = intake.querySelector('.summary-warning');
    assert.notEqual(warning.id, other.id);
    get('block-phrases').click();
    button.click();
    assert.match(warning.textContent, /blocked.*at least one phrase/);
    fill('phrases', 'Intake brief');
    assert.equal(warning.textContent, '');
    assert.equal(other.textContent, 'Summary line 1 matches list line 1.');
    const reading = chooseFile(ui, 'phrase-file', 'Timing', 'terms.txt');
    button.click();
    assert.match(warning.textContent, /blocked.*finish loading/);
    await reading;
    assert.equal(warning.textContent, 'Summary line 1 matches list line 2.');
    button.click();
    assert.match(warning.textContent, /blocked.*list line 2/);
    assert.doesNotMatch(previous.textContent, /keyboard/);
    assert.notEqual(window.document.activeElement, previous.querySelector('textarea'));
    get('clear-phrases').click();
    assert.equal(warning.textContent + other.textContent, '');
    button.click();
    assert.match(previous.textContent, /keyboard/);
  });

  test(page + ' keeps previous and intake summaries independent with manual copy fallback', async t => {
    const {get, fill, window} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Intro\n'.repeat(501) + '## Timing\nMay');
    get('form').requestSubmit();
    fill('scope-output', '## Timing\nJune');
    get('compare-scopes').click();
    const previous = get('previous-sections');
    previous.querySelector('input').click();
    get('compare-intake').click();
    const intake = get('saved-sections');
    assert.ok(intake.querySelector('.change-summary').hidden);
    intake.querySelector('input').click();
    assert.equal(intake.querySelector('textarea').value, '- Removed · Intake brief');
    get('clear-saved').click();
    assert.equal(intake.querySelector('textarea'), null);
    previous.querySelector('.change-summary button').click();
    const preview = previous.querySelector('textarea');
    assert.equal(window.document.activeElement, preview);
    assert.equal(preview.value.slice(preview.selectionStart, preview.selectionEnd), '- Edited · Timing');
    assert.match(previous.textContent, /keyboard/);
    get('compare-scopes').click();
    assert.equal(previous.querySelector('textarea'), null);
  });

  test(page + ' restores one change in a moved section beyond the whole-draft line limit', async t => {
    const ui = await openUi(t, standalone);
    const {get} = ui;
    const {open, save} = projectFiles(ui);
    const prefix = '# 📦 Plan\n' + 'Intro\n'.repeat(500);
    const work = '## Work\nGuide';
    const current = prefix + '## Timing\nJune\nReview\nJuly\n \n\n' + work + '\n';
    const saved = work + '\n\n## Timing\n<em>May</em>\nReview\nAugust';
    await open(current, 'plan.md');
    get('replace-project').click();
    await chooseSaved(ui, saved.replaceAll('\n', '\r\n'));
    assert.match(get('saved-status').textContent, /500 lines/);
    assert.equal(get('saved-lines').childElementCount, 0);
    const control = get('saved-sections').querySelector('details');
    assert.doesNotMatch(control.textContent, /May/);
    await expandDetails(control);
    assert.equal(control.querySelector('em'), null);
    assert.doesNotMatch(control.textContent, /Guide|Intro|Review/);
    const draft = get('scope-output');
    const selected = field => field.value.slice(field.selectionStart, field.selectionEnd);
    control.querySelector('.removed').click();
    assert.equal(selected(get('saved-output')), '<em>May</em>');
    control.querySelector('.added').click();
    assert.equal(selected(draft), 'June');
    const actions = control.querySelectorAll('.restore');
    assert.deepEqual([...actions].map(button => button.textContent), [
      'Replace current line 503 with saved line 5', 'Replace current line 505 with saved line 7',
    ]);
    assert.equal((await save('download')).text, current);
    actions[0].click();
    const expected = current.replace('June', '<em>May</em>');
    assert.equal(draft.value, expected);
    assert.equal(selected(draft), '<em>May</em>');
    assert.equal(get('saved-output').value, saved);
    assert.ok(!control.isConnected && !get('compare-saved').hidden);
    actions[1].click();
    assert.equal((await save('download')).text, expected);
    get('undo-restore').click();
    assert.equal(draft.value, current);
    assert.equal(selected(draft), 'June');
  });

  test(page + ' inserts and removes section endings without consuming adjacent whitespace', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', '## Work\nGuide\n\n## Timing\nFriday');
    get('form').requestSubmit();
    const draft = get('scope-output');
    fill('scope-output', '# Plan\n## Timing\nFriday\nMonday\n \n## Work\n\n# Notes');
    async function change(label) {
      get('compare-scopes').click();
      for (const control of get('previous-sections').querySelectorAll('details')) {
        await expandDetails(control);
        const button = control.querySelector('.restore');
        if (button.textContent === label) return button.click();
      }
      assert.fail(label);
    }
    await change('Insert previous line 2 at line 7');
    assert.equal(draft.value, '# Plan\n## Timing\nFriday\nMonday\n \n## Work\nGuide\n\n# Notes');
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), 'Guide');
    await change('Remove current line 4');
    assert.equal(draft.value, '# Plan\n## Timing\nFriday\n \n## Work\nGuide\n\n# Notes');
    assert.equal(draft.selectionStart, draft.value.indexOf('Friday') + 'Friday'.length);
    get('undo-restore').click();
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), 'Monday');
  });

  test(page + ' counts the heading toward the line limit on either side of a section', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open} = projectFiles(ui);
    const limit = '## Work\n' + 'Item\n'.repeat(498) + 'Last';
    await open(limit, 'work.md');
    get('replace-project').click();
    for (const [before, after] of [[limit + '\nExtra', limit], [limit, limit + '\nExtra']]) {
      fill('scope-output', after);
      await chooseSaved(ui, before);
      const panel = get('saved-sections');
      const control = panel.querySelector('details');
      await expandDetails(control);
      assert.match(control.textContent, /500 lines/);
      assert.equal(control.querySelector('button'), null);
      assert.ok(panel.querySelector('.restore'));
    }
    fill('scope-output', limit + ' changed');
    get('compare-saved').click();
    const control = get('saved-sections').querySelector('details');
    await expandDetails(control);
    control.querySelector('.restore').click();
    assert.equal(get('scope-output').value, limit);
  });

  test(page + ' restores a moved section in place, leaving adjacent edits and spacing intact', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const earlier = '## Timing\nMay\n### Review\nTBD\n~~~\n## Example\n~~~';
    const saved = '## Fee\nOld price\n\n' + earlier + '\n';
    const revised = '  ## TIMING  \nJune';
    const current = '# 📦 Current\n' + revised + '\n \n\n## Fee\nNew price\n';
    const expected = current.replace(revised, earlier);
    fill('scope-output', current);
    const original = JSON.parse((await save()).text);
    await chooseSaved(ui, saved.replaceAll('\n', '\r\n'));
    const panel = get('saved-sections');
    const [fee, timing] = panel.querySelectorAll('.restore');
    assert.equal(timing.textContent, 'Replace current section at line 2 with saved section at line 4');
    timing.click();
    const draft = get('scope-output');
    assert.equal(draft.value, expected);
    assert.equal(window.document.activeElement, draft);
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), earlier);
    assert.equal(get('saved-output').value, saved);
    assert.equal(panel.textContent, '');
    assert.ok(!get('placeholder-review').hidden && !get('compare-saved').hidden);
    fee.click();
    assert.equal((await save('download')).text, expected);
    assert.deepEqual(JSON.parse((await save()).text), {...original, draft: expected});
    get('compare-saved').click();
    assert.deepEqual([...panel.querySelectorAll('strong')].map(el => el.textContent), ['Edited · Fee']);
    get('undo-restore').click();
    assert.equal(draft.value, current);
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), revised);
    assert.ok(get('placeholder-review').hidden);
  });

  function choosePosition({get, window}, id, index) {
    const select = get(id);
    select.selectedIndex = index;
    select.dispatchEvent(new window.Event('change', {bubbles: true}));
  }

  test(page + ' moves repeated sections with examples, preserves spacing and undoes the exact move', async t => {
    const ui = await openUi(t, standalone);
    const {get, window} = ui;
    const {open, save} = projectFiles(ui);
    const header = '# 📦 Plan\nIntro\n\n';
    const a = '## Phase\nOne';
    const b = '## <em>Notes</em>\nDetails';
    const c = '  ## Phase\nTwo\n### Sample\n~~~md\n# Title\n## Example\n~~~';
    const draft = header + a + '\n \n' + b + '\n' + c + '\n';
    await open(draft, 'plan.md');
    get('replace-project').click();
    await chooseSaved(ui, draft);
    (await showSections(get))[0].click();
    await expandDetails(get('move-section'));
    const source = get('move-source');
    const target = get('move-target');
    assert.deepEqual([...source.options].map(o => o.textContent),
      ['line 4 · Phase', 'line 7 · <em>Notes</em>', 'line 9 · Phase']);
    assert.equal(source.querySelector('em'), null);
    assert.equal(target.options[2].textContent, 'After line 9 · Phase');
    choosePosition(ui, 'move-target', 2);
    choosePosition(ui, 'move-source', 2);
    assert.ok(get('move-apply').disabled);
    assert.equal(target.options[1].textContent, 'Before line 4 · Phase');
    choosePosition(ui, 'move-target', 1);
    checkUnsaved(ui, '');
    get('move-apply').click();
    const output = get('scope-output');
    const expected = header + c + '\n \n' + a + '\n' + b + '\n';
    assert.equal(output.value, expected);
    assert.equal(window.document.activeElement, output);
    assert.equal(output.value.slice(output.selectionStart, output.selectionEnd), c);
    assert.equal(get('saved-output').value, draft);
    assert.ok(!get('compare-saved').hidden);
    assert.equal(get('excerpt-output').value, '');
    checkUnsaved(ui, 'Unsaved project');
    const undo = get('undo-restore');
    assert.equal(undo.textContent, 'Undo move');
    undo.click();
    assert.equal(output.value, draft);
    assert.equal(output.selectionStart, draft.indexOf(c));
    checkUnsaved(ui, '');
    await expandDetails(get('move-section'));
    choosePosition(ui, 'move-target', 2);
    get('move-apply').click();
    const down = header + b + '\n \n' + c + '\n' + a + '\n';
    assert.equal((await save('download')).text, down);
    assert.equal(JSON.parse((await save()).text).draft, down);
    assert.equal(output.value.slice(output.selectionStart, output.selectionEnd), a);
    ui.fill('scope-output', down + 'Edit');
    undo.click();
    assert.ok(undo.hidden);
    assert.equal(output.value, down + 'Edit');
  });

  test(page + ' keeps moves within a heading group and discards stale positions on edits', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open} = projectFiles(ui);
    const header = '## Alone\nIntro\n# Next\n';
    const footer = '\n##\nNotes\n## Other\n## Final';
    const draft = header + '## First\n## Second' + footer;
    await open(draft, 'groups.md');
    get('replace-project').click();
    const panel = get('move-section');
    await expandDetails(panel);
    assert.equal(get('move-source').length, 4);
    assert.equal(get('move-target').length, 2);
    choosePosition(ui, 'move-target', 1);
    get('move-apply').click();
    assert.equal(get('scope-output').value, header + '## Second\n## First' + footer);
    await expandDetails(panel);
    choosePosition(ui, 'move-target', 1);
    for (const [text, message] of [
      ['## Single\n# Appendix\n## Extra', /two named/],
      ['## Work\n~~~\n## Hidden', /code block.*line 2/],
      ['## Item\n'.repeat(101), /100 sections/],
    ]) {
      fill('scope-output', text);
      assert.ok(!panel.open && get('move-apply').disabled);
      assert.equal(get('move-target').length, 0);
      await expandDetails(panel);
      assert.match(get('move-status').textContent, message);
      assert.ok(get('move-controls').hidden);
      get('move-apply').click();
      assert.equal(get('scope-output').value, text);
    }
  });

  test(page + ' inserts a removed saved section before a chosen heading and undoes the exact edit', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, open} = projectFiles(ui);
    const first = '# 📦 Plan\n## Phase\nOne\n~~~\n## Example\n~~~\n';
    const second = '## Phase\nTwo\n\n## <em>Notes</em>\nDone\n';
    const current = first + second;
    await open(current, 'plan.md');
    get('replace-project').click();
    const section = '## Timing\nTBD\n### Example\n~~~\n## Phase\n~~~';
    const saved = '# Plan\n' + section + '\n\n# Appendix\nSeparate notes';
    await chooseSaved(ui, saved.replaceAll('\n', '\r\n'));
    const panel = get('saved-sections');
    const control = panel.querySelector('details');
    assert.equal(control.querySelector('summary').textContent, 'Restore saved section from line 2');
    await expandDetails(control);
    const position = control.querySelector('select');
    assert.deepEqual([...position.options].map(o => o.textContent), ['End of current draft',
      'Before line 2 · Phase', 'Before line 7 · Phase', 'Before line 10 · <em>Notes</em>']);
    assert.equal(position.querySelector('em'), null);
    position.selectedIndex = 2;
    const draft = get('scope-output');
    assert.equal(draft.value, current);
    const insert = control.querySelector('button');
    insert.click();
    const expected = first + '\n' + section + '\n\n' + second;
    assert.equal(draft.value, expected);
    assert.equal(window.document.activeElement, draft);
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), section);
    assert.equal(get('saved-output').value, saved);
    assert.ok(!get('placeholder-review').hidden && !get('compare-saved').hidden);
    assert.equal((await save('download')).text, expected);
    assert.equal(JSON.parse((await save()).text).draft, expected);
    get('compare-saved').click();
    assert.doesNotMatch(panel.textContent, /Removed · Timing/);
    get('undo-restore').click();
    insert.click();
    assert.equal(draft.value, current);
    assert.equal(draft.selectionStart, first.length);
    assert.ok(get('placeholder-review').hidden);
  });

  test(page + ' appends a removed previous section to long or empty drafts without extra gaps', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const section = '## Revisions\nTwo rounds';
    fill('scope-output', section);
    get('form').requestSubmit();
    const long = 'Text\n'.repeat(501);
    for (const [draft, expected] of [
      [long, long + '\n' + section + '\n'], ['Notes', 'Notes\n\n' + section],
      ['Notes\n\n', 'Notes\n\n' + section + '\n'], ['Notes\n \n', 'Notes\n \n' + section + '\n'], ['', section],
    ]) {
      fill('scope-output', draft);
      get('compare-scopes').click();
      const control = get('previous-sections').querySelector('details');
      await expandDetails(control);
      control.querySelector('button').click();
      assert.equal(get('scope-output').value, expected);
      assert.equal(get('previous-output').value, section);
      assert.ok(get('comparison').hidden);
      get('undo-restore').click();
      assert.equal(get('scope-output').value, draft);
    }
  });

  test(page + ' skips ambiguous removals and prevents exceeding the section limit', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {open} = projectFiles(ui);
    await open('## Work\nSite', 'plan.md');
    get('replace-project').click();
    const panel = get('saved-sections');
    await chooseSaved(ui, '## Fee\nFirst\n## FEE\nSecond');
    assert.match(panel.textContent, /Repeated heading/);
    assert.equal(panel.querySelector('details'), null);
    fill('scope-output', '## Work\nSite\n'.repeat(100));
    await chooseSaved(ui, '## Fee\nFixed');
    assert.match(panel.textContent, /already has 100 sections/);
    assert.equal(panel.querySelector('details'), null);
  });

  test(page + ' restores a previous section past 500 lines and expires undo on the next edit', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const old = '## Work\n- Guide';
    fill('scope-output', old + '\n# Appendix\nPrevious notes');
    get('form').requestSubmit();
    const prefix = 'Text\n'.repeat(500);
    fill('scope-output', prefix + '## Work');
    get('compare-scopes').click();
    const button = get('previous-sections').querySelector('.restore');
    assert.equal(button.textContent, 'Replace current section at line 501 with previous section at line 1');
    button.click();
    assert.equal(get('scope-output').value, prefix + old);
    assert.ok(get('comparison').hidden && get('empty-section-review').hidden);
    assert.ok(!get('undo-restore').hidden);
    fill('scope-output', 'Another edit');
    assert.ok(get('undo-restore').hidden);
    button.click();
    assert.equal(get('scope-output').value, 'Another edit');
  });

  test(page + ' flags repeated titles without pairing them, even past the line comparison limit', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Text\n'.repeat(500) + '## Phase\nFirst\n## PHASE  \nSecond');
    get('form').requestSubmit();
    fill('scope-output', '## Phase\nFirst');
    const panel = get('previous-sections');
    get('compare-scopes').click();
    assert.match(get('comparison-status').textContent, /500 lines/);
    assert.equal(panel.querySelector('strong').textContent, 'Repeated heading · Phase');
    const buttons = panel.querySelectorAll('button');
    assert.equal(buttons.length, 3);
    assert.match(buttons[1].textContent, /previous section · line 503/);
    buttons[1].click();
    const previous = get('previous-output');
    assert.equal(previous.value.slice(previous.selectionStart, previous.selectionEnd), '## PHASE  \nSecond');
    get('compare-scopes').click();
    assert.equal(panel.textContent, '');
    get('compare-scopes').click();
    fill('client', 'New client');
    assert.equal(panel.textContent, '');
  });

  test(page + ' keeps line comparison available when sections cannot be matched', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', '## Timing\nMay');
    await chooseSaved(ui, '## Timing\n~~~\n## Fee');
    const panel = get('saved-sections');
    assert.match(panel.textContent, /saved draft.*line 2/);
    assert.equal(panel.querySelector('button'), null);
    assert.ok(get('saved-lines').querySelector('.restore'));
    await chooseSaved(ui, '## Timing\nJune');
    fill('scope-output', '## Phase\nItem\n'.repeat(101));
    get('compare-saved').click();
    assert.match(panel.textContent, /current draft.*100 sections/);
    assert.ok(get('saved-lines').querySelector('.restore'));
  });

  test(page + ' restores just one block of saved wording and undoes it without changing intake', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, open} = projectFiles(ui);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Separate previous draft');
    get('form').requestSubmit();
    const current = '📦 May\n## Included work\n- Logo\n## Not included\n- Copy\n';
    const old = '📦 April\n## Included work\n- Copy\n- <em>TBD</em>\n## Not included\n- Copy\n';
    const replacement = '- Copy\n- <em>TBD</em>';
    const expected = current.replace('- Logo', replacement);
    fill('scope-output', current);
    get('compare-scopes').click();
    const project = await save();
    await open(project.text);
    assert.ok(!get('project-confirm').hidden);
    get('saved-scope').open = true;
    await chooseSaved(ui, old.replaceAll('\n', '\r\n'));
    const actions = get('saved-lines').querySelectorAll('.restore');
    assert.equal(actions.length, 2);
    assert.equal(actions[1].textContent, 'Replace current line 3 with saved lines 3–4');
    actions[1].click();
    const draft = get('scope-output');
    assert.equal(draft.value, expected);
    assert.equal(window.document.activeElement, draft);
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), replacement);
    assert.ok(get('comparison').hidden && get('project-confirm').hidden);
    assert.ok(!get('compare-saved').hidden && !get('undo-restore').hidden);
    assert.ok(!get('draft-overlap').hidden && !get('placeholder-review').hidden);
    assert.equal(get('saved-output').value, old);
    assert.equal(get('previous-output').value, 'Separate previous draft');
    assert.equal((await save('download')).text, expected);
    assert.equal((await save('download-html')).text, renderHtml(expected));
    assert.deepEqual(JSON.parse((await save()).text), {...JSON.parse(project.text), draft: expected});
    get('compare-saved').click();
    assert.equal(get('saved-lines').querySelectorAll('.restore').length, 1);
    get('undo-restore').click();
    assert.equal(draft.value, current);
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), '- Logo');
    assert.ok(get('draft-overlap').hidden && get('placeholder-review').hidden);
    assert.ok(get('undo-restore').hidden && !get('compare-saved').hidden);
    assert.equal((await save()).text, project.text);
  });

  test(page + ' handles inserted and removed lines at draft boundaries and expires stale restores', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const previous = 'First\n\nSame\nMiddle\nSame\n';
    fill('scope-output', previous);
    get('form').requestSubmit();
    const draft = get('scope-output');
    const undo = get('undo-restore');
    const compare = () => {
      get('compare-scopes').click();
      return get('changed-lines').querySelectorAll('.restore');
    };
    fill('scope-output', 'Same\nExtra\nMiddle\nSame');
    const actions = compare();
    assert.deepEqual([...actions].map(button => button.textContent), [
      'Insert previous lines 1–2 at line 1', 'Remove current line 2', 'Insert previous line 6 at line 5',
    ]);
    actions[2].click();
    assert.equal(draft.value, 'Same\nExtra\nMiddle\nSame\n');
    compare()[1].click();
    assert.equal(draft.value, 'Same\nMiddle\nSame\n');
    compare()[0].click();
    assert.equal(draft.value, previous);
    undo.click();
    assert.equal(draft.value, 'Same\nMiddle\nSame\n');
    fill('scope-output', '');
    compare()[0].click();
    assert.equal(draft.value, previous);
    fill('scope-output', previous + 'New ending');
    assert.ok(undo.hidden);
    undo.click();
    assert.equal(draft.value, previous + 'New ending');
    compare()[0].click();
    assert.equal(draft.value, previous);
    fill('client', 'Different client');
    assert.ok(undo.hidden && get('results').hidden);
    undo.click();
    actions[0].click();
    assert.equal(draft.value, '');
  });

  test(page + ' bounds Markdown comparisons and cancels pending reads when clearing or switching clients', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const status = get('saved-status');
    const saved = get('saved-output');
    await chooseSaved(ui, 'Line\n'.repeat(500));
    assert.match(status.textContent, /500 lines/);
    assert.equal(get('saved-lines').children.length, 0);
    for (const [text, name, error] of [
      ['{}', 'project.txt', /\.md/],
      ['é'.repeat(1024 * 1024) + 'x', 'large.md', /2 MiB/],
      ['  \n', 'empty.md', /nonempty/],
      ['Binary\0data', 'invalid.md', /UTF-8/],
    ]) {
      await chooseSaved(ui, text, name);
      assert.match(status.textContent, error);
      assert.equal(saved.value, '');
      assert.equal(get('scope-output').value, scope(sample));
    }
    await chooseSaved(ui, 'Earlier wording');
    assert.match(get('saved-lines').textContent, /Earlier wording/);
    get('clear-saved').click();
    assert.equal(get('saved-lines').children.length, 0);
    assert.equal(saved.value, '');
    for (const reset of [() => get('clear-saved').click(), () => fill('client', 'New client')]) {
      const reading = chooseSaved(ui, 'Earlier wording');
      assert.match(status.textContent, /Reading/);
      reset();
      assert.equal(await reading, 'abort');
      assert.ok(saved.hidden && get('clear-saved').hidden);
      assert.equal(saved.value + status.textContent + get('saved-lines').textContent, '');
    }
  });

  test(page + ' compares exact lines and selects wording in the right draft', async t => {
    const ui = await openUi(t, standalone);
    const {window, get, fill} = ui;
    const {save, open} = projectFiles(ui);
    const compare = get('compare-scopes');
    const changes = get('changed-lines');
    const old = '📦 Delivery\nSame\n  <em>Old wording</em>  \nSame\nEnd';
    const current = '📦 Delivery\nNew item\nSame\nRevised\nSame\nEnd\n';
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    assert.ok(compare.hidden);
    fill('scope-output', old);
    fill('timing', 'May');
    assert.ok(compare.hidden);
    get('form').requestSubmit();
    fill('scope-output', current);
    assert.ok(!compare.hidden && get('comparison').hidden);
    compare.click();
    assert.equal(compare.getAttribute('aria-expanded'), 'true');
    assert.match(get('comparison-status').textContent, /1 removed · 3 added/);
    assert.equal(changes.querySelector('em'), null);
    const rows = [...changes.querySelectorAll('.removed, .added')];
    assert.deepEqual(rows.map(row => row.querySelector('strong').textContent), [
      'Added · current line 2', 'Removed · previous line 3', 'Added · current line 4', 'Added · current line 7',
    ]);
    function select(row, id, text) {
      row.click();
      const field = get(id);
      assert.equal(window.document.activeElement, field);
      assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), text);
    }
    select(rows[1], 'previous-output', '  <em>Old wording</em>  ');
    select(rows[2], 'scope-output', 'Revised');
    select(rows[3], 'scope-output', '');
    assert.equal(get('scope-output').selectionStart, current.length);
    assert.equal(get('previous-output').value, old);
    assert.equal(get('scope-output').value, current);
    const project = await save();
    for (const file of [project, await save('download'), await save('download-html')]) {
      assert.match(file.text, /Revised/);
      assert.doesNotMatch(file.text, /Old wording|Added · current|Removed · previous/);
    }
    compare.click();
    assert.equal(compare.getAttribute('aria-expanded'), 'false');
    assert.equal(changes.children.length, 0);
    compare.click();
    fill('scope-output', old);
    assert.ok(get('comparison').hidden);
    assert.equal(changes.children.length, 0);
    compare.click();
    assert.match(get('comparison-status').textContent, /identical/);
    fill('scope-output', '');
    compare.click();
    assert.match(get('comparison-status').textContent, /5 removed · 0 added/);
    await open(project.text);
    get('replace-project').click();
    assert.ok(compare.hidden && get('comparison').hidden);
    assert.equal(changes.children.length, 0);
    assert.equal(get('comparison-status').textContent, '');
  });

  test(page + ' bounds comparisons and clears results when either draft disappears', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [id, value] of Object.entries(sample)) fill(id, value);
    get('form').requestSubmit();
    const limit = 'Item\n'.repeat(499) + 'End';
    fill('scope-output', limit);
    get('form').requestSubmit();
    const compare = get('compare-scopes');
    const summary = () => get('comparison-status').textContent;
    fill('scope-output', limit + '\nExtra');
    compare.click();
    assert.match(summary(), /500 lines/);
    assert.equal(get('changed-lines').children.length, 0);
    assert.equal(get('scope-output').value, limit + '\nExtra');
    fill('scope-output', limit + ' ');
    compare.click();
    assert.match(summary(), /1 removed · 1 added/);
    get('clear-previous').click();
    assert.ok(compare.hidden);
    assert.equal(summary(), '');
    get('form').requestSubmit();
    compare.click();
    assert.ok(get('changed-lines').children.length > 0);
    fill('client', 'Another project');
    assert.ok(compare.hidden);
    assert.equal(get('changed-lines').children.length, 0);
  });

  test(page + ' shows visible conflict labels and selects the original Markdown', async t => {
    const {get, fill} = await openUi(t, standalone);
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    const draft = get('scope-output');
    const text = '## Not included\n- Style **guide**\n## Deliverables\n- **Style** guide';
    fill('scope-output', text);
    assert.match(get('draft-overlap-message').textContent, /“Style guide”.*line 4.*line 2/);
    for (const [id, expected] of [['select-source', '- **Style** guide'], ['select-exclusion', '- Style **guide**']]) {
      get(id).click();
      assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), expected);
    }
    assert.equal(draft.value, text);
    fill('scope-output', text.replace('**Style**', '**Print**'));
    assert.ok(get('draft-overlap').hidden);
  });

  test(page + ' cycles through conflicting exclusions without changing the draft or the intake', async t => {
    const {get, fill} = await openUi(t, standalone);
    const inputs = {...sample, included: '1. Home page', deliverables: '+ Style guide',
      excluded: ' + HOME page\n12) Style guide\n3. Home page'};
    for (const [key, value] of Object.entries(inputs)) fill(key, value);
    assert.match(get('overlap-message').textContent, /“HOME page”/);
    get('review-exclusion').click();
    const selection = field => field.value.slice(field.selectionStart, field.selectionEnd);
    assert.equal(selection(get('excluded')), ' + HOME page');
    get('form').requestSubmit();
    const draft = get('scope-output');
    const original = scope(inputs);
    const next = get('next-overlap');
    const message = get('draft-overlap-message');
    assert.equal(next.hidden, false);
    assert.match(message.textContent, /1 of 3.*HOME page/);
    next.click();
    assert.match(message.textContent, /2 of 3.*Style guide.*Deliverables/);
    get('select-source').click();
    assert.equal(selection(draft), '- + Style guide');
    get('select-exclusion').click();
    assert.equal(selection(draft), '- 12) Style guide');
    next.click();
    assert.match(message.textContent, /3 of 3.*Home page/);
    get('select-exclusion').click();
    assert.equal(selection(draft), '- 3. Home page');
    next.click();
    assert.match(message.textContent, /1 of 3.*HOME page/);
    assert.equal(draft.value, original);
    next.click();
    fill('scope-output', original.replace('- 3. Home page', '- Other'));
    assert.match(message.textContent, /1 of 2.*HOME page/);
    fill('scope-output', draft.value.replace('- 12) Style guide', '- Other'));
    assert.equal(next.hidden, true);
    get('select-source').click();
    assert.equal(selection(draft), '- 1. Home page');
    fill('scope-output', draft.value.replace('- + HOME page', '- Other'));
    assert.equal(get('draft-overlap').hidden, true);
    assert.equal(message.textContent, '');
    assert.equal(get('excluded').value, inputs.excluded);
  });

  test(page + ' selects both sides of draft conflicts independently of intake and exports', async t => {
    const ui = await openUi(t, standalone);
    const {window, get, fill} = ui;
    const {save, open} = projectFiles(ui);
    for (const [key, value] of Object.entries({...sample, deliverables: 'Style guide'})) fill(key, value);
    get('form').requestSubmit();
    const draft = get('scope-output');
    const warning = get('draft-overlap');
    const message = get('draft-overlap-message');
    assert.equal(warning.hidden, true);
    const edited = draft.value.replace('- Online ordering', '- STYLE guide\n- Home page');
    fill('scope-output', edited);
    assert.equal(get('overlap').hidden, true);
    assert.equal(warning.hidden, false);
    assert.match(message.textContent, /STYLE guide.*Deliverables.*line \d+.*Not included.*line \d+/);
    function select(id) {
      get(id).click();
      assert.equal(window.document.activeElement, draft);
      return draft.value.slice(draft.selectionStart, draft.selectionEnd);
    }
    assert.equal(select('select-source'), '- Style guide');
    assert.equal(select('select-exclusion'), '- STYLE guide');
    assert.equal(draft.value, edited);
    const project = (await save()).text;
    assert.equal((await save('download')).text, edited);
    assert.equal((await save('download-html')).text, renderHtml(edited));
    assert.doesNotMatch(project, /appears under|draft-overlap/);

    fill('scope-output', edited.replace('- STYLE guide', '- Online ordering'));
    assert.match(message.textContent, /Home page.*Included work/);
    assert.equal(select('select-exclusion'), '- Home page');
    assert.equal(draft.selectionStart, draft.value.lastIndexOf('- Home page'));
    fill('scope-output', draft.value.replace('- Home page', '- Landing page'));
    assert.equal(warning.hidden, true);
    assert.equal(message.textContent, '');
    await open(project);
    get('replace-project').click();
    assert.equal(warning.hidden, false);
    assert.equal(select('select-source'), '- Style guide');
    fill('timing', 'May');
    assert.equal(warning.hidden, true);
    assert.equal(message.textContent, '');
    get('form').requestSubmit();
    assert.equal(warning.hidden, true);
    assert.equal(get('previous-output').value, edited);
  });

  test(page + ' selects HTML comments without changing the draft or swallowing text after a stray opener', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    const draft = get('scope-output');
    const first = '<!-- ask the team\nabout delivery -->';
    const second = '<!-- check price -->';
    const example = '~~~html\n<!-- example -->\n~~~';
    const text = '📦 ' + first + second + '\n' + example + '\n<!-- unfinished\nKeep this paragraph.';
    fill('scope-output', text);
    assert.equal(get('comment-review').hidden, false);
    assert.equal(get('comment-count').textContent, '3 possible HTML comments');
    assert.match(draft.getAttribute('aria-describedby'), /comment-count/);
    draft.setSelectionRange(0, 0);
    for (const expected of [first, second, '<!--', first]) {
      get('next-comment').click();
      assert.equal(window.document.activeElement, draft);
      assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), expected);
    }
    assert.equal((await projectFiles(ui).save('download')).text, text);
    fill('scope-output', second);
    assert.equal(get('comment-count').textContent, '1 possible HTML comment');
    fill('scope-output', example);
    assert.equal(get('comment-review').hidden, true);
    assert.equal(get('comment-count').textContent, '');
  });

  test(page + ' warns when a selection omits both comment markers and can block all three share actions', async t => {
    const ui = await openUi(t, standalone);
    const {get, window} = ui;
    const {open, downloads, save} = projectFiles(ui);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    const example = '## Example\n~~~html\n<!-- sample -->\n~~~';
    const draft = ['## Work', 'Logo', '## Notes', '<!--', '## Estimate', 'Internal amount', '## End', '-->', example].join('\n');
    await open(draft, 'scope.md');
    get('replace-project').click();
    const [work, notes, estimate, , code] = await showSections(get);
    work.click();
    estimate.click();
    const warning = get('excerpt-comment');
    assert.ok(!warning.hidden);
    assert.match(warning.textContent, /draft line 5 .*opened on line 4/);
    assert.doesNotMatch(warning.textContent, /Internal|amount|Estimate/);
    assert.equal((await save('excerpt-md')).text, '## Work\nLogo\n\n## Estimate\nInternal amount');
    get('block-comments').click();
    for (const id of ['copy-excerpt', 'excerpt-md', 'excerpt-html']) {
      get(id).click();
      assert.equal(window.document.activeElement, warning);
      assert.match(warning.textContent, /^Sharing blocked.*draft line 5/);
      assert.equal(get('excerpt-status').textContent, '');
    }
    estimate.click();
    notes.click();
    assert.match(warning.textContent, /^Check .*selection line 5/);
    get('copy-excerpt').click();
    assert.match(warning.textContent, /^Sharing blocked/);
    assert.deepEqual(copied, []);
    assert.equal(downloads.length, 1);
    notes.click();
    code.click();
    assert.ok(warning.hidden);
    const clean = '## Work\nLogo\n\n' + example;
    get('copy-excerpt').click();
    assert.deepEqual(copied, [clean]);
    assert.equal((await save('excerpt-html')).text, renderHtml(clean));
  });

  test(page + ' can block draft comments without changing project saves or blocking fenced examples', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, downloads, save} = projectFiles(ui);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    const draft = '## Work\nLogo\n<!-- internal note';
    await open(draft, 'scope.md');
    get('replace-project').click();
    const block = get('block-comments');
    const warning = get('comment-blocked');
    block.click();
    for (const id of ['copy-scope', 'download', 'download-html']) {
      get(id).click();
      assert.equal(window.document.activeElement, warning);
      assert.match(warning.textContent, /^Sharing blocked.*draft line 3/);
      assert.doesNotMatch(warning.textContent, /internal note/);
    }
    assert.deepEqual(copied, []);
    assert.equal(downloads.length, 0);
    const project = (await save()).text;
    assert.equal(JSON.parse(project).draft, draft);
    assert.doesNotMatch(project, /block-comments/);
    block.click();
    assert.ok(warning.hidden);
    assert.equal((await save('download')).text, draft);
    block.click();
    fill('scope-output', '## Example\n~~~\n<!-- example -->\n~~~');
    assert.ok(block.checked && warning.hidden);
    get('copy-scope').click();
    assert.deepEqual(copied, [get('scope-output').value]);
    await open(project);
    get('replace-project').click();
    assert.ok(!block.checked);
  });

  test(page + ' optionally stops draft sharing at the first preset prompt or placeholder and keeps project saves available', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, downloads, save} = projectFiles(ui);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    const prompt = '\\[Agree revision cap\\]';
    const text = '# Scope\n📦 ' + prompt + ' or TBD';
    await open(text, 'scope.md');
    get('replace-project').click();
    const draft = get('scope-output');
    const block = get('block-placeholders');
    const warning = get('placeholder-blocked');
    assert.equal((await save('download')).text, text);
    block.click();
    for (const id of ['copy-scope', 'download', 'download-html']) {
      get(id).click();
      assert.equal(window.document.activeElement, draft);
      assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), prompt);
      assert.match(warning.textContent, /^Sharing blocked.*preset prompt on draft line 2/);
      assert.equal(get('action-status').textContent, '');
    }
    assert.deepEqual(copied, []);
    assert.equal(downloads.length, 1);
    const project = (await save()).text;
    assert.equal(JSON.parse(project).draft, text);
    assert.doesNotMatch(project, /block-placeholders/);
    fill('scope-output', 'TBC\n[List assumptions]');
    assert.ok(warning.hidden);
    get('copy-scope').click();
    assert.match(warning.textContent, /placeholder on draft line 1/);
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), 'TBC');
    assert.deepEqual(copied, []);
    fill('scope-output', 'Two rounds');
    get('copy-scope').click();
    assert.deepEqual(copied, ['Two rounds']);
    assert.ok(block.checked && warning.hidden);
    await open(project);
    get('replace-project').click();
    assert.ok(!block.checked);
    block.click();
    fill('client', 'Example');
    assert.ok(!block.checked);
  });

  test(page + ' highlights only selected unfinished text at its original draft position', async t => {
    const ui = await openUi(t, standalone);
    const {get, window} = ui;
    const {open, downloads, save} = projectFiles(ui);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    const text = '# TBD\n## Work\nLogo\n\n## Timing\n📦 To agree.\n\n## Timing\n📦 To agree.\n## Notes\n[List exclusions]';
    await open(text, 'scope.md');
    get('replace-project').click();
    const draft = get('scope-output');
    const warning = get('placeholder-blocked');
    get('block-placeholders').click();
    const [work, , timing, notes] = await showSections(get);
    work.click();
    notes.click();
    timing.click();
    for (const id of ['copy-excerpt', 'excerpt-md', 'excerpt-html']) {
      get(id).click();
      assert.equal(window.document.activeElement, draft);
      assert.equal(draft.selectionStart, text.lastIndexOf('To agree'));
      assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), 'To agree');
      assert.match(warning.textContent, /placeholder on draft line 9/);
    }
    timing.click();
    assert.ok(warning.hidden);
    get('copy-excerpt').click();
    assert.match(warning.textContent, /preset prompt on draft line 11/);
    assert.equal(draft.value.slice(draft.selectionStart, draft.selectionEnd), '[List exclusions]');
    assert.deepEqual(copied, []);
    assert.equal(downloads.length, 0);
    notes.click();
    get('copy-excerpt').click();
    assert.deepEqual(copied, ['## Work\nLogo']);
    assert.equal((await save('excerpt-html')).text, renderHtml('## Work\nLogo'));
    assert.equal(draft.value, text);
  });

  test(page + ' selects draft placeholders in order, preserving surrounding text', async t => {
    const {window, get, fill} = await openUi(t, standalone);
    for (const [key, value] of Object.entries({...sample, timing: 'TBC', price: 'Fixed fee, travel TBD'})) fill(key, value);
    get('form').requestSubmit();
    const draft = get('scope-output');
    const count = () => get('placeholder-count').textContent;
    const next = () => {
      get('next-placeholder').click();
      assert.equal(window.document.activeElement, draft);
      return draft.value.slice(draft.selectionStart, draft.selectionEnd);
    };
    assert.equal(get('placeholder-review').hidden, false);
    assert.equal(count(), '3 possible placeholders');
    draft.setSelectionRange(0, 0);
    assert.equal(next(), 'TBC');
    const first = draft.selectionStart;
    assert.equal(next(), 'TBC');
    assert.ok(draft.selectionStart > first);
    assert.equal(next(), 'TBD');
    assert.equal(next(), 'TBC');
    assert.equal(draft.selectionStart, first);

    const phrases = ['tBd', 'To  be agreed', 'TO BE CONFIRMED', 'to be decided', 'to be determined', 'To agree'];
    const text = '📦 **tBd**, ' + phrases.slice(1).join(', ') + '.\nTBD2 _TBC étbd TBCé to agree on dates\nto be\nconfirmed';
    fill('scope-output', text);
    assert.equal(count(), '6 possible placeholders');
    draft.setSelectionRange(text.indexOf('To  be'), text.indexOf('To  be'));
    assert.deepEqual(phrases.map(next), [...phrases.slice(1), phrases[0]]);
    assert.equal(draft.value, text);
    fill('scope-output', 'Travel (TBD).');
    assert.equal(count(), '1 possible placeholder');
    assert.equal(next(), 'TBD');
    draft.setRangeText('included');
    draft.dispatchEvent(new window.Event('input', {bubbles: true}));
    assert.equal(draft.value, 'Travel (included).');
    assert.equal(get('placeholder-review').hidden, true);
    assert.equal(count(), '');
  });

  test(page + ' reviews only the current draft across exports and project replacement', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    for (const [key, value] of Object.entries({...sample, change: 'TBD'})) fill(key, value);
    get('form').requestSubmit();
    assert.ok(get('placeholder-review').hidden);
    const edit = 'Delivery date TBC.';
    fill('scope-output', edit);
    const project = await save();
    assert.equal((await save('download')).text, edit);
    assert.equal((await save('download-html')).text, renderHtml(edit));
    fill('goal', 'New goal');
    assert.ok(get('placeholder-review').hidden);
    get('form').requestSubmit();
    assert.equal(get('previous-output').value, edit);
    assert.ok(get('placeholder-review').hidden);
    await open(project.text);
    assert.ok(get('placeholder-review').hidden);
    get('replace-project').click();
    assert.equal(get('placeholder-count').textContent, '1 possible placeholder');
    assert.equal(get('placeholder-review').hidden, false);
    assert.equal((await save()).text, project.text);
  });

  test(`${page} prints only the current edited scope and leaves Markdown unchanged`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save} = projectFiles(ui);
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    fill('scope-output', 'Earlier draft');
    get('form').requestSubmit();
    get('make-change').click();
    const edit = '# Revised scope\n\n## Delivery\n- **Final** artwork\n- Café sign';
    fill('scope-output', edit);
    assert.equal(get('previous-output').value, 'Earlier draft');
    const file = await save('download-html');
    assert.equal(file.name, 'project-scope.html');
    assert.equal(file.text, renderHtml(edit));
    assert.match(file.text, /<li><strong>Final<\/strong> artwork<\/li>/);
    assert.doesNotMatch(file.text, /Earlier draft|Add ordering|Acme Bakery/);
    assert.equal((await save('download')).text, edit);
  });

  test(`${page} exports only the previewed template answers and reopens them as a fresh intake`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    get('template').open = true;
    assert.ok(get('save-template').disabled && get('reuse-included').disabled);
    const inputs = {...sample, ...intake, included: '  Home page\n<em>Contact</em>  ', fee: 'Private quote'};
    for (const [key, value] of Object.entries(inputs)) fill(key, value);
    get('form').requestSubmit();
    fill('scope-output', 'Private draft');
    get('make-change').click();
    const original = await save();
    assert.ok(get('save-template').disabled);
    get('reuse-included').click();
    get('reuse-revisions').click();
    get('reuse-excluded').click();
    get('reuse-excluded').click();
    assert.equal(get('preview-excluded').textContent, '');
    assert.equal(get('preview-included').textContent, inputs.included);
    assert.equal(get('preview-included').querySelector('em'), null);
    const template = await save('save-template');
    assert.equal(template.name, 'scopefirst-template.json');
    const blank = Object.fromEntries(Object.keys(inputs).map(key => [key, '']));
    const expected = {...blank, included: inputs.included, revisions: inputs.revisions};
    assert.deepEqual(JSON.parse(template.text), {format: 'scopefirst', version: 1, fields: expected, draft: null});
    assert.equal((await save()).text, original.text);
    assert.ok(!get('change-result').hidden);
    await open(template.text);
    get('cancel-project').click();
    assert.ok(get('reuse-included').checked);
    assert.equal(get('scope-output').value, 'Private draft');
    await open(template.text);
    get('replace-project').click();
    assert.equal((await save()).text, template.text);
    assert.ok(get('results').hidden && get('save-template').disabled);
    assert.equal(get('preview-included').textContent, '');
    assert.equal(get('question-count').textContent, '8 open');
  });

  test(`${page} fills only previewed blanks and keeps edited wording and change notes`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    const defaults = {
      included: 'Different work', revisions: 'Three rounds', excluded: 'Logo',
      deliverables: '  Online ordering\n<em>Layouts</em>  ', assumptions: 'Copy supplied',
    };
    for (const [id, value] of Object.entries(defaults)) {
      fill(id, value);
      get('reuse-' + id).click();
    }
    const template = await save('save-template');
    const current = {...sample, revisions: 'TBD', deliverables: '   ', assumptions: '',
      timing: '', price: '', fee: 'Private quote'};
    for (const [id, value] of Object.entries(current)) fill(id, value);
    get('form').requestSubmit();
    fill('scope-output', 'Edited outline');
    get('make-change').click();
    await open(template.text);
    assert.ok(!get('template-fill').hidden && !get('fill-blanks').hidden);
    assert.match(get('fill-summary').textContent, /What’s included\?.*Not included.*Revision cap/);
    const preview = get('fill-preview');
    assert.deepEqual([...preview.querySelectorAll('pre')].map(el => el.textContent),
      [defaults.deliverables, defaults.assumptions]);
    assert.equal(preview.querySelector('em'), null);
    assert.equal(get('deliverables').value, '   ');
    assert.equal(get('scope-output').value, 'Edited outline');
    get('fill-blanks').click();
    assert.ok(get('project-confirm').hidden && get('results').hidden && get('change-result').hidden);
    assert.equal(preview.textContent, '');
    assert.equal(get('previous-output').value, 'Edited outline');
    assert.equal(get('question-count').textContent, '3 open');
    assert.ok(!get('overlap').hidden);
    const applied = await save();
    assert.deepEqual(JSON.parse(applied.text).fields, {...current,
      deliverables: defaults.deliverables, assumptions: defaults.assumptions});
    assert.equal(JSON.parse(applied.text).draft, null);
    get('form').requestSubmit();
    assert.match(get('scope-output').value, /Copy supplied/);
    assert.doesNotMatch(get('scope-output').value, /Private quote|Different work|Three rounds/);
    await open(template.text);
    assert.match(get('fill-summary').textContent, /No matching blanks/);
    assert.ok(get('fill-blanks').hidden);
    get('fill-blanks').click();
    assert.ok(!get('results').hidden);
  });

  test(`${page} drops canceled or stale fills and excludes projects with other data`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    const template = JSON.parse((await save()).text);
    template.fields.included = 'Standard work';
    template.fields.revisions = 'Two rounds';
    for (const extra of [{client: 'Another client'}, {change: 'Private note'}, {price: 'TBD'}]) {
      await open(JSON.stringify({...template, fields: {...template.fields, ...extra}}));
      assert.ok(!get('project-confirm').hidden && get('template-fill').hidden);
      get('fill-blanks').click();
      assert.equal(get('included').value, '');
    }
    await open(JSON.stringify({...template, draft: 'Saved draft'}));
    assert.ok(get('template-fill').hidden);
    await open(JSON.stringify(template));
    get('cancel-project').click();
    assert.equal(get('fill-preview').textContent, '');
    get('fill-blanks').click();
    assert.equal(get('included').value, '');
    await open(JSON.stringify(template));
    fill('revisions', 'One round');
    assert.ok(get('project-confirm').hidden);
    get('fill-blanks').click();
    get('replace-project').click();
    assert.equal(get('included').value, '');
    await open(JSON.stringify(template));
    get('fill-blanks').click();
    assert.equal(get('included').value, 'Standard work');
    assert.equal(get('revisions').value, 'One round');
  });

  test(`${page} requires fresh template selections after edits and enforces the project file limit`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {downloads} = projectFiles(ui);
    const button = get('save-template');
    fill('assumptions', '  \n ');
    assert.ok(get('reuse-assumptions').disabled);
    fill('assumptions', 'Copy supplied');
    fill('deliverables', 'Page designs');
    get('reuse-assumptions').click();
    get('reuse-deliverables').click();
    fill('deliverables', 'Revised designs');
    assert.ok(!get('reuse-deliverables').checked && get('reuse-assumptions').checked);
    assert.equal(get('preview-deliverables').textContent, '');
    for (const id of ['client', 'provider', 'project']) {
      fill(id, 'Another name');
      assert.ok(button.disabled && !get('reuse-assumptions').checked);
      assert.equal(get('preview-assumptions').textContent, '');
      get('reuse-assumptions').click();
    }
    fill('assumptions', 'é'.repeat(1024 * 1024));
    get('reuse-assumptions').click();
    button.click();
    assert.match(get('template-status').textContent, /2 MiB/);
    assert.equal(downloads.length, 0);
  });

  test(`${page} selects overlapping exclusions one at a time and keeps warnings local`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, open} = projectFiles(ui);
    const warning = get('overlap');
    const message = get('overlap-message');
    const excluded = get('excluded');
    const details = excluded.closest('details');
    const inputs = {...sample, deliverables: '<em>Logo</em>', excluded: 'Print\n - HOME page \n<em>Logo</em>'};
    for (const [key, value] of Object.entries(inputs)) fill(key, value);
    assert.ok(!warning.hidden && !details.open);
    assert.match(message.textContent, /HOME page.*What’s included/);
    assert.doesNotMatch(message.textContent, /Logo/);
    get('review-exclusion').click();
    assert.ok(details.open);
    assert.equal(window.document.activeElement, excluded);
    assert.equal(excluded.value.slice(excluded.selectionStart, excluded.selectionEnd), ' - HOME page ');
    assert.equal(excluded.value, inputs.excluded);
    fill('included', 'Contact page');
    assert.match(message.textContent, /<em>Logo<\/em>.*Deliverables/);
    assert.equal(message.querySelector('em'), null);
    get('form').requestSubmit();
    assert.equal(get('scope-output').value, scope({...inputs, included: 'Contact page'}));
    const file = await save();
    for (const output of [file, await save('download'), await save('download-html')]) {
      assert.doesNotMatch(output.text, /appears under/);
    }
    fill('deliverables', 'Brand guide');
    assert.ok(warning.hidden);
    const clean = await save();
    await open(file.text);
    assert.ok(warning.hidden);
    get('replace-project').click();
    assert.ok(!warning.hidden);
    assert.match(message.textContent, /Logo/);
    await open(clean.text);
    get('replace-project').click();
    assert.ok(warning.hidden);
    assert.equal(message.textContent, '');
  });

  test(`${page} keeps edited wording available through repeated intake changes without exporting it`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save} = projectFiles(ui);
    const previous = get('previous');
    const output = get('previous-output');
    const create = () => get('form').requestSubmit();
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    create();
    fill('timing', 'April');
    assert.ok(previous.hidden);
    create();
    const edited = get('scope-output').value + '\n  Handoff by noon <em>local time</em>  ';
    fill('scope-output', edited);
    fill('timing', 'May');
    fill('included', '');
    create();
    assert.match(get('form-status').textContent, /required/);
    assert.ok(get('results').hidden);
    assert.ok(!previous.hidden && previous.open && output.readOnly);
    assert.equal(output.value, edited);
    assert.doesNotMatch((await save()).text, /Handoff by noon/);
    fill('included', 'Landing page');
    create();
    fill('timing', 'June');
    create();
    assert.equal(output.value, edited);
    assert.match(get('scope-output').value, /June/);
    for (const id of ['save-project', 'download', 'download-html']) {
      const {text} = await save(id);
      assert.match(text, /June/);
      assert.doesNotMatch(text, /Handoff by noon|April/);
    }
    get('copy-previous').click();
    assert.equal(output.selectionEnd - output.selectionStart, edited.length);
    let copied;
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
    get('copy-previous').click();
    assert.equal(copied, edited);
    get('copy-scope').click();
    assert.equal(copied, get('scope-output').value);
    fill('scope-output', 'Updated wording');
    create();
    assert.equal(output.value, 'Updated wording');
    get('clear-previous').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(previous.hidden);
    assert.equal(output.value, '');
    assert.equal(get('previous-status').textContent, '');
    assert.match(get('scope-output').value, /June/);
  });

  test(page + ' resumes earlier wording with an incomplete intake and cancels a pending replacement', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {open, save, downloads} = projectFiles(ui);
    const draft = '## Delivery\n  Send 📦 by Friday  \n';
    await open(draft, 'draft.md');
    get('replace-project').click();
    fill('required-titles', 'Delivery\nTiming');
    fill('impact', 'Private estimate');
    fill('timing', 'Monday');
    assert.ok(get('results').hidden);
    await open('Unrelated scope', 'other.md');
    assert.equal(get('resume-previous').textContent, 'Resume editing');
    get('resume-previous').click();
    assert.ok(get('project-confirm').hidden && get('previous').hidden);
    get('replace-project').click();
    assert.equal(get('previous-output').value, '');
    assert.equal(get('scope-output').value, draft);
    assert.equal(window.document.activeElement, get('scope-output'));
    assert.equal(get('scope-output').selectionStart, 0);
    assert.ok(get('compare-intake').hidden);
    assert.match(get('required-findings').textContent, /Missing · Timing/);
    assert.equal(downloads.length, 0);
    checkUnsaved(ui, 'Unsaved project');
    const project = JSON.parse((await save()).text);
    assert.equal(project.draft, draft);
    assert.equal(project.fields.timing, 'Monday');
    assert.equal(project.fields.impact, 'Private estimate');
    assert.equal((await save('download')).text, draft);
    checkUnsaved(ui, '');
  });

  test(page + ' swaps both drafts, refreshes comparisons and keeps separate download reminders', async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save} = projectFiles(ui);
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    const earlier = '## Timing\nFriday\n';
    fill('scope-output', earlier);
    fill('timing', 'Monday');
    get('form').requestSubmit();
    const generated = get('scope-output').value;
    await save();
    checkUnsaved(ui, 'Unsaved previous scope');
    get('compare-scopes').click();
    get('compare-intake').click();
    (await showSections(get))[0].click();
    const swap = get('resume-previous');
    assert.equal(swap.textContent, 'Swap drafts');
    swap.click();
    assert.equal(get('scope-output').value, earlier);
    assert.equal(get('previous-output').value, generated);
    assert.ok(get('comparison').hidden && get('saved-output').hidden);
    assert.equal(get('excerpt-output').value, '');
    checkUnsaved(ui, 'Unsaved project');
    get('compare-intake').click();
    assert.equal(get('saved-output').value, generated);
    swap.click();
    checkUnsaved(ui, 'Unsaved previous scope');
    get('form').requestSubmit();
    assert.equal((await save('download-previous')).text, earlier);
    checkUnsaved(ui, '');
    swap.click();
    checkUnsaved(ui, 'Unsaved project');
    swap.click();
    checkUnsaved(ui, '');
    fill('scope-output', 'Second manual draft');
    swap.click();
    checkUnsaved(ui, 'Unsaved project and previous scope');
    assert.equal(get('previous-output').value, 'Second manual draft');
    assert.doesNotMatch((await save()).text, /Second manual draft/);
    swap.click();
    assert.equal(get('scope-output').value, 'Second manual draft');
    checkUnsaved(ui, 'Unsaved project');
    fill('client', 'Another client');
    swap.click();
    assert.ok(get('previous').hidden && get('results').hidden);
    assert.equal(get('scope-output').value, '');
  });

  test(`${page} isolates earlier drafts when opening projects and changing names`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    fill('scope-output', 'Saved wording');
    const file = await save();
    fill('scope-output', 'Later wording');
    fill('timing', 'May');
    await open(file.text);
    get('cancel-project').click();
    assert.equal(get('previous-output').value, 'Later wording');
    await open(file.text);
    get('replace-project').click();
    assert.ok(get('previous').hidden);
    assert.equal(get('previous-output').value, '');
    fill('price', 'Fixed fee');
    assert.equal(get('previous-output').value, 'Saved wording');
    for (const key of ['client', 'provider', 'project']) {
      get('form').requestSubmit();
      fill('scope-output', 'Revised wording');
      fill(key, 'New name');
      assert.ok(get('previous').hidden && get('results').hidden);
      assert.equal(get('previous-output').value, '');
      assert.equal(get('scope-output').value, '');
    }
  });

  test(`client questions in the ${page} work before scope creation`, async t => {
    const {window, get, fill} = await openUi(t, standalone);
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

  test(`${page} copies a numbered subset of questions without disturbing edited work`, async t => {
    const ui = await openUi(t, standalone);
    const {window, get, fill} = ui;
    const {save, open} = projectFiles(ui);
    for (const [key, value] of Object.entries({...sample, price: 'TBD'})) fill(key, value);
    get('form').requestSubmit();
    fill('scope-output', 'Edited draft');
    const saved = await save();
    const output = get('question-output');
    const original = output.value;
    const picker = get('question-picker');
    picker.closest('.questions').open = picker.open = true;
    const boxes = [...get('question-options').querySelectorAll('input')].filter(box => !box.parentElement.hidden);
    assert.equal(boxes.length, 4);
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {value: {writeText: async text => copied.push(text)}});
    get('clear-questions').click();
    assert.equal(output.value, '');
    assert.ok(output.hidden && get('copy-questions').hidden);
    assert.match(get('question-status').textContent, /Choose at least one/);
    get('copy-questions').click();
    boxes[1].click();
    boxes[0].click();
    const expected = '1. What files or finished work do you need at handoff?\n2. Which deadlines or milestones should we plan around?';
    assert.equal(output.value, expected);
    assert.equal(get('question-count').textContent, '4 open');
    assert.equal(get('question-selection').textContent, '2 selected');
    get('copy-questions').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(copied, [expected]);
    assert.equal(get('scope-output').value, 'Edited draft');
    assert.ok(!get('results').hidden && get('previous').hidden);
    assert.equal((await save()).text, saved.text);
    await open(saved.text);
    get('replace-project').click();
    assert.equal(output.value, original);
    assert.ok(!picker.open);
  });

  test(`${page} keeps newly opened topics out of a custom question list`, async t => {
    const {get, fill} = await openUi(t, standalone);
    const output = get('question-output');
    const budget = [...get('question-options').querySelectorAll('label')]
      .find(label => label.textContent.includes('budget')).querySelector('input');
    budget.click();
    fill('goal', 'Show hours');
    fill('goal', '');
    assert.doesNotMatch(output.value, /budget|Who is this project for/);
    assert.match(output.value, /^1\. What work should we include/);
    assert.equal(get('question-selection').textContent, '8 selected');
    get('all-questions').click();
    fill('price', 'Fixed');
    assert.ok(!budget.checked && budget.parentElement.hidden);
    fill('price', 'TBC');
    assert.ok(budget.checked && !budget.parentElement.hidden);
    get('clear-questions').click();
    fill('client', 'Another sample');
    assert.equal(output.value.split('\n').length, 10);
    assert.equal(get('question-selection').textContent, 'All open');
  });

  test(`${page} describes the privacy of project files beside Save project`, async t => {
    const {get} = await openUi(t, standalone);
    const button = get('save-project');
    const note = get(button.getAttribute('aria-describedby'));
    assert.ok(note && note === button.previousElementSibling);
    assert.equal(note.hidden, false);
    assert.match(note.textContent, /private change notes in plain text/i);
    assert.match(note.textContent, /store .*client document/i);
  });

  test(`${page} resumes an incomplete intake only after confirmation`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open} = projectFiles(ui);
    fill('goal', '  Show hours\nAnd directions  ');
    const file = await save();
    assert.equal(file.name, 'scopefirst-project.json');
    assert.match(file.type, /^application\/json/);
    assert.equal(JSON.parse(file.text).draft, null);
    for (const [key, value] of Object.entries(sample)) fill(key, value);
    get('form').requestSubmit();
    get('make-change').click();
    const original = get('scope-output').value;
    await open(file.text);
    assert.equal(get('project-confirm').hidden, false);
    assert.equal(get('client').value, sample.client);
    get('cancel-project').click();
    get('replace-project').click();
    assert.equal(get('scope-output').value, original);
    assert.equal(get('change-result').hidden, false);
    await open(file.text);
    get('replace-project').click();
    assert.equal(get('client').value, '');
    assert.equal(get('goal').value, '  Show hours\nAnd directions  ');
    assert.equal(get('question-count').textContent, '9 open');
    assert.equal(get('results').hidden, true);
    assert.equal(get('scope-output').value, '');
    assert.equal(get('change').value, '');
    assert.equal(get('change-output').value, '');
    assert.equal((await save()).text, file.text);
  });

  test(`${page} restores manual scope edits and keeps change notes out of scope exports`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill, window} = ui;
    const {save, open} = projectFiles(ui);
    const inputs = {...sample, ...intake, fee: 'Discuss separately'};
    for (const [key, value] of Object.entries(inputs)) fill(key, value);
    get('form').requestSubmit();
    get('make-change').click();
    const edit = 'Final outline — café\n<em>Two pages</em>';
    fill('scope-output', edit);
    const file = await save();
    assert.deepEqual(JSON.parse(file.text).fields, inputs);
    assert.doesNotMatch(file.text, /Subject: Proposed project change/);
    fill('price', 'TBD');
    const partial = await save();
    assert.equal(JSON.parse(partial.text).draft, null);
    fill('fee', 'Other fee');
    await open(file.text);
    assert.ok(get('project-status').textContent.includes(inputs.project));
    get('replace-project').click();
    assert.equal(get('results').hidden, false);
    assert.equal(get('change-result').hidden, true);
    assert.equal(get('question-count').textContent, '0 open');
    assert.equal(get('scope-output').value, edit);
    assert.equal(window.document.querySelector('#results em'), null);
    assert.equal((await save('download')).text, edit);
    const html = (await save('download-html')).text;
    assert.match(html, /&lt;em&gt;Two pages&lt;\/em&gt;/);
    assert.doesNotMatch(html, /Discuss separately|Add ordering/);
    get('make-change').click();
    assert.match(get('change-output').value, /Discuss separately/);
    assert.equal((await save()).text, file.text);
  });

  test(`${page} rejects invalid files without partially applying them`, async t => {
    const ui = await openUi(t, standalone);
    const {get, fill} = ui;
    const {save, open, downloads} = projectFiles(ui);
    const project = JSON.parse((await save()).text);
    fill('client', 'Keep this');
    for (const invalid of [
      '{', 'null', '[]', JSON.stringify({...project, version: 2}),
      JSON.stringify({...project, format: 'other'}), JSON.stringify({...project, draft: 7}),
      ...[{}, {...project.fields, fee: null}, {...project.fields, extra: ''},
        {...project.fields, project: 'x'.repeat(121)}, {...project.fields, timing: 'a\nb'}
      ].map(fields => JSON.stringify({...project, fields})),
    ]) {
      await open(invalid);
      assert.match(get('project-status').textContent, /valid Scopefirst/);
      assert.equal(get('project-confirm').hidden, true);
      assert.equal(get('client').value, 'Keep this');
    }
    const large = 'é'.repeat(1024 * 1024 + 1);
    await open(large);
    assert.match(get('project-status').textContent, /2 MiB/);
    fill('included', large);
    get('save-project').click();
    assert.equal(downloads.length, 1);
    assert.match(get('project-status').textContent, /2 MiB/);
  });
}

test('project field rules match the offline form', async t => {
  const {projectSpec} = await import('../dist/core.js');
  const {fields, identityFields, multiLine} = projectSpec();
  const {get} = await openUi(t, false);
  for (const field of fields) {
    assert.equal(get(field).tagName, multiLine.includes(field) ? 'TEXTAREA' : 'INPUT', field);
    assert.equal(get(field).getAttribute('maxlength'), identityFields.includes(field) ? '120' : null, field);
  }
});

test('CLI questions matches the offline list before a draft exists and filters in intake order', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-questions-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const ui = await openUi(t, true);
  const {save} = projectFiles(ui);
  const input = path.join(temp, 'project.json');
  const output = path.join(temp, 'questions.txt');
  const fields = {...intake, client: 'Synthetic client', change: 'Internal note', assets: '  ',
    price: 'TBC.', timing: 'To be confirmed', revisions: 'N/A', assumptions: 'Copy TBD'};
  for (const [id, value] of Object.entries(fields)) ui.fill(id, value);
  const {text} = await save();
  assert.equal(JSON.parse(text).draft, null);
  fs.writeFileSync(input, text);
  const args = ['questions', '--project', input];
  const all = run(...args);
  assert.equal(all.status, 0, all.stderr);
  assert.equal(all.stdout, ui.get('question-output').value + '\n');
  assert.match(all.stdout, /3\. What budget/);
  const selected = [...args, '--topic', 'TIMING', '--topic', 'revisions', '--topic', ' assets '];
  const expected = [
    {topic: 'assets', question: 'Which materials are ready, and who will supply the rest?'},
    {topic: 'timing', question: 'Which deadlines or milestones should we plan around?'},
  ];
  const result = run(...selected, '--format', 'json');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {questions: expected});
  const write = run(...selected, '--out', output);
  assert.equal(write.status, 0, write.stderr);
  assert.equal(run(...args, '--out', output).status, 2);
  assert.equal(fs.readFileSync(output, 'utf8'), `1. ${expected[0].question}\n2. ${expected[1].question}\n`);
  assert.equal(fs.readFileSync(input, 'utf8'), text);
});

test('CLI questions ignores draft wording and handles answered selections without a client-facing message', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-answered-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const ui = await openUi(t, true);
  for (const [id, value] of Object.entries({...sample, ...intake, price: 'TBD'})) ui.fill(id, value);
  ui.get('form').requestSubmit();
  ui.fill('scope-output', '## Budget or price\nInternal estimate\n## Timing\nTBD');
  const input = path.join(temp, 'project.json');
  const output = path.join(temp, 'empty.txt');
  fs.writeFileSync(input, (await projectFiles(ui).save()).text);
  const args = ['questions', '--project', input];
  assert.equal(run(...args).stdout, '1. What budget range should we plan for?\n');
  const answered = [...args, '--topic', 'timing'];
  const result = run(...answered, '--out', output);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /No open questions/);
  assert.equal(fs.existsSync(output), false);
  assert.deepEqual(JSON.parse(run(...answered, '--format', 'json').stdout), {questions: []});
});

test('CLI questions rejects invalid topics, options and projects before writing anything', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-topics-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'project.json');
  const output = path.join(temp, 'questions.txt');
  fs.writeFileSync(input, (await projectFiles(await openUi(t, true)).save()).text);
  const args = ['questions', '--project', input, '--out', output];
  for (const extra of [
    ['--topic', 'assets', '--topic', 'Internal note'], ['--topic', 'fee'],
    ['--topic', 'price', '--topic', ' PRICE '], ['--topic'], ['--format', 'html'],
    ['--project', input], ['--markdown', input],
  ]) {
    const result = run(...args, ...extra);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /Internal note/);
    assert.equal(fs.existsSync(output), false);
  }
  assert.match(run('questions').stderr, /--project is required/);
  fs.writeFileSync(input, '{"draft":"Internal note"}');
  const invalid = run(...args);
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /valid Scopefirst/);
  assert.doesNotMatch(invalid.stderr, /Internal note/);
  assert.equal(fs.existsSync(output), false);
});

test('CLI sections lists only heading metadata and locates the requested excerpt in a saved draft', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-sections-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const md = path.join(temp, 'scope.md');
  const project = path.join(temp, 'saved.json');
  const draft = [
    '# Internal', '## Timing', 'First estimate', ' ', '## Work', '### Details',
    '~~~md', '## Example', '~~~', '  ## TIMING  ', 'Friday', '# Appendix', 'Internal notes', '## Empty', '',
  ];
  fs.writeFileSync(md, draft.join('\r\n'));
  const ui = await openUi(t, true);
  for (const [id, value] of Object.entries(sample)) ui.fill(id, value);
  ui.get('form').requestSubmit();
  ui.fill('scope-output', draft.join('\n'));
  fs.writeFileSync(project, (await projectFiles(ui).save()).text);

  const text = run('sections', '--markdown', md);
  assert.equal(text.status, 0, text.stderr);
  assert.equal(text.stdout, 'Lines 2–3 — "Timing" (repeated)\nLines 5–9 — "Work"\n'
    + 'Lines 10–11 — "TIMING" (repeated)\nLine 14 — "Empty"\n');
  const json = run('sections', '--project', project, '--format', 'json');
  assert.equal(json.status, 0, json.stderr);
  const report = JSON.parse(json.stdout);
  assert.deepEqual(report, {sections: [
    {line: 2, lastLine: 3, title: 'Timing', repeated: true},
    {line: 5, lastLine: 9, title: 'Work', repeated: false},
    {line: 10, lastLine: 11, title: 'TIMING', repeated: true},
    {line: 14, lastLine: 14, title: 'Empty', repeated: false},
  ]});
  const {line, title} = report.sections[2];
  const excerpt = run('excerpt', '--project', project, '--section-at', String(line), title);
  assert.equal(excerpt.status, 0, excerpt.stderr);
  assert.equal(excerpt.stdout, '  ## TIMING  \nFriday');
});

test('CLI sections distinguishes a draft with no sections from invalid input without partial output', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-list-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const md = path.join(temp, 'scope.md');
  const args = ['sections', '--markdown', md];
  fs.writeFileSync(md, '# Title\n##\n### Detail');
  const empty = run(...args, '--format', 'json');
  assert.equal(empty.status, 0, empty.stderr);
  assert.deepEqual(JSON.parse(empty.stdout), {sections: []});
  assert.equal(run(...args).stdout, 'No named ## sections.\n');
  for (const draft of ['  ', '## Internal\n\0', '## Internal\n~~~', '## Internal\n'.repeat(101)]) {
    fs.writeFileSync(md, draft);
    const result = run(...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /Internal/);
  }
  fs.writeFileSync(md, '## Work');
  for (const options of [['--project', md], ['--format', 'html'], ['--section', 'Work']]) {
    const result = run(...args, ...options);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});

test('CLI excerpt matches the offline selection for Markdown and saved projects', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-excerpt-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const ui = await openUi(t, true);
  const {save} = projectFiles(ui);
  for (const [id, value] of Object.entries({...sample, price: 'Internal estimate'})) ui.fill(id, value);
  ui.get('form').requestSubmit();
  const work = '## Included work\n- Edited page\n### Example\n~~~md\n## Timing\n<sample>\n~~~';
  const draft = ['# Private title', work, ' ', '## Budget', 'Internal estimate',
    '## Timing', 'Friday  ', '# Appendix', 'Private notes'].join('\n');
  ui.fill('scope-output', draft);
  const boxes = await showSections(ui.get);
  boxes[0].click();
  boxes[2].click();
  const expected = work + '\n\n## Timing\nFriday  ';
  assert.equal((await save('excerpt-md')).text, expected);
  const md = path.join(temp, 'scope.md');
  const project = path.join(temp, 'project.json');
  const output = path.join(temp, 'selection.html');
  fs.writeFileSync(md, draft.replaceAll('\n', '\r\n'));
  fs.writeFileSync(project, (await save()).text);
  const selection = ['--section', ' timing ', '--section', 'INCLUDED WORK'];
  const preview = run('excerpt', '--markdown', md, ...selection);
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(preview.stdout, expected);
  const args = ['excerpt', '--project', project, ...selection, '--format', 'html', '--out', output];
  const html = run(...args);
  assert.equal(html.status, 0, html.stderr);
  const content = fs.readFileSync(output, 'utf8');
  assert.equal(content, (await save('excerpt-html')).text);
  assert.doesNotMatch(content, /Private|Budget|Internal estimate|Acme Bakery|Add ordering/);
  assert.equal(run(...args).status, 2);
  assert.equal(fs.readFileSync(output, 'utf8'), content);
  assert.match(run('excerpt', '--markdown', project, ...selection).stderr, /Use --project/);
});

test('CLI excerpt selects repeated headings by draft line and title in the same order as the offline picker', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-lines-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const md = path.join(temp, 'scope.md');
  const project = path.join(temp, 'saved.json');
  const ui = await openUi(t, true);
  const {save} = projectFiles(ui);
  for (const [id, value] of Object.entries(sample)) ui.fill(id, value);
  ui.get('form').requestSubmit();
  const draft = [
    '# Internal', '## Timing', 'Private estimate', '## Deliverables', 'Preview',
    '~~~md', '## Timing', '~~~', '', '  ## TIMING', 'Friday', '# Notes', 'Internal details',
  ].join('\n');
  ui.fill('scope-output', draft);
  const boxes = await showSections(ui.get);
  boxes[1].click();
  boxes[2].click();
  fs.writeFileSync(md, draft.replaceAll('\n', '\r\n'));
  fs.writeFileSync(project, (await save()).text);
  const selection = ['--section-at', '10', ' Timing ', '--section', 'Deliverables'];
  const preview = run('excerpt', '--markdown', md, ...selection);
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(preview.stdout, (await save('excerpt-md')).text);
  assert.doesNotMatch(preview.stdout, /Private|Internal/);
  const html = run('excerpt', '--project', project, ...selection, '--format', 'html');
  assert.equal(html.status, 0, html.stderr);
  assert.equal(html.stdout, (await save('excerpt-html')).text);
  assert.doesNotMatch(html.stdout, /Private|Internal|Acme Bakery|Add ordering/);
  const both = run('excerpt', '--markdown', md, '--section-at', '10', 'Timing', '--section-at', '2', 'TIMING');
  assert.equal(both.status, 0, both.stderr);
  assert.equal(both.stdout, '## Timing\nPrivate estimate\n\n  ## TIMING\nFriday');
});

test('CLI excerpt refuses stale, fenced, duplicate and invalid line selections before writing anything', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-line-errors-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'scope.md');
  const output = path.join(temp, 'selection.md');
  fs.writeFileSync(input, '## Work\nPrivate wording\n~~~\n## Timing\n~~~\n## Budget\nInternal\n## Timing\nFriday');
  const args = ['excerpt', '--markdown', input, '--section', 'Work', '--section-at'];
  for (const [options, message] of [
    [['4', 'Timing'], /no matching ## heading on line 4/],
    [['6', 'Timing'], /no matching ## heading on line 6/],
    [['99', 'Private heading'], /no matching ## heading on line 99/],
    [['1', 'Work'], /selected by both/],
    [['8', 'Timing', '--section-at', '8', 'Timing'], /repeats line/],
    [['8'], /heading title/],
    [['8', '  '], /heading title/],
    [['8', 'Timing\nPrivate'], /heading title/],
    ...['0', '-1', '1.5', '8e0', '9007199254740993'].map(value => [[value, 'Timing'], /positive whole/]),
  ]) {
    const result = run(...args, ...options, '--out', output);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /Private|Work|Timing|Budget|Internal/i);
    assert.equal(fs.existsSync(output), false);
  }
  const stale = run(...args, '6', 'Timing');
  assert.equal(stale.status, 2);
  assert.equal(stale.stdout, '');
});

test('CLI excerpt rejects incomplete or ambiguous selections without leaking a partial draft', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-selection-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'scope.md');
  const output = path.join(temp, 'excerpt.md');
  const draft = '## Work\nPrivate wording\n## Price\nFirst\n## PRICE\nSecond';
  const work = ['--section', 'Work'];
  for (const [source, options, message] of [
    [draft, [], /at least one --section/],
    [draft, ['--section', '  '], /heading title/],
    [draft, [...work, '--section', 'work'], /repeats/],
    [draft, [...work, '--section', 'Private heading'], /#2 has no matching/],
    [draft, [...work, '--section', 'Price'], /#2 matches multiple headings on lines 3, 5.*--section-at LINE TITLE/],
    [draft, [...work, '--project', input], /exactly one/],
    [draft, [...work, '--markdown', input], /Invalid option/],
    [draft, [...work, '--format', 'pdf'], /md or html/],
    [draft + '\n~~~\n## More', work, /code block.*line 7/],
    [draft + '\n## Other'.repeat(98), work, /100 sections/],
    [draft + '\0', work, /text draft/],
  ]) {
    fs.writeFileSync(input, source);
    const result = run('excerpt', '--markdown', input, ...options, '--out', output);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /Private|Work|Price/i);
    assert.equal(fs.existsSync(output), false);
  }
  fs.writeFileSync(input, draft);
  const result = run('excerpt', '--markdown', input, ...work, '--section', 'Missing');
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(run('export', '--project', input, ...work).stderr, /Invalid option/);
});

test('CLI review checks saved names alongside a phrase list without quoting either source', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-names-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const earlier = path.join(temp, 'earlier.json');
  const file = path.join(temp, 'draft.md');
  const list = path.join(temp, 'terms.txt');
  const ui = await openUi(t, true);
  for (const [id, value] of Object.entries({...sample, client: 'Old Café', project: '[Site_2]'})) ui.fill(id, value);
  const saved = (await projectFiles(ui).save()).text;
  assert.equal(JSON.parse(saved).draft, null);
  fs.writeFileSync(earlier, saved);
  fs.writeFileSync(list, 'Unused\n\nInternal');
  const draft = ['## **OLD**  Cafe\u0301', 'Internal Old Café \\[Site\\_2\\]', '~~~',
    '**Old** Café', '[Site_2]', '~~~', sample.provider, sample.impact].join('\r\n');
  fs.writeFileSync(file, draft);
  const args = ['review', '--markdown', file, '--avoid-project', earlier, '--avoid-terms', list];
  const report = run(...args, '--format', 'json');
  assert.equal(report.status, 1, report.stderr);
  assert.equal(report.stderr, '');
  assert.deepEqual(JSON.parse(report.stdout), {findings: [
    {kind: 'avoided-name', line: 1, fields: ['client']},
    {kind: 'avoided-term', line: 2, termLines: [3]},
    {kind: 'avoided-name', line: 2, fields: ['client', 'project']},
    {kind: 'avoided-name', line: 5, fields: ['project']},
  ]});
  const text = run(...args);
  assert.equal(text.status, 1);
  assert.match(text.stdout, /Line 2 — Matches --avoid-project client and project names/);
  assert.doesNotMatch(text.stdout + text.stderr, /Café|Site|Internal|Northwind|earlier\.json/i);
  assert.equal(fs.readFileSync(earlier, 'utf8'), saved);
  assert.equal(fs.readFileSync(file, 'utf8'), draft);
});

test('CLI blocks old names before export or messaging and checks only the selected excerpt', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-block-names-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const earlier = path.join(temp, 'earlier.json');
  const current = path.join(temp, 'current.json');
  const output = path.join(temp, 'scope.html');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  project.fields.project = 'Old site';
  project.draft = 'New designs';
  fs.writeFileSync(earlier, JSON.stringify(project));
  project.fields.project = 'New site';
  project.draft = '## Work\nNew designs\n## Notes\nOld **site**';
  fs.writeFileSync(current, JSON.stringify(project));
  const check = ['--avoid-project', earlier];
  const args = ['--project', current, ...check];
  for (const command of [['export'], ['excerpt', '--section', 'Notes']]) {
    const result = run(...command, ...args, '--format', 'html', '--out', output);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'Export blocked. Line 4 — Matches --avoid-project project name\n');
    assert.equal(fs.existsSync(output), false);
  }
  const clean = run('excerpt', ...args, '--section', 'Work');
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout, '## Work\nNew designs');
  const message = run('change', '--client', sample.client, '--agency', sample.provider,
    '--item', sample.change, '--impact', 'Update old site', ...check);
  assert.equal(message.status, 1);
  assert.equal(message.stdout, '');
  assert.equal(message.stderr, 'Message blocked. Line 11 — Matches --avoid-project project name\n');
});

test('CLI deduplicates saved names and refuses absent, invalid or misrouted project data', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-bad-names-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const earlier = path.join(temp, 'earlier.json');
  const file = path.join(temp, 'scope.md');
  const output = path.join(temp, 'out.md');
  fs.writeFileSync(file, '## Work\nNew designs');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  const args = ['excerpt', '--markdown', file, '--section', 'Work', '--out', output];
  for (const source of [JSON.stringify(project), '{"client":"Private"}', Buffer.from([0xff]), 'x'.repeat(2 ** 21 + 1)]) {
    fs.writeFileSync(earlier, source);
    const result = run(...args, '--avoid-project', earlier);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /Private|New designs/);
    assert.equal(fs.existsSync(output), false);
  }
  project.fields.client = 'Old site';
  project.fields.project = 'OLD   SITE';
  fs.writeFileSync(earlier, JSON.stringify(project));
  const wrong = run(...args, '--avoid-terms', earlier);
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /Use --avoid-project/);
  assert.equal(fs.existsSync(output), false);
  const clean = run('review', '--markdown', file, '--avoid-project', earlier);
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /Checked 1 saved name\./);
});

test('CLI change checks the complete message before writing any text', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-checked-change-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const terms = path.join(temp, 'terms.txt');
  const args = ['change', '--client', sample.client, '--agency', sample.provider,
    '--item', sample.change, '--impact', sample.impact, '--fee', '[id_7] OLD Café'];
  const checked = () => run(...args, '--avoid-terms', terms);
  fs.writeFileSync(terms, 'Unused');
  const clean = checked();
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout, run(...args).stdout);
  for (const [list, expected] of [
    ['Old   Cafe\u0301\n\n[id_7]\nNorthwind', 'Line 15 — Matches --avoid-terms lines 1, 3'],
    ['Northwind', 'Line 20 — Matches --avoid-terms line 1'],
    ['Acme Bakery', 'Line 3 — Matches --avoid-terms line 1'],
  ]) {
    fs.writeFileSync(terms, list);
    const blocked = checked();
    assert.equal(blocked.status, 1);
    assert.equal(blocked.stdout, '');
    assert.equal(blocked.stderr, 'Message blocked. ' + expected + '\n');
  }
  fs.writeFileSync(terms, '\n');
  const invalid = checked();
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /at least one phrase/);
});

test('CLI review counts HTML comments by opening line without quoting notes or flagging fenced examples', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-comments-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'scope.md');
  const draft = [
    '## Work', 'A <!-- first private note --> B <!-- confidential', 'second line -->',
    '````html', '```', '<!-- example -->', '````', 'TBD', '<!-- private reminder',
  ].join('\r\n');
  fs.writeFileSync(input, draft);
  const args = ['review', '--markdown', input];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {findings: [
    {kind: 'html-comment', line: 2, count: 2, unclosed: false},
    {kind: 'placeholder', line: 8, count: 1},
    {kind: 'html-comment', line: 9, count: 1, unclosed: true},
  ]});
  const report = run(...args);
  assert.match(report.stdout, /Line 2 — 2 possible HTML comments/);
  assert.match(report.stdout, /Line 9 — 1 possible HTML comment \(unclosed\)/);
  assert.doesNotMatch(report.stdout + report.stderr, /private|confidential|second line|reminder/i);
  assert.equal(fs.readFileSync(input, 'utf8'), draft);
});

test('strict exports catch internal comments even when an excerpt omits both delimiters', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-excerpt-comments-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'project.json');
  const output = path.join(temp, 'scope.html');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  project.draft = '## Work\nDesign\n<!--\n## Estimates\nPrivate estimate\n## Notes\n-->\n## Timing\nFriday';
  fs.writeFileSync(input, JSON.stringify(project));
  for (const args of [['export'], ['excerpt', '--section', 'Work'], ['excerpt', '--section', 'Estimates']]) {
    const result = run(...args, '--project', input, '--strict', '--format', 'html', '--out', output);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /HTML comment/);
    assert.doesNotMatch(result.stderr, /Private|estimate/i);
    if (args.includes('Estimates')) assert.match(result.stderr, /Line 4 .*opened on line 3/);
    assert.equal(fs.existsSync(output), false);
  }
  const clean = run('excerpt', '--project', input, '--section', 'Timing', '--strict');
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout, '## Timing\nFriday');
  assert.equal(run('export', '--project', input).stdout, project.draft);
});

test('CLI strict export blocks review findings before writing and leaves ordinary exports unchanged', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-strict-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'project.json');
  const output = path.join(temp, 'scope.html');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  project.fields.change = 'TBD';
  project.draft = '## Timing\nTBD\n## Deliverables\n## Notes\n~~~\nExample';
  fs.writeFileSync(input, JSON.stringify(project));
  const args = ['export', '--project', input];
  assert.equal(run(...args).stdout, project.draft);
  const review = run('review', '--project', input);
  assert.equal(review.status, 1);
  for (const extra of [[], ['--format', 'html', '--out', output]]) {
    const result = run(...args, '--strict', ...extra);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'Export blocked. ' + review.stdout);
    assert.equal(fs.existsSync(output), false);
  }
  project.draft = '## Timing\nFriday';
  fs.writeFileSync(input, JSON.stringify(project));
  const clean = run(...args, '--strict', '--format', 'html', '--out', output);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), renderHtml(project.draft));
  assert.equal(run(...args, '--strict', '--strict').status, 2);
  assert.equal(run('review', '--project', input, '--strict').status, 2);
});

test('CLI export blocks missing, repeated or empty required sections before writing', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-export-required-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'project.json');
  const output = path.join(temp, 'scope.html');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  project.fields.revisions = 'Two rounds';
  project.draft = ['~~~md', '## Revision cap', '~~~', '## Timing', 'Monday', '## TIMING',
    'Friday', '## Deliverables', '-', '## Optional', 'TBD'].join('\n');
  fs.writeFileSync(input, JSON.stringify(project));
  const args = ['export', '--project', input, '--require-section', 'Revision cap',
    '--require-section', ' timing ', '--require-section', 'Deliverables'];
  for (const extra of [[], ['--format', 'html', '--out', output]]) {
    const result = run(...args, ...extra);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(fs.existsSync(output), false);
    assert.match(result.stderr, /Line 6 .*--require-section #2.*line 4/);
    assert.match(result.stderr, /Line 8 .*Empty section/);
    assert.match(result.stderr, /Missing section for --require-section #1/);
    assert.doesNotMatch(result.stderr, /Revision|Timing|Friday|Deliverables|placeholder/i);
  }
  const strict = run(...args, '--strict');
  assert.equal(strict.status, 1);
  assert.equal(strict.stderr, 'Export blocked. ' + run('review', ...args.slice(1)).stdout);
  assert.equal(run(...args, '--require-section', 'TIMING').status, 2);
  assert.equal(run('excerpt', '--project', input, '--section', 'Optional', '--require-section', 'Optional').status, 2);
});

test('CLI export can require one section independently of strict review and still enforce phrase checks', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-export-selective-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'project.json');
  const terms = path.join(temp, 'terms.txt');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  project.draft = '## Optional\n## Work\n- Poster\n## Budget\nTBD';
  fs.writeFileSync(input, JSON.stringify(project));
  const args = ['export', '--project', input, '--require-section', ' WORK '];
  assert.equal(run(...args).stdout, project.draft);
  assert.equal(run(...args, '--format', 'html').stdout, renderHtml(project.draft));
  assert.equal(run(...args, '--strict').status, 1);
  fs.writeFileSync(terms, 'Poster');
  const blocked = run(...args, '--avoid-terms', terms);
  assert.equal(blocked.status, 1);
  assert.equal(blocked.stdout, '');
  assert.match(blocked.stderr, /Line 3 .*--avoid-terms line 1/);
  project.draft += '\n~~~';
  fs.writeFileSync(input, JSON.stringify(project));
  assert.match(run(...args).stderr, /Line 6 .*Close the code block/);
});

test('CLI strict excerpt checks across selected sections and keeps original draft line numbers', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-strict-excerpt-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'scope.md');
  const terms = path.join(temp, 'terms.txt');
  const output = path.join(temp, 'selection.md');
  fs.writeFileSync(input, ['# Plan', '## Deliverables', '- Wordmark', '## Internal', 'TBD',
    'Old studio', '', '## Not included', '- Wordmark', '## Timing', 'Friday'].join('\r\n'));
  fs.writeFileSync(terms, 'Old studio\nFriday');
  const args = ['excerpt', '--strict', '--markdown', input, '--section', 'Deliverables', '--avoid-terms', terms];
  const clean = run(...args);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout, '## Deliverables\n- Wordmark');
  const blocked = run(...args, '--section-at', '10', 'Timing', '--section', 'Not included', '--out', output);
  assert.equal(blocked.status, 1);
  assert.equal(blocked.stdout, '');
  assert.equal(blocked.stderr, 'Export blocked. Line 9 — Excluded item also included on line 3\n' +
    'Line 11 — Matches --avoid-terms line 2\n');
  assert.equal(fs.existsSync(output), false);
});

test('CLI excerpt checks only selected sections and blocks a late match before any output', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-checked-excerpt-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'scope.md');
  const terms = path.join(temp, 'terms.txt');
  const output = path.join(temp, 'selection.html');
  const draft = ['## Work', 'First page', '## Timing', 'Old studio', '## Timing', 'Friday',
    '## Example', '~~~', 'OLD   Studio [label]', '~~~'].join('\r\n');
  fs.writeFileSync(input, draft);
  fs.writeFileSync(terms, 'Old studio\n\n[label]');
  const args = ['excerpt', '--markdown', input, '--section-at', '5', 'Timing', '--section', 'Work', '--avoid-terms', terms];
  const clean = run(...args);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout, '## Work\nFirst page\n\n## Timing\nFriday');
  for (const extra of [[], ['--format', 'html', '--out', output]]) {
    const blocked = run(...args, '--section', 'Example', ...extra);
    assert.equal(blocked.status, 1);
    assert.equal(blocked.stdout, '');
    assert.match(blocked.stderr, /Line 9 — Matches --avoid-terms lines 1, 3/);
    assert.doesNotMatch(blocked.stderr, /studio|label|page|friday/i);
    assert.equal(fs.existsSync(output), false);
  }
  assert.equal(fs.readFileSync(input, 'utf8'), draft);
});

test('CLI export checks the edited draft only and refuses an unusable phrase list', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-checked-export-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'project.json');
  const terms = path.join(temp, 'terms.txt');
  const output = path.join(temp, 'scope.md');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  project.fields.change = 'Private note';
  project.draft = '# Plan\n## **Old**\\_name\nTBD';
  fs.writeFileSync(input, JSON.stringify(project));
  const args = ['export', '--project', input, '--avoid-terms', terms];
  fs.writeFileSync(terms, 'Private note\nOld_name');
  const blocked = run(...args, '--format', 'html');
  assert.equal(blocked.status, 1);
  assert.equal(blocked.stdout, '');
  assert.match(blocked.stderr, /Line 2 — Matches --avoid-terms line 2/);
  assert.doesNotMatch(blocked.stderr, /Private|Old|Plan|TBD/);
  fs.writeFileSync(terms, 'Private note');
  assert.equal(run(...args, '--format', 'html').stdout, renderHtml(project.draft));
  fs.writeFileSync(terms, '\n');
  const invalid = run(...args, '--out', output);
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /at least one phrase/);
  assert.equal(fs.existsSync(output), false);
});

test('CLI export matches both page downloads after edits without restoring private details', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-export-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const ui = await openUi(t, true);
  const {save} = projectFiles(ui);
  for (const [id, value] of Object.entries({...sample, price: 'Original price', fee: 'Internal estimate'})) {
    ui.fill(id, value);
  }
  ui.get('form').requestSubmit();
  assert.match(ui.get('scope-output').value, /Original price/);
  const draft = '# Revised scope\n\n- Café **sign**\n- <em>Artwork</em>  ';
  ui.fill('scope-output', draft);
  const file = await save();
  const input = path.join(temp, file.name);
  const output = path.join(temp, 'scope.html');
  fs.writeFileSync(input, file.text);
  const args = ['export', '--project', input];
  const md = run(...args);
  assert.equal(md.status, 0, md.stderr);
  assert.equal(md.stdout, draft);
  assert.equal(md.stdout, (await save('download')).text);
  const html = run(...args, '--format', 'html', '--out', output);
  assert.equal(html.status, 0, html.stderr);
  const content = fs.readFileSync(output, 'utf8');
  assert.equal(content, (await save('download-html')).text);
  assert.match(content, /&lt;em&gt;Artwork/);
  assert.doesNotMatch(content, /Original price|Internal estimate|Add ordering|Acme Bakery/);
  assert.equal(run(...args, '--format', 'md', '--out', output).status, 2);
  assert.equal(fs.readFileSync(output, 'utf8'), content);
  assert.equal(run(...args, '--out', input).status, 2);
  assert.equal(fs.readFileSync(input, 'utf8'), file.text);
});

test('CLI exports full Markdown including the introduction, original line endings and fenced examples', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-full-md-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'draft.md');
  const output = path.join(temp, 'print.html');
  const draft = '# Café\r\nIntro **text**  \r\n## Work\r\n- Sign\r\n~~~\r\n## Work\r\n<example>\r\n~~~\r\n';
  fs.writeFileSync(input, '\uFEFF' + draft);
  const args = ['export', '--markdown', input, '--strict', '--require-section', 'Work'];
  const md = run(...args);
  assert.equal(md.status, 0, md.stderr);
  assert.equal(md.stdout, draft);
  const html = run(...args, '--format', 'html', '--out', output);
  assert.equal(html.status, 0, html.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), renderHtml(draft));
  assert.equal(run(...args, '--out', input).status, 2);
  assert.equal(fs.readFileSync(input, 'utf8'), '\uFEFF' + draft);
  fs.writeFileSync(input, 'One short paragraph.');
  assert.equal(run('export', '--markdown', input).stdout, 'One short paragraph.');
});

test('CLI checks the whole Markdown file before printing or creating an export', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-check-md-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'draft.md');
  const terms = path.join(temp, 'terms.txt');
  const reference = path.join(temp, 'earlier.md');
  const output = path.join(temp, 'print.html');
  const draft = '# Scope\rOld **Studio**\r<!-- Internal -->\r## Work\r- Sign';
  fs.writeFileSync(input, draft);
  fs.writeFileSync(terms, 'Old Studio');
  fs.writeFileSync(reference, '## Timing\nInternal date');
  const args = ['export', '--markdown', input];
  assert.equal(run(...args).stdout, draft);
  assert.equal(run(...args, '--strict').stdout, '');
  for (const [options, message] of [
    [['--strict'], /Line 3 .*HTML comment/],
    [['--avoid-terms', terms], /Line 2 .*--avoid-terms line 1/],
    [['--require-from-markdown', reference], /Missing section for reference line 1/],
  ]) {
    const result = run(...args, ...options, '--format', 'html', '--out', output);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /Studio|Internal date|Timing/);
    assert.equal(result.stdout, '');
    assert.equal(fs.existsSync(output), false);
  }
});

test('CLI refuses ambiguous sources and unusable Markdown before full export', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-invalid-md-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'draft.md');
  const output = path.join(temp, 'copy.md');
  const args = ['export', '--markdown', input, '--out', output];
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  project.fields.change = 'Internal note';
  for (const source of [JSON.stringify(project), '{"fields":"Internal note"', '<html>Internal note',
    '  \n', 'Internal note\0', Buffer.from([0xff]), 'x'.repeat(2 * 1024 * 1024 + 1)]) {
    fs.writeFileSync(input, source);
    const result = run(...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /Internal note/);
    assert.equal(fs.existsSync(output), false);
  }
  assert.match(run(...args, '--project', input).stderr, /exactly one/);
  assert.match(run(...args, '--markdown', input).stderr, /Invalid option/);
  assert.equal(fs.existsSync(output), false);
});

test('CLI export rejects unusable projects without writing output or echoing project data', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-invalid-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'in.json');
  const output = path.join(temp, 'out.md');
  const {save} = projectFiles(await openUi(t, true));
  const project = JSON.parse((await save()).text);
  project.fields.change = 'Internal note';
  for (const [source, message] of [
    ['{"fields":"Internal note"', /valid Scopefirst/],
    [JSON.stringify({...project, version: 2, draft: 'Internal note'}), /valid Scopefirst/],
    [JSON.stringify({...project, fields: {}, draft: 'Internal note'}), /valid Scopefirst/],
    [JSON.stringify(project), /No saved scope/],
    [JSON.stringify({...project, draft: '  \n'}), /No saved scope/],
    [JSON.stringify({...project, draft: 'é'.repeat(1024 * 1024)}), /2 MiB/],
    [Buffer.from([0xff]), /utf-8/i],
  ]) {
    fs.writeFileSync(input, source);
    const result = run('export', '--project', input, '--out', output);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /Internal note/);
    assert.equal(fs.existsSync(output), false);
  }
  assert.match(run('export').stderr, /exactly one of --markdown or --project/);
  assert.match(run('export', '--project', input, '--format', 'pdf').stderr, /md or html/);
});

test('CLI review reports every repeat against its first line alongside exclusions without quoting items', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-repeats-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  const draft = ['## Included work', '- Private layout', '## Not included', '- Private layout',
    '+ PRIVATE\tlayout', '2) Private **layout**', '## Intake brief', '- Target launch window: May 10',
    '## Timing', '**May** 10'].join('\r\n');
  fs.writeFileSync(file, draft);
  const args = ['review', '--markdown', file];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings, [
    {kind: 'overlap', line: 4, includedLine: 2},
    {kind: 'duplicate-item', line: 5, firstLine: 4},
    {kind: 'overlap', line: 5, includedLine: 2},
    {kind: 'duplicate-item', line: 6, firstLine: 4},
    {kind: 'overlap', line: 6, includedLine: 2},
  ]);
  const report = run(...args);
  assert.equal(report.status, 1, report.stderr);
  assert.match(report.stdout, /Line 6 — Repeated list item, first seen on line 4/);
  assert.doesNotMatch(report.stdout + report.stderr + result.stdout + result.stderr, /private|layout/i);
  assert.equal(fs.readFileSync(file, 'utf8'), draft);
});

test('CLI review lists each conflicting exclusion and counts placeholders without printing draft text', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-review-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'draft.md');
  const draft = ['\uFEFF## Not included', '- Private page', '• LOGO', '', '## Deliverables', '- Logo',
    '## Included work', '* Private   page', '- Logo', 'Travel TBD, dates TBC', 'Fee to agree.',
    'Plan to agree on dates', 'éTBD TBC_1', '[List exclusions]', '[Site](example.md)'].join('\r\n');
  fs.writeFileSync(file, draft);
  const args = ['review', '--markdown', file];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {findings: [
    {kind: 'overlap', line: 2, includedLine: 8},
    {kind: 'overlap', line: 3, includedLine: 6},
    {kind: 'placeholder', line: 10, count: 2},
    {kind: 'placeholder', line: 11, count: 1},
    {kind: 'preset', line: 14},
  ]});
  const report = run(...args);
  assert.equal(report.status, 1, report.stderr);
  assert.match(report.stdout, /Line 2 .*included on line 8/);
  assert.match(report.stdout, /Line 10 .*2 possible placeholders/);
  assert.match(report.stdout, /Line 14 .*preset prompt/);
  assert.doesNotMatch(report.stdout, /Private|Logo|Travel|Fee|exclusions/i);
  assert.equal(fs.readFileSync(file, 'utf8'), draft);
});

test('CLI review matches numbered and plus lists under indented headings and skips examples', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-lists-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'draft.md');
  const lines = ['   ## Not included', ' 10)\tPrivate layout', '+ Guide', '2. Example', '1. N/A',
    ' ## Deliverables', '1. Guide', '~~~', '+ Example', '~~~', '  ## Included work', '+ Private layout', '* N/A'];
  fs.writeFileSync(file, lines.join('\r\n'));
  const result = run('review', '--markdown', file, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {findings: [
    {kind: 'overlap', line: 2, includedLine: 12},
    {kind: 'overlap', line: 3, includedLine: 7},
  ]});
});

test('CLI review locates old wording without quoting the terms or draft', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-terms-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  const list = path.join(temp, 'terms.txt');
  const terms = '\uFEFF  Old   Café \r\n\r\n[id_7]\r\nOLD CAFÉ\r\nStudio.*';
  const draft = ['## Old Cafe\u0301', 'Studio One', '~~~', 'OLD\tCAFÉ [id_7] [id_7]', '~~~',
    'Internal Studio.* notes TBD'].join('\r\n');
  fs.writeFileSync(file, draft);
  fs.writeFileSync(list, terms);
  const args = ['review', '--markdown', file, '--avoid-terms', list, '--require-section', 'Timing'];
  const json = run(...args, '--format', 'json');
  assert.equal(json.status, 1, json.stderr);
  assert.equal(json.stderr, '');
  assert.deepEqual(JSON.parse(json.stdout).findings, [
    {kind: 'avoided-term', line: 1, termLines: [1]},
    {kind: 'avoided-term', line: 4, termLines: [1, 3]},
    {kind: 'avoided-term', line: 6, termLines: [5]},
    {kind: 'placeholder', line: 6, count: 1},
    {kind: 'missing-section', requirement: 1},
  ]);
  const report = run(...args);
  assert.equal(report.status, 1);
  assert.match(report.stdout, /Line 4 — Matches --avoid-terms lines 1, 3/);
  assert.match(report.stdout, /Line 6 — Matches --avoid-terms line 5/);
  assert.doesNotMatch(report.stdout + report.stderr, /\bold\b|studio|id_7|internal|timing/i);
  assert.equal(fs.readFileSync(list, 'utf8'), terms);
  assert.equal(fs.readFileSync(file, 'utf8'), draft);
});

test('CLI matches both Markdown and visible words once per term using the HTML formatting rules', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-bold-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  const list = path.join(temp, 'terms.txt');
  const draft = ['## Example', '~~~', '**Old** Studio', '~~~', 'Old **Studio',
    '\\*\\*Old\\*\\* Studio', '## Work', '- **Old** Studio & \\[A_B\\]', 'O**ld Stu**dio'].join('\r\n');
  fs.writeFileSync(file, draft);
  fs.writeFileSync(list, 'Old Studio\n**Old**\nStudio\nStudio & [A_B]');
  const args = ['--markdown', file, '--avoid-terms', list];
  const report = run('review', ...args, '--format', 'json');
  assert.equal(report.status, 1, report.stderr);
  assert.deepEqual(JSON.parse(report.stdout).findings, [
    {kind: 'avoided-term', line: 3, termLines: [2, 3]},
    {kind: 'avoided-term', line: 5, termLines: [3]},
    {kind: 'avoided-term', line: 6, termLines: [2, 3]},
    {kind: 'avoided-term', line: 8, termLines: [1, 2, 3, 4]},
    {kind: 'avoided-term', line: 9, termLines: [1, 3]},
  ]);
  fs.writeFileSync(list, 'Old Studio');
  assert.equal(run('excerpt', ...args, '--section', 'Example').status, 0);
  const blocked = run('excerpt', ...args, '--section', 'Work', '--format', 'html');
  assert.equal(blocked.status, 1);
  assert.equal(blocked.stdout, '');
  assert.equal(blocked.stderr, 'Export blocked. Line 8 — Matches --avoid-terms line 1\n');
});

test('CLI review rejects unusable term lists before returning a report', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-bad-terms-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'draft.md');
  const list = path.join(temp, 'list.txt');
  fs.writeFileSync(file, 'TBD');
  const args = ['review', '--markdown', file, '--avoid-terms', list];
  const hundred = Array.from({length: 100}, (_, i) => 'Example ' + i).join('\n');
  for (const source of [' \r\n', 'Example\0', Buffer.from([0xff]), hundred + '\nExtra', 'x'.repeat(2 ** 21 + 1)]) {
    fs.writeFileSync(list, source);
    const invalid = run(...args);
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
    assert.doesNotMatch(invalid.stderr, /Example|Extra|TBD/);
  }
  fs.writeFileSync(file, 'Final draft');
  fs.writeFileSync(list, hundred + '\nexample 99');
  const clean = run(...args);
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /100 listed terms/);
});

test('CLI review uses the first reference line for each title and respects explicit requirements', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-reference-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const before = path.join(temp, 'before.md');
  const after = path.join(temp, 'after.md');
  fs.writeFileSync(before, ['# Plan', '## Private fee', '~~~md', '## Ignore', '~~~', '### Subheading',
    '  ## Timing  ', '## PRIVATE FEE', '## Handoff', '## Work'].join('\r\n'));
  fs.writeFileSync(after, '## timing\nMonday\n## TIMING\nFriday\n## Work\n-');
  const args = ['review', '--markdown', after, '--require-from-markdown', before, '--require-section', 'handoff'];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings, [
    {kind: 'duplicate-section', referenceLine: 7, firstLine: 1, line: 3},
    {kind: 'empty-section', line: 5},
    {kind: 'missing-section', requirement: 1},
    {kind: 'missing-section', referenceLine: 2},
  ]);
  const report = run(...args);
  assert.match(report.stdout, /Line 3 .*reference line 7.*line 1/);
  assert.match(report.stdout, /Missing section for reference line 2/);
  assert.doesNotMatch(report.stdout + report.stderr, /Private|Friday|Timing|Handoff/i);
  fs.writeFileSync(after, '## Handoff\nGuide\n## Work\nLogo\n## Timing\nMonday\n## Private fee\nFixed');
  assert.equal(run(...args).status, 0);
});

test('CLI export checks saved headings or regenerated intake without copying the reference', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-reference-export-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'current.json');
  const earlier = path.join(temp, 'earlier.json');
  const out = path.join(temp, 'result.html');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  Object.assign(project.fields, sample);
  const original = scope(project.fields);
  const line = original.split('\n').indexOf('## Revision cap') + 1;
  assert.ok(line > 0);
  fs.writeFileSync(earlier, JSON.stringify({...project, draft: '## Handoff\nPrivate note'}));
  project.draft = original.replace('## Revision cap\n\nTwo rounds', '## Handoff\n-');
  fs.writeFileSync(input, JSON.stringify(project));
  const args = ['export', '--project', input, '--format', 'html'];
  const intake = run(...args, '--require-from-intake', input, '--out', out);
  assert.equal(intake.status, 1, intake.stderr);
  assert.equal(intake.stdout, '');
  assert.equal(intake.stderr, 'Export blocked. Missing section for reference line ' + line + '\n');
  assert.ok(!fs.existsSync(out));
  const saved = [...args, '--require-from-project', earlier];
  const empty = run(...saved);
  assert.equal(empty.status, 1);
  assert.equal(empty.stdout, '');
  assert.match(empty.stderr, /Empty section/);
  project.draft = '## Handoff\nTBD';
  fs.writeFileSync(input, JSON.stringify(project));
  assert.equal(run(...saved).stdout, renderHtml(project.draft));
  assert.equal(run(...saved, '--strict').status, 1);
  project.draft = '## Handoff\nGuide\n## HANDOFF\nFiles';
  fs.writeFileSync(input, JSON.stringify(project));
  const repeated = run(...saved, '--out', out);
  assert.equal(repeated.status, 1);
  assert.equal(repeated.stdout, '');
  assert.match(repeated.stderr, /Line 3 .*reference line 1.*line 1/);
  assert.ok(!fs.existsSync(out));
  project.draft = original.replace('Two rounds', 'Three rounds');
  fs.writeFileSync(input, JSON.stringify(project));
  assert.equal(run(...args, '--require-from-intake', input).stdout, renderHtml(project.draft));
});

test('CLI rejects ambiguous or unusable heading references before writing output', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-reference-invalid-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const input = path.join(temp, 'current.json');
  const reference = path.join(temp, 'before.md');
  const output = path.join(temp, 'out.md');
  const project = JSON.parse((await projectFiles(await openUi(t, true)).save()).text);
  fs.writeFileSync(input, JSON.stringify({...project, draft: '## Work\nPrivate draft'}));
  const args = ['export', '--project', input, '--out', output, '--require-from-markdown', reference];
  for (const [text, pattern] of [
    ['# Title\n~~~\n## Work\n~~~', /no named/],
    ['## Work\n~~~', /code block/],
    ['## Work\n\0', /text draft/],
    ['## Work\n'.repeat(101), /100 sections/],
    [fs.readFileSync(input), /--require-from-project/],
  ]) {
    fs.writeFileSync(reference, text);
    const invalid = run(...args);
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, pattern);
    assert.doesNotMatch(invalid.stderr, /Private/);
  }
  fs.writeFileSync(reference, '## Work');
  assert.match(run(...args, '--require-from-project', input).stderr, /exactly one/);
  assert.equal(run(...args, '--require-from-markdown', reference).status, 2);
  assert.equal(run('excerpt', '--project', input, '--section', 'Work', '--require-from-markdown', reference).status, 2);
  assert.ok(!fs.existsSync(output));
});

test('CLI review requires each requested heading once and keeps titles out of reports', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-required-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  const draft = ['# Private terms', '### Private terms', '~~~md', '## Private terms', '## Timing', '~~~',
    '   ## TIMING  ', 'Monday', '## Timing', 'Friday', '## Work', '-'].join('\r\n');
  fs.writeFileSync(file, draft);
  const args = ['review', '--markdown', file, '--require-section', 'Private terms',
    '--require-section', ' timing ', '--require-section', 'Work', '--require-section', 'Fee'];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {findings: [
    {kind: 'duplicate-section', requirement: 2, line: 9, firstLine: 7},
    {kind: 'empty-section', line: 11},
    {kind: 'missing-section', requirement: 1},
    {kind: 'missing-section', requirement: 4},
  ]});
  const report = run(...args);
  assert.equal(report.status, 1, report.stderr);
  assert.match(report.stdout, /Line 9 .*--require-section #2.*line 7/);
  assert.match(report.stdout, /Missing section for --require-section #1/);
  assert.doesNotMatch(report.stdout + report.stderr, /Private|Timing|Monday|Friday|Fee/i);
  assert.equal(fs.readFileSync(file, 'utf8'), draft);
  const complete = draft + '\nGuide\n## Fee\nFixed\n## Private terms\nSee appendix';
  fs.writeFileSync(file, complete);
  assert.equal(run('review', '--markdown', file).status, 0);
  fs.writeFileSync(file, complete.replace('## Timing\r\nFriday', 'Friday'));
  assert.equal(run(...args).status, 0);
});

test('CLI review rejects invalid requirements and ignores headings in unclosed examples', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-required-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  fs.writeFileSync(file, 'Example\n```md\n## Private');
  const args = ['review', '--markdown', file, '--require-section', 'Private'];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings, [
    {kind: 'unclosed-fence', line: 2}, {kind: 'missing-section', requirement: 1},
  ]);
  for (const extra of [[], ['  '], [' private '], ['Private\nTerms']]) {
    const invalid = run(...args, '--require-section', ...extra);
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
    assert.doesNotMatch(invalid.stderr, /Private/i);
  }
});

test('CLI review reports empty sections in line order without quoting headings', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-empty-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  const draft = ['## Private TBD', '## Example', '~~~', '## Example heading', '~~~',
    '## Private', '-', '## Private', '  '].join('\r\n');
  fs.writeFileSync(file, draft);
  const args = ['review', '--markdown', file];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings, [
    {kind: 'empty-section', line: 1}, {kind: 'placeholder', line: 1, count: 1},
    {kind: 'empty-section', line: 6}, {kind: 'empty-section', line: 8},
  ]);
  const report = run(...args);
  assert.equal(report.status, 1, report.stderr);
  assert.match(report.stdout, /Line 6 — Empty section/);
  assert.doesNotMatch(report.stdout + report.stderr, /Private|Example/);
  assert.equal(fs.readFileSync(file, 'utf8'), draft);
});

test('CLI review ignores example sections, keeps real line numbers and reports unclosed fences', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-example-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  const lines = ['## Intake brief', '- Target launch window: May', '## Timing', 'June',
    '~~~md', '## Timing', 'July', '## Included work', '- Example', '~~~',
    '## Deliverables', '- Guide', '```', '## Not included', '- Guide', '```',
    '- Files', '## Not included', '- Files', '- Example'];
  const check = extra => {
    fs.writeFileSync(file, [...lines, ...extra].join('\r\n'));
    const result = run('review', '--markdown', file, '--format', 'json');
    assert.equal(result.status, 1, result.stderr);
    return JSON.parse(result.stdout).findings;
  };
  const expected = [
    {kind: 'timing', line: 4, launchLine: 2},
    {kind: 'overlap', line: 19, includedLine: 17},
  ];
  assert.deepEqual(check([]), expected);
  assert.deepEqual(check(['```md', 'Private TBD']), [...expected,
    {kind: 'unclosed-fence', line: 21}, {kind: 'placeholder', line: 22, count: 1}]);
  const report = run('review', '--markdown', file);
  assert.match(report.stdout, /Line 21 .*code block/i);
  assert.doesNotMatch(report.stdout, /Private/);
});

test('CLI review reports both timing lines in order without quoting either value', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-timing-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  const draft = '## Timing\r\nJune 12\r\n## Intake brief\r\n- Target launch window: May 10\r\n- Existing assets: TBD';
  fs.writeFileSync(file, draft);
  const args = ['review', '--markdown', file];
  const result = run(...args, '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {findings: [
    {kind: 'timing', line: 2, launchLine: 4},
    {kind: 'placeholder', line: 5, count: 1},
  ]});
  const report = run(...args);
  assert.match(report.stdout, /Line 2 — Timing differs from the target launch window on line 4/);
  assert.doesNotMatch(report.stdout, /June|May/);
  assert.equal(fs.readFileSync(file, 'utf8'), draft);
  fs.writeFileSync(file, draft.replace('TBD', 'Ready'));
  assert.equal(run(...args).status, 1);
  fs.writeFileSync(file, scope({...sample, timing: 'June 12'}));
  assert.equal(run(...args).status, 0);
});

test('CLI review flags all six untouched prompts in each outline preset', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-prompts-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  for (const preset of ['website', 'webapp', 'retainer', 'audit']) {
    const file = path.join(temp, preset + '.md');
    const outline = run('outline', '--preset', preset, '--agency', 'Studio', '--client', 'Example', '--out', file);
    assert.equal(outline.status, 0, outline.stderr);
    const result = run('review', '--markdown', file, '--format', 'json');
    assert.equal(result.status, 1, result.stderr);
    const {findings} = JSON.parse(result.stdout);
    assert.equal(findings.length, 6);
    assert.ok(findings.every(finding => finding.kind === 'preset'));
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (const {line} of findings) assert.ok(lines[line - 1].includes('\\['));
  }
});

test('CLI review checks only the edited project draft and keeps intake answers and notes private', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-review-project-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const ui = await openUi(t, true);
  const {save} = projectFiles(ui);
  const file = path.join(temp, 'project.json');
  const args = ['review', '--project', file, '--format', 'json'];
  ui.fill('change', 'Internal note TBD');
  ui.fill('price', 'TBC');
  fs.writeFileSync(file, (await save()).text);
  assert.equal(run(...args).status, 2);
  for (const [id, value] of Object.entries(sample)) ui.fill(id, value);
  ui.fill('change', 'Internal note TBD');
  ui.get('form').requestSubmit();
  ui.fill('scope-output', '# Revised scope\nPrivate details to be confirmed');
  fs.writeFileSync(file, (await save()).text);
  const result = run(...args);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {findings: [{kind: 'placeholder', line: 2, count: 1}]});
  const required = run(...args, '--require-section', 'Revision cap');
  assert.equal(required.status, 1, required.stderr);
  assert.deepEqual(JSON.parse(required.stdout).findings, [
    {kind: 'placeholder', line: 2, count: 1}, {kind: 'missing-section', requirement: 1},
  ]);
  ui.fill('scope-output', scope(sample));
  const saved = (await save()).text;
  assert.match(saved, /Internal note TBD/);
  assert.match(saved, /TBC/);
  fs.writeFileSync(file, saved);
  const clean = run(...args);
  assert.equal(clean.status, 0, clean.stderr);
  assert.deepEqual(JSON.parse(clean.stdout), {findings: []});
  assert.equal(run(...args, '--require-section', 'Revision cap').status, 0);
  const terms = path.join(temp, 'terms.txt');
  fs.writeFileSync(terms, 'Internal note\nTBC');
  assert.equal(run(...args, '--avoid-terms', terms).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), saved);
  const wrongMode = run('review', '--markdown', file);
  assert.equal(wrongMode.status, 2);
  assert.match(wrongMode.stderr, /--project/);
  assert.doesNotMatch(wrongMode.stderr, /Internal note/);
  ui.fill('scope-output', scope({...sample, client: 'Client_7 [old]'}));
  fs.writeFileSync(terms, 'Internal note\nClient_7 [old]');
  fs.writeFileSync(file, (await save()).text);
  const escaped = run(...args, '--avoid-terms', terms);
  assert.equal(escaped.status, 1, escaped.stderr);
  assert.deepEqual(JSON.parse(escaped.stdout).findings, [{kind: 'avoided-term', line: 3, termLines: [2]}]);
});

test('CLI review distinguishes bad inputs from findings and a clean draft', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-review-invalid-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const file = path.join(temp, 'scope.md');
  for (const args of [[], ['--markdown', temp], ['--project', file, '--markdown', file],
    ['--markdown', file, '--format', 'html'], ['--markdown', file, '--out', file]]) {
    assert.equal(run('review', ...args).status, 2);
  }
  for (const source of ['  \n', 'Private\0text', Buffer.from([0xff]), 'é'.repeat(1024 * 1024 + 1), renderHtml('Private')]) {
    fs.writeFileSync(file, source);
    const result = run('review', '--markdown', file);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /Private/);
  }
  fs.writeFileSync(file, scope(sample));
  const clean = run('review', '--markdown', file);
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /No matching/);
});

test('CLI compare reports only section kinds and lines across Markdown and project drafts', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-compare-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const md = path.join(temp, 'old.md');
  const project = path.join(temp, 'new.json');
  const before = ['## Timing', 'Private date', '## Work', '~~~', '## Example', '~~~',
    '## Budget', 'Private amount', '## Phase', 'First', '## PHASE', 'Second'].join('\r\n');
  fs.writeFileSync(md, before);
  const ui = await openUi(t, true);
  const {save} = projectFiles(ui);
  for (const [id, value] of Object.entries({...sample, change: 'Private note'})) ui.fill(id, value);
  ui.get('form').requestSubmit();
  ui.fill('scope-output', ['## Work', '~~~', '## Example', '~~~', ' ', '## timing ', 'Later',
    '## Phase', 'First', '## Handoff', 'Private contact'].join('\n'));
  const saved = (await save()).text;
  assert.match(saved, /Private note/);
  fs.writeFileSync(project, saved);
  const args = ['compare', '--before-markdown', md, '--after-project', project];
  const json = run(...args, '--format', 'json');
  assert.equal(json.status, 1, json.stderr);
  assert.equal(json.stderr, '');
  assert.deepEqual(JSON.parse(json.stdout), {changes: [
    {kind: 'edited', before: [1], after: [6]},
    {kind: 'removed', before: [7], after: []},
    {kind: 'repeated', before: [9, 11], after: [8]},
    {kind: 'added', before: [], after: [10]},
  ]});
  const text = run(...args);
  assert.equal(text.status, 1, text.stderr);
  assert.match(text.stdout, /Edited — before line 1 → after line 6/);
  assert.match(text.stdout, /Repeated heading — before lines 9, 11 → after line 8/);
  assert.doesNotMatch(text.stdout + text.stderr, /Private|Acme|Timing|Phase|Budget|Work|Handoff|Later/i);
  const reverse = run('compare', '--before-project', project, '--after-markdown', md);
  assert.match(reverse.stdout, /Repeated heading — before line 8 → after lines 9, 11/);
  const selected = run(...args, '--section', 'Handoff', '--section', '  PHASE ', '--section', 'budget', '--format', 'json');
  assert.equal(selected.status, 1, selected.stderr);
  assert.deepEqual(JSON.parse(selected.stdout), {changes: [
    {kind: 'removed', before: [7], after: []},
    {kind: 'repeated', before: [9, 11], after: [8]},
    {kind: 'added', before: [], after: [10]},
  ]});
  const unchanged = run(...args, '--section', 'work');
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.match(unchanged.stdout, /No changes within selected sections/);
  assert.doesNotMatch(unchanged.stdout, /Edited|Repeated|Removed|Added|Work/i);
  const edited = run(...args, '--section', 'Timing');
  assert.equal(edited.status, 1, edited.stderr);
  assert.match(edited.stdout, /Only selected ## sections.*\nEdited — before line 1 → after line 6\n$/);
  assert.doesNotMatch(edited.stdout + edited.stderr, /Private|Timing|Later/i);
  assert.equal(fs.readFileSync(md, 'utf8'), before);
  assert.equal(fs.readFileSync(project, 'utf8'), saved);
  assert.match(run('compare', '--before-markdown', project, '--after-markdown', md).stderr, /--before-project/);
});

test('CLI compare regenerates the intake and locates edits in the same saved project', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-intake-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const project = path.join(temp, 'project.json');
  const ui = await openUi(t, true);
  const {save} = projectFiles(ui);
  for (const [id, value] of Object.entries({...sample, ...intake, change: 'Private note'})) ui.fill(id, value);
  ui.get('form').requestSubmit();
  const original = ui.get('scope-output').value;
  const line = original.split('\n').indexOf('## Revision cap') + 1;
  assert.ok(line > 0);
  ui.fill('scope-output', original.replace('Two rounds', 'Three rounds').replace('- Home page', '- Home page\n- Private addition'));
  const saved = (await save()).text;
  fs.writeFileSync(project, saved);
  const args = ['compare', '--before-intake', project, '--after-project', project];
  const result = run(...args, '--section', 'Revision cap', '--format', 'json');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), {changes: [{kind: 'edited', before: [line], after: [line + 1]}]});
  const reverse = run('compare', '--before-project', project, '--after-intake', project);
  assert.equal(reverse.status, 1, reverse.stderr);
  assert.ok(reverse.stdout.includes(`Edited — before line ${line + 1} → after line ${line}`));
  assert.doesNotMatch(reverse.stdout + reverse.stderr, /Private|Acme|Northwind|Revision|rounds/i);
  assert.equal(run(...args, '--section', 'Timing').status, 0);
  assert.equal(fs.readFileSync(project, 'utf8'), saved);
});

test('CLI compare accepts draftless intakes, ignores change notes and rejects ambiguous or incomplete inputs', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-answers-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const project = path.join(temp, 'answers.json');
  const md = path.join(temp, 'outline.md');
  const ui = await openUi(t, true);
  for (const [id, value] of Object.entries({...sample, impact: 'Private'.repeat(1200)})) ui.fill(id, value);
  const saved = JSON.parse((await projectFiles(ui).save()).text);
  assert.equal(saved.draft, null);
  fs.writeFileSync(project, JSON.stringify(saved));
  fs.writeFileSync(md, scope(sample));
  const before = ['--before-intake', project];
  const after = ['--after-markdown', md];
  const clean = run('compare', ...before, ...after, '--format', 'json');
  assert.equal(clean.status, 0, clean.stderr);
  assert.deepEqual(JSON.parse(clean.stdout), {changes: []});
  for (const extra of [['--before-project', project], ['--before-markdown', md], ['--after-intake', project]]) {
    const result = run('compare', ...before, ...after, ...extra);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /exactly one/);
  }
  saved.fields.goal = '';
  saved.draft = scope(sample);
  fs.writeFileSync(project, JSON.stringify(saved));
  const invalid = run('compare', ...before, ...after);
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /before.*Project goal is required/);
  assert.doesNotMatch(invalid.stderr, /Private|Acme|Northwind/);
});

test('CLI compare rejects unmatched or repeated selections without leaking titles or partial results', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-selection-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const first = path.join(temp, 'first.md');
  const last = path.join(temp, 'last.md');
  fs.writeFileSync(first, '## Private terms\nEarlier\n~~~\n## Private example\n~~~');
  fs.writeFileSync(last, '## Private terms\nLater\n### Private example');
  for (const [title, message] of [
    ['Private example', /--section #2 has no matching/],
    [' PRIVATE TERMS ', /--section #2 repeats/],
    ['Private\nterms', /--section #2 needs a heading/],
  ]) {
    const result = run('compare', '--before-markdown', first, '--after-markdown', last,
      '--section', 'Private terms', '--section', title, '--format', 'json');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /Private|Earlier|Later/);
  }
});

test('CLI compare ignores moves and text outside sections even beyond 500 lines', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-moves-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const first = path.join(temp, 'first.md');
  const last = path.join(temp, 'last.md');
  const args = ['compare', '--before-markdown', first, '--after-markdown', last];
  const work = '## Work\n' + 'Page\n'.repeat(501);
  fs.writeFileSync(first, '# Earlier\n' + work + '\n## Timing\nJune');
  fs.writeFileSync(last, '## Timing\nJune\n\n' + work + '# Appendix\nNotes');
  const clean = run(...args);
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /No changes within named sections/);
  assert.deepEqual(JSON.parse(run(...args, '--format', 'json').stdout), {changes: []});
  fs.writeFileSync(last, '# No remaining sections');
  const removed = run(...args);
  assert.equal(removed.status, 1);
  assert.match(removed.stdout, /Removed — before line 505/);
  fs.writeFileSync(first, '## Work\nA\n## Work\nA');
  fs.copyFileSync(first, last);
  assert.equal(run(...args).status, 1);
});

test('CLI compare rejects invalid pairs without a partial report or draft text', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scopefirst-invalid-pair-'));
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}));
  const first = path.join(temp, 'first.md');
  const last = path.join(temp, 'last.md');
  const before = ['--before-markdown', first];
  const after = ['--after-markdown', last];
  fs.writeFileSync(first, '# Private preamble');
  fs.writeFileSync(last, 'Private notes');
  for (const [args, message] of [
    [before, /--after-markdown or --after-project/],
    [after, /--before-markdown or --before-project/],
    [[...before, ...after, '--after-project', last], /exactly one/],
    [[...before, ...after, '--format', 'html'], /text or json/],
    [[...before, ...after], /Neither draft/],
    [[...before, '--after-project', last], /after draft.*valid/],
  ]) {
    const result = run('compare', ...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /Private/);
  }
  fs.writeFileSync(first, '## Private title\nDetails');
  for (const invalid of [' ', 'Private\0data', '~~~\n## Private', '## Private\n'.repeat(101), Buffer.from([255])]) {
    fs.writeFileSync(last, invalid);
    const result = run('compare', ...before, ...after, '--format', 'json');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /after draft/);
    assert.doesNotMatch(result.stderr, /Private/);
  }
});
