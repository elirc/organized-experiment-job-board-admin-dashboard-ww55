/**
 * What this file does:
 * Seeds deterministic demo data for the admin dashboard.
 *
 * What calls it:
 * `npm run prisma:seed` runs this file after migrations are applied.
 *
 * What it calls:
 * Prisma Client models for users, companies, postings, moderation cases, and saved searches.
 *
 * Junior pitfall:
 * Seeding random ids that make docs, examples, and repeatable local debugging harder.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const users = [
    { id: "00000000-0000-0000-0000-000000000001", email: "admin@example.com", name: "Ada Admin", role: "ADMIN" as const },
    { id: "00000000-0000-0000-0000-000000000002", email: "reviewer@example.com", name: "Riley Reviewer", role: "REVIEWER" as const },
    { id: "00000000-0000-0000-0000-000000000003", email: "moderator@example.com", name: "Morgan Moderator", role: "MODERATOR" as const },
    { id: "00000000-0000-0000-0000-000000000004", email: "analyst@example.com", name: "Ari Analyst", role: "ANALYST" as const }
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: user,
      create: user
    });
  }

  const companyA = await prisma.company.upsert({
    where: { id: "10000000-0000-0000-0000-000000000001" },
    update: { name: "Northstar Robotics", websiteUrl: "https://example.com/northstar", riskScore: 18 },
    create: {
      id: "10000000-0000-0000-0000-000000000001",
      name: "Northstar Robotics",
      websiteUrl: "https://example.com/northstar",
      riskScore: 18
    }
  });

  const companyB = await prisma.company.upsert({
    where: { id: "10000000-0000-0000-0000-000000000002" },
    update: { name: "Civic Health Labs", websiteUrl: "https://example.com/civic", riskScore: 6 },
    create: {
      id: "10000000-0000-0000-0000-000000000002",
      name: "Civic Health Labs",
      websiteUrl: "https://example.com/civic",
      riskScore: 6
    }
  });

  const pendingPosting = await prisma.jobPosting.upsert({
    where: { id: "20000000-0000-0000-0000-000000000001" },
    update: {
      title: "Backend Platform Engineer",
      status: "PENDING_REVIEW",
      decisionReason: null
    },
    create: {
      id: "20000000-0000-0000-0000-000000000001",
      companyId: companyA.id,
      title: "Backend Platform Engineer",
      location: "Remote - US",
      employmentType: "FULL_TIME",
      description:
        "Own service-layer workflows, API boundaries, and operational tooling for a robotics hiring platform. This role requires careful backend product judgment and cross-functional collaboration.",
      salaryMin: 145000,
      salaryMax: 185000,
      status: "PENDING_REVIEW",
      submittedById: users[1].id
    }
  });

  const flaggedPosting = await prisma.jobPosting.upsert({
    where: { id: "20000000-0000-0000-0000-000000000002" },
    update: {
      title: "Senior Growth Specialist",
      status: "FLAGGED",
      decisionReason: "Flagged from review because this posting needs moderator investigation."
    },
    create: {
      id: "20000000-0000-0000-0000-000000000002",
      companyId: companyB.id,
      title: "Senior Growth Specialist",
      location: "Austin, TX",
      employmentType: "CONTRACT",
      description:
        "Review partnership campaigns, coordinate hiring operations, and maintain clear reporting cadences. Posting requires moderation review because the compensation language needs inspection.",
      salaryMin: 90000,
      salaryMax: 120000,
      status: "FLAGGED",
      submittedById: users[1].id,
      reviewedById: users[0].id,
      reviewedAt: new Date(),
      decisionReason: "Flagged from review because this posting needs moderator investigation."
    }
  });

  // ⚠️ SENIOR NOTE: The seed keeps the moderation case id stable so docs and manual API checks can reference the same workflow repeatedly.
  await prisma.moderationCase.upsert({
    where: { id: "30000000-0000-0000-0000-000000000001" },
    update: {
      postingId: flaggedPosting.id,
      status: "OPEN",
      notes: "Compensation language may be misleading and needs moderator review."
    },
    create: {
      id: "30000000-0000-0000-0000-000000000001",
      postingId: flaggedPosting.id,
      openedById: users[0].id,
      reason: "SCAM_RISK",
      status: "OPEN",
      notes: "Compensation language may be misleading and needs moderator review."
    }
  });

  await prisma.savedSearch.upsert({
    where: { id: "40000000-0000-0000-0000-000000000001" },
    update: {
      ownerId: users[0].id,
      name: "Pending review",
      filters: { status: "PENDING_REVIEW" }
    },
    create: {
      id: "40000000-0000-0000-0000-000000000001",
      ownerId: users[0].id,
      name: "Pending review",
      filters: { status: "PENDING_REVIEW" }
    }
  });

  await prisma.auditLog.create({
    data: {
      actorId: users[0].id,
      action: "SEED_DATA_REFRESHED",
      entityType: "JobPosting",
      entityId: pendingPosting.id,
      metadata: { seededAt: new Date().toISOString() }
    }
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
