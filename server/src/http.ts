// Small helpers so that every answer of the API has the same shape:
// success  -> { data: ... }
// failure  -> { error: { code, message, fields? } }
import type { ErrorCode } from "@buju/shared";
import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";

/** Throw this anywhere in a route; the error handler below turns it into the JSON answer. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export function sendData(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ data });
}

/** Checks input against a Zod schema. If it does not fit, answers 400 and names each wrong field. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const name = String(issue.path[0] ?? "body");
    fields[name] ??= issue.message;
  }
  const [firstField, firstMessage] = Object.entries(fields)[0] ?? ["body", "Invalid input"];
  throw new HttpError(400, "validation_failed", `${firstField}: ${firstMessage}`, fields);
}

/** Reads a numeric id from the URL, for example /rooms/3/requests. */
export function parseId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, "not_found", "Not found");
  return id;
}

export function notFound(_req: Request, _res: Response): void {
  throw new HttpError(404, "not_found", "This address does not exist");
}

// Express calls this for every error thrown in a route (it needs all four parameters to be recognised).
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) },
    });
    return;
  }
  if (typeof err === "object" && err !== null && "type" in err && err.type === "entity.parse.failed") {
    res.status(400).json({ error: { code: "validation_failed", message: "The request body is not valid JSON" } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: "server_error", message: "Something went wrong on our side" } });
}
