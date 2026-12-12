(() => {
  const form = document.getElementById('form');
  const get = id => document.getElementById(id);
  const fields = ['client','provider','project','goal','included','deliverables','excluded','timing','price','assumptions','stakeholders','assets','revisions','change','impact','fee'];
  const values = () => Object.fromEntries(fields.map(id => [id, get(id).value]));
  function updateQuestions() {
    const questions = Scopebox.intakeQuestions(values());
    const text = questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
    if (get('question-count').textContent && get('question-output').value === text) return;
    const empty = questions.length === 0;
    get('question-count').textContent = `${questions.length} open`;
    get('question-hint').hidden = empty;
    get('question-output').hidden = empty;
    get('copy-questions').hidden = empty;
    get('question-output').value = text;
    get('question-status').textContent = empty ? 'All ten topics have entries. Review the details together.' : '';
  }
  updateQuestions();
  form.addEventListener('input', updateQuestions);
  get('copy-questions').addEventListener('click', () => copy(get('question-output'), get('question-status')));
  let output = '';
  form.addEventListener('input', () => { output = ''; get('results').hidden = true; get('empty').hidden = false; get('form-status').textContent = ''; });
  form.addEventListener('submit', event => {
    event.preventDefault();
    try { output = Scopebox.scope(values()); get('scope-output').value = output; get('results').hidden = false; get('empty').hidden = true; get('change-result').hidden = true; get('form-status').textContent = ''; get('action-status').textContent = 'Your draft is ready to review.'; }
    catch (error) { get('form-status').textContent = error.message; }
  });
  for (const field of ['change','impact','fee']) get(field).addEventListener('input', () => { get('change-result').hidden = true; get('action-status').textContent = ''; });
  get('make-change').addEventListener('click', () => { try { get('change-output').value = Scopebox.changeMessage(values()); get('change-result').hidden = false; get('action-status').textContent = 'Review the message before sending.'; } catch (error) { get('action-status').textContent = error.message; } });
  async function copy(field, status = get('action-status')) {
    const text = field.value;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Unavailable');
      await navigator.clipboard.writeText(text);
      if (field.value === text) status.textContent = 'Copied to your clipboard.';
    } catch {
      if (field.value !== text) return;
      field.focus();
      field.select();
      status.textContent = 'Select the text and copy it with your keyboard.';
    }
  }
  get('scope-output').addEventListener('input', () => { output = get('scope-output').value; get('action-status').textContent = ''; });
  get('copy-scope').addEventListener('click', () => copy(get('scope-output')));
  get('copy-change').addEventListener('click', () => copy(get('change-output')));
  function download(content, type, name) { const url = URL.createObjectURL(new Blob([content], {type})); const a = document.createElement('a'); a.href=url; a.download=name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); get('action-status').textContent = `Downloaded ${name}.`; }
  get('download').addEventListener('click', () => download(output, 'text/markdown;charset=utf-8', 'project-scope.md'));
  get('download-html').addEventListener('click', () => download(Scopebox.renderHtml(output), 'text/html;charset=utf-8', 'project-scope.html'));
})();
