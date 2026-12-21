// Helpers shared by the Gemini client and its tests: the JSON Schema we send,
// and the clean-up pass over every answer.

import { z } from 'zod';

/** JSON Schema keywords Gemini's responseJsonSchema supports. */
export const SUPPORTED_SCHEMA_KEYWORDS = new Set([
  'type', 'properties', 'required', 'additionalProperties', 'items', 'enum',
  'description', 'minItems', 'maxItems', 'anyOf', '$ref', '$defs', 'title', 'format',
]);

// zod emits these for our lenient checks. Gemini ignores or rejects them, so drop them.
const DROPPED_KEYWORDS = new Set(['$schema', 'minLength', 'maxLength', 'pattern']);

function prune(node: unknown, parentKey?: string): unknown {
  if (Array.isArray(node)) return node.map(n => prune(n));
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    // Inside "properties" and "$defs" the keys are field names, not keywords.
    if (parentKey !== 'properties' && parentKey !== '$defs' && DROPPED_KEYWORDS.has(key)) continue;
    out[key] = prune(value, key);
  }
  return out;
}

/** JSON Schema for Gemini, generated from the zod schema. */
export function toWireSchema(schema: z.ZodType): Record<string, unknown> {
  return prune(z.toJSONSchema(schema)) as Record<string, unknown>;
}

/** Every keyword used anywhere in a schema (field names excluded). */
export function schemaKeywords(node: unknown, parentKey?: string, found = new Set<string>()): Set<string> {
  if (Array.isArray(node)) {
    for (const n of node) schemaKeywords(n, undefined, found);
    return found;
  }
  if (!node || typeof node !== 'object') return found;
  for (const [key, value] of Object.entries(node)) {
    const isFieldName = parentKey === 'properties' || parentKey === '$defs';
    if (!isFieldName) found.add(key);
    if (key === 'enum' || key === 'required' || key === 'description') continue;
    schemaKeywords(value, isFieldName ? undefined : key, found);
  }
  return found;
}

/** Remove markdown emphasis asterisks and leading heading marks. Underscores are left alone. */
export function cleanString(value: string): string {
  return value
    .replace(/\*+/g, '')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Walk a parsed answer and clean every string. */
export function stripMarkdown<T>(value: T): T {
  if (typeof value === 'string') return cleanString(value) as T;
  if (Array.isArray(value)) return value.map(v => stripMarkdown(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripMarkdown(v);
    return out as T;
  }
  return value;
}
