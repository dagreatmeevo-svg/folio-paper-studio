# Folio 2.1

## Mobile word choices

In **Polish**, tap a word. In **Write**, select a word or short phrase. Swipe the choices horizontally, tap one to preview it, then tap **Replace**. Only the selected occurrence changes. **Undo** restores it. Use the arrows for adjacent words or **Next use** to review repeated wording individually. You can type your own replacement with **My wording**.

Local suggestions are a small bilingual word list. Check the meaning in context, especially for statistical terms. **AI synonyms** uses your configured provider and the paper memory settings. Repeat requests for the same word and sentence can reuse the current session’s results. The optional automatic lookup preference remains in AI settings. **Save** associates a favorite with the original term. Manage favorites under **Profile → Saved word choices**. They are included in encrypted backups.

## Revise in your own voice

Choose **AI Studio → Rephrase** and paste a passage. For multi-sentence passages, use Previous and Next to choose one sentence. In a manuscript, highlight a phrase or sentence and choose **Revise together**. You can also tap a sentence in Polish mode.

Your draft starts with the original text. Edit it directly or use a short local wording suggestion. To request alternatives, choose the goal, add an optional target length and explain what should stay the same. **Suggest edits** sends the passage and your draft to the selected provider. Paper context and up to three saved style samples are optional in guided revision. Keep samples free of sensitive material. The separate grammar, synonym, tense, custom and translation tools use paper memory when available. Automatic synonym requests can be switched off in AI settings.

Try individual differences and undo any change. **Review changes** compares the draft with the original. Only the final confirmation updates the selected span. Folio checks common citations, numbers, units and equation patterns. Add exact terms to protect, separated by commas. Check facts, attribution, uncertainty and math yourself. A pattern check cannot tell whether a claim changed meaning.

**Review** requests academic feedback. **Ask** accepts follow-up questions and checks returned quotes against the supplied text. Both use pasted text unless you explicitly select the last paper. Check any answer against the original evidence.

## Research workflow

- Use **Projects** to group papers and arrange chapter order by dragging or using arrows.
- In **Library**, search titles, content, notes, projects, tasks and references. Open **References** to select a paper, look up a DOI, verify the citation and compare methods, findings and gaps. DOI lookup uses doi.org. Store reference files and context in the paper’s Memory panel.
- **PDFs** stores files locally. Highlight text in the reading view under the page image. Scanned pages need OCR elsewhere. PDF import is limited to 30 MB per file.
- **Notes** holds the writing goal, revision tasks, due dates and supervisor exchange. Export a review copy with a separate passphrase. Only the paper ID, title, timestamp and text go in that copy. A reviewer can open it from the sign-in screen without workspace credentials. Exchange files and the passphrase through separate channels. Import the encrypted feedback file in the same paper to add tasks.
- **History** saves up to 24 manuscript checkpoints per paper, including before a guided revision and after 30 seconds idle in the editor. A version restores title and body. Notes and references are separate. Use **Library → Trash** to restore a removed paper.

## Storage and access

Papers and options use the current browser origin’s local storage. PDF files, checkpoints and recovery copies use IndexedDB. Working data on the device is not end-to-end encrypted. Signing out does not clear local drafts. Protect the device and keep private backups outside the app. Clearing site data or uninstalling the app can delete local work.

In **Profile**, choose a separate passphrase of at least 12 characters. Export an encrypted file and keep the passphrase independently. There is no passphrase recovery. Optional automatic backups run after changes while enabled during the current session. Exported files include trash, versions, style examples and PDFs. They exclude provider keys, passwords and active AI Studio drafts. A restore replaces the library after confirmation and keeps a local recovery copy. Finish current edits on other devices before restoring.

AI keys entered in the browser last for the tab. On Android, manually configured provider keys use Android Keystore. Local development can use VITE_GEMINI_API_KEY. Production builds ignore that development variable. Never share a development server, credentials or .env.local. A production web build caches its own application files after the first online load. AI requests and DOI lookups need a connection.

## Optional Supabase setup

Use a dedicated project. In its SQL editor, run [cloud-setup.sql](cloud-setup.sql) once and create a verified email/password user in Supabase Auth. Disable public signups for personal use. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the build environment. Never put a private or service role key in the client. Rebuild after configuration.

Connect in Profile with the same sync account on both devices. Use an independent backup passphrase. Upload one encrypted snapshot or opt into automatic uploads. Refresh the list on the other device and choose the snapshot to restore. This is snapshot transfer with explicit restore. It does not merge concurrent edits. The policy keeps the latest 12 per account with a 64 MiB encrypted payload limit per snapshot. Large PDF collections can exceed this or the project request limit. Keep separate file backups.

## Build and checks

With Node 24 run `npm ci`, `npm test` and `npm run build`. Run `npm run preview -- --host localhost` to check the production site. The build generates the service worker asset manifest. For Android run `npx cap sync android` after building. Use JDK 21 and Android SDK 37 for the Gradle build. Verify biometric enrollment, background lock, incoming plain-text shares, haptics and the file picker on a device before distribution.

The existing GitHub workflows publish Pages and a debug APK on a push to main. Keep changes local until ready to release.
