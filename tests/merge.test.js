const assert = require('node:assert/strict');
const { merge } = require('../js/merge.js');

let result = merge('a\nb\nc', 'A\nb\nc', 'a\nb\nC');
assert.deepEqual(result.conflicts, []);
assert.equal(result.content, 'A\nb\nC');

result = merge('a\nb', 'A\nb', 'X\nb');
assert.equal(result.conflicts.length, 1);

result = merge('a\nb', 'a\nb', 'a\nb\nc');
assert.deepEqual(result.conflicts, []);
assert.equal(result.content, 'a\nb\nc');

result = merge('a\nb\nc', 'a\nX\nc', 'a\nb\nc\nd');
assert.deepEqual(result.conflicts, []);
assert.equal(result.content, 'a\nX\nc\nd');

result = merge('a\nb', 'a\nb\nc', 'a\nb\nd');
assert.equal(result.conflicts.length, 1);

result = merge('same', 'same', 'same');
assert.deepEqual(result.conflicts, []);
assert.equal(result.content, 'same');

console.log('Merge tests passed.');
