// src/password-dialog.js — a small "enter your password" box.
//
// Uses the browser's built-in <dialog> element: showModal() puts it on top, dims the page,
// blocks clicks behind it, and Esc closes it. We don't use window.prompt(), because it
// can't hide what you type (and Electron doesn't support it anyway).

const MIN_LENGTH = 6; // keep in step with MIN_PASSWORD_LENGTH in main/vault.js

// Errors from main arrive as "Error invoking remote method 'vault:lock': Error: <message>".
// Keep only <message>, the part written for the user.
function friendlyMessage(err) {
    return String(err?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

/**
 * Ask for a password.
 * @param {object} options
 *   title        – heading, e.g. 'Unlock "Diary"'
 *   message      – one line of explanation (optional)
 *   confirm      – true = new password: ask twice, check the length, show the warning
 *   submitLabel  – text of the OK button
 *   onSubmit(pw) – async; return an error message to keep the box open (e.g. wrong password),
 *                  or nothing to close it
 * @returns {Promise<boolean>} true if onSubmit succeeded, false if the user cancelled
 */
export function askPassword({ title, message = '', confirm = false, submitLabel = 'OK', onSubmit }) {
    return new Promise((resolve) => {
        // Small helper: make an element with a class and (optional) text.
        const make = (tag, className, text = '') => {
            const el = document.createElement(tag);
            if (className) el.className = className;
            el.textContent = text; // textContent: titles come from the user (no innerHTML!)
            return el;
        };

        const dialog = make('dialog', 'password-dialog');
        const form = make('form');
        const heading = make('h2', 'password-title', title);
        const info = make('p', 'password-message', message);

        const first = make('input', 'password-input');
        first.type = 'password'; // shows dots instead of the letters
        first.placeholder = confirm ? `New password (at least ${MIN_LENGTH} characters)` : 'Password';
        first.autocomplete = 'off';

        const second = make('input', 'password-input');
        second.type = 'password';
        second.placeholder = 'Type it again';
        second.autocomplete = 'off';

        const warning = make('p', 'password-warning',
            '⚠ If you forget this password, the note can NOT be recovered. Not even by VaultPad.');
        const error = make('p', 'password-error');
        error.setAttribute('role', 'alert'); // screen readers announce new errors

        const buttons = make('div', 'password-buttons');
        const cancelBtn = make('button', 'password-cancel', 'Cancel');
        cancelBtn.type = 'button'; // a plain button, so it doesn't submit the form
        const okBtn = make('button', 'password-ok', submitLabel);
        okBtn.type = 'submit';     // Enter in a field "clicks" this
        buttons.append(cancelBtn, okBtn);

        form.append(heading);
        if (message) form.append(info);
        form.append(first);
        if (confirm) form.append(second, warning);
        form.append(error, buttons);
        dialog.append(form);

        let finished = false;
        function finish(result) {
            if (finished) return;
            finished = true;
            first.value = '';  // don't leave the password sitting in the page
            second.value = '';
            dialog.close();
            dialog.remove();
            resolve(result);
        }

        form.addEventListener('submit', async (event) => {
            event.preventDefault(); // a form would normally reload the page
            const password = first.value;
            if (!password) return void (error.textContent = 'Please enter the password.');
            if (confirm && password.length < MIN_LENGTH) {
                return void (error.textContent = `Use at least ${MIN_LENGTH} characters.`);
            }
            if (confirm && password !== second.value) {
                return void (error.textContent = "The two passwords don't match.");
            }

            okBtn.disabled = true; // no double submit while main is working
            error.textContent = 'Working…';
            try {
                const problem = await onSubmit(password);
                if (problem) {
                    error.textContent = problem;
                    first.select(); // easy to retype
                } else {
                    finish(true);
                }
            } catch (err) {
                error.textContent = friendlyMessage(err);
            } finally {
                okBtn.disabled = false;
            }
        });

        cancelBtn.addEventListener('click', () => finish(false));
        // Esc fires 'cancel' on a modal dialog.
        dialog.addEventListener('cancel', (event) => {
            event.preventDefault();
            finish(false);
        });

        document.body.append(dialog);
        dialog.showModal();
        first.focus();
    });
}
