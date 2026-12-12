(() => {
  const form = document.getElementById('form');
  const get = id => document.getElementById(id);
  const fields = ['client','provider','project','goal','included','deliverables','excluded','timing','price','assumptions','stakeholders','assets','revisions','change','impact','fee'];
  const values = () => Object.fromEntries(fields.map(id => [id, get(id).value]));
  let output = '';
  form.addEventListener('input', () => { output = ''; get('results').hidden = true; get('empty').hidden = false; get('form-status').textContent = ''; });
  form.addEventListener('submit', event => {
    event.preventDefault();
    try { output = Scopebox.scope(values()); get('scope-output').value = output; get('results').hidden = false; get('empty').hidden = true; get('change-result').hidden = true; get('form-status').textContent = ''; get('action-status').textContent = 'Your draft is ready to review.'; }
    catch (error) { get('form-status').textContent = error.message; }
  });
  for (const field of ['change','impact','fee']) get(field).addEventListener('input', () => { get('change-result').hidden = true; get('action-status').textContent = ''; });
  get('make-change').addEventListener('click', () => { try { get('change-output').value = Scopebox.changeMessage(values()); get('change-result').hidden = false; get('action-status').textContent = 'Review the message before sending.'; } catch (error) { get('action-status').textContent = error.message; } });
  async function copy(field) { try { if (!navigator.clipboard?.writeText) throw new Error('Unavailable'); await navigator.clipboard.writeText(field.value); get('action-status').textContent = 'Copied to your clipboard.'; } catch { field.focus(); field.select(); get('action-status').textContent = 'Select the text and copy it with your keyboard.'; } }
  get('scope-output').addEventListener('input', () => { output = get('scope-output').value; get('action-status').textContent = ''; });
  get('copy-scope').addEventListener('click', () => copy(get('scope-output')));
  get('copy-change').addEventListener('click', () => copy(get('change-output')));
  function download(content, type, name) { const url = URL.createObjectURL(new Blob([content], {type})); const a = document.createElement('a'); a.href=url; a.download=name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); get('action-status').textContent = `Downloaded ${name}.`; }
  get('download').addEventListener('click', () => download(output, 'text/markdown;charset=utf-8', 'project-scope.md'));
  get('download-html').addEventListener('click', () => download(Scopebox.renderHtml(output), 'text/html;charset=utf-8', 'project-scope.html'));
})();
