import { getSupabaseClient } from "./supabaseClient";
import {
  CoupleSummary,
  PartnerInvitation,
  PartnerInvitationStatus,
} from "../types";
import { Database } from "../types/database.types";

type InvitationRow =
  Database["public"]["Tables"]["partner_invitations"]["Row"];

export type OutgoingInvitation = Pick<
  InvitationRow,
  "id" | "invited_email" | "created_at" | "expires_at"
>;

export interface CreatedPartnerInvitation {
  id: string;
  email: string;
  expiresAt: string;
}

function isPartnerInvitationStatus(
  status: string,
): status is PartnerInvitationStatus {
  return ["pending", "expired", "cancelled", "accepted"].includes(status);
}

export async function loadMyCouple(): Promise<CoupleSummary | null> {
  const { data, error } = await getSupabaseClient().rpc("get_my_couple");
  if (error) throw error;
  return data[0] ?? null;
}

export async function loadIncomingInvitation(
  invitationId: string | null,
): Promise<PartnerInvitation | null> {
  if (
    invitationId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      invitationId,
    )
  ) {
    return null;
  }

  const { data, error } = await getSupabaseClient().rpc(
    "get_partner_invitation",
    { p_invitation_id: invitationId },
  );
  if (error) throw error;
  const invitation = data[0];
  if (!invitation) return null;
  if (!isPartnerInvitationStatus(invitation.status)) {
    throw new Error("The invitation has an unsupported status.");
  }
  return { ...invitation, status: invitation.status };
}

export async function loadMyOutgoingInvitation(): Promise<OutgoingInvitation | null> {
  const { data, error } = await getSupabaseClient()
    .from("partner_invitations")
    .select("id, invited_email, created_at, expires_at")
    .is("accepted_at", null)
    .is("cancelled_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createPartnerInvitation(
  email: string,
): Promise<CreatedPartnerInvitation> {
  const { data, error } = await getSupabaseClient().rpc(
    "create_partner_invitation",
    { p_invited_email: email.trim().toLowerCase() },
  );
  if (error) throw error;

  const invitation = data[0];
  if (!invitation) {
    throw new Error("The invitation could not be created. Please try again.");
  }
  return {
    id: invitation.invitation_id,
    email: invitation.invited_email,
    expiresAt: invitation.expires_at,
  };
}

export async function acceptPartnerInvitation(
  invitationId: string,
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "accept_partner_invitation",
    { p_invitation_id: invitationId },
  );
  if (error) throw error;
  if (!data) throw new Error("The invitation could not be accepted.");
  return data;
}

export async function cancelPartnerInvitation(
  invitationId: string,
): Promise<void> {
  const { data, error } = await getSupabaseClient().rpc(
    "cancel_partner_invitation",
    { p_invitation_id: invitationId },
  );
  if (error) throw error;
  if (!data) {
    throw new Error("This invitation is no longer available to cancel.");
  }
}
