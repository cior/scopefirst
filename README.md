# scopefirst — working name

A local-first prototype for intake briefs, editable project scopes, and copy-ready change-request messages. Outputs are editable project outlines for discussion, not legal contracts or legal advice. Review details with the client and obtain appropriate professional advice when needed.

## Run locally

Requires Node.js 20 or newer. Install development dependencies and build:

```sh
npm ci
npm run build
node dist/cli.js ui --out scopefirst-ui.html
```

Open `scopefirst-ui.html` in a browser. It is a self-contained offline document. Enter intake and scope details, edit the resulting outline, copy or download it as Markdown or HTML, and draft a change message. No inputs are sent to a server or saved automatically; a browser may retain form or download history according to its settings. Exports can contain whatever you enter—review before sharing. Clipboard access varies by browser; when unavailable, the text is selected for manual copying.

## Edit a Markdown scope without retyping the intake

Open **Save or open a project**, choose **Open project…** and select a UTF-8 `.md` file up to 2 MiB. Check the preview, then choose **Replace current work**. This clears both drafts, intake answers and change notes. **Cancel** keeps your work. To compare an earlier file while keeping the current project, use **Compare with intake or a saved scope** instead.

Edit the text under **Project scope**. If you started with a CLI outline, choose **Select next preset prompt** to jump to each unchanged prompt, such as `[Agree revision cap]`. The count updates as you edit. The check recognizes the original wording with or without Markdown escapes and can miss partially edited prompts.

Use **Download Markdown** to keep the edited scope. Line endings are normalized to LF. The page does not reconstruct intake answers from Markdown. Save edits before filling in the intake because entering client, studio or project names clears the draft. To resume with intake answers and notes, use a saved JSON project.

## Check a reused draft for old names

Open **Check for old names and phrases** and enter the previous client's name, project name or internal labels, one per line. Choose **Select next matching line** to highlight a whole line in the draft. For example, if the first two phrases appear together on line 8, the editor counts one matching line and reports "Draft line 8 matches list lines 1, 2."

The editor checks both the Markdown and the wording readers see in printable HTML. For example, entering `Old Studio` also catches `**Old** Studio`. Inside fenced examples the stars stay literal.

Choose **Add phrases or project names…** to extend the list from a local UTF-8 file.

- Select a saved Scopefirst `.json` project to check for its client and project names. For example, if the earlier client was `Acme Bakery`, the check finds `**Acme** Bakery` in your current draft. Only those two name fields can add phrases. Blank names and names already on the list are skipped. Your current intake, draft and change notes stay in place.
- Select a `.txt` file from the CLI’s `--avoid-terms` check to append its lines. Start with an empty list to keep line numbers aligned with the file. Blank lines count toward line numbers, and duplicate phrases use their first line.

The file and combined list must each fit within 2 MiB. If the file is unreadable, contains no phrases or would put the list over 100 distinct phrases, the editor keeps your original list. Importing leaves **Block sharing on a match** as you set it.

The count updates as you edit. Selection starts after the current selection and wraps to the top. The check uses the same [matching rules as the CLI](#catch-an-old-client-name-before-sharing), including headings and fenced examples. Enter up to 100 distinct phrases. A short phrase can match inside a longer word, and a name split across lines can go undetected.

By default, matches are warnings. Turn on **Block sharing on a match** to stop the current scope’s copy and download buttons when a listed phrase appears. If the previous client’s name appears only in **Budget**, you can still copy or download **Deliverables** alone under **Share selected sections**.

Choose **Draft change message** to check the client message separately. For example, a previous client’s name in **Possible impact** can trigger a warning above the message even when the scope shows zero matches. Edit the impact and draft the message again to recheck it.

With blocking on, the editor checks only the text you choose to copy or download. It reports the first matching line in the draft, selection, message or [change summary](#copy-a-short-update-for-a-client) and the corresponding list lines. An empty or invalid list also blocks these actions until you fix the list or turn blocking off.

**Review the text before sharing.** Manual copying, copying or downloading the full previous draft, intake questions, templates and project saves bypass this check. Project files still contain the full draft. The list and checkbox setting stay in this tab across regeneration and are excluded from saves and exports. **Clear phrases**, changing the client, studio or project name, or replacing the project clears the list and turns blocking off.

## Find placeholders before sharing

If the draft says “Fixed fee, travel TBD”, choose **Select next placeholder** to highlight just “TBD” for editing. The button starts at the end of your selection and wraps to the top. The count updates as you edit and when you reopen a project. Each occurrence counts separately, so a tentative date repeated in the brief and the timing section appears twice.

The check looks for whole words and phrases in the current draft, ignoring case. It flags “TBD”, “TBC”, “to be agreed”, “to be confirmed”, “to be decided” and “to be determined”. It also flags “to agree” at the end of a line, with or without a final period. Review the matches yourself. The check includes code examples and can miss other wording.

By default, these are warnings. Turn on **Block sharing the scope or selection if it contains placeholders or preset prompts** to stop copying or downloading Markdown or HTML with unfinished text. The editor highlights the first match in the draft, including an unchanged preset prompt like `[Agree revision cap]`. If only **Budget** says `TBD`, you can still share **Deliverables** on its own.

You can still save the project. Manual copying, previous drafts, messages and change summaries bypass this check. The setting resets when you change the client, studio or project name, replace the project or reload the page.

## Check for internal notes in HTML comments

A note like `<!-- ask the team about pricing -->` can disappear in a Markdown preview. The Markdown file still contains it, and Scopefirst’s HTML export displays it as text.

Choose **Select next comment** to highlight the whole note, even across lines. If the closing `-->` is missing, the editor selects just the opening `<!--`. The count updates as you edit. Review and remove private notes yourself before sharing. By default, the warning leaves exports unchanged.

**Share selected sections** also checks the original draft. For example, if `<!--` appears above `## Estimates` and `-->` appears in the next section, selecting only **Estimates** can expose the note without either marker. The warning points to the heading and the opening marker in the draft.

Turn on **Block sharing the scope or selection if it contains HTML comments** to stop the copy, Markdown and HTML buttons for affected text. You can still share sections outside the comment. The setting resets when you change the client, studio or project name, replace the project or reload the page. Manual copying, previous drafts, messages, summaries and project saves bypass the check. Saved projects keep the original notes.

The editor and CLI look for literal comment markers outside top-level fenced code examples. Inline examples can trigger a warning. The check can miss notes written in other formats.

## Find empty sections before sharing

If you delete the last item under `## Deliverables` and leave the heading, the editor counts an empty section. Choose **Select next empty section** to highlight the heading. Add the missing text or remove the heading. The button cycles through the draft, and the count updates as you edit. Empty sections are warnings by default.

The editor and CLI check named `##` sections using the same boundaries as **Share selected sections**. Blank lines and lone bullet markers (`-`, `*`, `+`, `•`) leave a section empty. A subsection heading or fenced example counts as content. The check cannot judge completeness.

## Keep track of required sections while editing

Before reorganizing a draft, open **Check required sections** and choose **Use current headings**. Delete any optional titles from the list. You can also type your own titles, one per line without the hashes. For example, add `Revision cap` even if your draft doesn't have that section yet.

The summary updates as you edit, even when the panel is closed. If you delete **Revision cap** and paste **Timing** twice, expand the panel to see the missing title and select each copy of **Timing** by line number.

Turn on **Require each listed section before sharing the full scope** to stop **Copy**, **Download Markdown** and **Download HTML** for the current scope if a required section is missing, repeated or [empty](#find-empty-sections-before-sharing). For example, a lone bullet under **Revision cap** blocks the download until you fill it in. An empty optional section stays a warning. The buttons also stop if the list is blank or the editor cannot check the draft.

You can still save the project, share selected sections, copy a change message or export the previous draft. Manual copying bypasses the check. Review the content yourself because even a placeholder like `TBD` counts as text.

The check ignores case, surrounding spaces, repeated entries in your list and headings inside fenced examples. It supports up to 100 distinct titles and 100 named `##` sections. Close any unfinished code block to resume checking. For the command line, use [`--require-section`](#check-for-missing-or-repeated-headings).

The list and checkbox stay in this tab when you regenerate the draft. **Clear list** clears the titles and turns blocking off. Changing the client, studio or project name, replacing the project or reloading the page also resets both. Project saves and exports leave them out.

### Catch a section you already deleted

Suppose the scope you sent last week had a **Revision cap** and your current draft omits it. Open **Compare with intake or a saved scope**, choose last week’s Markdown or saved project, then select **Add reference headings to required list**. The editor opens **Check required sections** and flags the missing revision cap. You can also use **Compare with intake** as the reference.

The button appends each new `##` title once, in reference order. It keeps your existing list and leaves the draft untouched. Remove optional titles from the list. You can clear the comparison and keep checking as you edit. If the reference has an unfinished code block, more than 100 sections or would bring the list above 100 distinct titles, nothing is added. See [how to check the same headings from the command line](#keep-the-headings-from-an-earlier-scope).

## Catch a date changed in only one place

Enter `May 10` under **Timing** and choose **Create scope**. The date appears twice in the draft. Edit just the **Timing** section to say `June 12`. The warning below the draft points to both lines. Choose **Select launch window** or **Select timing** to highlight the wording you want to edit. Neither button changes the draft or the intake.

To keep June 12, choose **Use Timing for both**. To go back to May 10, choose **Use launch window for both**. The editor copies the chosen wording, including Markdown, and selects the replacement. **Undo timing update** restores the original text until your next draft edit. The editor hides the launch window option if the wording could start a heading or code block.

Only the draft changes. The intake still says May 10, so regenerating the scope brings that date back. Update the intake too if you want to use the new date in future drafts.

The editor and CLI compare the `- Target launch window:` entry under `## Intake brief` with the single nonblank line under `## Timing`. They compare the wording shown in printable HTML, ignoring case and extra spaces. For example, `**May** 10` matches `May 10`. They skip missing values, multiple launch entries and multi-line schedules. Different wording can describe the same date, so review both lines before making changes.

## Move a section without cutting and pasting

To put **Timing** above **Deliverables**, open **Move a section** below the draft. Choose **Timing**, pick the position before **Deliverables**, then choose **Move section**. Line numbers distinguish repeated titles. The editor selects the moved text so you can check it. **Undo move** restores the original order until the next draft edit.

The heading, body, subsections and fenced examples move together. Blank lines between sections stay in place. You can move named `##` sections within the same group. A `#` heading or an untitled `##` starts a new group. The [section picker’s limits](#share-selected-sections) apply.

Moving a section clears any excerpt selection. Save the project or download Markdown to keep the new order. Regenerating from the intake uses the standard order again.

## Share selected sections

To give a collaborator the deliverables and timing, open **Share selected sections** below the draft. Check **Deliverables** and **Timing**. Review **Selected Markdown**, then copy the selection or save it as Markdown or printable HTML. The files are named `scope-selection.md` and `scope-selection.html`. The full scope downloads and saved project still contain the complete draft.

The picker starts empty and uses the current edited draft. It lists up to 100 named `##` sections with line numbers so you can distinguish repeated headings. Each selection includes its heading and everything until the next `#` or `##` heading, including any subsections. The preview keeps the sections in draft order with one blank line between them. Editing, regenerating or replacing the draft clears the selection.

Review the preview for private details even if you leave the budget and intake unchecked. The picker uses simple heading lines with up to three leading spaces. Other heading styles can be missed. The picker does no automatic redaction.

### Include a Markdown example

If your deliverable includes a sample outline, put it between lines of three backticks or tildes. The example stays with its section even if it contains `## Budget` or other headings. Printable HTML shows the contents as literal code. The timing and overlap checks skip the example. Placeholder and preset checks still cover the entire draft.

Start the markers on their own lines with up to three leading spaces. You can add a language name after the opening marker. Close with the same character repeated at least as many times. If you forget to close the block, the picker points to the opening line and waits for a correction. You can still download the full draft. Nested fences in lists or block quotes are outside the supported format.

## Print or share a scope

Choose **Download HTML** after reviewing the edited draft. Open the downloaded file offline and use your browser’s **Print** command for paper or **Save as PDF** where available. The document wraps long lines and keeps section headings with the text that follows where space allows.

The export formats `#` and `##` headings, `- ` list items and pairs of `**` on the same line for bold text. It displays typed HTML and Markdown links as text. Only the current draft goes into the document, including anything you paste into it. Use **Download Markdown** to keep the exact source text.

## Resume a project offline

Open **Save or open a project** and choose **Save project** to download `scopefirst-project.json`. You can save an incomplete intake. If you have a current scope, the file includes your edits to it.

**The JSON file stores private change notes in plain text**, even when the notes are hidden while you revise the scope. It also includes all intake answers and the current scope. Store it securely like any other client document. To share only the outline, review it and use **Download Markdown** or **Download HTML**.

To resume, choose **Open project…**, select the JSON file, then choose **Replace current work** or **Cancel**. Scopefirst checks the file format and the 2 MiB limit before offering to replace anything. It refreshes the client questions from your answers. Use **Draft change message** to regenerate a message from your restored notes.

### Keep edits before closing the tab

Look beside **Save or open a project** for an unsaved work reminder. For example, edit a draft by hand, then change the timing in the intake. The edited draft moves to **Previous scope**. Choose **Save project** for the current work and **Download previous Markdown** for the earlier wording. The separate `previous-scope.md` file contains only that earlier draft, including any private details in the text.

If you opened Markdown and left all intake answers and change notes blank, **Download Markdown** is enough to keep your edits. Otherwise use **Save project**. HTML, excerpts and templates leave the reminder in place.

Scopefirst asks the browser to warn you before closing or reloading with unsaved work. Browsers can skip the prompt. The reminder clears when you request the relevant downloads, so check that the files arrived before leaving. Nothing is saved automatically.

## Start a new project in the same tab

Changing the client name alone leaves the other intake answers and private change notes in place. To switch clients, save the current project and download any previous scope you need. Then open **Save or open a project** and choose **New project…**.

Leave every box unchecked to start blank. To keep a standard revision cap, for example, check **Revision cap** and review the exact text. You can also keep included work, deliverables, exclusions and assumptions. Each checked answer carries over in full, including any private details it contains. Template selections stay separate.

Check the [name warnings](#check-for-names-in-answers-you-plan-to-reuse) before starting over. Editing an answer closes the preview. Choose **New project…** again to review the revised wording.

Choose **Cancel** to keep working or **Start new project** to clear both drafts, comparisons, required headings, phrase lists, private change notes and all unselected answers. You can’t undo this. The page downloads nothing during the switch. Any answers you keep count as unsaved work.

## Reuse selected answers for another project

For example, to reuse your standard website deliverables and revision cap, fill in those fields under **Add more detail**. Open **Save a reusable template**, select **Deliverables** and **Revision cap**, then review the text under each checkbox. Choose **Download template** to save `scopefirst-template.json`. Your current work stays in place.

You can also select **What’s included?**, **Not included** and **Assumptions**. Each selection includes the entire answer in plain text, including any names or prices typed there. Editing an answer clears its selection. Changing the client, studio or project name clears every selection.

Choose **Open project…** and select the template. If you've already entered a revision cap, for example, the preview lists it as already filled and shows the exact deliverables it can add. Choose **Fill blank answers** to add the previewed text. Existing answers and change notes stay in place. Only empty or whitespace-only fields count as blank, so even `TBD` stays. Editing the intake, scope or change notes cancels the preview.

Choose **Create scope** again after filling blanks. As with a manual intake edit, an edited or reopened outline moves to **Previous scope** and replaces any earlier draft there. Copy any earlier wording you still need before filling blanks.

To start fresh instead, save any work you want to keep and choose **Replace current work**. This loads only the template answers and clears both drafts and all other fields, including change notes. The fill option is available only for files containing reusable answers with no draft or other data.

### Check for names in answers you plan to reuse

Suppose the client is Acme Bakery and the second line of **Deliverables** says “Acme Bakery logo files”. Select **Deliverables** under **Save a reusable template** or **New project…**. Choose **Review client name on line 2** to select that line in the intake. Edit the wording, then select the answer again to recheck it.

Each selected answer gets a button for the first line that mentions the current client name and the first that mentions the project name. If both appear on the same line, one button covers both. This works before you create a scope and requires no phrase list.

The check looks for each full name within a single line, ignoring case and extra spaces. Short names can match inside longer words. It can miss nicknames and names split across lines. The buttons never change the text or block reuse. Review the entire answer for other private details.

## Check edits against the intake

Suppose the intake says two revision rounds and the draft now says three. Expand **Compare with intake or a saved scope** and choose **Compare with intake**. Under **Edited · Revision cap**, select the intake section to check the wording. Use the replacement button to bring back just that section. **Undo restore** reverses the change until your next draft edit.

The reference shows what **Create scope** would produce from the current intake. It can include budget and contact details. It excludes change notes. Comparing keeps your edits and **Previous scope** intact. Switching between the intake and a file replaces the reference.

The button also works after reopening a project with enough intake answers to generate an outline. For a Markdown file or an incomplete intake, use a saved scope as the reference.

## Compare a draft with a saved scope

To check what changed since you sent an outline, create or reopen a scope, expand **Compare with intake or a saved scope** below the draft and choose the earlier Markdown export (`.md`) or saved Scopefirst project (`.json`). For example, if the revision cap went from one round to two, select the removed line to see the old wording or the added line to edit the new cap. The file opens read-only and leaves **Previous scope** intact.

If you saved a project before revising the schedule, you can restore its **Timing** section without reopening the project. The comparison uses only the saved draft. It leaves your current intake and change notes alone. Review the draft itself for private details before restoring any text.

Choose a UTF-8 file up to 2 MiB. Templates and projects without a draft cannot be compared. Markdown files can use Windows or Unix line endings. Scopefirst cannot verify which client the file belongs to.

After editing the current draft, choose **Compare again**. **Clear comparison** removes the reference from the page. Changing intake answers, regenerating the scope, opening another project or reloading the page also clears it. Project saves and scope exports exclude the reference and comparison.

### Find changes when sections move

Suppose you moved **Deliverables** to the top, edited **Timing** and deleted **Revision cap**. The section summary shows **Edited · Timing** and **Removed · Revision cap**. The move alone leaves **Deliverables** out of the list. Choose a line number to select the whole section in that draft.

The summary matches named `##` headings regardless of order, case or surrounding spaces. It compares the full text including the heading, ignoring blank lines at the end. A renamed section appears as removed and added. For repeated titles, review each occurrence by line number. Text outside named sections appears only in the line comparison.

The summary uses the [section picker’s boundaries](#share-selected-sections) and supports up to 100 named sections per draft, even beyond the 500-line limit for comparing entire drafts line by line. An unclosed code block prevents the section summary. You can still compare lines within the line limit.

### Copy a short update for a client

After comparing drafts, check the titles you want to mention under **Section changes**. For example, choose **Timing** and **Support** and leave **Budget or price** unchecked. Review **Selected changes** below the list, then choose **Copy change summary**. The copied text might read

```text
- Edited · Timing
- Added · Support
```

The summary includes only the change type and full title of each checked section, in comparison order. Check titles for private details, especially when you include a removed section from an earlier draft. Repeated headings have no checkbox because the comparison can't reliably match them.

If you [check for old names](#check-a-reused-draft-for-old-names), each summary shows its own warning. For example, selecting **Removed · Old Studio** can flag a name that no longer appears in the draft. With **Block sharing on a match** on, uncheck that title to copy the remaining changes. Unselected titles and section bodies stay out of the check.

This works with the intake, a saved scope or **Previous scope**. Each comparison starts with nothing selected. Editing the draft clears the summaries. Selections and summaries stay out of project saves and scope exports.

### Share the revised wording

If you moved **Timing**, changed its dates and added **Support**, check both titles in **Section changes** and choose **Preview updated sections**. The editor opens [Share selected sections](#share-selected-sections) with the full current text of those sections in draft order. Review the wording and adjust the selection before copying or downloading it.

Each preview replaces any earlier selection in that panel. Changing the checked titles later leaves the preview alone until you choose **Preview updated sections** again. Removed titles appear only in the summary. Select at least one added or edited section to preview the text.

### Restore one edit inside a moved section

Suppose you moved **Timing**, changed the kickoff date and updated the delivery date. To recover just the kickoff date, open **Compare lines in this section** under **Edited · Timing**. Choose a changed line to select it in the full draft. Use the button below its group to [restore that change](#restore-one-change-and-keep-the-rest). If both dates are in one group of consecutive edits, copy just the line you need.

Line numbers refer to the full drafts. The section stays in its current position. Each version of the section can have up to 500 lines including the heading, even in a longer draft. This works with the intake, a saved scope or the previous draft when the heading appears once in each.

### Restore a section after moving it

Suppose you moved **Timing** above **Deliverables** and now want the earlier schedule back. Under **Edited · Timing**, select each version to check the wording, then choose **Replace current section**. The earlier heading and everything under it, including subsections and fenced examples, replace the current section in place. **Timing** stays above **Deliverables**. Blank lines between sections stay as they are in the current draft.

This works for the intake, saved scopes and the previous draft, even beyond 500 lines. The button appears only for an edited heading that occurs once in each draft. Use **Undo restore** before your next draft edit to reverse the replacement.

### Bring back a deleted section

If you deleted **Revision cap** while reorganizing a scope, find **Removed · Revision cap** in the section summary. Select the earlier section to check its wording. Expand **Restore intake section**, **Restore saved section** or **Restore previous section**, choose where it belongs, then choose **Insert section**.

You can append the section to the draft or insert it before any named `##` heading. Line numbers distinguish headings with the same title. The editor selects the inserted text for review. **Undo restore** removes it and any added spacing until your next edit.

Insertion requires a unique heading in the earlier draft and room within the 100-section limit. For a repeated source heading, select the version you want by line number and copy it manually.

## Reuse wording after an intake change

If you edited a draft by hand and then changed **Timing**, open **Previous scope** and choose **Resume editing**. The earlier text moves back into the editor, even with an incomplete intake. Your new answers and private change notes stay in place. The text still has the old date. Update it by hand or use **Compare with intake** when the intake is complete.

If you already created another scope, choose **Swap drafts** to put the earlier text in the editor and the current text in **Previous scope**. Choose it again to switch back. Switching clears comparisons, excerpt selections and the last undo action. **Save project** includes only the draft in the editor. Choose **Download previous Markdown** to keep the other version separately.

### Copy just part of the earlier draft

Suppose you edited the scope to clarify a handoff and the client changes the deadline. Update **Timing** and choose **Create scope**. The new outline uses the new deadline. Open **Previous scope** to select the handoff wording and paste it into the new outline. **Copy previous scope** copies the entire earlier draft.

The page keeps one previous draft when you revise intake answers or regenerate a scope. It keeps edited or reopened drafts, so regenerating untouched outlines won't displace your edits. The previous draft stays out of project files and current scope exports. Use **Download previous Markdown** to keep it separately.

To spot lost wording, choose **Compare drafts** under **Previous scope** after creating the new outline. Choose a removed line to select it in the previous draft for copying, or an added line to select it in the current draft for editing. Neither action changes the text.

The line comparison matches exact lines, including spaces and blank lines. A rewritten line appears once as removed and once as added. Editing the draft closes the comparison. Run it again to review your changes. Line comparison supports up to 500 lines per draft. Both comparisons stay out of project files and exports.

Save your work before changing the client, studio or project name. Changing any of those names, replacing the project or reloading the page clears both drafts. **Clear previous scope** removes only the earlier draft.

## Restore one change and keep the rest

Suppose you want the earlier revision cap but want to keep your new delivery date. Compare your draft with the intake, a saved scope or the previous draft. Find the revision cap and choose the button below that group, for example **Replace current line 12 with saved line 12**. Check the source and line numbers first. Adjacent changes form one group, so copy individual lines manually if you want only part of it.

The button inserts missing lines, removes added lines or replaces the whole group in the current draft. The reference and intake answers stay unchanged. Restored text becomes part of your next project save and scope exports.

Choose **Undo restore** below the draft before your next draft edit or regeneration. Only the latest restore can be undone. Run the comparison again to review the remaining differences.

## Catch work listed on both sides of the scope

Enter `Home page` under **What’s included?** and `- home page` under **Not included**. The page flags the overlap as you type. **Select excluded line** opens **Add more detail** and highlights the line for review. Resolve it to see the next match. You can still create and export a draft with both entries.

The intake check compares each **Not included** line with **What’s included?** and **Deliverables**.

The draft has its own check. For example, if **Deliverables** lists `1. Style guide` and **Not included** lists `+ Style guide`, the warning below the draft shows both line numbers. Choose **Select included item** or **Select exclusion** to highlight either line.

When several exclusions conflict, choose **Next conflict** to review them without changing the text. Each exclusion counts once and points to its first matching inclusion. The button cycles through the exclusions in draft order. Editing the draft restarts the review at the first match and leaves the intake answers unchanged.

The draft check compares list items under `## Not included` with those under `## Included work` and `## Deliverables`, even when you reorder the sections or reopen a project. Keep those headings and put one item per line, starting with `-`, `*`, `+`, `•` or a number like `1.` or `2)` followed by a space. Quantities like `2 pages` keep their numbers. Renamed sections, prose and paraphrases can go undetected.

Both checks ignore case, extra spaces, leading list markers, blank lines, `None`, `N/A` and whole-item placeholders such as `TBD`. Warnings stay out of project files and scope exports.

In a Markdown draft, the editor and CLI compare the wording shown in printable HTML. For example, `- **Style** guide` conflicts with `- Style guide`. The editor selects the original line with its formatting intact. Intake answers are plain text, so stars typed there stay literal.

## Find repeated list items

If a draft lists both `- Style guide` and `1. **Style** guide` under **Deliverables**, the editor shows their line numbers. Choose **Select first item** or **Select repeat** to check either line. **Next repeat** cycles through additional matches. You can edit or export the draft with both copies intact.

The editor and CLI check **Included work**, **Deliverables**, **Not included** and **Assumptions** separately. Each heading starts a fresh list, even if it has the same title. A deliverable can also appear once under **Included work** without a repeat warning.

Use one item per line with the list markers above. The check ignores case, extra spaces, bold formatting, fenced examples and whole-item placeholders like `TBD`. It treats indented bullets as part of the same list and skips subsections. A repeat can be intentional, so review both lines before removing one.

## Follow up on missing details

Open **Client questions** before creating a scope. The list updates as you type, even with no names or project title. Enter a budget and the budget question disappears. Leave the revision cap blank and the list asks how many rounds to include. **Copy questions** copies just the numbered questions. Your answers, names and change notes stay out of the list and the questions stay out of scope exports.

The page checks ten intake topics for blanks and whole-field placeholders such as `TBD`, `TBC` and `To be agreed`. Use `N/A` for a topic that doesn't apply. The check cannot judge whether an answer is sufficient. Review the questions before sharing them.

### Ask different people different questions

To ask a designer about materials and deadlines while saving the budget question for the client, open **Client questions → Choose questions**. Choose **Clear selection**, check the two questions you want, review the numbered preview and choose **Copy questions**. The open count still includes every unanswered topic.

By default, the list includes all open questions. Once you customize it, answered questions drop out and newly opened questions stay unchecked. Choose **Use all open questions** to return to the default. Changing the client, studio or project name, replacing the project or reloading the page also restores the default. Selections stay out of saved projects and scope exports.

## CLI

### Draft client questions from a saved intake

Save a project in the offline page, even before creating a scope. Run the first command to preview every open question. Use the second to prepare a shorter list for the person supplying project materials.

```sh
node dist/cli.js questions --project scopefirst-project.json
node dist/cli.js questions --project scopefirst-project.json --topic assets --topic timing --out follow-up.txt
```

If the deadline is set but materials are still undecided, the second command writes just one question.

> 1. Which materials are ready, and who will supply the rest?

Repeat `--topic` to choose from `goal`, `included`, `deliverables`, `excluded`, `stakeholders`, `assets`, `timing`, `price`, `revisions` and `assumptions`. Questions follow intake order. The command uses the same [blank and placeholder checks](#follow-up-on-missing-details) as the offline page. It reads saved answers only. Draft edits and checkbox selections have no effect. Names, answers and private change notes stay out of the list.

By default you get numbered text. With no matching questions, the command prints a notice to standard error and creates no text file. Use `--format json` for a `questions` array of `topic` and `question` pairs, empty when nothing matches. Both cases exit with code 0. Invalid input, repeated topics and attempts to overwrite a file exit with code 2. Nothing is sent.

### Compare two scopes by section

To check what changed since you sent a scope, compare the earlier Markdown with your latest saved project. You can also use two Markdown files or two projects.

```sh
node dist/cli.js compare --before-markdown sent.md --after-project revised.json
node dist/cli.js compare --before-project sent.json --after-markdown revised.md --format json
```

If you moved **Deliverables** without editing it and changed **Timing**, the report might show just `Edited — before line 8 → after line 14`. The numbers point to headings in the two drafts. Reports omit titles, wording, intake answers and change notes. Both files stay unchanged.

Only named `##` sections count. Check the project title and other text outside those sections separately. As in the [offline comparison](#find-changes-when-sections-move), the command matches titles without regard to case or surrounding spaces, then checks the whole section including the heading. It ignores trailing blank lines. Repeated headings always need review, even in identical drafts.

JSON returns a `changes` array. Each entry has a `kind` (`added`, `removed`, `edited` or `repeated`) and arrays of one-based heading lines in `before` and `after`. An empty array means the heading is absent on that side.

Exit code `0` means no section changes, `1` means changes or repeated headings and `2` means an input or command error. Use nonblank UTF-8 drafts with closed code fences, up to 100 named sections and 2 MiB per file. At least one draft must have a named section.

#### Compare a saved draft with its intake

If you changed the revision cap by hand, use the same project file on both sides to check the edit.

```sh
node dist/cli.js compare --before-intake project.json --after-project project.json --section 'Revision cap'
node dist/cli.js compare --before-intake project.json --after-markdown revised.md --format json
```

The first command compares what **Create scope** would generate now with the saved draft. An **Edited** result means the two sections differ. The before line points into the regenerated outline and the after line points into the saved draft. Neither number refers to the JSON file.

Use `--before-intake` or `--after-intake` on either side of a comparison. Each uses the answers in that file and ignores its draft and change notes. A project saved before creating a draft works if it has the required client, studio, project, goal and included work. Incomplete answers that prevent generation give exit code 2. To check against the exact wording you sent earlier, use the saved Markdown or draft from that time.

#### Check only the sections you care about

To see whether a schedule or deliverable changed while ignoring edits to the budget, name the sections to compare.

```sh
node dist/cli.js compare --before-markdown sent.md --after-project revised.json --section Timing --section Deliverables
```

Repeat `--section` for each full title without the hashes. A title present in just one draft counts as an addition or removal. Repeated headings in the selection still need review. The report keeps the original line numbers and comparison order. If only the budget changed, this command exits with `0` and `--format json` returns `{"changes":[]}`.

If a title is missing from both drafts or you select it twice, the command exits with `2` and prints no report. An error mentioning `--section #2` refers to the second selection. Both drafts must still pass the usual file and section checks.

### Review a draft before sharing

Run `review` on the Markdown you plan to send or on the edited draft inside a saved project. The file stays unchanged. The report gives line numbers without quoting the draft. For projects, the check ignores intake answers and private change notes.

```sh
node dist/cli.js review --markdown scope.md
node dist/cli.js review --project scopefirst-project.json --format json
```

For example, if line 8 includes a logo and line 14 excludes the same item, the report says `Line 14 — Excluded item also included on line 8`. It lists each conflicting exclusion with its first matching inclusion, counts possible placeholders like `TBD` per line and flags lines with unchanged bracketed prompts from any `outline` preset.

Use one UTF-8 file up to 2 MiB with a nonblank draft. Line numbers start at 1 in the draft. The default output is text. JSON returns a `findings` array with a `kind` and, for findings tied to draft text, a `line`. A `timing` finding gives the Timing line in `line` and the target launch window line in `launchLine`. A `placeholder` adds `count`, an `overlap` adds `includedLine` and a `preset` marks an unchanged prompt. An `unclosed-fence` points to the opening line of an unfinished code block.

An `html-comment` finding counts [possible HTML comments](#check-for-internal-notes-in-html-comments) starting on the same line. It includes `count` and sets `unclosed` to true if a closing marker is missing. The report omits the notes.

An `empty-section` finding points to the heading line and omits the heading text. Each [repeated list item](#find-repeated-list-items) adds a `duplicate-item` finding with the repeated line in `line` and the original in `firstLine`. The report omits the item text.

The command exits with `0` for no matches, `1` for findings and `2` for an input or command error. Review the wording yourself even after a clean result. The same heading and bullet rules as the offline page apply, so paraphrases, renamed sections and partially rewritten prompts can slip through.

### Catch an old client name before sharing

When reusing a scope, put the previous client's name, project name and any internal labels in a local UTF-8 text file, one phrase per line. Keep this file separate from shared documents. Use a neutral filename so the command itself reveals no client names.

```sh
node dist/cli.js review --markdown scope.md --avoid-terms terms.txt
node dist/cli.js review --project scopefirst-project.json --avoid-terms terms.txt --format json
```

If the phrases on lines 1 and 3 of the list appear together on line 8 of the draft, the report says `Line 8 — Matches --avoid-terms lines 1, 3`. JSON gives `{"kind":"avoided-term","line":8,"termLines":[1,3]}`. Each phrase counts once per matching line. Both reports omit the wording. Matches use exit code 1.

The check looks for literal substrings anywhere on a single draft line, including headings and fenced examples. It ignores case and extra whitespace and recognizes Scopefirst's Markdown escapes. Outside fenced examples it also checks the text after applying Scopefirst’s bold and escape rules. For example, `Old Studio` matches `Old **Studio**` in a list item. Short names can match inside longer words. Spelling changes, unsupported formatting or a line break can hide a match. Review the draft yourself before sharing.

Use up to 100 distinct phrases in a file up to 2 MiB. Blank lines are skipped and duplicates use the first line number. An empty or invalid list stops the review with exit code 2.

#### Check names from a previous project

If you have the earlier Scopefirst JSON file, use `--avoid-project` to check its client and project names without copying them into a separate list.

```sh
node dist/cli.js review --markdown revised.md --avoid-project earlier.json
node dist/cli.js review --project current.json --avoid-project earlier.json --avoid-terms terms.txt --format json
node dist/cli.js export --project current.json --avoid-project earlier.json --out revised.md
```

If the previous client appears on line 8, the report says `Line 8 — Matches --avoid-project client name`. JSON gives `{"kind":"avoided-name","line":8,"fields":["client"]}`. A line can match both `client` and `project`. When you also use `--avoid-terms`, list matches appear separately with their original list line numbers.

The earlier project can have a blank draft. Only the two name fields supply phrases. Blank names are skipped and identical names count once under `client`. If both are blank or the project is invalid, the command exits with code 2. Use a neutral filename because paths can appear in shell history and file errors.

The same matching rules apply to `review`, `export`, `excerpt` and `change`. A match blocks the output of the last three commands. For example, if the old name appears only under **Budget**, you can still export a **Deliverables** excerpt.

#### Stop an export if a phrase matches

Pass the same list to `export` or `excerpt` to check the Markdown before printing it, saving it or turning it into HTML.

```sh
node dist/cli.js export --project scopefirst-project.json --avoid-terms terms.txt --out scope.md
node dist/cli.js excerpt --project scopefirst-project.json --section Deliverables --avoid-terms terms.txt --format html --out handoff.html
```

For example, an old client name in **Budget** blocks the full export but leaves a **Deliverables** excerpt available if that section has no matches. Only the selected text counts. Intake answers and change notes outside the draft have no effect.

On the first match, the command exits with code 1, leaves standard output empty and creates no file with `--out`. Standard error gives the line in the original draft and the matching list line numbers or project fields. An invalid list stops the command with code 2. Use `--out` to keep existing files intact because shell redirection can truncate a file before the command starts.

The [matching limits](#catch-an-old-client-name-before-sharing) still apply. Review the result yourself, especially when formatting splits a name. If you omit both `--avoid-terms` and `--avoid-project`, both commands skip this check.

#### Block an export on review findings

Add `--strict` to `export` or `excerpt` to run the [draft review](#review-a-draft-before-sharing) before writing Markdown or HTML.

```sh
node dist/cli.js export --project scopefirst-project.json --strict --out scope.md
node dist/cli.js excerpt --markdown scope.md --section Deliverables --section 'Not included' --strict --format html --out handoff.html
```

For example, if both selected sections list the same logo, the second command stops and points to both lines in `scope.md`. A `TBD` in an unselected **Budget** section leaves the excerpt available. The full export checks the entire draft, including text before the first heading.

A strict excerpt also stops if a selected section starts inside an HTML comment, even when the opening marker is outside the selection. Comments confined to omitted sections leave the excerpt available.

Any finding stops the command with exit code 1. The report goes to standard error, standard output stays empty and `--out` creates no file. You can combine `--strict` with `--avoid-terms` and `--avoid-project`. For full exports, add [`--require-section`](#require-sections-before-exporting-a-saved-scope) to check for missing or repeated headings too.

#### Require sections before exporting a saved scope

To make sure a revision cap and deliverables are present in the edited draft, name both sections when you export.

```sh
node dist/cli.js export --project scopefirst-project.json --require-section Deliverables --require-section 'Revision cap' --out scope.md
```

Each title must appear exactly once as a `##` heading with [content beneath it](#find-empty-sections-before-sharing). A revision cap saved only in the intake or shown inside a fenced example won’t count. If a section is missing, repeated or empty, or a code fence is unclosed, the command exits with code 1 before writing Markdown or HTML. The error identifies the flag by position or points to draft lines without quoting your text.

An empty optional section or a placeholder such as `TBD` still passes this check. Add `--strict` for the full review. You can also combine required sections with either phrase check. This option applies to `export` and `review`. Use `--section` to select headings for an excerpt.

### Check for missing or repeated headings

If you delete the whole revision cap section, the empty-section check has no heading to flag. Tell `review` which sections you expect to appear exactly once.

```sh
node dist/cli.js review --markdown scope.md --require-section Deliverables --require-section 'Revision cap'
```

Here, `Missing section for --require-section #2` means the draft lacks `## Revision cap`. A repeated heading points to both the first and the repeated line. A heading with no content beneath it still triggers the usual empty-section warning.

Repeat `--require-section` for each distinct title. The `review` command accepts either `--markdown` or `--project`. Matching ignores case and surrounding spaces and skips fenced examples, `#` titles and `###` subheadings. By default, no headings are required.

Both findings use exit code 1. In JSON, `requirement` is the position of the flag starting at 1. A `duplicate-section` includes `line` and `firstLine`. A `missing-section` has no line number and appears after all line-specific findings. Reports omit the titles.

### Keep the headings from an earlier scope

If you cut a paragraph while editing, you might also lose the entire **Revision cap** section. Use the earlier scope as a checklist without retyping its headings.

```sh
node dist/cli.js review --markdown revised.md --require-from-markdown earlier.md
node dist/cli.js export --project current.json --require-from-project earlier.json --out checked.md
node dist/cli.js review --project current.json --require-from-intake current.json --format json
```

Choose one reference. Use `--require-from-markdown` for a Markdown file, `--require-from-project` for the edited draft in a saved project, or `--require-from-intake` to rebuild a scope from saved answers. The last example checks the edited draft against the headings those answers generate today.

Each distinct named `##` heading in the reference must appear once with content in the current draft. You can change the wording underneath, reorder sections and add new ones. The check ignores fenced examples and never copies text from the reference. To require only a few headings, use `--require-section` alone.

If the earlier scope had `## Revision cap` on line 14 and you deleted it, the report says `Missing section for reference line 14`. JSON uses `referenceLine` for missing and repeated headings. Lines count from 1 within the reference draft or regenerated scope. A repeated reference title uses its first line. If you also name it with `--require-section`, the report uses the flag position instead.

A missing, repeated or empty required section blocks export with exit code 1. Add `--strict` to check for other issues such as placeholders. An invalid reference, including one with no named sections, over 100 sections or an unclosed code fence, stops either command with exit code 2.

### Share selected sections from the command line

To send a collaborator just the deliverables and timing, preview the excerpt in your terminal. You can use either a Markdown draft or the edited draft in a saved project.

```sh
node dist/cli.js excerpt --markdown scope.md --section Deliverables --section Timing
node dist/cli.js excerpt --project scopefirst-project.json --section 'Included work' --section Timing --format html --out handoff.html
```

Repeat `--section` for each complete `##` heading title, without the hashes. Matching ignores case and surrounding spaces. Sections stay in draft order. As in the offline picker, each includes its subsections and fenced examples up to but excluding the next `#` or `##` heading. Review the selected text for private details before sharing it.

To find the right heading without printing the section contents, run `sections`. For a saved project, line numbers refer to the edited draft inside the file.

```sh
node dist/cli.js sections --markdown scope.md
node dist/cli.js sections --project scopefirst-project.json --format json
```

For example, a draft with two schedules might show these ranges.

```text
Lines 2–3 — "Timing" (repeated)
Lines 5–9 — "Deliverables"
Lines 10–11 — "TIMING" (repeated)
```

Each range starts at the heading and ends at the last nonblank line of the excerpt. Headings inside fenced examples are skipped. The report includes heading titles, which may contain private details.

JSON output has a `sections` array in draft order. Each entry contains `line`, `lastLine`, `title` and `repeated`. A draft with no named sections gives an empty array.

To include only the second schedule alongside the deliverables, pass its first line and title together.

```sh
node dist/cli.js excerpt --markdown scope.md --section-at 10 Timing --section Deliverables
```

Count lines from 1 in the draft, including blank lines. For a saved project, count within the edited scope. Repeat `--section-at LINE TITLE` to choose multiple occurrences. If line 10 now says `## Budget`, the command stops. If it still says `## Timing`, the text underneath may have changed, so check the preview before sharing.

Use one UTF-8 file up to 2 MiB with at most 100 named sections. If a requested heading is missing or ambiguous, a selection repeats, or a code fence is left open, the command exits with code 2 without writing an excerpt.

Markdown is the default. Use `--format html` for printable HTML. Omit `--out` for standard output or choose a new filename to avoid overwriting existing work.

### Turn a Markdown scope into printable HTML

If you edited `scope.md` in a text editor, export it directly. The first command creates printable HTML. The second checks the whole draft and requires a **Deliverables** section before writing the file.

```sh
node dist/cli.js export --markdown scope.md --format html --out scope.html
node dist/cli.js export --markdown scope.md --strict --require-section Deliverables --format html --out checked.html
```

The export includes the title, introduction and all sections. Use [`excerpt`](#share-selected-sections-from-the-command-line) to share only part of the draft. You can also check for [old names](#check-names-from-a-previous-project) or [headings from an earlier scope](#keep-the-headings-from-an-earlier-scope).

Choose either `--markdown` or `--project`. Use a nonblank UTF-8 file up to 2 MiB. Markdown output preserves line endings and spaces and drops a leading UTF-8 byte order mark. Review the text before sharing. Without `--strict`, even internal HTML comments can appear in the printable document.

### Export an edited scope from a saved project

After **Save project**, use the JSON file to produce the same Markdown or printable HTML as the offline page. For example, if you removed a price from the draft, exporting keeps that edit even when the intake still contains the price.

```sh
node dist/cli.js export --project scopefirst-project.json --out scope.md
node dist/cli.js export --project scopefirst-project.json --format html --out scope.html
```

The command uses only the saved draft. It never adds intake answers or change notes. Review the draft before sharing because it includes anything you typed or pasted there. Use a Scopefirst v1 project up to 2 MiB with a nonblank draft. Templates and unfinished intakes without a draft produce an error.

Markdown is the default (`--format md`). Omit `--out` to print the result to standard output. With `--out`, the command refuses to overwrite an existing file.

### Start from a preset or draft a change message

```sh
node dist/cli.js outline --preset website --client 'Acme Bakery' --agency 'Northwind Studio'
node dist/cli.js change --client 'Acme Bakery' --agency 'Northwind Studio' --item 'Add ordering' --impact 'Review schedule' --fee 'To agree' --avoid-terms terms.txt
node dist/cli.js checklist
```

Use `--avoid-terms` or `--avoid-project` together or separately to check the entire generated change message, including the greeting, fee and signature, against [phrases or saved names](#catch-an-old-client-name-before-sharing). On the first matching line, `change` reports the message line number and matching list lines or project fields on standard error, leaves standard output empty and exits with code 1. An invalid list or project stops the command with code 2.

The `outline` presets (`website`, `webapp`, `retainer`, `audit`) supply prompts, not actual project details. Replace placeholders and review all output before use. Supply `--out` to create a Markdown file without overwriting an existing one. Commands print to standard output unless an output file is specified and never send messages.

## Tests and limits

Run `npm run lint`, `npm run build`, and `npm test`. Tests use synthetic inputs. The UI and CLI make no network requests, and no data is stored by the application without a requested download. There are no accounts, billing actions, client integrations, automatic messages, legal conclusions, or signing features. Source: https://github.com/cior/scopefirst. MIT license; copyright 2026 cior. This repository name is shared by an unrelated GitHub project.

## Source and distribution

The CLI, generator, formatter, and HTML bundle construction are strict TypeScript (`src/*.ts`, `strict: true` in `tsconfig.json`). The browser interaction code in `src/app.js` is plain JavaScript, tested with jsdom; `src/core.js` is generated from the TypeScript formatter. The build embeds the browser assets into `dist/assets.generated.js`, so the CLI can generate the offline file using only the distributed `dist/` directory. There are zero runtime package dependencies.
