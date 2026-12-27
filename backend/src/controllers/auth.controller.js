
import prisma from "../config/database.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { randomUUID } from "node:crypto";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(72)
    .refine(value => Buffer.byteLength(value) <= 72),
  organizationName: z.string().trim().min(2).max(100),
  industry: z.string().trim().max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(72)
    .refine(value => Buffer.byteLength(value) <= 72),
  organizationId: z.string().uuid().optional(),
});

function createToken(userId, membershipId = null) {
  return jwt.sign(
    { sub: userId, membershipId },
    process.env.JWT_SECRET,
    { expiresIn: "8h", algorithm: "HS256" }
  );
}

export async function register(req, res, next) {
  try {
    const parsed = registerSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid registration details",
        errors: parsed.error.flatten(),
      });
    }

    const {
      name, email, password,
      organizationName, industry
    } = parsed.data;

    const normalizedEmail = email.toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email already registered",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const slug =
      (organizationName.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "organization")
      + "-" + randomUUID().slice(0, 8);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name,
          email: normalizedEmail,
          passwordHash,
        },
      });

      const organization = await tx.organization.create({
        data: {
          name: organizationName,
          slug,
          industry,
        },
      });

      const membership = await tx.membership.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          role: "TENANT_ADMIN",
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          action: "ORGANIZATION_REGISTERED",
          entity: "Organization",
          entityId: organization.id,
        },
      });

      return { user, organization, membership };
    });

    const token = createToken(
      result.user.id,
      result.membership.id
    );

    return res.status(201).json({
      message: "Organization registered successfully",
      token,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        role: result.membership.role,
      },
      organization: result.organization,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid login details",
      });
    }

    const { email, password, organizationId } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        memberships: {
          include: { organization: true },
        },
      },
    });

    if (
      !user ||
      !user.isActive ||
      !(await bcrypt.compare(password, user.passwordHash))
    ) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    if (user.isSuperAdmin) {
      return res.json({
        message: "Login successful",
        token: createToken(user.id),
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: "SUPER_ADMIN",
        },
      });
    }

    const memberships = user.memberships.filter(
      m => m.isActive && m.organization.status === "ACTIVE"
    );

    if (!organizationId && memberships.length > 1) {
      return res.json({
        requiresOrganization: true,
        organizations: memberships.map(m => ({
          id: m.organization.id,
          name: m.organization.name,
        })),
      });
    }

    const membership = organizationId
      ? memberships.find(m => m.organizationId === organizationId)
      : memberships[0];

    if (!membership) {
      return res.status(403).json({
        message: "No active organization access",
      });
    }

    return res.json({
      message: "Login successful",
      token: createToken(user.id, membership.id),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: membership.role,
      },
      organization: membership.organization,
    });
  } catch (error) {
    next(error);
  }
}