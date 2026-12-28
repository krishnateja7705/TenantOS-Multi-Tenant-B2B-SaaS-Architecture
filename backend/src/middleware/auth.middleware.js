
import jwt from "jsonwebtoken";
import prisma from "../config/database.js";

export async function authenticate(req, res, next) {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(
      header.slice(7),
      process.env.JWT_SECRET,
      { algorithms: ["HS256"] }
    );
  } catch {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }

  if (typeof decoded !== "object" || typeof decoded.sub !== "string") {
    return res.status(401).json({ message: "Invalid token claims" });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        isSuperAdmin: true,
      },
    });

    if (!user?.isActive) {
      return res.status(401).json({
        message: "Account unavailable",
      });
    }

    if (user.isSuperAdmin) {
      req.user = {
        ...user,
        role: "SUPER_ADMIN",
      };

      return next();
    }

    if (typeof decoded.membershipId !== "string") {
      return res.status(403).json({
        message: "Organization access required",
      });
    }

    const membership = await prisma.membership.findFirst({
      where: {
        id: decoded.membershipId,
        userId: user.id,
        isActive: true,
        organization: { status: "ACTIVE" },
      },
    });

    if (!membership) {
      return res.status(403).json({
        message: "Organization access denied",
      });
    }

    req.user = {
      ...user,
      role: membership.role,
      organizationId: membership.organizationId,
      membershipId: membership.id,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: "Insufficient permissions",
      });
    }

    next();
  };
}