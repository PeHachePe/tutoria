import type { AttemptStatus } from '../attempt';
import { RING_STYLES } from '../../core/speech/call-sounds';
import { SPEECH_RATES } from '../../core/speech/speech-service';
import { DIFFICULTIES, type Difficulty } from '../exercise';
import {
  checkToolArguments,
  GENERAL_TUTOR_TOOLS,
  isDisplayTool,
  isGeneralTool,
  MAX_REPLY_LENGTH,
  MAX_TOOL_CALLS,
  TOOL_STATUSES,
  toolCallsOf,
  TUTOR_TOOL,
  TUTOR_TOOLS,
  type ToolSchema,
  withShownData,
} from './tutor-tools';

describe('tutor tools', () => {
  it('search by the difficulties of the exercises, written apart as this file has no imports', () => {
    expect(TUTOR_TOOL.searchExercises.inputSchema.properties.difficulty.enum).toEqual(DIFFICULTIES);
  });

  it('change the speed of the voice and the ring of a call, also written apart (7.4l)', () => {
    const { speechRate, ringStyle } = TUTOR_TOOL.updateSettings.inputSchema.properties;
    expect(speechRate.enum).toEqual(SPEECH_RATES);
    expect(ringStyle.enum).toEqual(RING_STYLES);
  });

  it('have unique names, each one under its own key', () => {
    const names = TUTOR_TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
    for (const [key, tool] of Object.entries(TUTOR_TOOL)) {
      expect(tool.name).toBe(key);
    }
  });

  it('take an object without other properties', () => {
    for (const tool of TUTOR_TOOLS) {
      expect(tool.inputSchema.type).toBe('object');
      expect(tool.inputSchema.additionalProperties).toBe(false);
    }
  });

  it('use the statuses and difficulties of the app', () => {
    // Compiles only while the contract and the app agree
    const statuses: readonly (AttemptStatus | 'pending')[] = TOOL_STATUSES;
    const difficulties: readonly Difficulty[] =
      TUTOR_TOOL.searchExercises.inputSchema.properties.difficulty.enum;
    expect(statuses).toContain('pending');
    expect(difficulties).toEqual(['initial', 'medium', 'advanced', 'extension']);
  });
});

describe('the tools of the general conversation (7.4k, D-138)', () => {
  it('are those of the area, none that touches an attempt (7.4k4a: every query)', () => {
    const names = TUTOR_TOOLS.map((tool) => tool.name);
    expect(GENERAL_TUTOR_TOOLS.every((name) => names.includes(name))).toBe(true);
    expect(isGeneralTool('getMyProgress')).toBe(true);
    expect(isGeneralTool('updateSettings')).toBe(true);
    expect(isGeneralTool('highlightLines')).toBe(false);
    expect(isGeneralTool('runTests')).toBe(false);
    expect(isGeneralTool('getExerciseStats')).toBe(true);
  });
});

describe('tools only our tutor has (2.5f)', () => {
  const ours = ['insertSkeleton', 'formatCode', 'runTests', 'submitAttempt', 'proposeFix'];

  it('touch the code or the submission, so never through WebMCP, and wait for a button', () => {
    for (const tool of TUTOR_TOOLS) {
      expect(tool.webMcp).toBe(!ours.includes(tool.name) && !isDisplayTool(tool.name));
    }
    for (const name of ours) {
      expect(TUTOR_TOOL[name as keyof typeof TUTOR_TOOL].use).toBe('confirm');
    }
  });

  it('leave the skeleton to the server, which writes it with the answer', () => {
    expect(TUTOR_TOOLS.filter((tool) => tool.fromServer).map((tool) => tool.name)).toEqual([
      'insertSkeleton',
    ]);
  });

  it('take a fix as a line of code, never a long one', () => {
    const { inputSchema } = TUTOR_TOOL.proposeFix;
    expect(checkToolArguments(inputSchema, { line: 6, code: '  return total;' }).ok).toBe(true);
    expect(checkToolArguments(inputSchema, { line: 7, code: '}', insert: true }).ok).toBe(true);
    expect(checkToolArguments(inputSchema, { line: 0, code: '}' }).ok).toBe(false);
    expect(checkToolArguments(inputSchema, { line: 1, code: 'x'.repeat(201) }).ok).toBe(false);
  });
});

describe('checkToolArguments', () => {
  const schema = {
    type: 'object',
    properties: {
      name: { type: 'string', minLength: 1, maxLength: 5 },
      mode: { type: 'string', enum: ['a', 'b'] },
      count: { type: 'integer', minimum: 1, maximum: 3 },
      on: { type: 'boolean' },
      items: {
        type: 'array',
        maxItems: 2,
        items: {
          type: 'object',
          properties: { line: { type: 'integer', minimum: 1 } },
          required: ['line'],
          additionalProperties: false,
        },
      },
    },
    required: ['name'],
    additionalProperties: false,
  } as const satisfies ToolSchema;

  it('accepts what the schema describes', () => {
    const value = { name: 'abc', mode: 'b', count: 3, on: false, items: [{ line: 2 }] };
    expect(checkToolArguments(schema, value)).toEqual({ ok: true, value });
  });

  it('says what is wrong and where', () => {
    const cases: [unknown, string][] = [
      [null, 'arguments: expected an object'],
      [[], 'arguments: expected an object'],
      [{}, 'arguments.name: required'],
      [{ name: '' }, 'arguments.name: at least 1 characters'],
      [{ name: 'toolong' }, 'arguments.name: at most 5 characters'],
      [{ name: 3 }, 'arguments.name: expected a string'],
      [{ name: 'a', mode: 'c' }, 'arguments.mode: one of a, b'],
      [{ name: 'a', count: 1.5 }, 'arguments.count: expected an integer'],
      [{ name: 'a', count: 0 }, 'arguments.count: at least 1'],
      [{ name: 'a', count: 4 }, 'arguments.count: at most 3'],
      [{ name: 'a', on: 'yes' }, 'arguments.on: expected true or false'],
      [{ name: 'a', items: {} }, 'arguments.items: expected a list'],
      [
        { name: 'a', items: [{ line: 1 }, { line: 2 }, { line: 3 }] },
        'arguments.items: at most 2 items',
      ],
      [{ name: 'a', items: [{ line: 0 }] }, 'arguments.items[0].line: at least 1'],
      [{ name: 'a', items: [{ line: 1, x: 1 }] }, 'arguments.items[0].x: not expected'],
      [{ name: 'a', extra: true }, 'arguments.extra: not expected'],
    ];
    for (const [value, error] of cases) {
      expect(checkToolArguments(schema, value)).toEqual({ ok: false, error });
    }
  });

  it('checks the size of lists and objects', () => {
    const list = { type: 'array', minItems: 1, items: { type: 'boolean' } } as const;
    expect(checkToolArguments(list, [])).toEqual({
      ok: false,
      error: 'arguments: at least 1 items',
    });
    const some = {
      type: 'object',
      properties: { a: { type: 'boolean' } },
      minProperties: 1,
      additionalProperties: false,
    } as const;
    expect(checkToolArguments(some, {})).toEqual({
      ok: false,
      error: 'arguments: at least 1 properties',
    });
  });

  it('checks the arguments of every tool', () => {
    expect(checkToolArguments(TUTOR_TOOL.getSettings.inputSchema, {}).ok).toBe(true);
    expect(
      checkToolArguments(TUTOR_TOOL.highlightLines.inputSchema, {
        lines: [{ line: 3, note: 'Revisa la condición' }],
      }).ok,
    ).toBe(true);
    expect(checkToolArguments(TUTOR_TOOL.updateSettings.inputSchema, {}).ok).toBe(false);
    expect(checkToolArguments(TUTOR_TOOL.updateSettings.inputSchema, { theme: 'pink' }).ok).toBe(
      false,
    );
    expect(checkToolArguments(TUTOR_TOOL.updateSettings.inputSchema, { palette: 'blue' }).ok).toBe(
      true,
    );
    expect(checkToolArguments(TUTOR_TOOL.updateSettings.inputSchema, { palette: 'pink' }).ok).toBe(
      false,
    );
  });
});

describe('what the chat draws (7.4k4b, D-149)', () => {
  it('is drawn, never run nor offered through WebMCP, and in both conversations', () => {
    const drawn = TUTOR_TOOLS.filter((tool) => isDisplayTool(tool.name)).map((tool) => tool.name);
    expect(drawn).toEqual(['showData', 'suggestReplies']);
    expect(drawn.every(isGeneralTool)).toBe(true);
    expect(isDisplayTool('highlightLines')).toBe(false);
    expect(isDisplayTool('unknown')).toBe(false);
  });

  it('shows a query it knows in a form it knows', () => {
    const { inputSchema } = TUTOR_TOOL.showData;
    expect(checkToolArguments(inputSchema, { query: 'getDeadlines', as: 'table' }).ok).toBe(true);
    expect(checkToolArguments(inputSchema, { query: 'getMyAccount', as: 'table' }).ok).toBe(false);
    expect(checkToolArguments(inputSchema, { query: 'getDeadlines', as: 'map' }).ok).toBe(false);
  });

  it('suggests two or three short replies', () => {
    const { inputSchema } = TUTOR_TOOL.suggestReplies;
    const check = (replies: string[]) => checkToolArguments(inputSchema, { replies }).ok;
    expect(check(['Sí', 'No'])).toBe(true);
    expect(check(['Sí'])).toBe(false);
    expect(check(['a', 'b', 'c', 'd'])).toBe(false);
    expect(check(['Sí', 'x'.repeat(MAX_REPLY_LENGTH + 1)])).toBe(false);
  });

  it('are actions of the answer', () => {
    expect(
      toolCallsOf({ showData: { query: 'getMyProgress', as: 'progress' } }, 'action').calls,
    ).toEqual([{ name: 'showData', arguments: { query: 'getMyProgress', as: 'progress' } }]);
  });
});

describe('withShownData', () => {
  const show = (query: string) => ({ name: 'showData', arguments: { query, as: 'table' } });
  const replies = { name: 'suggestReplies', arguments: { replies: ['Sí', 'No'] } };

  it('adds to each showData the result of its query in this answer', () => {
    const results = [
      { name: 'getMyProgress', result: { total: 1 } },
      { name: 'getDeadlines', result: { deadlines: [] } },
    ];
    expect(withShownData([show('getDeadlines'), replies], results)).toEqual([
      { ...show('getDeadlines'), data: { deadlines: [] } },
      replies,
    ]);
  });

  it('drops a showData of a query not made in this answer, or that failed', () => {
    const failed = [{ name: 'getDeadlines', result: { error: 'forbidden' } }];
    expect(withShownData([show('getMyProgress'), replies])).toEqual([replies]);
    expect(withShownData([show('getDeadlines')], failed)).toEqual([]);
    expect(withShownData([show('getDeadlines')], [{ name: 'getDeadlines', result: [1] }])).toEqual([
      { ...show('getDeadlines'), data: [1] },
    ]);
  });
});

describe('toolCallsOf', () => {
  it('keeps the valid calls of the kind asked for, in the order of the contract', () => {
    const asked = {
      setLayout: { codeExpanded: true },
      highlightLines: { lines: [{ line: 2 }] },
      getMyProgress: {},
    };
    expect(toolCallsOf(asked, 'action')).toEqual({
      calls: [
        { name: 'highlightLines', arguments: { lines: [{ line: 2 }] } },
        { name: 'setLayout', arguments: { codeExpanded: true } },
      ],
      dropped: ['getMyProgress'],
    });
    expect(toolCallsOf(asked, 'query')).toEqual({
      calls: [{ name: 'getMyProgress', arguments: {} }],
      dropped: ['setLayout', 'highlightLines'],
    });
  });

  it('drops what is not in the contract, has wrong arguments or is null', () => {
    expect(
      toolCallsOf(
        {
          writeCode: { code: 'return 1' },
          navigate: { to: 'admin' },
          pointAt: null,
          openExercise: { exercise: 'next' },
        },
        'action',
      ),
    ).toEqual({
      calls: [{ name: 'openExercise', arguments: { exercise: 'next' } }],
      dropped: ['writeCode', 'navigate'],
    });
  });

  it('takes nothing from what is not an object, and no more calls than the limit', () => {
    expect(toolCallsOf(undefined, 'action')).toEqual({ calls: [], dropped: [] });
    expect(toolCallsOf(['navigate'], 'action')).toEqual({ calls: [], dropped: [] });
    const many = {
      openExercise: { exercise: 'next' },
      navigate: { to: 'settings' },
      highlightLines: { lines: [] },
      pointAt: { target: 'hiddenTests' },
      setLayout: { tab: 'code' },
    };
    expect(toolCallsOf(many, 'action').calls).toHaveLength(MAX_TOOL_CALLS);
  });
});
