
import './polyfills/index.js'
import './core/index.js'
const core = globalThis[Symbol.for('tjs.internal.core')];
core.__run_main=()=>import('./run-main/index.js');
