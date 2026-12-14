import { readFileSync, writeFileSync } from 'node:fs';
import { toConfigurationSchema } from '../src/shared/settingsRegistry.ts';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
pkg.contributes.configuration = toConfigurationSchema();
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
