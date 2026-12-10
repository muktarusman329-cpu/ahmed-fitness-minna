import type { CreateIndexesOptions, Db, IndexSpecification } from "mongodb";

export type DatabaseIndexGroup =
  | "better-auth"
  | "identity"
  | "people"
  | "membership"
  | "attendance"
  | "training"
  | "leads"
  | "newsletter"
  | "storage"
  | "shared-rate-limits"
  | "email-verification-links"
  | "staff-invitations";

type DatabaseIndex = {
  collection: string;
  keys: IndexSpecification;
  options?: CreateIndexesOptions;
};

export const DATABASE_COLLECTIONS = [
  "user",
  "session",
  "account",
  "verification",
  "twoFactor",
  "rateLimit",
  "gyms",
  "gymSettings",
  "roleAssignments",
  "trainerAssignments",
  "auditLogs",
  "loginThrottles",
  "ownerBootstrap",
  "memberProfiles",
  "memberCounters",
  "trainerProfiles",
  "leads",
  "newsletterSubscribers",
  "membershipPlans",
  "subscriptions",
  "paymentTransactions",
  "membershipPasses",
  "attendanceRecords",
  "workoutPlans",
  "trainingAppointments",
  "progressRecords",
  "storageAssets",
  "sharedRateLimits",
  "emailVerificationLinks",
  "staffInvitations",
] as const;

export const DATABASE_INDEX_INVENTORY: Record<
  DatabaseIndexGroup,
  readonly DatabaseIndex[]
> = {
  "better-auth": [
    {
      collection: "user",
      keys: { email: 1 },
      options: { name: "user_email_uidx", unique: true },
    },
    {
      collection: "session",
      keys: { token: 1 },
      options: { name: "session_token_uidx", unique: true },
    },
    {
      collection: "session",
      keys: { userId: 1 },
      options: { name: "session_userId_idx" },
    },
    {
      collection: "account",
      keys: { userId: 1 },
      options: { name: "account_userId_idx" },
    },
    {
      collection: "verification",
      keys: { identifier: 1 },
      options: { name: "verification_identifier_idx" },
    },
    {
      collection: "twoFactor",
      keys: { secret: 1 },
      options: { name: "twoFactor_secret_idx" },
    },
    {
      collection: "twoFactor",
      keys: { userId: 1 },
      options: { name: "twoFactor_userId_idx" },
    },
    {
      collection: "rateLimit",
      keys: { key: 1 },
      options: { name: "rateLimit_key_uidx", unique: true },
    },
  ],
  identity: [
    {
      collection: "roleAssignments",
      keys: { gymId: 1, userId: 1 },
      options: { unique: true, name: "roleAssignments_gym_user_unique" },
    },
    {
      collection: "roleAssignments",
      keys: { gymId: 1, role: 1 },
      options: {
        unique: true,
        name: "roleAssignments_single_owner_per_gym",
        partialFilterExpression: { role: "Owner" },
      },
    },
    {
      collection: "roleAssignments",
      keys: { gymId: 1, role: 1, assignedAt: -1 },
      options: { name: "roleAssignments_gym_role_assigned" },
    },
    {
      collection: "trainerAssignments",
      keys: { gymId: 1, trainerUserId: 1, memberUserId: 1 },
      options: { unique: true, name: "trainerAssignments_scope_unique" },
    },
    {
      collection: "trainerAssignments",
      keys: { gymId: 1, trainerUserId: 1, active: 1, assignedAt: -1 },
      options: { name: "trainerAssignments_trainer_active" },
    },
    {
      collection: "trainerAssignments",
      keys: { gymId: 1, memberUserId: 1, active: 1 },
      options: { name: "trainerAssignments_member_active" },
    },
    {
      collection: "auditLogs",
      keys: { gymId: 1, occurredAt: -1 },
      options: { name: "auditLogs_gym_time" },
    },
    {
      collection: "auditLogs",
      keys: { gymId: 1, actorUserId: 1, occurredAt: -1 },
      options: { name: "auditLogs_actor_time" },
    },
    {
      collection: "auditLogs",
      keys: { gymId: 1, actorUserId: 1, targetUserId: 1, action: 1, occurredAt: -1 },
      options: { name: "auditLogs_provision_retry" },
    },
    {
      collection: "loginThrottles",
      keys: { expiresAt: 1 },
      options: { expireAfterSeconds: 0, name: "loginThrottles_expiry" },
    },
  ],
  people: [
    {
      collection: "memberProfiles",
      keys: { gymId: 1, userId: 1 },
      options: { unique: true, name: "memberProfiles_gym_user_unique" },
    },
    {
      collection: "memberProfiles",
      keys: { gymId: 1, memberNumber: 1 },
      options: { unique: true, name: "memberProfiles_gym_number_unique" },
    },
    {
      collection: "trainerProfiles",
      keys: { gymId: 1, userId: 1 },
      options: { unique: true, name: "trainerProfiles_gym_user_unique" },
    },
    {
      collection: "trainerProfiles",
      keys: { gymId: 1, active: 1, updatedAt: -1 },
      options: { name: "trainerProfiles_gym_active_updated" },
    },
  ],
  membership: [
    {
      collection: "membershipPlans",
      keys: { gymId: 1, status: 1, displayOrder: 1, createdAt: 1 },
      options: { name: "membershipPlans_gym_status_order" },
    },
    {
      collection: "membershipPlans",
      keys: { gymId: 1, name: 1 },
      options: { name: "membershipPlans_gym_name" },
    },
    {
      collection: "subscriptions",
      keys: { gymId: 1, paymentReference: 1 },
      options: { unique: true, name: "subscriptions_gym_reference_unique" },
    },
    {
      collection: "subscriptions",
      keys: { gymId: 1, memberUserId: 1, status: 1, expiresAt: -1 },
      options: { name: "subscriptions_member_status_expiry" },
    },
    {
      collection: "subscriptions",
      keys: { gymId: 1, memberUserId: 1, createdAt: -1 },
      options: { name: "subscriptions_member_history" },
    },
    {
      collection: "subscriptions",
      keys: { gymId: 1, memberUserId: 1 },
      options: {
        unique: true,
        name: "subscriptions_one_pending_per_member",
        partialFilterExpression: { status: "pending" },
      },
    },
    {
      collection: "paymentTransactions",
      keys: { gymId: 1, reference: 1 },
      options: { unique: true, name: "paymentTransactions_gym_reference_unique" },
    },
    {
      collection: "paymentTransactions",
      keys: { gymId: 1, memberUserId: 1, createdAt: -1 },
      options: { name: "paymentTransactions_member_history" },
    },
    {
      collection: "paymentTransactions",
      keys: { gymId: 1, memberUserId: 1, idempotencyKey: 1 },
      options: {
        unique: true,
        name: "paymentTransactions_member_idempotency_unique",
        partialFilterExpression: { idempotencyKey: { $type: "string" } },
      },
    },
    {
      collection: "paymentTransactions",
      keys: { gymId: 1, status: 1, createdAt: -1 },
      options: { name: "paymentTransactions_status_date" },
    },
    {
      collection: "paymentTransactions",
      keys: { gymId: 1, providerTransactionId: 1 },
      options: {
        unique: true,
        name: "paymentTransactions_provider_id_unique",
        partialFilterExpression: { providerTransactionId: { $type: "string" } },
      },
    },
  ],
  attendance: [
    {
      collection: "membershipPasses",
      keys: { gymId: 1, memberUserId: 1 },
      options: { unique: true, name: "membershipPasses_gym_member_unique" },
    },
    {
      collection: "membershipPasses",
      keys: { gymId: 1, tokenHash: 1 },
      options: { unique: true, name: "membershipPasses_gym_token_unique" },
    },
    {
      collection: "attendanceRecords",
      keys: { gymId: 1, memberUserId: 1, checkInDate: 1 },
      options: { unique: true, name: "attendanceRecords_member_day_unique" },
    },
    {
      collection: "attendanceRecords",
      keys: { gymId: 1, checkInDate: 1, checkedInAt: -1 },
      options: { name: "attendanceRecords_day_time" },
    },
    {
      collection: "attendanceRecords",
      keys: { gymId: 1, memberUserId: 1, checkedInAt: -1 },
      options: { name: "attendanceRecords_member_history" },
    },
  ],
  training: [
    {
      collection: "workoutPlans",
      keys: { gymId: 1, trainerUserId: 1, updatedAt: -1 },
      options: { name: "workoutPlans_trainer_updated" },
    },
    {
      collection: "workoutPlans",
      keys: { gymId: 1, memberUserId: 1, status: 1, updatedAt: -1 },
      options: { name: "workoutPlans_member_status_updated" },
    },
    {
      collection: "trainingAppointments",
      keys: { gymId: 1, trainerUserId: 1, startsAt: 1 },
      options: { name: "trainingAppointments_trainer_start" },
    },
    {
      collection: "trainingAppointments",
      keys: { gymId: 1, memberUserId: 1, startsAt: 1 },
      options: { name: "trainingAppointments_member_start" },
    },
    {
      collection: "progressRecords",
      keys: { gymId: 1, trainerUserId: 1, recordedAt: -1 },
      options: { name: "progressRecords_trainer_recorded" },
    },
    {
      collection: "progressRecords",
      keys: { gymId: 1, memberUserId: 1, recordedAt: -1 },
      options: { name: "progressRecords_member_recorded" },
    },
  ],
  leads: [
    {
      collection: "leads",
      keys: { phone: 1, interest: 1, createdAt: -1 },
    },
    {
      collection: "leads",
      keys: { dedupeKey: 1 },
      options: {
        unique: true,
        name: "leads_dedupe_unique",
        partialFilterExpression: { dedupeKey: { $type: "string" } },
      },
    },
  ],
  newsletter: [
    {
      collection: "newsletterSubscribers",
      keys: { gymId: 1, email: 1 },
      options: { unique: true, name: "newsletterSubscribers_gym_email_unique" },
    },
    {
      collection: "newsletterSubscribers",
      keys: { gymId: 1, status: 1, createdAt: -1 },
      options: { name: "newsletterSubscribers_gym_status_created" },
    },
    {
      collection: "newsletterSubscribers",
      keys: { gymId: 1, confirmationTokenHash: 1 },
      options: {
        name: "newsletterSubscribers_gym_confirmation_token",
        partialFilterExpression: { confirmationTokenHash: { $type: "string" } },
      },
    },
  ],
  storage: [
    {
      collection: "storageAssets",
      keys: { assetId: 1 },
      options: { unique: true, name: "storageAssets_assetId_unique" },
    },
    {
      collection: "storageAssets",
      keys: { resourceType: 1, deliveryType: 1, publicId: 1 },
      options: { unique: true, name: "storageAssets_publicId_unique" },
    },
    {
      collection: "storageAssets",
      keys: { gymId: 1, ownerUserId: 1, status: 1, createdAt: -1 },
      options: { name: "storageAssets_owner_status_created" },
    },
    {
      collection: "storageAssets",
      keys: { gymId: 1, entityType: 1, entityId: 1, field: 1, status: 1 },
      options: { name: "storageAssets_entity_field_status" },
    },
    {
      collection: "storageAssets",
      keys: { gymId: 1, checksum: 1, purpose: 1 },
      options: { name: "storageAssets_checksum_purpose" },
    },
    {
      collection: "storageAssets",
      keys: { gymId: 1, visibility: 1, status: 1 },
      options: { name: "storageAssets_visibility_status" },
    },
    {
      collection: "storageAssets",
      keys: { gymId: 1, createdAt: -1 },
      options: { name: "storageAssets_gym_created" },
    },
  ],
  "shared-rate-limits": [
    {
      collection: "sharedRateLimits",
      keys: { expiresAt: 1 },
      options: { expireAfterSeconds: 0, name: "sharedRateLimits_expiry" },
    },
  ],
  "email-verification-links": [
    {
      collection: "emailVerificationLinks",
      keys: { expiresAt: 1 },
      options: { expireAfterSeconds: 0, name: "emailVerificationLinks_expiry" },
    },
  ],
  "staff-invitations": [
    {
      collection: "staffInvitations",
      keys: { gymId: 1, userId: 1 },
      options: {
        unique: true,
        name: "staffInvitations_gym_user_unique",
      },
    },
    {
      collection: "staffInvitations",
      keys: { gymId: 1, status: 1, expiresAt: 1 },
      options: { name: "staffInvitations_gym_status_expiry" },
    },
  ],
};

const indexPromises = new WeakMap<Db, Map<DatabaseIndexGroup, Promise<void>>>();

function isNamespaceExists(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (("code" in error && error.code === 48) ||
      ("codeName" in error && error.codeName === "NamespaceExists"))
  );
}

function assertCollectionType(name: string, type: string | undefined): void {
  if (type && type !== "collection") {
    throw new Error(`Required MongoDB namespace "${name}" exists as a ${type}, not a collection.`);
  }
}

function getIndexName(index: DatabaseIndex): string {
  if (index.options?.name) return index.options.name;
  if (Array.isArray(index.keys)) return index.keys.map((field) => `${field}_1`).join("_");
  return Object.entries(index.keys)
    .map(([field, direction]) => `${field}_${direction}`)
    .join("_");
}

async function verifyDatabaseIndexes(db: Db): Promise<number> {
  const expectedIndexes = Object.values(DATABASE_INDEX_INVENTORY).flat();
  const indexedCollections = [...new Set(expectedIndexes.map((index) => index.collection))];
  const actualByCollection = new Map(
    await Promise.all(
      indexedCollections.map(async (name) => [
        name,
        await db.collection(name).listIndexes().toArray(),
      ] as const),
    ),
  );
  const mismatches: string[] = [];

  for (const index of expectedIndexes) {
    const name = getIndexName(index);
    const actual = actualByCollection
      .get(index.collection)
      ?.find((candidate) => candidate.name === name);
    if (
      !actual ||
      JSON.stringify(actual.key) !== JSON.stringify(index.keys) ||
      Boolean(actual.unique) !== Boolean(index.options?.unique) ||
      JSON.stringify(actual.partialFilterExpression ?? null) !==
        JSON.stringify(index.options?.partialFilterExpression ?? null) ||
      (actual.expireAfterSeconds ?? null) !== (index.options?.expireAfterSeconds ?? null)
    ) {
      mismatches.push(`${index.collection}.${name}`);
    }
  }

  if (mismatches.length > 0) {
    throw new Error(`MongoDB index verification failed for: ${mismatches.join(", ")}.`);
  }
  return expectedIndexes.length;
}

export async function ensureDatabaseIndexGroup(
  db: Db,
  group: DatabaseIndexGroup,
): Promise<void> {
  const groups = indexPromises.get(db) ?? new Map<DatabaseIndexGroup, Promise<void>>();
  indexPromises.set(db, groups);
  const existing = groups.get(group);
  if (existing) return existing;

  const creating = Promise.all(
    DATABASE_INDEX_INVENTORY[group].map((index) =>
      db.collection(index.collection).createIndex(index.keys, index.options),
    ),
  )
    .then(() => undefined)
    .catch((error: unknown) => {
      groups.delete(group);
      throw error;
    });
  groups.set(group, creating);
  return creating;
}

export type DatabaseInitializationResult = {
  createdCollections: string[];
  existingCollections: string[];
  indexesVerified: number;
};

export async function initializeDatabase(db: Db): Promise<DatabaseInitializationResult> {
  const existingInfos = await db.listCollections({}, { nameOnly: false }).toArray();
  const existingByName = new Map(existingInfos.map((info) => [info.name, info.type]));
  const createdCollections: string[] = [];
  const existingCollections: string[] = [];

  for (const name of DATABASE_COLLECTIONS) {
    if (existingByName.has(name)) {
      assertCollectionType(name, existingByName.get(name));
      existingCollections.push(name);
      continue;
    }

    try {
      await db.createCollection(name);
      createdCollections.push(name);
    } catch (error) {
      if (!isNamespaceExists(error)) throw error;
      const [info] = await db.listCollections({ name }, { nameOnly: false }).toArray();
      if (!info) throw error;
      assertCollectionType(name, info.type);
      existingCollections.push(name);
    }
  }

  const groups = Object.keys(DATABASE_INDEX_INVENTORY) as DatabaseIndexGroup[];
  await Promise.all(groups.map((group) => ensureDatabaseIndexGroup(db, group)));
  const indexesVerified = await verifyDatabaseIndexes(db);

  return {
    createdCollections,
    existingCollections,
    indexesVerified,
  };
}
