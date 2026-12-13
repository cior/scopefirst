(() => {
  const form = document.getElementById('form');
  const get = id => document.getElementById(id);
  const {maxBytes, maxSections, fields, identityFields} = Scopebox.projectSpec();
  const blankAnswers = () => Object.fromEntries(fields.map(id => [id, '']));
  const values = () => Object.fromEntries(fields.map(id => [id, get(id).value]));
  function updateOverlap() {
    const match = Scopebox.firstScopeOverlap(values());
    get('overlap').hidden = !match;
    const message = get('overlap-message');
    message.textContent = '';
    if (!match) return;
    const label = match.label.length > 120 ? match.label.slice(0, 120) + '…' : match.label;
    message.textContent = `“${label}” appears under “Not included” and “${match.sources.join('” and “')}”.`;
  }
  get('review-exclusion').addEventListener('click', () => {
    const match = Scopebox.firstScopeOverlap(values());
    if (!match) return;
    const field = get('excluded');
    field.closest('details').open = true;
    field.focus();
    field.setSelectionRange(match.start, match.end);
  });
  updateOverlap();
  for (const id of ['included', 'deliverables', 'excluded']) {
    get(id).addEventListener('input', updateOverlap);
  }
  const questionOutput = get('question-output');
  const questionPicker = get('question-picker');
  let useAllQuestions = true;
  const questionOptions = Scopebox.intakeQuestions({}).map(question => {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    label.append(box, question);
    get('question-options').append(label);
    return {question, label, box};
  });
  function updateQuestions(reset = false) {
    if (reset) {
      useAllQuestions = true;
      questionPicker.open = false;
    }
    const open = new Set(Scopebox.intakeQuestions(values()));
    const selected = [];
    for (const {question, label, box} of questionOptions) {
      label.hidden = !open.has(question);
      box.checked = !label.hidden && (useAllQuestions || box.checked);
      if (box.checked) selected.push(question);
    }
    get('question-count').textContent = `${open.size} open`;
    get('question-selection').textContent = useAllQuestions ? 'All open' : `${selected.length} selected`;
    questionPicker.hidden = get('question-hint').hidden = !open.size;
    get('copy-questions').hidden = questionOutput.hidden = !selected.length;
    questionOutput.value = selected.map((q, i) => `${i + 1}. ${q}`).join('\n');
    get('question-status').textContent = !open.size ? 'All ten topics have entries. Review the details together.'
      : !selected.length ? 'Choose at least one question to copy.' : '';
  }
  updateQuestions();
  questionPicker.addEventListener('change', () => {
    useAllQuestions = false;
    updateQuestions();
  });
  get('all-questions').addEventListener('click', () => {
    useAllQuestions = true;
    updateQuestions();
  });
  get('clear-questions').addEventListener('click', () => {
    useAllQuestions = false;
    for (const {box} of questionOptions) box.checked = false;
    updateQuestions();
  });
  get('copy-questions').addEventListener('click', () => {
    if (questionOutput.value) copy(questionOutput, get('question-status'));
  });
  const scopeOutput = get('scope-output');
  function updateDraftReview() {
    clearExcerpt();
    clearCommentBlock();
    clearPlaceholderBlock();
    clearMove();
    overlapReview.update();
    duplicateReview.update();
    updateTiming();
    updateMatchCounts();
    updateRequired();
    updatePhrases();
  }
  function pairReview(panel, next, message, find, describe) {
    let current;
    function update(index = 0) {
      // Keep only the selected pair of ranges, even for long lists.
      let count = 0;
      current = undefined;
      for (const pair of find(scopeOutput.value)) {
        if (count === index) current = pair;
        count++;
      }
      next.hidden = count < 2;
      next.onclick = count < 2 ? null : () => update((index + 1) % count);
      panel.hidden = !current;
      const text = current ? describe(current, index + 1, count) : '';
      if (message.textContent !== text) message.textContent = text;
    }
    return {update, selected: () => current};
  }
  const overlapReview = pairReview(get('draft-overlap'), get('next-overlap'), get('draft-overlap-message'),
    Scopebox.draftOverlaps, (match, index, count) => {
      const label = match.label.length > 120 ? match.label.slice(0, 120) + '…' : match.label;
      const section = match.source.section === 'deliverables' ? 'Deliverables' : 'Included work';
      const position = count > 1 ? `Conflict ${index} of ${count}. ` : '';
      return `${position}“${label}” appears under “${section}” on line ${match.source.number} and “Not included” on line ${match.excluded.number}.`;
    });
  const duplicateReview = pairReview(get('duplicate-review'), get('next-duplicate'), get('duplicate-message'),
    Scopebox.draftDuplicates, ({first, repeat}, index, count) => {
      const position = count > 1 ? `Repeat ${index} of ${count}. ` : '';
      return `${position}Line ${repeat.number} repeats line ${first.number}. Check whether you need both.`;
    });
  function canUseLaunch(value) {
    // Inline wording from the brief becomes a standalone line under Timing.
    return !/^#{1,6}(?:[ \t]|$)/.test(value) && !Scopebox.createFenceReader()(value);
  }
  function updateTiming() {
    const mismatch = Scopebox.draftTimingMismatch(scopeOutput.value);
    get('timing-review').hidden = !mismatch;
    get('use-launch').hidden = !mismatch || !canUseLaunch(mismatch.launch.value);
    const message = get('timing-message');
    const shorten = value => value.length > 100 ? value.slice(0, 100) + '…' : value;
    const text = mismatch
      ? `Timing on line ${mismatch.timing.number} differs from the target launch window on line ${mismatch.launch.number}.`
        + ` The launch window says “${shorten(mismatch.launch.value)}” and Timing says “${shorten(mismatch.timing.value)}”.`
      : '';
    if (message.textContent !== text) message.textContent = text;
  }
  function bindSelection(side, find, button = side) {
    get('select-' + button).addEventListener('click', () => {
      const range = find(scopeOutput.value)?.[side];
      if (!range) return;
      scopeOutput.focus();
      scopeOutput.setSelectionRange(range.start, range.end);
    });
  }
  bindSelection('source', overlapReview.selected);
  bindSelection('excluded', overlapReview.selected, 'exclusion');
  bindSelection('first', duplicateReview.selected);
  bindSelection('repeat', duplicateReview.selected);
  bindSelection('launch', Scopebox.draftTimingMismatch);
  bindSelection('timing', Scopebox.draftTimingMismatch);
  const presetPattern = new RegExp(Scopebox.presetPattern, 'g');
  const matches = {
    comment: {label: 'possible HTML comment', find: Scopebox.draftComments},
    placeholder: {label: 'possible placeholder', find: Scopebox.draftPlaceholders},
    preset: {label: 'unedited preset prompt', find: text => text.matchAll(presetPattern)},
    'empty-section': {label: 'empty section', find: Scopebox.emptyDraftSections},
  };
  function updateMatchCounts() {
    for (const [kind, {find, label}] of Object.entries(matches)) {
      let count = 0;
      for (const match of find(scopeOutput.value)) count++;
      const status = get(kind + '-count');
      get(kind + '-review').hidden = count === 0;
      const text = count ? count + ' ' + label + (count === 1 ? '' : 's') : '';
      if (status.textContent !== text) status.textContent = text;
    }
  }
  function nextMatch(results) {
    const from = scopeOutput.selectionEnd;
    let first;
    for (const match of results) {
      first ??= match;
      if (match.index >= from) return match;
    }
    return first;
  }
  for (const [kind, {find}] of Object.entries(matches)) {
    get('next-' + kind).addEventListener('click', () => {
      const target = nextMatch(find(scopeOutput.value));
      if (!target) return;
      scopeOutput.focus();
      const end = target.end ?? target.index + (target.heading ?? target[0]).length;
      scopeOutput.setSelectionRange(target.index, end);
    });
  }
  // A reopened draft may already contain manual edits.
  let generatedDraft = null;
  let intakeDraft = null;
  function outlineFromIntake() {
    const answers = Object.fromEntries(fields.filter(id => form.contains(get(id))).map(id => [id, get(id).value]));
    try {
      return Scopebox.scope(answers);
    } catch {
      // Markdown and partial projects can have a draft without a usable intake.
      return null;
    }
  }
  let beforeEdit = null;
  function clearUndo() {
    beforeEdit = null;
    get('undo-restore').hidden = true;
    get('restore-status').textContent = '';
  }
  function editDraft(text, start, end) {
    scopeOutput.value = text;
    scopeOutput.dispatchEvent(new Event('input', {bubbles: true}));
    scopeOutput.focus();
    scopeOutput.setSelectionRange(start, end);
  }
  function applyEdit(action, text, start, originalLength, selectionStart, selectionLength) {
    const undo = {action, text: scopeOutput.value, start, end: start + originalLength};
    editDraft(text, selectionStart, selectionStart + selectionLength);
    get('undo-restore').textContent = 'Undo ' + action;
    beforeEdit = undo;
    get('undo-restore').hidden = false;
    get('restore-status').textContent = 'Draft updated. Undo is available until the next draft edit.';
  }
  function restoreDraft(text, start, originalLength, restoredLength, selectionStart = start) {
    applyEdit('restore', text, start, originalLength, selectionStart, restoredLength);
  }
  function useDate(source, target) {
    const draft = scopeOutput.value;
    const mismatch = Scopebox.draftTimingMismatch(draft);
    if (!mismatch || (source === 'launch' && !canUseLaunch(mismatch.launch.value))) return;
    const {value} = mismatch[source];
    const {start, end} = mismatch[target];
    const updated = draft.slice(0, start) + value + draft.slice(end);
    applyEdit('timing update', updated, start, end - start, start, value.length);
  }
  get('use-launch').addEventListener('click', () => useDate('launch', 'timing'));
  get('use-timing').addEventListener('click', () => useDate('timing', 'launch'));
  get('undo-restore').addEventListener('click', () => {
    if (!beforeEdit) return;
    const {action, text, start, end} = beforeEdit;
    editDraft(text, start, end);
    get('restore-status').textContent = action[0].toUpperCase() + action.slice(1) + ' undone.';
  });
  function showScope(draft, {reopened = false} = {}) {
    clearUndo();
    generatedDraft = reopened ? null : draft;
    intakeDraft = reopened && draft !== null ? outlineFromIntake() : generatedDraft;
    get('compare-intake').hidden = intakeDraft === null;
    scopeOutput.value = draft ?? '';
    clearMessage();
    updateDraftReview();
    const draftOnly = draft !== null && !fields.some(id => form.contains(get(id)) && get(id).value);
    get('draft-only').hidden = !draftOnly;
    scopeOutput.setAttribute('aria-describedby', 'draft-overlap-message duplicate-message timing-message empty-section-count comment-count placeholder-count preset-count' + (draftOnly ? ' draft-only' : ''));
    get('results').hidden = draft === null;
    resetComparison();
    clearSaved();
    get('saved-scope').open = false;
    get('empty').hidden = draft !== null;
    get('form-status').textContent = '';
  }
  const previous = get('previous');
  const previousOutput = get('previous-output');
  const previousStatus = get('previous-status');
  const compare = get('compare-scopes');
  const changes = get('changed-lines');
  const comparisonStatus = get('comparison-status');
  function resetComparison() {
    get('previous-sections').replaceChildren();
    changes.replaceChildren();
    comparisonStatus.textContent = '';
    get('comparison').hidden = true;
    get('resume-previous').textContent = get('results').hidden ? 'Resume editing' : 'Swap drafts';
    compare.hidden = previous.hidden || get('results').hidden;
    compare.setAttribute('aria-expanded', 'false');
    compare.textContent = 'Compare drafts';
  }
  function sectionStart(text, section, previous) {
    let start = previous?.start ?? 0;
    for (let i = previous?.line ?? 1; i < section.line; i++) start = text.indexOf('\n', start) + 1;
    return start;
  }
  function sectionLabel({line, title}) {
    const name = title.length > 80 ? title.slice(0, 80) + '…' : title;
    return `line ${line} · ${name}`;
  }
  const movePanel = get('move-section');
  const moveSource = get('move-source');
  const moveTarget = get('move-target');
  const moveApply = get('move-apply');
  let moveSections = [];
  function clearMove() {
    if (!movePanel.open && !moveSections.length && !get('move-status').textContent) return;
    movePanel.open = false;
    moveSections = [];
    moveSource.replaceChildren();
    moveTarget.replaceChildren();
    get('move-status').textContent = '';
    get('move-controls').hidden = true;
    moveApply.disabled = true;
  }
  function updatePositions() {
    moveTarget.replaceChildren(new Option('Choose a position', ''));
    moveApply.disabled = true;
    const from = Number(moveSource.value);
    for (const [i, section] of moveSections.entries()) {
      if (i === from || section.group !== moveSections[from].group) continue;
      const direction = i < from ? 'Before ' : 'After ';
      moveTarget.add(new Option(direction + sectionLabel(section), String(i)));
    }
  }
  movePanel.addEventListener('toggle', () => {
    if (!movePanel.open || moveSections.length) return;
    const text = scopeOutput.value;
    try {
      moveSections = Scopebox.draftSections(text);
    } catch (error) {
      get('move-status').textContent = error.message;
      return;
    }
    // A nonblank gap contains a top-level or unnamed heading. Never move across it.
    let group = 0;
    for (const [i, section] of moveSections.entries()) {
      const previous = moveSections[i - 1];
      section.start = sectionStart(text, section, previous);
      if (previous && text.slice(previous.start + previous.text.length, section.start).trim()) group++;
      section.group = group;
    }
    for (const [i, section] of moveSections.entries()) {
      if (moveSections[i - 1]?.group === section.group || moveSections[i + 1]?.group === section.group) {
        moveSource.add(new Option(sectionLabel(section), String(i)));
      }
    }
    if (!moveSource.length) {
      get('move-status').textContent = 'Add at least two named ## sections in the same group to move one.';
      return;
    }
    get('move-controls').hidden = false;
    updatePositions();
  });
  moveSource.addEventListener('change', updatePositions);
  moveTarget.addEventListener('change', () => { moveApply.disabled = !moveTarget.value; });
  moveApply.addEventListener('click', () => {
    if (!moveTarget.value || !moveSource.value) return;
    const from = Number(moveSource.value);
    const to = Number(moveTarget.value);
    const source = moveSections[from];
    if (from === to || source.group !== moveSections[to].group) return;
    const order = moveSections.slice();
    order.splice(from, 1);
    order.splice(to, 0, source);
    // Keep separators, the preamble and the final newline in their original slots.
    const text = scopeOutput.value;
    let result = '', end = 0, start = 0;
    for (const [i, section] of moveSections.entries()) {
      result += text.slice(end, section.start);
      if (i === to) start = result.length;
      result += order[i].text;
      end = section.start + section.text.length;
    }
    applyEdit('move', result + text.slice(end), source.start, source.text.length, start, source.text.length);
  });
  function selectButton(field, side, section) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link';
    button.textContent = `Select ${side} section · line ${section.line}`;
    button.addEventListener('click', () => {
      const start = sectionStart(field.value, section);
      field.focus();
      field.setSelectionRange(start, start + section.text.length);
    });
    return button;
  }
  const phrases = get('phrases');
  const phraseFile = get('phrase-file');
  const phraseFileStatus = get('phrase-file-status');
  let phraseReader = null;
  const blockPhrases = get('block-phrases');
  const phraseStatus = get('phrase-status');
  const nextPhrase = get('next-phrase');
  const phraseLocation = get('phrase-location');
  function* matchingLines(terms, text = scopeOutput.value) {
    // Textarea values use LF. Keep original offsets even when normalization changes length.
    const readFence = Scopebox.createFenceReader();
    let number = 0;
    for (const match of text.matchAll(/([^\n]*)(?:\n|$)/g)) {
      number++;
      if (!match[1]) continue;
      const rows = Scopebox.matchingTermLines(match[1], terms, !!readFence(match[1]));
      if (rows.length) yield {number, rows, index: match.index, end: match.index + match[1].length};
    }
  }
  function matchLocation(source, target) {
    const label = target.rows.length === 1 ? 'list line' : 'list lines';
    return `${source} line ${target.number} matches ${label} ${target.rows.join(', ')}.`;
  }
  const changeOutput = get('change-output');
  const messageStatus = get('message-phrase-status');
  let previewTerms;
  function firstWarning(source, text, terms) {
    const first = terms && text && matchingLines(terms, text).next().value;
    return first ? matchLocation(source, first) : '';
  }
  function updateSummaryCheck(summary) {
    const warning = summary.querySelector('.summary-warning');
    warning.textContent = firstWarning('Summary', summary.querySelector('textarea').value, previewTerms);
    summary.querySelector('span').textContent = '';
  }
  function updateOutputChecks(terms) {
    previewTerms = terms;
    const warning = firstWarning('Message', changeOutput.value, terms);
    if (messageStatus.textContent !== warning) messageStatus.textContent = warning;
    for (const summary of document.querySelectorAll('.change-summary')) updateSummaryCheck(summary);
  }
  function sharingProblem(source, text) {
    if (!blockPhrases.checked) return '';
    if (phraseReader) return 'Wait for the phrase list to finish loading.';
    try {
      return firstWarning(source, text, Scopebox.parseAvoidTerms(phrases.value));
    } catch (error) {
      return error.message;
    }
  }
  const blockComments = get('block-comments');
  const commentBlocked = get('comment-blocked');
  const excerptComment = get('excerpt-comment');
  let selectedSections = [];
  function commentWarning(field) {
    const inside = field === preview && selectedSections.length && Scopebox.sectionInsideComment(scopeOutput.value, selectedSections);
    if (inside) {
      const {line, opening} = inside;
      return `The section on draft line ${line} starts inside an HTML comment opened on line ${opening}.`;
    }
    const comment = Scopebox.draftComments(field.value).next().value;
    if (!comment) return '';
    const source = field === preview ? 'selection' : 'draft';
    return `Check the HTML comment on ${source} line ${comment.line}.`;
  }
  function clearCommentBlock() {
    commentBlocked.hidden = true;
    commentBlocked.textContent = '';
    excerptComment.textContent = commentWarning(preview);
    excerptComment.hidden = !excerptComment.textContent;
  }
  blockComments.addEventListener('change', clearCommentBlock);
  const blockPlaceholders = get('block-placeholders');
  const placeholderBlocked = get('placeholder-blocked');
  function clearPlaceholderBlock() {
    placeholderBlocked.hidden = true;
    placeholderBlocked.textContent = '';
  }
  blockPlaceholders.addEventListener('change', clearPlaceholderBlock);
  function selectUnfinishedText(field) {
    // Check selected sections in draft order so we can highlight the original text for editing.
    const parts = field === preview ? selectedSections : [{line: 1, text: scopeOutput.value}];
    for (const part of parts) {
      const placeholder = matches.placeholder.find(part.text).next().value;
      const prompt = matches.preset.find(part.text).next().value;
      if (!placeholder && !prompt) continue;
      const first = prompt && (!placeholder || prompt.index < placeholder.index) ? prompt : placeholder;
      const start = sectionStart(scopeOutput.value, part) + first.index;
      const label = first === prompt ? matches.preset.label : matches.placeholder.label;
      const line = part.line + part.text.slice(0, first.index).split('\n').length - 1;
      get(field === preview ? 'excerpt-status' : 'action-status').textContent = '';
      placeholderBlocked.textContent = `Sharing blocked. Check the ${label} on draft line ${line}.`;
      placeholderBlocked.hidden = false;
      scopeOutput.focus();
      scopeOutput.setSelectionRange(start, start + first[0].length);
      return true;
    }
    return false;
  }
  function canShare(field) {
    clearPlaceholderBlock();
    if (blockComments.checked && field !== changeOutput) {
      const issue = commentWarning(field);
      if (issue) {
        const selection = field === preview;
        get(selection ? 'excerpt-status' : 'action-status').textContent = '';
        const notice = selection ? excerptComment : commentBlocked;
        notice.textContent = 'Sharing blocked. ' + issue;
        notice.hidden = false;
        notice.focus();
        return false;
      }
    }
    if (blockPlaceholders.checked && field !== changeOutput && selectUnfinishedText(field)) return false;
    if (field === scopeOutput && blockRequired.checked && !updateRequired()) {
      get('action-status').textContent = '';
      get('required-review').open = true;
      requiredBlocked.textContent = 'Full scope blocked. ' + requiredStatus.textContent;
      requiredBlocked.hidden = false;
      requiredBlocked.focus();
      return false;
    }
    const source = field === scopeOutput ? 'Draft' : field === changeOutput ? 'Message' : 'Selection';
    const reason = sharingProblem(source, field.value);
    if (!reason) return true;
    get(field === preview ? 'excerpt-status' : 'action-status').textContent = '';
    get('phrase-review').open = true;
    phraseLocation.textContent = 'Sharing blocked. ' + reason;
    phraseLocation.focus();
    return false;
  }
  function updatePhrases() {
    phraseLocation.textContent = '';
    nextPhrase.hidden = true;
    nextPhrase.onclick = null;
    get('clear-phrases').hidden = !phraseReader && !phrases.value && !blockPhrases.checked;
    if (!phrases.value.trim() && !blockPhrases.checked) {
      phraseStatus.textContent = '';
      updateOutputChecks();
      return;
    }
    let terms;
    try {
      terms = Scopebox.parseAvoidTerms(phrases.value);
    } catch (error) {
      phraseStatus.textContent = error.message;
      updateOutputChecks();
      return;
    }
    updateOutputChecks(terms);
    let count = 0;
    for (const line of matchingLines(terms)) count++;
    const summary = count + (count === 1 ? ' matching line' : ' matching lines');
    if (phraseStatus.textContent !== summary) phraseStatus.textContent = summary;
    if (!count) return;
    nextPhrase.hidden = false;
    nextPhrase.onclick = () => {
      const target = nextMatch(matchingLines(terms));
      if (!target) return;
      phraseLocation.textContent = matchLocation('Draft', target);
      scopeOutput.focus();
      scopeOutput.setSelectionRange(target.index, target.end);
    };
  }
  function cancelPhraseImport() {
    phraseReader?.abort();
    phraseReader = null;
    phraseFileStatus.textContent = '';
  }
  function projectPhrases(text, current) {
    const project = Scopebox.parseProject(text);
    if (!project) throw new Error('Choose a valid Scopefirst v1 project file.');
    const {client, project: title} = project.fields;
    const names = [client.trim(), title.trim()].filter(Boolean);
    if (!names.length) throw new Error('This project has no client or project name.');
    const existing = current.trim() ? Scopebox.parseAvoidTerms(current) : [];
    const seen = new Set(existing.map(term => term.literal));
    const additions = [];
    for (const name of names) {
      const key = Scopebox.termKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      additions.push(name);
    }
    if (!additions.length) throw new Error('All names from this project are already listed.');
    return additions.join('\n');
  }
  get('add-phrases').addEventListener('click', () => phraseFile.click());
  phraseFile.addEventListener('change', () => {
    const file = phraseFile.files[0];
    if (!file) return;
    phraseFile.value = '';
    cancelPhraseImport();
    function failed(message) {
      phraseReader = null;
      updatePhrases();
      phraseFileStatus.textContent = message + ' The list is unchanged.';
    }
    const fromProject = /\.json$/i.test(file.name);
    if ((!fromProject && !/\.txt$/i.test(file.name)) || file.size > maxBytes) {
      return failed('Choose a .txt or .json file of 2 MiB or less.');
    }
    const reader = new FileReader();
    phraseReader = reader;
    phraseFileStatus.textContent = 'Reading phrases…';
    get('clear-phrases').hidden = false;
    reader.onerror = () => failed('Could not read the file.');
    reader.onload = () => {
      let text;
      try {
        text = new TextDecoder('utf-8', {fatal: true}).decode(reader.result).replace(/\r\n?/g, '\n');
      } catch {
        return failed('Choose a UTF-8 text file.');
      }
      const current = phrases.value;
      let combined, count;
      try {
        if (fromProject) text = projectPhrases(text, current);
        else if (text.trimStart().startsWith('{') && Scopebox.parseProject(text)) {
          return failed('Use a .json extension to add names from a saved project.');
        }
        combined = current + (current && !current.endsWith('\n') ? '\n' : '') + text;
        if (new Blob([combined]).size > maxBytes) return failed('Keep the combined list within 2 MiB.');
        Scopebox.parseAvoidTerms(text);
        count = Scopebox.parseAvoidTerms(combined).length;
      } catch (error) {
        return failed(error.message);
      }
      phraseReader = null;
      phrases.value = combined;
      phrases.dispatchEvent(new Event('input', {bubbles: true}));
      const added = fromProject ? 'Names added.' : 'File added.';
      phraseFileStatus.textContent = `${added} Checking ${count} distinct ${count === 1 ? 'phrase' : 'phrases'}.`;
    };
    reader.readAsArrayBuffer(file);
  });
  phrases.addEventListener('input', () => {
    cancelPhraseImport();
    updatePhrases();
  });
  blockPhrases.addEventListener('change', updatePhrases);
  get('clear-phrases').addEventListener('click', () => {
    cancelPhraseImport();
    phrases.value = '';
    blockPhrases.checked = false;
    updatePhrases();
    phrases.focus();
  });
  const requiredTitles = get('required-titles');
  const requiredStatus = get('required-status');
  const requiredFindings = get('required-findings');
  const blockRequired = get('block-required');
  const requiredBlocked = get('required-blocked');
  function resetReviewLists() {
    cancelPhraseImport();
    blockComments.checked = false;
    blockPlaceholders.checked = false;
    requiredTitles.value = '';
    blockRequired.checked = false;
    get('required-review').open = false;
    phrases.value = '';
    blockPhrases.checked = false;
    get('phrase-review').open = false;
  }
  function titleList() {
    const titles = new Map();
    for (const line of requiredTitles.value.split('\n')) {
      const title = line.trim();
      const key = title.toLowerCase();
      if (title && !titles.has(key)) titles.set(key, title);
      if (titles.size > maxSections) break;
    }
    return titles;
  }
  function updateRequired(useCurrent = false) {
    requiredBlocked.hidden = true;
    requiredBlocked.textContent = '';
    requiredFindings.replaceChildren();
    const titles = titleList();
    get('use-headings').hidden = titles.size > 0;
    get('clear-titles').hidden = !titles.size && !blockRequired.checked;
    if (!titles.size && !useCurrent) {
      requiredStatus.textContent = blockRequired.checked ? 'Add at least one required title.' : '';
      return false;
    }
    if (titles.size > maxSections) {
      requiredStatus.textContent = `Check up to ${maxSections} titles at a time.`;
      return false;
    }
    const groups = new Map();
    try {
      for (const section of Scopebox.draftSections(scopeOutput.value)) {
        const key = section.title.toLowerCase();
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(section);
      }
    } catch (error) {
      requiredStatus.textContent = 'Check paused';
      requiredFindings.textContent = error.message;
      return false;
    }
    if (useCurrent && !titles.size) {
      if (!groups.size) {
        requiredStatus.textContent = 'No named ## headings found.';
        return false;
      }
      for (const [key, group] of groups) titles.set(key, group[0].title);
      requiredTitles.value = [...titles.values()].join('\n');
      get('use-headings').hidden = true;
      get('clear-titles').hidden = false;
      requiredTitles.focus();
    }
    const list = document.createElement('ul');
    let missing = 0, repeated = 0, empty = 0;
    for (const [key, title] of titles) {
      const sections = groups.get(key) ?? [];
      let problem;
      if (!sections.length) {
        missing++;
        problem = 'Missing';
      } else if (sections.length > 1) {
        repeated++;
        problem = 'Repeated';
      } else if (blockRequired.checked && !Scopebox.emptyDraftSections(sections[0].text).next().done) {
        empty++;
        problem = 'Empty';
      } else continue;
      const item = document.createElement('li');
      item.textContent = problem + ' · ' + title;
      if (sections.length) item.append(document.createElement('br'));
      for (const section of sections) item.append(selectButton(scopeOutput, 'current', section));
      list.append(item);
    }
    if (list.childElementCount) requiredFindings.append(list);
    const problems = missing + repeated + empty;
    const summary = problems
      ? `${missing} missing · ${repeated} repeated` + (empty ? ` · ${empty} empty` : '')
      : `${titles.size} of ${titles.size} present once` + (blockRequired.checked ? ' with content' : '');
    if (requiredStatus.textContent !== summary) requiredStatus.textContent = summary;
    return problems === 0;
  }
  function headingNotice(message = '') {
    const status = get('heading-status');
    status.hidden = !message;
    status.textContent = message;
  }
  blockRequired.addEventListener('change', () => updateRequired());
  requiredTitles.addEventListener('input', () => {
    headingNotice();
    updateRequired();
  });
  get('use-headings').addEventListener('click', () => {
    headingNotice();
    updateRequired(true);
  });
  get('clear-titles').addEventListener('click', () => {
    requiredTitles.value = '';
    blockRequired.checked = false;
    headingNotice();
    updateRequired();
    requiredTitles.focus();
  });
  function addChangeSummary(panel, choices) {
    const summary = get('change-summary').content.firstElementChild.cloneNode(true);
    const preview = summary.querySelector('textarea');
    const status = summary.querySelector('span');
    const warning = summary.querySelector('.summary-warning');
    warning.id = panel.id + '-warning';
    const button = summary.querySelector('button');
    const showSections = summary.querySelector('.preview-changes');
    button.setAttribute('aria-describedby', warning.id);
    const lines = new Set();
    function update() {
      const selected = choices.filter(choice => choice.box.checked);
      preview.value = selected.map(choice => '- ' + choice.text).join('\n');
      summary.hidden = !selected.length;
      lines.clear();
      for (const {line} of selected) if (line) lines.add(line);
      showSections.disabled = !lines.size;
      updateSummaryCheck(summary);
    }
    for (const {box} of choices) box.addEventListener('change', update);
    button.addEventListener('click', () => {
      if (!summary.isConnected || !preview.value) return;
      const reason = sharingProblem('Summary', preview.value);
      if (reason) {
        status.textContent = '';
        warning.textContent = 'Sharing blocked. ' + reason;
        return;
      }
      copy(preview, status);
    });
    showSections.addEventListener('click', () => {
      if (!summary.isConnected || !lines.size) return;
      clearExcerpt();
      excerpt.open = true;
      populateExcerpt(lines);
      get('excerpt-output').focus();
    });
    panel.append(summary);
  }
  function compareSections(reference, source) {
    const panel = get(reference === previousOutput ? 'previous-sections' : 'saved-sections');
    panel.replaceChildren();
    let earlierSections, destinations;
    try {
      earlierSections = Scopebox.draftSections(reference.value);
      destinations = Scopebox.draftSections(scopeOutput.value);
    } catch (error) {
      const name = earlierSections ? 'current' : source;
      panel.textContent = `Cannot compare sections. Check the ${name} draft. ${error.message}`;
      return;
    }
    if (!earlierSections.length && !destinations.length) return;

    function restoreButton(earlier, current) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary restore';
      button.textContent = `Replace current section at line ${current.line} with ${source} section at line ${earlier.line}`;
      button.addEventListener('click', () => {
        if (!button.isConnected) return;
        const text = scopeOutput.value;
        const start = sectionStart(text, current);
        const end = start + current.text.length;
        restoreDraft(text.slice(0, start) + earlier.text + text.slice(end),
          start, current.text.length, earlier.text.length);
      });
      return button;
    }
    function sectionLines(earlier, current) {
      const control = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Compare lines in this section';
      control.append(summary);
      control.addEventListener('toggle', () => {
        if (!control.open || !control.isConnected || control.childElementCount > 1) return;
        const status = document.createElement('p');
        const rows = document.createElement('div');
        rows.className = 'changes';
        status.textContent = compareLines(reference, source, rows, earlier, current);
        control.append(status, rows);
      });
      return control;
    }
    function insertSection(section, next) {
      const text = scopeOutput.value;
      const start = next ? sectionStart(text, next) : text.length;
      let before = text.slice(0, start);
      // Keep existing whitespace and add only the missing line breaks.
      if (before && !before.endsWith('\n')) before += '\n';
      if (before && !/(?:^|\n)[ \t]*\n$/.test(before)) before += '\n';
      const after = next ? '\n\n' + text.slice(start) : text.endsWith('\n') ? '\n' : '';
      restoreDraft(before + section.text + after, start, 0, section.text.length, before.length);
    }
    function insertControl(earlier) {
      if (destinations.length === maxSections) {
        return `The current draft already has ${maxSections} sections. Remove one before inserting another.`;
      }
      const control = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = `Restore ${source} section from line ${earlier.line}`;
      control.append(summary);
      // Build the destination list only for a section the reviewer wants to restore.
      control.addEventListener('toggle', () => {
        if (!control.open || control.childElementCount > 1) return;
        const label = document.createElement('label');
        const position = document.createElement('select');
        position.add(new Option('End of current draft'));
        for (const section of destinations) position.add(new Option('Before ' + sectionLabel(section)));
        label.append('Insert at', position);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary restore';
        button.textContent = 'Insert section';
        button.addEventListener('click', () => {
          if (!button.isConnected) return;
          insertSection(earlier, destinations[position.selectedIndex - 1]);
        });
        control.append(label, button);
      });
      return control;
    }
    const list = document.createElement('ul');
    const choices = [];
    const labels = {repeated: 'Repeated heading', added: 'Added', removed: 'Removed', edited: 'Edited'};
    for (const {kind, before, after} of Scopebox.sectionChanges(earlierSections, destinations)) {
      const label = labels[kind];
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = `${label} · ${(after[0] ?? before[0]).title}`;
      if (kind === 'repeated') {
        item.append(title, document.createElement('br'));
      } else {
        const option = document.createElement('label');
        option.className = 'change-option';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.autocomplete = 'off';
        option.append(box, title);
        item.append(option);
        choices.push({box, text: title.textContent, line: after[0]?.line});
      }
      for (const section of before) item.append(selectButton(reference, source, section));
      for (const section of after) item.append(selectButton(scopeOutput, 'current', section));
      if (kind === 'edited') {
        item.append(restoreButton(before[0], after[0]), sectionLines(before[0], after[0]));
      }
      if (before.length === 1 && !after.length) item.append(insertControl(before[0]));
      list.append(item);
    }
    const hint = document.createElement('p');
    hint.textContent = 'Only named ## sections are compared here. Order is ignored.'
      + (list.childElementCount ? ' Choose a line number to select the whole section.' : '')
      + (choices.length ? ' Check titles to preview a change summary without section text.' : '');
    panel.append(list.childElementCount ? 'Section changes' : 'No changes within named sections.', hint);
    if (list.childElementCount) panel.append(list);
    if (choices.length) addChangeSummary(panel, choices);
  }
  function compareDrafts(reference, source, rows) {
    rows.replaceChildren();
    compareSections(reference, source);
    return compareLines(reference, source, rows);
  }
  function compareLines(reference, source, rows, earlier, current) {
    const maxLines = 500;
    const lines = text => text ? text.split('\n', maxLines + 1) : [];
    const before = lines(earlier?.text ?? reference.value);
    const after = lines(current?.text ?? scopeOutput.value);
    if (before.length > maxLines || after.length > maxLines) {
      return current
        ? `To compare lines, each version of this section must fit within ${maxLines} lines, including the heading.`
        : `To compare all lines, each draft must fit within ${maxLines} lines. You can still compare lines inside shorter edited sections.`;
    }
    // Match locally, but label lines and select text in the full drafts.
    const oldBase = earlier ? earlier.line - 1 : 0;
    const newBase = current ? current.line - 1 : 0;
    const currentStart = current ? sectionStart(scopeOutput.value, current) : 0;

    // Longest common subsequence keeps insertions from shifting every later match.
    const common = Array.from({length: before.length + 1}, () => new Uint16Array(after.length + 1));
    for (let i = before.length - 1; i >= 0; i--) {
      for (let j = after.length - 1; j >= 0; j--) {
        common[i][j] = before[i] === after[j]
          ? 1 + common[i + 1][j + 1]
          : Math.max(common[i + 1][j], common[i][j + 1]);
      }
    }
    let removed = 0, added = 0;
    function showLine(field, line, index, start) {
      const button = document.createElement('button');
      button.type = 'button';
      const old = field === reference;
      button.className = old ? 'removed' : 'added';
      const label = document.createElement('strong');
      label.textContent = `${old ? 'Removed · ' + source : 'Added · current'} line ${(old ? oldBase : newBase) + index + 1}`;
      button.append(label, line || '(blank line)');
      button.addEventListener('click', () => {
        field.focus();
        field.setSelectionRange(start, start + line.length);
      });
      rows.append(button);
    }
    function range(start, end) {
      return end === start + 1 ? 'line ' + end : `lines ${start + 1}–${end}`;
    }
    function showRestore(oldFrom, oldTo, newFrom, newTo, offset) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'restore';
      const original = `${source} ${range(oldBase + oldFrom, oldBase + oldTo)}`;
      const target = `current ${range(newBase + newFrom, newBase + newTo)}`;
      if (oldFrom === oldTo) button.textContent = `Remove ${target}`;
      else if (newFrom === newTo) button.textContent = `Insert ${original} at line ${newBase + newFrom + 1}`;
      else button.textContent = `Replace ${target} with ${original}`;
      button.addEventListener('click', () => {
        if (!button.isConnected) return;
        const restored = before.slice(oldFrom, oldTo);
        const updated = [...after.slice(0, newFrom), ...restored, ...after.slice(newTo)].join('\n');
        const draft = scopeOutput.value;
        const length = current?.text.length ?? draft.length;
        const text = draft.slice(0, currentStart) + updated + draft.slice(currentStart + length);
        // An insertion or removal at the end has no following line inside the section.
        restoreDraft(text, Math.min(offset, currentStart + length), after.slice(newFrom, newTo).join('\n').length,
          restored.join('\n').length, Math.min(offset, currentStart + updated.length));
      });
      rows.append(button);
    }
    let i = 0, j = 0;
    let oldStart = earlier ? sectionStart(reference.value, earlier) : 0, newStart = currentStart;
    while (i < before.length || j < after.length) {
      if (before[i] === after[j]) {
        oldStart += before[i++].length + 1;
        newStart += after[j++].length + 1;
        continue;
      }
      // One action per uninterrupted run of differences between matching lines.
      const oldFrom = i, newFrom = j, offset = newStart;
      while (before[i] !== after[j]) {
        if (j === after.length || (i < before.length && common[i + 1][j] >= common[i][j + 1])) {
          showLine(reference, before[i], i, oldStart);
          oldStart += before[i++].length + 1;
          removed++;
        } else {
          showLine(scopeOutput, after[j], j, newStart);
          newStart += after[j++].length + 1;
          added++;
        }
      }
      showRestore(oldFrom, i, newFrom, j, offset);
    }
    return removed || added
      ? `${removed} removed · ${added} added. Choose a line to select it. The button below each group edits the current draft.`
      : 'The drafts are identical.';
  }
  compare.addEventListener('click', () => {
    if (!get('comparison').hidden) return resetComparison();
    get('comparison').hidden = false;
    compare.setAttribute('aria-expanded', 'true');
    compare.textContent = 'Hide comparison';
    comparisonStatus.textContent = compareDrafts(previousOutput, 'previous', changes);
  });
  // Opening and comparing must both reject projects renamed to .md. Their
  // raw JSON can contain private notes that must never become draft text.
  function parseScopeFile(bytes, markdown) {
    let text;
    try {
      text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    } catch {
      return {error: 'Choose a UTF-8 text file.'};
    }
    if (!markdown) {
      return Scopebox.parseProject(text) ?? {error: 'Choose a valid Scopefirst v1 project file.'};
    }
    if (!text.trim() || text.includes('\0') || /^\s*(?:\{\s*"|<!doctype\s+html\b|<html\b)/i.test(text)) {
      return {error: 'Choose a nonempty Markdown scope saved as UTF-8 text.'};
    }
    return {fields: blankAnswers(), draft: text.replace(/\r\n?/g, '\n')};
  }

  const savedFile = get('saved-file');
  const savedOutput = get('saved-output');
  const savedStatus = get('saved-status');
  const savedLines = get('saved-lines');
  const compareSaved = get('compare-saved');
  const addHeadings = get('add-headings');
  function addReferenceHeadings() {
    let sections;
    try {
      sections = Scopebox.draftSections(savedOutput.value);
    } catch (error) {
      return 'Check the reference scope. ' + error.message;
    }
    if (!sections.length) return 'The reference has no named ## headings.';
    const titles = titleList();
    const added = [];
    for (const {title} of sections) {
      const key = title.toLowerCase();
      if (titles.has(key)) continue;
      titles.set(key, title);
      added.push(title);
    }
    if (titles.size > maxSections) return `Nothing added. The combined list exceeds ${maxSections} distinct titles.`;
    if (!added.length) return 'All reference headings are already listed.';
    const current = requiredTitles.value;
    requiredTitles.value = current + (current && !current.endsWith('\n') ? '\n' : '') + added.join('\n');
    updateRequired();
    return `Added ${added.length} ${added.length === 1 ? 'title' : 'titles'} from the reference.`;
  }
  addHeadings.addEventListener('click', () => {
    if (savedOutput.hidden) return;
    get('required-review').open = true;
    headingNotice(addReferenceHeadings());
    requiredTitles.focus();
  });
  let savedReader = null;
  let referenceSource = 'saved';
  function clearSaved() {
    savedReader?.abort();
    savedReader = null;
    referenceSource = 'saved';
    savedFile.value = '';
    get('saved-name').textContent = '';
    savedOutput.value = '';
    savedOutput.hidden = true;
    addHeadings.hidden = true;
    headingNotice();
    get('clear-saved').hidden = true;
    compareSaved.hidden = true;
    get('saved-sections').replaceChildren();
    savedLines.replaceChildren();
    savedStatus.textContent = '';
  }
  function reviewSaved() {
    savedStatus.textContent = compareDrafts(savedOutput, referenceSource, savedLines);
    compareSaved.hidden = true;
  }
  function showReference(source, name, draft) {
    referenceSource = source;
    get('saved-name').textContent = name;
    savedOutput.value = draft;
    savedOutput.hidden = false;
    addHeadings.hidden = false;
    get('clear-saved').hidden = false;
    reviewSaved();
  }
  get('compare-intake').addEventListener('click', () => {
    if (intakeDraft === null) return;
    clearSaved();
    showReference('intake', 'Outline from current intake', intakeDraft);
  });
  compareSaved.addEventListener('click', () => {
    reviewSaved();
    savedOutput.focus();
  });
  get('clear-saved').addEventListener('click', () => {
    const trigger = referenceSource === 'intake' ? 'compare-intake' : 'choose-saved';
    clearSaved();
    get(trigger).focus();
  });
  get('choose-saved').addEventListener('click', () => savedFile.click());
  savedFile.addEventListener('change', () => {
    const file = savedFile.files[0];
    if (!file) return;
    clearSaved();
    const markdown = /\.md$/i.test(file.name);
    if ((!markdown && !/\.json$/i.test(file.name)) || file.size > maxBytes) {
      savedStatus.textContent = 'Choose a .md or .json file of 2 MiB or less.';
      return;
    }
    savedStatus.textContent = markdown ? 'Reading Markdown…' : 'Reading saved project…';
    get('clear-saved').hidden = false;
    const reader = new FileReader();
    savedReader = reader;
    function failed(message) {
      clearSaved();
      savedStatus.textContent = message;
    }
    reader.onerror = () => failed('Could not read the file. Try again.');
    reader.onload = () => {
      savedReader = null;
      const {draft, error} = parseScopeFile(reader.result, markdown);
      if (error) return failed(error);
      if (!draft?.trim() || draft.includes('\0')) {
        return failed('Choose a project with a nonempty text draft. Templates have no draft to compare.');
      }
      showReference('saved', file.name, draft);
    };
    reader.readAsArrayBuffer(file);
  });
  const currentDraft = () => get('results').hidden ? null : scopeOutput.value;
  let savedAnswers = values();
  let savedDraft = null;
  let markdownCopy = null;
  let previousUnsaved = false;
  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }
  function updateUnsaved() {
    const draft = currentDraft();
    const markdownOnly = draft !== null && draft === markdownCopy && fields.every(id => !get(id).value);
    const projectUnsaved = !markdownOnly &&
      (draft !== savedDraft || fields.some(id => get(id).value !== savedAnswers[id]));
    const notice = get('unsaved');
    const message = projectUnsaved && previousUnsaved ? 'Unsaved project and previous scope'
      : projectUnsaved ? 'Unsaved project' : previousUnsaved ? 'Unsaved previous scope' : '';
    if (notice.textContent === message) return;
    notice.textContent = message;
    if (message) window.addEventListener('beforeunload', warnBeforeLeaving);
    else window.removeEventListener('beforeunload', warnBeforeLeaving);
  }
  function clearPrevious() {
    previousUnsaved = false;
    previous.hidden = true;
    resetComparison();
    previous.open = false;
    previousOutput.value = '';
    previousStatus.textContent = '';
  }
  function keepEdits(nextDraft) {
    const current = scopeOutput.value;
    if (!current.trim() || current === generatedDraft || current === nextDraft) return;
    setPrevious(current);
  }
  function setPrevious(current) {
    previousUnsaved = current !== savedDraft && current !== markdownCopy;
    previousOutput.value = current;
    previousStatus.textContent = '';
    previous.hidden = false;
    previous.open = true;
  }
  get('resume-previous').addEventListener('click', () => {
    if (previous.hidden) return;
    cancelPendingOpen();
    const draft = previousOutput.value;
    const backedUp = !previousUnsaved;
    const current = currentDraft();
    if (current === null) clearPrevious();
    else setPrevious(current);
    // Carry the earlier download with the draft, after checking the outgoing copy.
    if (backedUp) markdownCopy = draft;
    showScope(draft, {reopened: true});
    // Swapping back to an untouched outline must not displace the other draft on regeneration.
    if (draft === intakeDraft) generatedDraft = draft;
    updateUnsaved();
    get('restore-status').textContent = 'Check this draft against your current intake before sharing.';
    scopeOutput.focus();
    scopeOutput.setSelectionRange(0, 0);
  });
  get('copy-previous').addEventListener('click', () => copy(previousOutput, previousStatus));
  get('download-previous').addEventListener('click', () => {
    if (previous.hidden) return;
    download(new Blob([previousOutput.value], {type: 'text/markdown;charset=utf-8'}), 'previous-scope.md', previousStatus);
    previousUnsaved = false;
    updateUnsaved();
  });
  get('clear-previous').addEventListener('click', () => {
    clearPrevious();
    updateUnsaved();
    (get('results').hidden ? form.querySelector('[type=submit]') : scopeOutput).focus();
  });
  form.addEventListener('input', event => {
    if (questionPicker.contains(event.target)) return;
    const identityChanged = identityFields.includes(event.target.id);
    updateQuestions(identityChanged);
    if (identityChanged) {
      clearPrevious();
      resetReviewLists();
      markdownCopy = null;
      resetTemplate();
    } else keepEdits(null);
    showScope(null);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const draft = Scopebox.scope(values());
      keepEdits(draft);
      showScope(draft);
      updateUnsaved();
      get('action-status').textContent = 'Your draft is ready to review.';
    }
    catch (error) { get('form-status').textContent = error.message; }
  });
  function clearMessage() {
    get('change-result').hidden = true;
    if (changeOutput.value) phraseLocation.textContent = '';
    changeOutput.value = '';
    messageStatus.textContent = '';
    get('action-status').textContent = '';
  }
  for (const field of ['change', 'impact', 'fee']) get(field).addEventListener('input', clearMessage);
  get('make-change').addEventListener('click', () => {
    clearMessage();
    try {
      changeOutput.value = Scopebox.changeMessage(values());
      get('change-result').hidden = false;
      updatePhrases();
      get('action-status').textContent = 'Review the message before sending.';
    } catch (error) {
      get('action-status').textContent = error.message;
    }
  });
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
  scopeOutput.addEventListener('input', () => {
    clearUndo();
    get('action-status').textContent = '';
    resetComparison();
    if (!savedOutput.hidden && compareSaved.hidden) {
      get('saved-sections').replaceChildren();
      savedLines.replaceChildren();
      savedStatus.textContent = 'The current draft changed. Compare again to refresh the results.';
      compareSaved.hidden = false;
    }
    updateDraftReview();
  });
  get('copy-scope').addEventListener('click', () => {
    if (canShare(scopeOutput)) copy(scopeOutput);
  });
  get('copy-change').addEventListener('click', () => {
    if (changeOutput.value && canShare(changeOutput)) copy(changeOutput);
  });
  function download(blob, name, status = get('action-status')) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `Download requested for ${name}.`;
  }
  get('download').addEventListener('click', () => {
    if (!canShare(scopeOutput)) return;
    download(new Blob([scopeOutput.value], {type: 'text/markdown;charset=utf-8'}), 'project-scope.md');
    markdownCopy = scopeOutput.value;
    updateUnsaved();
  });
  get('download-html').addEventListener('click', () => {
    if (!canShare(scopeOutput)) return;
    const html = Scopebox.renderHtml(scopeOutput.value);
    download(new Blob([html], {type: 'text/html;charset=utf-8'}), 'project-scope.html');
  });

  const excerpt = get('excerpt');
  const options = get('excerpt-options');
  const preview = get('excerpt-output');
  const excerptStatus = get('excerpt-status');
  function clearExcerpt() {
    if (!excerpt.open && !options.childElementCount) return;
    excerpt.open = false;
    options.replaceChildren();
    get('excerpt-count').textContent = '';
    get('excerpt-result').hidden = true;
    preview.value = '';
    selectedSections = [];
    excerptStatus.textContent = '';
  }
  excerpt.addEventListener('toggle', () => {
    if (!excerpt.open || options.childElementCount) return;
    populateExcerpt();
  });
  function populateExcerpt(lines = new Set()) {
    const count = get('excerpt-count');
    let sections;
    try {
      sections = Scopebox.draftSections(scopeOutput.value);
    } catch (error) {
      count.textContent = error.message;
      return;
    }
    if (!sections.length) {
      count.textContent = 'Add a heading such as “## Deliverables” on its own line to select a section.';
      return;
    }
    function updatePreview() {
      selectedSections = sections.filter(section => section.box.checked);
      preview.value = selectedSections.map(section => section.text).join('\n\n');
      clearCommentBlock();
      clearPlaceholderBlock();
      count.textContent = selectedSections.length + ' of ' + sections.length + ' selected';
      get('excerpt-result').hidden = !selectedSections.length;
      excerptStatus.textContent = '';
      phraseLocation.textContent = '';
    }
    for (const section of sections) {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = lines.has(section.line);
      section.box = box;
      box.addEventListener('change', updatePreview);
      label.append(box, section.title + ' · line ' + section.line);
      options.append(label);
    }
    updatePreview();
  }
  get('copy-excerpt').addEventListener('click', () => {
    if (preview.value && canShare(preview)) copy(preview, excerptStatus);
  });
  get('excerpt-md').addEventListener('click', () => {
    if (!preview.value || !canShare(preview)) return;
    download(new Blob([preview.value], {type: 'text/markdown;charset=utf-8'}), 'scope-selection.md', excerptStatus);
  });
  get('excerpt-html').addEventListener('click', () => {
    if (!preview.value || !canShare(preview)) return;
    const html = Scopebox.renderHtml(preview.value);
    download(new Blob([html], {type: 'text/html;charset=utf-8'}), 'scope-selection.html', excerptStatus);
  });

  const sizeError = 'Project files must be 2 MiB or smaller.';
  const status = get('project-status');
  const picker = get('project-file');
  let projectReader = null;
  let pending = null;
  let pendingFills = [];
  function resetProjectPrompt(message) {
    projectReader?.abort();
    projectReader = null;
    get('open-project').disabled = false;
    pending = null;
    get('new-answers').hidden = true;
    get('keep-options').replaceChildren();
    get('replace-project').textContent = 'Replace current work';
    get('incoming-draft').value = '';
    get('markdown-preview').hidden = true;
    pendingFills = [];
    get('project-confirm').hidden = true;
    get('template-fill').hidden = true;
    get('fill-preview').replaceChildren();
    get('fill-summary').textContent = '';
    status.textContent = message;
  }
  function projectBlob(answers, draft, feedback) {
    const project = {format: 'scopefirst', version: 1, fields: answers, draft};
    const blob = new Blob([JSON.stringify(project, null, 2)], {type: 'application/json;charset=utf-8'});
    if (blob.size > maxBytes) {
      feedback.textContent = sizeError;
      return;
    }
    return blob;
  }
  function saveProject(answers, draft, filename, feedback) {
    const blob = projectBlob(answers, draft, feedback);
    if (!blob) return;
    download(blob, filename, feedback);
    return true;
  }
  get('save-project').addEventListener('click', () => {
    resetProjectPrompt('');
    const answers = values();
    const draft = currentDraft();
    if (saveProject(answers, draft, 'scopefirst-project.json', status)) {
      savedAnswers = answers;
      savedDraft = draft;
      if (draft === previousOutput.value) previousUnsaved = false;
      updateUnsaved();
    }
  });

  const templateStatus = get('template-status');
  const templateButton = get('save-template');
  const templateFields = ['included', 'deliverables', 'excluded', 'revisions', 'assumptions'];
  function reviewAnswerNames(field, warning) {
    let client = Scopebox.termKey(get('client').value);
    let project = Scopebox.termKey(get('project').value);
    if (!client && !project) return;
    // Intake answers are plain text. Select the original line even if normalization changes its length.
    let number = 0;
    for (const match of field.value.matchAll(/([^\n]*)(?:\n|$)/g)) {
      number++;
      const key = Scopebox.termKey(match[1]);
      const hasClient = client && key.includes(client);
      const hasProject = project && key.includes(project);
      if (!hasClient && !hasProject) continue;
      const names = hasClient && hasProject ? 'client and project names' : hasClient ? 'client name' : 'project name';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = `Review ${names} on line ${number}`;
      const start = match.index;
      const end = start + match[1].length;
      button.addEventListener('click', () => {
        const details = field.closest('details');
        if (details) details.open = true;
        field.focus();
        field.setSelectionRange(start, end);
      });
      warning.append(button);
      if (hasClient) client = '';
      if (hasProject) project = '';
      if (!client && !project) break;
    }
  }
  function answerOption(id, prefix, container, onChange) {
    const field = get(id);
    const label = document.createElement('label');
    const choice = document.createElement('input');
    choice.type = 'checkbox';
    choice.id = prefix + id;
    choice.autocomplete = 'off';
    label.append(choice, field.labels[0].textContent.trim());
    const preview = document.createElement('pre');
    preview.id = prefix === 'reuse-' ? 'preview-' + id : choice.id + '-preview';
    const warning = document.createElement('div');
    warning.id = choice.id + '-names';
    warning.className = 'answer-names';
    warning.setAttribute('role', 'status');
    choice.setAttribute('aria-describedby', warning.id + ' ' + preview.id);
    container.append(label, warning, preview);
    function refresh() {
      choice.disabled = !field.value.trim();
      // Unrelated intake edits should not rescan or announce an unchanged selection.
      if (choice.checked && !preview.hidden && preview.textContent === field.value) return;
      preview.hidden = !choice.checked;
      preview.textContent = choice.checked ? field.value : '';
      warning.replaceChildren();
      if (choice.checked) reviewAnswerNames(field, warning);
    }
    refresh();
    choice.addEventListener('change', onChange ?? refresh);
    return {id, field, choice, preview, refresh};
  }
  const templateOptions = templateFields.map(id => {
    const option = answerOption(id, 'reuse-', get('template-options'), updateTemplate);
    const {field, choice} = option;
    field.addEventListener('input', () => {
      choice.checked = false;
      updateTemplate();
    });
    return option;
  });
  function resetTemplate() {
    for (const {choice} of templateOptions) choice.checked = false;
    updateTemplate();
  }
  function updateTemplate() {
    templateStatus.textContent = '';
    for (const option of templateOptions) option.refresh();
    templateButton.disabled = !templateOptions.some(option => option.choice.checked);
  }
  resetTemplate();
  function selectedAnswers(options) {
    const answers = blankAnswers();
    for (const {id, choice, preview} of options) {
      if (choice.checked) answers[id] = preview.textContent;
    }
    return answers;
  }
  templateButton.addEventListener('click', () => {
    saveProject(selectedAnswers(templateOptions), null, 'scopefirst-template.json', templateStatus);
  });
  get('new-project').addEventListener('click', () => {
    resetProjectPrompt('Start a new project?');
    const options = templateFields.filter(id => get(id).value.trim())
      .map(id => answerOption(id, 'keep-', get('keep-options')));
    pending = {fresh: true, draft: null, options};
    get('new-answers').hidden = !options.length;
    get('replace-project').textContent = 'Start new project';
    get('project-confirm').hidden = false;
  });

  // Templates use the v1 project format. Check the contents, regardless of filename.
  function previewTemplate(data) {
    if (data.draft !== null || fields.some(id => !templateFields.includes(id) && data.fields[id] !== '')) return;
    const answers = templateOptions.filter(({id}) => data.fields[id].trim());
    if (!answers.length) return;
    const skipped = [];
    const preview = get('fill-preview');
    for (const {id, field} of answers) {
      const name = field.labels[0].textContent.trim();
      if (field.value.trim()) {
        skipped.push(name);
        continue;
      }
      pendingFills.push(field);
      const label = document.createElement('strong');
      label.textContent = name;
      const text = document.createElement('pre');
      text.textContent = data.fields[id];
      preview.append(label, text);
    }
    get('fill-summary').textContent = (pendingFills.length ? 'Review the answers to add.' : 'No matching blanks to fill.')
      + (skipped.length ? ' Already filled — ' + skipped.join(', ') : '');
    get('fill-hint').hidden = get('fill-blanks').hidden = !pendingFills.length;
    get('template-fill').hidden = false;
  }
  get('keep-options').addEventListener('change', () => {
    if (status.textContent === sizeError) status.textContent = 'Start a new project?';
  });
  function cancelPendingOpen() {
    if (pending?.fresh) resetProjectPrompt('Your work changed. Choose New project again to start over.');
    else if (pending || projectReader) resetProjectPrompt('Your work changed. Open the file again to review it.');
  }
  form.addEventListener('submit', cancelPendingOpen);
  document.addEventListener('input', event => {
    if (fields.includes(event.target.id) || event.target === scopeOutput || (pending?.fresh && (event.target === requiredTitles || event.target === phrases))) {
      cancelPendingOpen();
      updateUnsaved();
    }
  });
  get('fill-blanks').addEventListener('click', () => {
    if (!pendingFills.length) return;
    if (pendingFills.some(field => field.value.trim())) return cancelPendingOpen();
    for (const field of pendingFills) field.value = pending.fields[field.id];
    keepEdits(null);
    showScope(null);
    resetTemplate();
    updateOverlap();
    updateQuestions();
    updateUnsaved();
    resetProjectPrompt('Blank answers filled. Review the intake and choose Create scope.');
  });
  get('open-project').addEventListener('click', () => {
    resetProjectPrompt('');
    picker.click();
  });
  picker.addEventListener('change', () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    const markdown = /\.md$/i.test(file.name);
    if (file.size > maxBytes) return resetProjectPrompt('Choose a file of 2 MiB or less.');
    resetProjectPrompt(markdown ? 'Reading Markdown…' : 'Reading project…');
    get('open-project').disabled = true;
    const reader = new FileReader();
    projectReader = reader;
    reader.onerror = () => resetProjectPrompt('Could not read this file. Try opening it again.');
    reader.onload = () => {
      projectReader = null;
      get('open-project').disabled = false;
      const data = parseScopeFile(reader.result, markdown);
      if (data.error) return resetProjectPrompt(data.error + ' Your work is unchanged.');
      pending = data;
      if (markdown) {
        get('incoming-draft').value = data.draft;
        get('markdown-preview').hidden = false;
        status.textContent = `Ready to edit “${file.name}”.`;
      } else {
        const title = data.fields.project.trim() || 'Untitled project';
        status.textContent = `Ready to open “${title}”.`;
        previewTemplate(data);
      }
      get('project-confirm').hidden = false;
    };
    reader.readAsArrayBuffer(file);
  });
  get('cancel-project').addEventListener('click', () => {
    const trigger = pending?.fresh ? 'new-project' : 'open-project';
    resetProjectPrompt('Your work is unchanged.');
    get(trigger).focus();
  });
  get('replace-project').addEventListener('click', () => {
    if (!pending) return;
    const {fresh, draft} = pending;
    const answers = fresh ? selectedAnswers(pending.options) : pending.fields;
    if (fresh && !projectBlob(answers, null, status)) return;
    clearPrevious();
    for (const id of fields) get(id).value = answers[id];
    resetReviewLists();
    showScope(draft, {reopened: true});
    savedAnswers = fresh ? blankAnswers() : values();
    savedDraft = currentDraft();
    markdownCopy = null;
    updateUnsaved();
    resetTemplate();
    updateOverlap();
    updateQuestions(true);
    if (fresh) {
      resetProjectPrompt('New project started.');
      get('client').focus();
      return;
    }
    const markdown = !get('markdown-preview').hidden;
    resetProjectPrompt(markdown ? 'Markdown opened with a blank intake.' : 'Project opened. Review all details before sharing.');
    if (markdown) {
      scopeOutput.focus();
      scopeOutput.setSelectionRange(0, 0);
    }
  });
})();
