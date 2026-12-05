'use strict';

// Regression tests for the server-embed boot path in state/app-state.js.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const SOURCE = path.resolve(__dirname, '../../static/js/state/app-state.js');

function createHarness() {
    const source = fs.readFileSync(SOURCE, 'utf8').replace(/^export /gm, '');
    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox, { filename: 'app-state.js' });
    return sandbox;
}

test('applyServerEmbed publishes the base path and auth token', () => {
    const app = createHarness();

    app.applyServerEmbed({ __BASE_PATH: '/town', __TOKEN: 'jwt-token' });

    assert.equal(app.getBasePath(), '/town');
    assert.equal(app.getToken(), 'jwt-token');
});

test('applyServerEmbed ignores missing values without clearing state', () => {
    const app = createHarness();
    app.setBasePath('/existing');
    app.setToken('existing-token');

    app.applyServerEmbed({});
    app.applyServerEmbed(null);

    assert.equal(app.getBasePath(), '/existing');
    assert.equal(app.getToken(), 'existing-token');
});
