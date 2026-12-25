(function () {
	'use strict';

	const apiBase = window.OC && typeof window.OC.generateUrl === 'function'
		? window.OC.generateUrl('/apps/mud/api/notes')
		: '/apps/mud/api/notes';
	const state = {
		notes: [],
		current: null,
		baseContent: '',
		baseRevision: 0,
		dirty: false,
		saving: false,
		conflict: null,
		saveTimer: null,
	};
	const elements = {};

	async function api(path, options = {}) {
		const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
		if (window.OC && window.OC.requestToken) {
			headers.requesttoken = window.OC.requestToken;
		}
		const response = await fetch(apiBase + path, {
			method: options.method || 'GET',
			headers,
			body: options.body ? JSON.stringify(options.body) : undefined,
			credentials: 'same-origin',
		});
		let data = null;
		try {
			data = await response.json();
		} catch (error) {
			data = null;
		}
		if (!response.ok) {
			const requestError = new Error((data && data.error) || 'Anfrage fehlgeschlagen.');
			requestError.status = response.status;
			requestError.data = data;
			throw requestError;
		}
		return data;
	}

	function init() {
		const root = document.getElementById('mud-app');
		root.innerHTML = `
			<div class="mud-layout">
				<aside class="mud-sidebar">
					<div class="mud-sidebar-header">
						<h1>Mud</h1>
						<button id="mud-new" class="button primary" type="button">+ Notiz</button>
					</div>
					<div id="mud-note-list" class="mud-note-list"></div>
				</aside>
				<section class="mud-editor">
					<div id="mud-empty" class="mud-empty">Notiz auswählen oder neue Notiz erstellen.</div>
					<div id="mud-note" hidden>
						<header class="mud-editor-header">
							<span id="mud-permission" class="mud-badge"></span>
							<div class="mud-actions">
								<button id="mud-share" class="button" type="button">Teilen</button>
								<button id="mud-delete" class="button danger" type="button">Löschen</button>
							</div>
						</header>
						<textarea id="mud-content" placeholder="Notiz…"></textarea>
						<div id="mud-status" class="mud-status"></div>
						<div id="mud-conflict" class="mud-conflict" hidden></div>
					</div>
				</section>
			</div>
			<div id="mud-dialog-backdrop" class="mud-dialog-backdrop" hidden>
				<div class="mud-dialog" role="dialog" aria-modal="true" aria-label="Notiz teilen">
					<header class="mud-dialog-header">
						<h2>Notiz teilen</h2>
						<button id="mud-dialog-close" class="button" type="button">×</button>
					</header>
					<div id="mud-share-list"></div>
					<form id="mud-share-form" class="mud-share-form">
						<input id="mud-recipient" placeholder="Nextcloud-Benutzer oder Gruppen-ID" required>
						<select id="mud-recipient-type">
							<option value="user">Benutzer</option>
							<option value="group">Gruppe</option>
						</select>
						<select id="mud-permission">
							<option value="read">Lesen</option>
							<option value="edit">Bearbeiten</option>
						</select>
						<button class="button primary" type="submit">Teilen</button>
					</form>
					<div id="mud-share-status" class="mud-status"></div>
				</div>
			</div>
		`;

		elements.newButton = document.getElementById('mud-new');
		elements.noteList = document.getElementById('mud-note-list');
		elements.empty = document.getElementById('mud-empty');
		elements.note = document.getElementById('mud-note');
		elements.permission = document.getElementById('mud-permission');
		elements.shareButton = document.getElementById('mud-share');
		elements.deleteButton = document.getElementById('mud-delete');
		elements.content = document.getElementById('mud-content');
		elements.status = document.getElementById('mud-status');
		elements.conflict = document.getElementById('mud-conflict');
		elements.dialogBackdrop = document.getElementById('mud-dialog-backdrop');
		elements.dialogClose = document.getElementById('mud-dialog-close');
		elements.shareList = document.getElementById('mud-share-list');
		elements.shareForm = document.getElementById('mud-share-form');
		elements.recipient = document.getElementById('mud-recipient');
		elements.recipientType = document.getElementById('mud-recipient-type');
		elements.sharePermission = document.getElementById('mud-permission');
		elements.shareStatus = document.getElementById('mud-share-status');

		elements.newButton.addEventListener('click', createNote);
		elements.content.addEventListener('input', onInput);
		elements.shareButton.addEventListener('click', openShareDialog);
		elements.deleteButton.addEventListener('click', deleteNote);
		elements.dialogClose.addEventListener('click', closeShareDialog);
		elements.dialogBackdrop.addEventListener('click', event => {
			if (event.target === elements.dialogBackdrop) {
				closeShareDialog();
			}
		});
		elements.shareForm.addEventListener('submit', createShare);

		loadNotes();
		window.setInterval(pollNote, 1500);
		window.setInterval(loadNotes, 5000);
	}

	async function loadNotes() {
		try {
			state.notes = await api('');
			if (state.current) {
				const updated = state.notes.find(note => note.id === state.current.id);
				if (updated) {
					state.current.permission = updated.permission;
					renderEditorHeader();
				}
			}
			renderNoteList();
		} catch (error) {
			setStatus(error.message);
		}
	}

	function renderNoteList() {
		elements.noteList.replaceChildren();
		if (state.notes.length === 0) {
			const empty = document.createElement('div');
			empty.className = 'mud-list-empty';
			empty.textContent = 'Keine Notizen';
			elements.noteList.appendChild(empty);
			return;
		}
		for (const note of state.notes) {
			const item = document.createElement('button');
			item.type = 'button';
			item.className = 'mud-note-item' + (state.current && state.current.id === note.id ? ' active' : '');
			const title = document.createElement('span');
			title.textContent = noteTitle(note.content);
			const permission = document.createElement('small');
			permission.textContent = note.permission === 'owner' ? 'Besitzer' : note.permission === 'edit' ? 'Bearbeiten' : 'Lesen';
			item.append(title, permission);
			item.addEventListener('click', () => selectNote(note.id));
			elements.noteList.appendChild(item);
		}
	}

	function noteTitle(content) {
		const line = content.split('\n').find(value => value.trim() !== '');
		const title = line ? line.trim() : 'Ohne Titel';
		return title.length > 60 ? title.slice(0, 60) + '…' : title;
	}

	async function selectNote(id) {
		if (state.dirty && !(await saveNote())) {
			return;
		}
		try {
			const note = await api('/' + id);
			state.current = note;
			state.baseContent = note.content;
			state.baseRevision = note.revision;
			state.dirty = false;
			state.conflict = null;
			elements.content.value = note.content;
			elements.conflict.hidden = true;
			setStatus('');
			renderEditor();
			renderNoteList();
		} catch (error) {
			setStatus(error.message);
		}
	}

	async function createNote() {
		if (state.dirty && !(await saveNote())) {
			return;
		}
		try {
			const note = await api('', { method: 'POST', body: { content: '' } });
			state.notes.unshift(note);
			await selectNote(note.id);
			elements.content.focus();
		} catch (error) {
			setStatus(error.message);
		}
	}

	function onInput() {
		if (!state.current) {
			return;
		}
		state.current.content = elements.content.value;
		state.dirty = true;
		setStatus('Änderungen werden gespeichert …');
		scheduleSave();
	}

	function scheduleSave() {
		window.clearTimeout(state.saveTimer);
		state.saveTimer = window.setTimeout(saveNote, 600);
	}

	async function saveNote() {
		window.clearTimeout(state.saveTimer);
		if (!state.current || !state.dirty || state.saving) {
			return !state.dirty;
		}
		if (!['owner', 'edit'].includes(state.current.permission)) {
			setStatus('Diese Notiz ist nur zum Lesen freigegeben.');
			return false;
		}

		state.saving = true;
		let attempts = 0;
		try {
			while (state.dirty && attempts < 3) {
				attempts++;
				const content = elements.content.value;
				try {
					const note = await api('/' + state.current.id, {
						method: 'PUT',
						body: { base_revision: state.baseRevision, content },
					});
					state.current = note;
					state.baseContent = content;
					state.baseRevision = note.revision;
					if (elements.content.value === content) {
						state.dirty = false;
						setStatus('Gespeichert');
					} else {
						state.dirty = true;
						setStatus('Weitere Änderungen …');
					}
					renderNoteList();
				} catch (error) {
					if (error.status === 409 && error.data && error.data.note) {
						const serverNote = error.data.note;
						const merged = window.MudMerge.merge(state.baseContent, serverNote.content, elements.content.value);
						if (merged.conflicts.length === 0) {
							state.current = serverNote;
							state.baseContent = serverNote.content;
							state.baseRevision = serverNote.revision;
							elements.content.value = merged.content;
							state.current.content = merged.content;
							state.dirty = true;
							continue;
						}
						showConflict(serverNote);
						return false;
					}
					setStatus(error.message);
					return false;
				}
			}
			if (state.dirty) {
				scheduleSave();
			}
			return !state.dirty;
		} finally {
			state.saving = false;
		}
	}

	async function pollNote() {
		if (!state.current || state.dirty || state.saving || state.conflict) {
			return;
		}
		try {
			const note = await api('/' + state.current.id);
			if (note.revision !== state.baseRevision) {
				state.current = note;
				state.baseContent = note.content;
				state.baseRevision = note.revision;
				elements.content.value = note.content;
				setStatus('Aktualisiert');
				renderNoteList();
			}
		} catch (error) {
			return;
		}
	}

	function showConflict(serverNote) {
		state.conflict = serverNote;
		elements.conflict.replaceChildren();
		elements.conflict.hidden = false;
		const message = document.createElement('div');
		message.textContent = 'Gleichzeitige Änderungen an derselben Stelle. Bitte eine Version wählen.';
		const useServer = document.createElement('button');
		useServer.type = 'button';
		useServer.className = 'button';
		useServer.textContent = 'Neuere Version verwenden';
		useServer.addEventListener('click', () => {
			elements.content.value = serverNote.content;
			state.current = serverNote;
			state.baseContent = serverNote.content;
			state.baseRevision = serverNote.revision;
			state.dirty = false;
			state.conflict = null;
			elements.conflict.hidden = true;
			setStatus('Neuere Version übernommen');
		});
		const overwrite = document.createElement('button');
		overwrite.type = 'button';
		overwrite.className = 'button danger';
		overwrite.textContent = 'Meine Version überschreiben';
		overwrite.addEventListener('click', async () => {
			state.current = serverNote;
			state.baseContent = serverNote.content;
			state.baseRevision = serverNote.revision;
			state.conflict = null;
			elements.conflict.hidden = true;
			state.dirty = true;
			await saveNote();
		});
		elements.conflict.append(message, useServer, overwrite);
		setStatus('Konflikt bei der gleichzeitigen Bearbeitung.');
	}

	function renderEditor() {
		if (!state.current) {
			elements.empty.hidden = false;
			elements.note.hidden = true;
			return;
		}
		elements.empty.hidden = true;
		elements.note.hidden = false;
		renderEditorHeader();
	}

	function renderEditorHeader() {
		if (!state.current) {
			return;
		}
		const labels = { owner: 'Besitzer', edit: 'Kann bearbeiten', read: 'Nur lesen' };
		elements.permission.textContent = labels[state.current.permission] || state.current.permission;
		elements.shareButton.hidden = state.current.permission !== 'owner';
		elements.deleteButton.hidden = state.current.permission !== 'owner';
		elements.content.readOnly = state.current.permission === 'read';
	}

	async function deleteNote() {
		if (!state.current || state.current.permission !== 'owner') {
			return;
		}
		if (!window.confirm('Diese Notiz und alle Freigaben löschen?')) {
			return;
		}
		try {
			await api('/' + state.current.id, { method: 'DELETE' });
			state.current = null;
			state.dirty = false;
			state.conflict = null;
			elements.content.value = '';
			renderEditor();
			await loadNotes();
		} catch (error) {
			setStatus(error.message);
		}
	}

	async function openShareDialog() {
		if (!state.current || state.current.permission !== 'owner') {
			return;
		}
		elements.dialogBackdrop.hidden = false;
		await loadShares();
	}

	function closeShareDialog() {
		elements.dialogBackdrop.hidden = true;
	}

	async function loadShares() {
		try {
			const shares = await api('/' + state.current.id + '/shares');
			renderShares(shares);
		} catch (error) {
			elements.shareStatus.textContent = error.message;
		}
	}

	function renderShares(shares) {
		elements.shareList.replaceChildren();
		for (const share of shares) {
			const row = document.createElement('div');
			row.className = 'mud-share-row';
			const label = document.createElement('span');
			label.textContent = share.recipient + ' · ' + (share.type === 'user' ? 'Benutzer' : 'Gruppe') + ' · ' + (share.permission === 'edit' ? 'Bearbeiten' : 'Lesen');
			const remove = document.createElement('button');
			remove.type = 'button';
			remove.className = 'button danger';
			remove.textContent = 'Entfernen';
			remove.addEventListener('click', () => removeShare(share.id));
			row.append(label, remove);
			elements.shareList.appendChild(row);
		}
	}

	async function createShare(event) {
		event.preventDefault();
		try {
			await api('/' + state.current.id + '/shares', {
				method: 'POST',
				body: {
					recipient: elements.recipient.value,
					type: elements.recipientType.value,
					permission: elements.sharePermission.value,
				},
			});
			elements.recipient.value = '';
			elements.shareStatus.textContent = 'Freigabe gespeichert.';
			await loadShares();
			await loadNotes();
		} catch (error) {
			elements.shareStatus.textContent = error.message;
		}
	}

	async function removeShare(shareId) {
		try {
			await api('/' + state.current.id + '/shares/' + shareId, { method: 'DELETE' });
			await loadShares();
			await loadNotes();
		} catch (error) {
			elements.shareStatus.textContent = error.message;
		}
	}

	function setStatus(text) {
		elements.status.textContent = text;
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
