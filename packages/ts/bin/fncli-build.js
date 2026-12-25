#!/usr/bin/env node
'use strict';
// fncli-build: write <source>.fncli.json signatures for typed mode.
// Built with plain fncli itself (@fncli/js — this file is plain JS).
const fncli = require('@fncli/js');

fncli(require('../command'), { version: require('../package.json').version, completions: false });
