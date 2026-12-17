import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireAuth } from "@/lib/server/auth";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const now = new Date();
    const in90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    const memberships = await prisma.familyMember.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      select: { familyId: true },
    });
    const ownedFamilies = await prisma.family.findMany({
      where: { ownerId: user.id },
      select: { id: true },
    });
    const accessibleFamilyIds = Array.from(
      new Set([...memberships.map((m) => m.familyId), ...ownedFamilies.map((f) => f.id)])
    );

    const documents = await prisma.document.findMany({
      where: {
        OR: [
          { ownerId: user.id },
          ...(accessibleFamilyIds.length > 0 ? [{ familyId: { in: accessibleFamilyIds } }] : []),
        ],
      },
      include: {
        metadata: true,
        family: { select: { id: true, name: true } },
        expiryReminders: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
    });

    let activeDocuments = 0;
    let expiringSoon = 0;
    let expiredDocuments = 0;
    const categoryCounts: Record<string, number> = {};
    const monthBuckets: Record<string, number> = {};

    // Initialize next 6 months buckets for dashboard timeline chart
    for (let i = 0; i < 6; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      monthBuckets[key] = 0;
    }

    const upcomingExpiries: Array<{
      documentId: string;
      category: string;
      expiryDate: string;
      daysRemaining: number;
      familyName: string | null;
      renewalStatus: string;
      wrappedDek: string;
      dekNonce: string;
      encryptedMetadata: string;
      metaNonce: string;
      familyId: string | null;
    }> = [];

    for (const doc of documents) {
      const cat = doc.metadata?.category ?? "OTHER";
      categoryCounts[cat] = (categoryCounts[cat] ?? 0) + 1;

      const exp = doc.metadata?.expiryDate;
      if (!exp) {
        activeDocuments += 1;
        continue;
      }

      const daysRemaining = Math.ceil((exp.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
      if (daysRemaining < 0 && doc.metadata?.renewalStatus !== "RENEWED") {
        expiredDocuments += 1;
      } else if (daysRemaining <= 90 && doc.metadata?.renewalStatus !== "RENEWED") {
        expiringSoon += 1;
        activeDocuments += 1;
      } else {
        activeDocuments += 1;
      }

      if (exp <= in90Days && doc.metadata?.renewalStatus !== "RENEWED") {
        upcomingExpiries.push({
          documentId: doc.id,
          category: cat,
          expiryDate: exp.toISOString(),
          daysRemaining,
          familyName: doc.family?.name ?? null,
          renewalStatus: doc.metadata?.renewalStatus ?? "ACTIVE",
          wrappedDek: doc.wrappedDek,
          dekNonce: doc.dekNonce,
          encryptedMetadata: doc.metadata?.encryptedMetadata ?? "",
          metaNonce: doc.metadata?.metaNonce ?? "",
          familyId: doc.familyId,
        });
      }

      const mKey = `${exp.getUTCFullYear()}-${String(exp.getUTCMonth() + 1).padStart(2, "0")}`;
      if (mKey in monthBuckets) {
        monthBuckets[mKey] += 1;
      }
    }

    upcomingExpiries.sort((a, b) => a.daysRemaining - b.daysRemaining);

    const [familyMembersCount, recentActivity, unreadNotifications] = await Promise.all([
      accessibleFamilyIds.length > 0
        ? prisma.familyMember.count({
            where: { familyId: { in: accessibleFamilyIds }, status: { in: ["ACTIVE", "PENDING"] } },
          })
        : Promise.resolve(0),
      prisma.activityLog.findMany({
        where: {
          OR: [
            { actorId: user.id },
            ...(accessibleFamilyIds.length > 0
              ? [{ familyId: { in: accessibleFamilyIds } }]
              : []),
          ],
        },
        include: {
          actor: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);

    return NextResponse.json({
      stats: {
        totalDocuments: documents.length,
        activeDocuments,
        expiringSoon,
        expiredDocuments,
        familyMembersCount,
        unreadNotifications,
      },
      categoryBreakdown: Object.entries(categoryCounts).map(([category, count]) => ({
        category,
        count,
      })),
      expiryTimeline: Object.entries(monthBuckets).map(([month, count]) => ({
        month,
        count,
      })),
      upcomingExpiries: upcomingExpiries.slice(0, 8),
      recentActivity,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
