const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./load.cjs');

// One composer object per agent, as Paseo hands them out.
const composerA = { context: 'agent' };
const composerB = { context: 'agent' };

function check({ appState = 'active', os = 'ios', document, focused = composerA, composers } = {}) {
  const reactNative = { AppState: { currentState: appState }, Platform: { OS: os } };
  const load = loader({ 'react-native': reactNative }, document ? { document } : {});
  const client = {
    composers: composers ?? ((selector) => {
      if (selector.focused) return focused ? [focused] : [];
      return selector.agentId === 'a' ? [composerA] : selector.agentId === 'b' ? [composerB] : [];
    }),
  };
  return load('client/focus').createFocusCheck(client);
}

test('the focused agent counts as viewed', () => {
  assert.equal(check()('a'), true);
});

test('another agent does not count as viewed', () => {
  assert.equal(check()('b'), false);
});

test('no focused composer means not viewing', () => {
  assert.equal(check({ focused: null })('a'), false);
});

test('a background app is not viewing', () => {
  assert.equal(check({ appState: 'background' })('a'), false);
});

test('an older host without composers is not viewing', () => {
  const load = loader({ 'react-native': { AppState: { currentState: 'active' }, Platform: { OS: 'ios' } } });
  assert.equal(load('client/focus').createFocusCheck({})('a'), false);
});

test('a throwing composers lookup is not viewing', () => {
  assert.equal(check({ composers: () => { throw new Error('boom'); } })('a'), false);
});

test('on web a hidden or unfocused window is not viewing', () => {
  assert.equal(check({ os: 'web', document: { visibilityState: 'hidden', hasFocus: () => true } })('a'), false);
  assert.equal(check({ os: 'web', document: { visibilityState: 'visible', hasFocus: () => false } })('a'), false);
  assert.equal(check({ os: 'web', document: { visibilityState: 'visible', hasFocus: () => true } })('a'), true);
});
