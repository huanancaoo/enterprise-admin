import { z } from 'zod';
import type { Response } from 'express';
export const uuid = z.uuid();
export const binary = {
  content: {
    'application/octet-stream': {
      schema: { type: 'string', format: 'binary' },
    },
  },
};
export function requestId(response: Response) {
  return response.locals.requestId as string;
}
