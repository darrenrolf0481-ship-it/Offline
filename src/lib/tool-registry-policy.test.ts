import { describe, expect, it } from 'vitest';

import { EXECUTION_TOOLS, isToolExposed } from '../../lib/tool-policy';
import { cliTools } from '../../vibe-coding-repo/src/tools/shell-consolidated.js';
import { gitTools } from '../../vibe-coding-repo/src/tools/git.js';
import { nodejsTools } from '../../vibe-coding-repo/src/tools/nodejs-consolidated.js';
import { pythonTools } from '../../vibe-coding-repo/src/tools/python-consolidated.js';
import { testTools } from '../../vibe-coding-repo/src/tools/testing.js';
import { automationTools } from '../../vibe-coding-repo/src/tools/automation.js';
import { kubernetesTools } from '../../vibe-coding-repo/src/tools/kubectl-consolidated.js';
import { terraformTools } from '../../vibe-coding-repo/src/tools/terraform.js';

// Every tool these modules register runs commands or mutates the project, so every one of
// them must be gated. This reads the real registry: the policy previously guarded names
// (`nodejs`, `testing`, `automation`) that no tool actually used.
const executionModules = {
  cliTools,
  gitTools,
  nodejsTools,
  pythonTools,
  testTools,
  automationTools,
  kubernetesTools,
  terraformTools,
};

describe('execution policy vs the registered tools', () => {
  for (const [moduleName, tools] of Object.entries(executionModules)) {
    it(`gates every tool in ${moduleName}`, () => {
      const names = (tools as { name: string }[]).map((tool) => tool.name);
      expect(names.length).toBeGreaterThan(0);
      for (const name of names) {
        expect(EXECUTION_TOOLS.has(name), `${name} is not in EXECUTION_TOOLS`).toBe(true);
        expect(isToolExposed(name, {})).toBe(false);
      }
    });
  }
});
