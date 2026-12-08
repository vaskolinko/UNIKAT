// src/server.ts
import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { Pool } from "pg";

// src/config/prisma.ts
import { PrismaClient } from "@prisma/client";
var prisma = new PrismaClient();
var prisma_default = prisma;

// src/middleware/authMiddleware.ts
var NOT_LOGGED_IN_MESSAGE = "Za dostop se mora\u0161 prijaviti.";
var FORBIDDEN_MESSAGE = "Za to dejanje nima\u0161 pravic.";
function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({
      message: NOT_LOGGED_IN_MESSAGE
    });
  }
  next();
}
function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    const userId = req.session.userId;
    if (!userId) {
      res.status(401).json({ message: NOT_LOGGED_IN_MESSAGE });
      return;
    }
    try {
      const user = await prisma_default.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true }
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
        message: "Pri preverjanju pravic je pri\u0161lo do napake."
      });
      return;
    }
    next();
  };
}

// src/routes/auth.ts
import { Router } from "express";
import bcrypt from "bcrypt";
var router = Router();
router.post("/register", async (req, res) => {
  try {
    const { firstName, lastName, email, password } = req.body;
    if (typeof firstName !== "string" || typeof lastName !== "string" || typeof email !== "string" || typeof password !== "string" || !firstName.trim() || !lastName.trim() || !email.trim() || !password) {
      return res.status(400).json({
        message: "Vsa polja so obvezna."
      });
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        message: "Vnesi veljaven e-po\u0161tni naslov."
      });
    }
    if (password.length < 8) {
      return res.status(400).json({
        message: "Geslo mora vsebovati vsaj 8 znakov."
      });
    }
    const existingUser = await prisma_default.user.findUnique({
      where: { email: normalizedEmail }
    });
    if (existingUser) {
      return res.status(409).json({
        message: "Uporabnik s tem e-po\u0161tnim naslovom \u017Ee obstaja."
      });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma_default.user.create({
      data: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: normalizedEmail,
        passwordHash,
        role: "CUSTOMER"
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true
      }
    });
    return res.status(201).json({
      message: "Registracija je bila uspe\u0161na.",
      user
    });
  } catch (error) {
    console.error("Napaka pri registraciji:", error);
    return res.status(500).json({
      message: "Pri registraciji je pri\u0161lo do napake."
    });
  }
});
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({
        message: "Vnesi e-po\u0161tni naslov in geslo."
      });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma_default.user.findUnique({
      where: { email: normalizedEmail }
    });
    if (!user) {
      return res.status(401).json({
        message: "Napa\u010Den e-po\u0161tni naslov ali geslo."
      });
    }
    const passwordIsValid = await bcrypt.compare(
      password,
      user.passwordHash
    );
    if (!passwordIsValid) {
      return res.status(401).json({
        message: "Napa\u010Den e-po\u0161tni naslov ali geslo."
      });
    }
    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
    req.session.userId = user.id;
    await new Promise((resolve, reject) => {
      req.session.save((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
    return res.status(200).json({
      message: "Prijava je bila uspe\u0161na.",
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error("Napaka pri prijavi:", error);
    return res.status(500).json({
      message: "Pri prijavi je pri\u0161lo do napake."
    });
  }
});
router.get("/me", async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({
        message: "Uporabnik ni prijavljen."
      });
    }
    const user = await prisma_default.user.findUnique({
      where: { id: req.session.userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true
      }
    });
    if (!user) {
      return res.status(401).json({
        message: "Uporabnik ne obstaja."
      });
    }
    return res.status(200).json({ user });
  } catch (error) {
    console.error("Napaka pri preverjanju uporabnika:", error);
    return res.status(500).json({
      message: "Pri preverjanju uporabnika je pri\u0161lo do napake."
    });
  }
});
router.post("/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error("Napaka pri odjavi:", error);
      return res.status(500).json({
        message: "Pri odjavi je pri\u0161lo do napake."
      });
    }
    res.clearCookie("connect.sid");
    return res.status(200).json({
      message: "Uspe\u0161no si se odjavil/a."
    });
  });
});
var auth_default = router;

// src/routes/flowerOrders.ts
import { Router as Router2 } from "express";
import {
  FlowerOrderSize,
  FlowerOrderType,
  FulfillmentMethod
} from "@prisma/client";

// src/utils/flowerOrderDate.ts
var TIME_ZONE = "Europe/Ljubljana";
var DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
var ljubljanaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
function pad(value) {
  return String(value).padStart(2, "0");
}
function formatDateParts(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`;
}
function parseDateParts(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3])
  };
}
function getTodayInLjubljana(now = /* @__PURE__ */ new Date()) {
  const parts = ljubljanaDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year}-${month}-${day}`;
}
function getMaxRequestedDate(today) {
  const parts = parseDateParts(today);
  if (!parts) {
    throw new Error(`Neveljaven datum: ${today}`);
  }
  const nextMonthYear = parts.month === 12 ? parts.year + 1 : parts.year;
  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  const lastDayOfNextMonth = new Date(Date.UTC(nextMonthYear, nextMonth, 0)).getUTCDate();
  return formatDateParts(nextMonthYear, nextMonth, Math.min(parts.day, lastDayOfNextMonth));
}
function isValidDateString(value) {
  if (typeof value !== "string") {
    return false;
  }
  const parts = parseDateParts(value);
  if (!parts) {
    return false;
  }
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return date.getUTCFullYear() === parts.year && date.getUTCMonth() === parts.month - 1 && date.getUTCDate() === parts.day;
}
function isRequestedDateInRange(value, now = /* @__PURE__ */ new Date()) {
  const today = getTodayInLjubljana(now);
  const maxDate = getMaxRequestedDate(today);
  return value >= today && value <= maxDate;
}

// src/utils/validation.ts
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isOneOf(value, allowed) {
  return typeof value === "string" && allowed.includes(value);
}

// src/routes/flowerOrders.ts
var router2 = Router2();
var MIN_QUANTITY = 1;
var MAX_QUANTITY = 50;
var MAX_NOTE_LENGTH = 500;
var flowerOrderSelect = {
  id: true,
  type: true,
  size: true,
  quantity: true,
  fulfillmentMethod: true,
  requestedDate: true,
  note: true,
  status: true,
  decisionReason: true,
  decidedAt: true,
  createdAt: true
};
var NOT_LOGGED_IN_MESSAGE2 = "Za dostop se mora\u0161 prijaviti.";
var FLOWER_ORDER_TYPES = Object.values(FlowerOrderType);
var FLOWER_ORDER_SIZES = Object.values(FlowerOrderSize);
var FULFILLMENT_METHODS = Object.values(FulfillmentMethod);
function validateFlowerOrder(body) {
  if (!isRecord(body)) {
    return { ok: false, message: "Neveljavni podatki naro\u010Dila." };
  }
  const { type, size, quantity, fulfillmentMethod, requestedDate, note } = body;
  if (!isOneOf(type, FLOWER_ORDER_TYPES)) {
    return { ok: false, message: "Izberi vrsto izdelka (\u0161opek ali aran\u017Ema)." };
  }
  if (!isOneOf(size, FLOWER_ORDER_SIZES)) {
    return { ok: false, message: "Izberi velikost (majhna, srednja ali velika)." };
  }
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < MIN_QUANTITY || quantity > MAX_QUANTITY) {
    return {
      ok: false,
      message: `Koli\u010Dina mora biti celo \u0161tevilo od ${MIN_QUANTITY} do ${MAX_QUANTITY}.`
    };
  }
  if (!isOneOf(fulfillmentMethod, FULFILLMENT_METHODS)) {
    return { ok: false, message: "Izberi na\u010Din izvedbe (prevzem ali dostava)." };
  }
  if (!isValidDateString(requestedDate)) {
    return { ok: false, message: "Vnesi veljaven \u017Eeleni datum." };
  }
  if (!isRequestedDateInRange(requestedDate)) {
    return {
      ok: false,
      message: "\u017Deleni datum mora biti med danes in istim dnem naslednjega meseca."
    };
  }
  let normalizedNote = null;
  if (note !== void 0 && note !== null) {
    if (typeof note !== "string" || note.trim().length > MAX_NOTE_LENGTH) {
      return {
        ok: false,
        message: `Opomba mora biti besedilo z najve\u010D ${MAX_NOTE_LENGTH} znaki.`
      };
    }
    normalizedNote = note.trim() || null;
  }
  return {
    ok: true,
    data: {
      type,
      size,
      quantity,
      fulfillmentMethod,
      requestedDate,
      note: normalizedNote
    }
  };
}
router2.get("/", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  if (!userId) {
    return res.status(401).json({ message: NOT_LOGGED_IN_MESSAGE2 });
  }
  try {
    const orders = await prisma_default.flowerOrder.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: flowerOrderSelect
    });
    return res.status(200).json({ orders });
  } catch (error) {
    console.error("Napaka pri pridobivanju naro\u010Dil:", error);
    return res.status(500).json({
      message: "Pri pridobivanju naro\u010Dil je pri\u0161lo do napake."
    });
  }
});
router2.post("/", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  if (!userId) {
    return res.status(401).json({ message: NOT_LOGGED_IN_MESSAGE2 });
  }
  const validation = validateFlowerOrder(req.body);
  if (!validation.ok) {
    return res.status(400).json({ message: validation.message });
  }
  const { requestedDate, ...orderData } = validation.data;
  try {
    const order = await prisma_default.flowerOrder.create({
      data: {
        ...orderData,
        requestedDate: /* @__PURE__ */ new Date(`${requestedDate}T00:00:00.000Z`),
        userId
      },
      select: flowerOrderSelect
    });
    return res.status(201).json({
      message: "Naro\u010Dilo je bilo uspe\u0161no oddano.",
      order
    });
  } catch (error) {
    console.error("Napaka pri oddaji naro\u010Dila:", error);
    return res.status(500).json({
      message: "Pri oddaji naro\u010Dila je pri\u0161lo do napake."
    });
  }
});
var flowerOrders_default = router2;

// src/routes/ownerFlowerOrders.ts
import { Router as Router3 } from "express";
import { ReservationStatus, UserRole } from "@prisma/client";
var router3 = Router3();
var MAX_REASON_LENGTH = 500;
router3.use(requireAuth, requireRole(UserRole.OWNER));
var ownerFlowerOrderSelect = {
  id: true,
  type: true,
  size: true,
  quantity: true,
  fulfillmentMethod: true,
  requestedDate: true,
  note: true,
  status: true,
  decisionReason: true,
  decidedAt: true,
  createdAt: true,
  user: {
    select: {
      firstName: true,
      lastName: true
    }
  }
};
var ORDER_STATUSES = Object.values(ReservationStatus);
var DECISIONS = [
  ReservationStatus.APPROVED,
  ReservationStatus.REJECTED
];
var REASON_MESSAGE = `Razlog mora biti besedilo z najve\u010D ${MAX_REASON_LENGTH} znaki.`;
function validateDecision(body) {
  if (!isRecord(body)) {
    return { ok: false, message: "Neveljavni podatki odlo\u010Ditve." };
  }
  const { decision, reason } = body;
  if (!isOneOf(decision, DECISIONS)) {
    return { ok: false, message: "Odlo\u010Ditev mora biti potrditev ali zavrnitev." };
  }
  let normalizedReason = null;
  if (reason !== void 0 && reason !== null) {
    if (typeof reason !== "string" || reason.trim().length > MAX_REASON_LENGTH) {
      return { ok: false, message: REASON_MESSAGE };
    }
    normalizedReason = reason.trim() || null;
  }
  return { ok: true, data: { decision, reason: normalizedReason } };
}
router3.get("/", async (req, res) => {
  const { status } = req.query;
  let where = {};
  if (status !== void 0 && status !== "") {
    if (!isOneOf(status, ORDER_STATUSES)) {
      return res.status(400).json({
        message: "Neveljaven status. Dovoljeni so PENDING, APPROVED in REJECTED."
      });
    }
    where = { status };
  }
  try {
    const orders = await prisma_default.flowerOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: ownerFlowerOrderSelect
    });
    return res.status(200).json({ orders });
  } catch (error) {
    console.error("Napaka pri pridobivanju naro\u010Dil za lastnico:", error);
    return res.status(500).json({
      message: "Pri pridobivanju naro\u010Dil je pri\u0161lo do napake."
    });
  }
});
router3.patch("/:id/decision", async (req, res) => {
  const { id } = req.params;
  const validation = validateDecision(req.body);
  if (!validation.ok) {
    return res.status(400).json({ message: validation.message });
  }
  const { decision, reason } = validation.data;
  try {
    const { count } = await prisma_default.flowerOrder.updateMany({
      where: { id, status: ReservationStatus.PENDING },
      data: {
        status: decision,
        decidedAt: /* @__PURE__ */ new Date(),
        decisionReason: decision === ReservationStatus.REJECTED ? reason : null
      }
    });
    if (count === 0) {
      const existing = await prisma_default.flowerOrder.findUnique({
        where: { id },
        select: { status: true }
      });
      if (!existing) {
        return res.status(404).json({ message: "Naro\u010Dilo ne obstaja." });
      }
      return res.status(409).json({
        message: "O naro\u010Dilu je \u017Ee bilo odlo\u010Deno. Odlo\u010Ditve ni mogo\u010De spremeniti."
      });
    }
    const order = await prisma_default.flowerOrder.findUnique({
      where: { id },
      select: ownerFlowerOrderSelect
    });
    return res.status(200).json({
      message: decision === ReservationStatus.APPROVED ? "Naro\u010Dilo je potrjeno." : "Naro\u010Dilo je zavrnjeno.",
      order
    });
  } catch (error) {
    console.error("Napaka pri shranjevanju odlo\u010Ditve:", error);
    return res.status(500).json({
      message: "Pri shranjevanju odlo\u010Ditve je pri\u0161lo do napake."
    });
  }
});
var ownerFlowerOrders_default = router3;

// src/server.ts
dotenv.config();
var app = express();
var isProduction = process.env.NODE_ENV === "production";
var frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
app.set("trust proxy", 1);
var PORT = process.env.PORT || 3e3;
if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET ni nastavljen v .env datoteki.");
}
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL ni nastavljen v .env datoteki.");
}
var pgPool = new Pool({
  connectionString: process.env.DATABASE_URL
});
var PgSessionStore = connectPgSimple(session);
var sessionStore = new PgSessionStore({
  pool: pgPool,
  tableName: "user_sessions",
  createTableIfMissing: true
});
app.use(express.json());
app.use(
  cors({
    origin: frontendUrl,
    credentials: true
  })
);
app.use(
  session({
    store: sessionStore,
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 1e3 * 60 * 60 * 24
    }
  })
);
app.use("/api/auth", auth_default);
app.use("/api/flower-orders", flowerOrders_default);
app.use("/api/owner/flower-orders", ownerFlowerOrders_default);
app.get("/", (_req, res) => {
  res.json({
    message: "UNIKAT API deluje!"
  });
});
app.get("/api/health", (_req, res) => {
  res.json({
    status: "OK",
    project: "UNIKAT"
  });
});
app.get("/api/protected", requireAuth, (req, res) => {
  res.json({
    message: "Dostop dovoljen.",
    userId: req.session.userId
  });
});
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`UNIKAT API poslu\u0161a na portu ${PORT}`);
  });
}
var server_default = app;
export {
  server_default as default
};
