import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { useMessageCodes } from './messages.ts';

useMessageCodes();

const messages = (schema: z.ZodType, value: unknown) =>
  (schema.safeParse(value).error?.issues ?? []).map((issue) => `${issue.path.join('.')}:${issue.message}`);

describe("zod's built-in checks", () => {
  it('are named with codes the dashboard can put into words', () => {
    const schema = z.strictObject({
      name: z.string().max(3),
      count: z.number().max(5),
      tags: z.array(z.string()).max(1),
      kind: z.enum(['a', 'b']),
      link: z.url(),
      needed: z.string(),
    });
    expect(messages(schema, { name: 'long', count: 9, tags: ['x', 'y'], kind: 'c', link: 'no', extra: 1 })).toEqual(
      expect.arrayContaining([
        'name:text_too_long',
        'count:number_too_big',
        'tags:too_many',
        'kind:choice_required',
        'link:url_invalid',
        'needed:value_required',
        ':field_unknown',
      ]),
    );
  });

  it('keep the codes our own checks set', () => {
    expect(messages(z.string().min(1, 'text_required'), '')).toEqual([':text_required']);
  });
});
