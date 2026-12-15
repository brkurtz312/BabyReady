// Checks account form rules and the wording of sign-in errors.
// Needs Node 22.18+ (runs the TypeScript file directly).
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PASSWORD_MIN_LENGTH,
  accountErrorMessage,
  credentialsProblem,
  looksLikeEmail,
  normalizeEmail,
  resetErrorMessage,
} from '../src/lib/accountRules.ts';

test('emails are trimmed and lower-cased before use', () => {
  assert.equal(normalizeEmail('  Parent@Example.COM '), 'parent@example.com');
});

test('obvious typos are caught before Firebase is asked', () => {
  assert.ok(looksLikeEmail('parent@example.com'));
  for (const bad of ['', 'parent', 'parent@', '@example.com', 'parent@example', 'par ent@example.com']) {
    assert.ok(!looksLikeEmail(bad), bad);
  }
});

test('creating an account needs a long enough password; signing in only needs one', () => {
  const short = 'x'.repeat(PASSWORD_MIN_LENGTH - 1);
  assert.match(credentialsProblem('create', 'a@b.co', short), /at least/);
  assert.equal(credentialsProblem('sign-in', 'a@b.co', short), null);
  assert.equal(credentialsProblem('create', 'a@b.co', 'x'.repeat(PASSWORD_MIN_LENGTH)), null);
  assert.match(credentialsProblem('sign-in', 'a@b.co', ''), /password/);
  assert.match(credentialsProblem('sign-in', 'nope', 'secret'), /email/);
});

test('a wrong password and an unknown email read the same, so the form never reveals who has an account', () => {
  const codes = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'];
  const messages = new Set(codes.map((c) => accountErrorMessage(c, 'sign-in')));
  assert.equal(messages.size, 1);
  assert.equal(resetErrorMessage('auth/user-not-found'), null);
});

test('an email already in use points to signing in', () => {
  assert.match(accountErrorMessage('auth/email-already-in-use', 'create'), /Sign in/);
  assert.match(accountErrorMessage('auth/credential-already-in-use', 'create'), /Sign in/);
});

test('unknown errors still get a friendly message for each mode', () => {
  assert.match(accountErrorMessage(undefined, 'create'), /created/);
  assert.match(accountErrorMessage('auth/something-new', 'sign-in'), /signed in/);
  assert.ok(resetErrorMessage('auth/something-new'));
});
