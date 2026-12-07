import { inject } from '@angular/core';

import { type AppTool, appTool, ToolError } from '../../core/tools/app-tool';
import { TUTOR_TOOL } from '../../data/tutor/tutor-tools';
import { AttemptStore } from './attempt-store';
import { TutorStore } from './tutor-store';

/**
 * The tools of the workspace (2.5e), provided by its route: marking the code or pointing at a part
 * of the screen; how the student is doing with an exercise is a tool of the area (7.4k4). The
 * layout is the page's own (`setLayout`, in WorkspacePage); and running the tests, only for our
 * tutor (2.5f). Open to WebMCP as the contract says.
 */
export function workspaceTools(): AppTool[] {
  const attemptStore = inject(AttemptStore);
  const tutor = inject(TutorStore);

  return [
    appTool(TUTOR_TOOL.highlightLines, ({ lines }) => {
      tutor.mark(lines);
      return { marked: lines.map((mark) => mark.line) };
    }),
    appTool(TUTOR_TOOL.pointAt, ({ target, example }) => {
      if (target === 'example' && example === undefined) {
        throw new ToolError('Say which example, from 1');
      }
      tutor.pointAt(target, target === 'example' ? example : undefined);
      return { pointed: target };
    }),
    // Only our tutor, with the student's button (2.5f)
    appTool(TUTOR_TOOL.runTests, async () => {
      if (!attemptStore.canRun()) {
        throw new ToolError(
          'The tests cannot run now: the attempt is submitted, running or open elsewhere',
        );
      }
      await attemptStore.run();
      const run = attemptStore.lastRun();
      if (attemptStore.actionError()?.action === 'run' || !run) {
        throw new ToolError('The tests could not run');
      }
      if (run.loadError) return { loaded: false };
      return {
        passed: run.results.filter((result) => result.passed).length,
        total: run.results.length,
      };
    }),
  ];
}
