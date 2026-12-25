#!/usr/bin/env node
'use strict';
// fncli: the developer command. Built with plain fncli itself (@fncli/js).
const fncli = require('@fncli/js');

fncli({
  synopsis: 'Developer tools for fncli CLIs',
  build: require('@fncli/ts/command'),
  run: require('../run'),
}, { version: require('../package.json').version, completions: false });
