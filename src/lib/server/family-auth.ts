import { FamilyRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ForbiddenError } from "./auth";

export async function getDocumentAccess(documentId: string, userId: string) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      metadata: true,
      family: {
        include: {
          members: {
            where: { userId, status: "ACTIVE" },
          },
        },
      },
    },
  });

  if (!doc) return null;

  if (doc.ownerId === userId) {
    return { document: doc, role: "OWNER" as FamilyRole, isPersonalOwner: true };
  }

  if (doc.family) {
    if (doc.family.ownerId === userId) {
      return { document: doc, role: "OWNER" as FamilyRole, isPersonalOwner: false };
    }
    const membership = doc.family.members[0];
    if (membership) {
      return { document: doc, role: membership.role, isPersonalOwner: false };
    }
  }

  // Check if user has an approved or released emergency request for the document owner
  const releasedEmergency = await prisma.emergencyRequest.findFirst({
    where: {
      requesterUserId: userId,
      state: { in: ["APPROVED", "RELEASED"] },
      emergencyContact: {
        ownerId: doc.ownerId,
        ...(doc.familyId ? { familyId: doc.familyId } : {}),
      },
    },
  });

  if (releasedEmergency) {
    return { document: doc, role: "VIEWER" as FamilyRole, isPersonalOwner: false };
  }

  return null;
}

export async function requireDocumentAccess(
  documentId: string,
  userId: string,
  requiredPermission: "READ" | "WRITE" | "DELETE"
) {
  const access = await getDocumentAccess(documentId, userId);
  if (!access) {
    throw new ForbiddenError("You do not have access to this document.");
  }

  if (requiredPermission === "WRITE" && access.role === "VIEWER") {
    throw new ForbiddenError("Viewers cannot modify documents.");
  }

  if (requiredPermission === "DELETE" && access.role !== "OWNER" && !access.isPersonalOwner) {
    throw new ForbiddenError("Only document or family owners can delete this document.");
  }

  return access;
}

export async function requireFamilyRole(
  familyId: string,
  userId: string,
  allowedRoles: FamilyRole[]
) {
  const family = await prisma.family.findUnique({
    where: { id: familyId },
    include: {
      members: {
        where: { userId, status: "ACTIVE" },
      },
    },
  });

  if (!family) {
    throw new ForbiddenError("Family space not found.");
  }

  const effectiveRole: FamilyRole | null =
    family.ownerId === userId ? "OWNER" : family.members[0]?.role ?? null;

  if (!effectiveRole || !allowedRoles.includes(effectiveRole)) {
    throw new ForbiddenError("Insufficient permissions in this family space.");
  }

  return { family, role: effectiveRole };
}
