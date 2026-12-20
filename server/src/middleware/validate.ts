import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { ValidationError } from '../utils/errors.js';

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(
          new ValidationError(
            err.errors.map((e) => `${e.path.join('.') || 'body'}: ${e.message}`).join('; '),
            err.errors
          )
        );
      }
      next(err);
    }
  };
}
