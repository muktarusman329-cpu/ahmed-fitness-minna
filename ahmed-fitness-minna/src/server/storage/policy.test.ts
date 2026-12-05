import { describe, expect, it } from "vitest";
import type { AuthActor } from "@/lib/authorization";
import type { AuthPermission } from "@/server/identity";
import {
  canDeleteAsset,
  canUploadDocument,
  canUploadForEntity,
  canViewAsset,
  type AssetAccessDescriptor,
} from "@/server/storage/policy";

function actor(
  role: AuthActor["role"],
  permissions: AuthPermission[] = [],
  userId = "actor-1",
): AuthActor {
  return {
    userId,
    name: "Test Actor",
    email: "actor@example.test",
    role,
    permissions,
    twoFactorEnabled: true,
  };
}

const memberId = "member-1";

const memberPhoto: AssetAccessDescriptor = {
  visibility: "private",
  ownerUserId: memberId,
  entityType: "member",
  entityId: memberId,
  purpose: "member-profile",
  resourceType: "image",
};

const membershipDoc: AssetAccessDescriptor = {
  visibility: "private",
  ownerUserId: memberId,
  entityType: "member",
  entityId: memberId,
  purpose: "document",
  documentCategory: "membership",
  resourceType: "raw",
};

const receiptDoc: AssetAccessDescriptor = {
  ...membershipDoc,
  documentCategory: "payment-receipt",
};

const businessDoc: AssetAccessDescriptor = {
  visibility: "private",
  ownerUserId: null,
  entityType: "business",
  entityId: null,
  purpose: "document",
  documentCategory: "business",
  resourceType: "raw",
};

const staffAvatar: AssetAccessDescriptor = {
  visibility: "private",
  ownerUserId: "staff-1",
  entityType: "user",
  entityId: "staff-1",
  purpose: "staff-profile",
  resourceType: "image",
};

describe("private asset access policy", () => {
  it("allows members to view only their own private photos and documents", () => {
    const self = actor("Member", [], memberId);
    const other = actor("Member", [], "member-2");
    expect(canViewAsset(self, memberPhoto)).toBe(true);
    expect(canViewAsset(self, membershipDoc)).toBe(true);
    expect(canViewAsset(other, memberPhoto)).toBe(false);
    expect(canViewAsset(other, membershipDoc)).toBe(false);
  });

  it("never allows trainers or reception staff to view private member assets", () => {
    const trainer = actor("Trainer", ["members:read"]);
    const reception = actor("Reception");
    for (const asset of [memberPhoto, membershipDoc, receiptDoc]) {
      expect(canViewAsset(trainer, asset)).toBe(false);
      expect(canViewAsset(reception, asset)).toBe(false);
    }
    expect(canViewAsset(trainer, businessDoc)).toBe(false);
    expect(canViewAsset(reception, businessDoc)).toBe(false);
  });

  it("requires the correct administrator permission for each private asset", () => {
    expect(canViewAsset(actor("Administrator"), memberPhoto)).toBe(false);
    expect(canViewAsset(actor("Administrator", ["members:private:read"]), memberPhoto)).toBe(true);
    expect(
      canViewAsset(actor("Administrator", ["members:private:read"]), membershipDoc),
    ).toBe(true);
    expect(canViewAsset(actor("Administrator", ["members:private:read"]), receiptDoc)).toBe(false);
    expect(canViewAsset(actor("Administrator", ["payments:read"]), receiptDoc)).toBe(true);
    expect(canViewAsset(actor("Administrator", ["settings:write"]), businessDoc)).toBe(true);
    expect(canViewAsset(actor("Owner"), receiptDoc)).toBe(true);
  });

  it("restricts private staff avatars to the owner and staff readers", () => {
    expect(canViewAsset(actor("Reception", [], "staff-1"), staffAvatar)).toBe(true);
    expect(canViewAsset(actor("Reception", [], "staff-2"), staffAvatar)).toBe(false);
    expect(canViewAsset(actor("Trainer", ["members:read"], "staff-1"), staffAvatar)).toBe(true);
    expect(canViewAsset(actor("Trainer", ["members:read"], "staff-2"), staffAvatar)).toBe(false);
    expect(canViewAsset(actor("Administrator"), staffAvatar)).toBe(false);
    expect(canViewAsset(actor("Administrator", ["staff:read"]), staffAvatar)).toBe(true);
    expect(canViewAsset(actor("Member", [], "staff-1"), staffAvatar)).toBe(true);
    expect(canViewAsset(actor("Member", [], "member-2"), staffAvatar)).toBe(false);
  });

  it("treats public marketing images as viewable by any authenticated actor", () => {
    const publicImage: AssetAccessDescriptor = {
      ...memberPhoto,
      visibility: "public",
      purpose: "trainer-profile",
      entityType: "trainer",
    };
    expect(canViewAsset(actor("Member"), publicImage)).toBe(true);
    expect(canViewAsset(actor("Reception"), publicImage)).toBe(true);
  });
});

describe("asset management policy", () => {
  it("restricts deletion to the owner, authorised administrators and the owning member", () => {
    expect(canDeleteAsset(actor("Member", [], memberId), memberPhoto)).toBe(true);
    expect(canDeleteAsset(actor("Member", [], "member-2"), memberPhoto)).toBe(false);
    expect(canDeleteAsset(actor("Trainer", ["members:read"]), memberPhoto)).toBe(false);
    expect(canDeleteAsset(actor("Reception"), memberPhoto)).toBe(false);
    expect(canDeleteAsset(actor("Administrator"), memberPhoto)).toBe(false);
    expect(canDeleteAsset(actor("Administrator", ["members:update"]), memberPhoto)).toBe(true);
    expect(canDeleteAsset(actor("Owner"), membershipDoc)).toBe(true);
    expect(canDeleteAsset(actor("Reception", [], "staff-1"), staffAvatar)).toBe(true);
    expect(canDeleteAsset(actor("Reception", [], "staff-2"), staffAvatar)).toBe(false);
    expect(canDeleteAsset(actor("Owner", [], "owner-1"), staffAvatar)).toBe(false);
  });

  it("gates document uploads by category", () => {
    const adminPrivate = actor("Administrator", ["members:private:read"]);
    const adminPayments = actor("Administrator", ["payments:read"]);
    expect(canUploadDocument(adminPrivate, "membership", memberId)).toBe(true);
    expect(canUploadDocument(adminPrivate, "payment-receipt", memberId)).toBe(false);
    expect(canUploadDocument(adminPayments, "payment-receipt", memberId)).toBe(true);
    expect(canUploadDocument(actor("Trainer", ["members:read"]), "membership", memberId)).toBe(false);
    expect(canUploadDocument(actor("Reception"), "membership", memberId)).toBe(false);
    expect(canUploadDocument(actor("Member", [], memberId), "membership", memberId)).toBe(true);
    expect(canUploadDocument(actor("Member", [], "member-2"), "membership", memberId)).toBe(false);
    expect(canUploadDocument(actor("Administrator"), "business", null)).toBe(false);
    expect(canUploadDocument(actor("Administrator", ["settings:write"]), "business", null)).toBe(true);
  });

  it("only lets a user upload their own account avatar", () => {
    expect(canUploadForEntity(actor("Trainer", [], "trainer-1"), "user", "trainer-1")).toBe(true);
    expect(canUploadForEntity(actor("Trainer", [], "trainer-1"), "user", "trainer-2")).toBe(false);
    expect(canUploadForEntity(actor("Owner", [], "owner-1"), "user", "owner-1")).toBe(true);
    const ownerForOther = actor("Owner", [], "owner-1");
    expect(canUploadForEntity(ownerForOther, "user", "staff-1")).toBe(false);
    expect(canUploadForEntity(actor("Administrator", ["staff:write"], "admin-1"), "user", "staff-1")).toBe(false);
  });

  it("gates image uploads by entity ownership", () => {
    expect(canUploadForEntity(actor("Member", [], memberId), "member", memberId)).toBe(true);
    expect(canUploadForEntity(actor("Member", [], "member-2"), "member", memberId)).toBe(false);
    expect(canUploadForEntity(actor("Trainer", ["members:update"]), "member", memberId)).toBe(false);
    expect(canUploadForEntity(actor("Administrator", ["members:update"]), "member", memberId)).toBe(true);
    expect(canUploadForEntity(actor("Administrator"), "trainer", "trainer-1")).toBe(false);
    expect(
      canUploadForEntity(actor("Administrator", ["trainers:write"]), "trainer", "trainer-1"),
    ).toBe(true);
    expect(canUploadForEntity(actor("Administrator"), "gymSettings", null)).toBe(false);
    expect(
      canUploadForEntity(actor("Administrator", ["settings:write"]), "gymSettings", null),
    ).toBe(true);
  });
});
