// Predloga za novo skupino API poti. Kopiraj v backend/src/routes/<ime>.ts
// in zamenjaj "example" z imenom svojega modela.
import { Router } from "express";
import prisma from "../config/prisma.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

// GET /api/<ime> - seznam zapisov prijavljenega uporabnika
router.get("/", requireAuth, async (req, res) => {
  try {
    const items = await prisma.example.findMany({
      where: { userId: req.session.userId },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({ items });
  } catch (error) {
    console.error("Napaka pri pridobivanju zapisov:", error);
    return res.status(500).json({ message: "Pri pridobivanju podatkov je prišlo do napake." });
  }
});

// POST /api/<ime> - ustvari nov zapis
router.post("/", requireAuth, async (req, res) => {
  const { title } = req.body ?? {};

  if (typeof title !== "string" || title.trim() === "") {
    return res.status(400).json({ message: "Naslov je obvezen." });
  }

  try {
    const item = await prisma.example.create({
      data: {
        title: title.trim(),
        userId: req.session.userId!,
      },
    });

    return res.status(201).json({ message: "Zapis je bil ustvarjen.", item });
  } catch (error) {
    console.error("Napaka pri ustvarjanju zapisa:", error);
    return res.status(500).json({ message: "Pri shranjevanju je prišlo do napake." });
  }
});

export default router;
