// The watched CLI is a subprocess. Ask Node to save its real executed ranges
// before the test stops it; a forced shutdown may not flush V8 coverage.
import { takeCoverage } from 'node:v8';

process.on('message', message => {
    if (message !== 'flush-lume-docs-coverage') return;
    takeCoverage();
    process.send?.('lume-docs-coverage-saved');
});
process.channel?.unref();
