// The watched CLI is a subprocess. Ask Node to save its real executed ranges
// before the test stops it; a forced shutdown may not flush V8 coverage.
import fs from 'node:fs/promises';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { takeCoverage } from 'node:v8';

process.on('message', message => {
    if (message !== 'flush-lume-docs-coverage') return;
    takeCoverage();
    process.send?.('lume-docs-coverage-saved');
});
process.channel?.unref();

// Keep the default-port test from taking port 4173 away from a running preview.
// Report what the real CLI asked for, then bind an available loopback port.
if (process.env.LUME_DOCS_TEST_DEFAULT_PORT === '1') {
    const http = await import('node:http');
    const listen = http.Server.prototype.listen;
    http.Server.prototype.listen = function(port, host, callback) {
        return listen.call(this, 0, host, () => {
            callback();
            process.send?.({ requestedPort: port, actualPort: this.address().port, host });
        });
    };
}

const fault = process.env.LUME_DOCS_TEST_HOST_FAULT;
if (fault === 'config-denied') {
    const stat = fs.lstat;
    fs.lstat = (file, ...options) => file === path.join(process.cwd(), 'lume.config.mjs')
        ? Promise.reject(Object.assign(new Error('Config denied by host'), { code: 'EACCES' }))
        : stat(file, ...options);
    syncBuiltinESMExports();
} else if (fault === 'preview-output-moved') {
    const real = fs.realpath;
    fs.realpath = (file, ...options) => file === path.join(process.cwd(), 'dist-docs')
        ? real(path.join(process.cwd(), 'alternate-output'), ...options)
        : real(file, ...options);
    syncBuiltinESMExports();
}
