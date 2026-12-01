import { z } from 'zod';

const coerceId = z.coerce.number().int().min(1);

export const GetPipelineYamlSchema = z
  .object({
    projectId: z.string().describe('The ID or name of the project'),
    definitionId: coerceId
      .optional()
      .describe(
        'The pipeline definition ID (same value as pipelineId). Provide this or pipelineId.',
      ),
    pipelineId: coerceId
      .optional()
      .describe(
        'The pipeline ID (alias for definitionId). Provide this or definitionId.',
      ),
  })
  .refine(
    (data) => data.definitionId !== undefined || data.pipelineId !== undefined,
    { message: 'Either definitionId or pipelineId must be provided' },
  );

/** Resolves the effective definition ID, accepting pipelineId as an alias. */
export function resolveDefinitionId(data: {
  definitionId?: number;
  pipelineId?: number;
}): number {
  const id = data.definitionId ?? data.pipelineId;
  if (id === undefined) {
    throw new Error('Either definitionId or pipelineId must be provided');
  }
  return id;
}
