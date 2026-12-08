import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { UserRole } from "@prisma/client";
import prisma from "../config/prisma.js";

const NOT_LOGGED_IN_MESSAGE = "Za dostop se moraš prijaviti.";
const FORBIDDEN_MESSAGE = "Za to dejanje nimaš pravic.";

// Preverjanje, ali je uporabnik prijavljen
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.session.userId) {
    return res.status(401).json({
      message: NOT_LOGGED_IN_MESSAGE,
    });
  }

  next();
}

// Preverjanje vloge prijavljenega uporabnika (ADR 0003).
// Seja hrani samo userId, zato vlogo pri vsaki zahtevi preberemo iz baze.
// Tako odvzem vloge velja takoj, brez ponovne prijave.
export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return async (req, res, next) => {
    const userId = req.session.userId;

    if (!userId) {
      res.status(401).json({ message: NOT_LOGGED_IN_MESSAGE });
      return;
    }

    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
      });

      if (!user) {
        res.status(401).json({ message: NOT_LOGGED_IN_MESSAGE });
        return;
      }

      if (!allowedRoles.includes(user.role)) {
        res.status(403).json({ message: FORBIDDEN_MESSAGE });
        return;
      }
    } catch (error) {
      console.error("Napaka pri preverjanju pravic:", error);
      res.status(500).json({
        message: "Pri preverjanju pravic je prišlo do napake.",
      });
      return;
    }

    next();
  };
}
