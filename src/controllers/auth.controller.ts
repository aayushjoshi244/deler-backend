import type { Request, Response } from "express";

export async function getMe(req: Request, res: Response) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      message: "Unauthorized"
    });
  }

  return res.json({
    ok: true,
    data: req.user
  });
}