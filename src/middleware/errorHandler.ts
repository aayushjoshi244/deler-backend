import type { NextFunction, Request, Response } from "express";

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error("Unhandled error:", error);

  return res.status(500).json({
    ok: false,
    message: "Internal server error"
  });
}