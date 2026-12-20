import { getStoredUser, getUserId } from "./utils.js";

/**
 * Normalizes Spring Boot REST responses and translates frontend contract requests
 * so every UI page integrates cleanly with the SettleUp Spring Boot API.
 */
function mapGroupSummary(g) {
  return {
    ...g,
    id: g.groupId ?? g.id,
    myBalance: Number(g.netBalance ?? g.myBalance ?? 0),
    totalExpense: Number(g.totalExpense ?? 0),
    expenseCount: Number(g.expenseCount ?? 0),
    pendingInvitationCount: Number(g.pendingInvitationCount ?? 0),
  };
}

function mapInvitation(inv) {
  return {
    ...inv,
    id: inv.invitationId ?? inv.id,
    invitedEmail: inv.invitedUserEmail ?? inv.invitedEmail,
    groupCategory: inv.groupCategory ?? "OTHER",
  };
}

function mapExpense(e) {
  return {
    ...e,
    id: e.expenseId ?? e.id,
    paidBy: e.paidById ?? e.paidBy,
    splits: Array.isArray(e.splits)
      ? e.splits.map((s) => ({
          ...s,
          amount: s.shareAmount ?? s.amount,
        }))
      : [],
  };
}

function mapSettlement(s) {
  return {
    ...s,
    id: s.settlementId ?? s.id,
  };
}

function toBackendExpensePayload(body) {
  if (!body || typeof body !== "object") return body;
  return {
    title: body.title,
    description: body.description,
    amount: body.amount,
    category: body.category,
    paidByUserId: body.paidByUserId ?? body.paidBy,
    splitType: body.splitType,
    expenseDate: body.expenseDate,
    splits: Array.isArray(body.splits)
      ? body.splits.map((s) => ({
          userId: s.userId,
          shareAmount: s.shareAmount ?? s.amount,
          percentage: s.percentage,
        }))
      : [],
  };
}

/**
 * Executes a frontend API request against the live Spring Boot backend using `rawFetch`.
 *
 * @param {string} endpoint normalized path starting with `/`
 * @param {string} method   uppercase HTTP method
 * @param {object|null} body request body
 * @param {(ep: string, m?: string, b?: any) => Promise<any>} rawFetch low-level HTTP caller
 */
export async function executeLiveRequest(endpoint, method, body, rawFetch) {
  // 1. Invitations aliases & DTO normalization
  if (endpoint === "/invitations" && method === "GET") {
    const res = await rawFetch("/invitations/received", "GET");
    return { ...res, data: (res.data || []).map(mapInvitation) };
  }

  let match = endpoint.match(/^\/invitations\/(\d+)\/(accept|decline)$/);
  if (match && method === "POST") {
    const action = match[2] === "accept" ? "ACCEPT" : "REJECT";
    const res = await rawFetch(`/invitations/${match[1]}/respond`, "PATCH", { action });
    return { ...res, data: mapInvitation(res.data) };
  }

  match = endpoint.match(/^\/groups\/(\d+)\/invitations$/);
  if (match) {
    const res = await rawFetch(endpoint, method, body);
    const data = Array.isArray(res.data) ? res.data.map(mapInvitation) : mapInvitation(res.data);
    return { ...res, data };
  }

  // 2. Settlements aliases & DTO normalization
  match = endpoint.match(/^\/settlements\/(\d+)\/(confirm|reject)$/);
  if (match && method === "POST") {
    const action = match[2] === "confirm" ? "CONFIRM" : "REJECT";
    const res = await rawFetch(`/settlements/${match[1]}/respond`, "PATCH", { action });
    return { ...res, data: mapSettlement(res.data) };
  }

  if (endpoint === "/settlements" && method === "GET") {
    const res = await rawFetch("/settlements", "GET");
    const d = res.data || {};
    return {
      ...res,
      data: {
        pendingToPay: d.pendingToPay || [],
        awaitingConfirmation: (d.awaitingConfirmation || []).map(mapSettlement),
        history: (d.history || []).map(mapSettlement),
        all: (d.all || []).map(mapSettlement),
      },
    };
  }

  match = endpoint.match(/^\/groups\/(\d+)\/settlements$/);
  if (match) {
    const res = await rawFetch(endpoint, method, body);
    const data = Array.isArray(res.data) ? res.data.map(mapSettlement) : mapSettlement(res.data);
    return { ...res, data };
  }

  // 3. Notifications aliases & DTO normalization
  if (endpoint === "/notifications" && method === "GET") {
    const [notifRes, invRes, setRes] = await Promise.all([
      rawFetch("/notifications", "GET"),
      rawFetch("/invitations/received", "GET").catch(() => ({ data: [] })),
      rawFetch("/settlements", "GET").catch(() => ({ data: { all: [] } })),
    ]);

    const invById = new Map((invRes.data || []).map((i) => [Number(i.invitationId), i]));
    const setById = new Map(((setRes.data && setRes.data.all) || []).map((s) => [Number(s.settlementId), s]));

    const items = (notifRes.data || []).map((n) => {
      let resolvedStatus = null;
      let groupId = null;
      if (n.type === "GROUP_INVITATION" && n.referenceId != null) {
        const inv = invById.get(Number(n.referenceId));
        if (inv) {
          resolvedStatus = inv.status;
          groupId = inv.groupId;
        }
      } else if (n.type === "SETTLEMENT_REQUESTED" && n.referenceId != null) {
        const s = setById.get(Number(n.referenceId));
        if (s) {
          resolvedStatus = s.status;
          groupId = s.groupId;
        }
      } else if (
        (n.type === "INVITATION_ACCEPTED" || n.type === "INVITATION_REJECTED") &&
        n.referenceId != null
      ) {
        groupId = n.referenceId;
      }
      return {
        ...n,
        id: n.notificationId ?? n.id,
        groupId,
        resolvedStatus,
      };
    });

    const unreadCount = items.filter((item) => !item.read).length;
    return { ...notifRes, data: { unreadCount, items } };
  }

  if (endpoint === "/notifications/read-all" && method === "POST") {
    return rawFetch("/notifications/read-all", "PATCH");
  }

  match = endpoint.match(/^\/notifications\/(\d+)\/read$/);
  if (match && method === "POST") {
    const res = await rawFetch(`/notifications/${match[1]}/read`, "PATCH");
    return { ...res, data: { ...res.data, id: res.data?.notificationId } };
  }

  // 4. Expenses payload & response normalization
  if (/^\/groups\/\d+\/expenses(\/\d+)?$/.test(endpoint) || /^\/expenses\/\d+$/.test(endpoint)) {
    const outgoingBody =
      method === "POST" || method === "PUT" ? toBackendExpensePayload(body) : body;
    const res = await rawFetch(endpoint, method, outgoingBody);
    if (method === "DELETE") return res;
    const data = Array.isArray(res.data) ? res.data.map(mapExpense) : mapExpense(res.data);
    return { ...res, data };
  }

  // 5. Balances normalization
  match = endpoint.match(/^\/groups\/(\d+)\/balances$/);
  if (match && method === "GET") {
    const res = await rawFetch(endpoint, "GET");
    const rawList = Array.isArray(res.data) ? res.data : [];
    const balances = rawList.map((b) => ({
      ...b,
      settledPaid: Number(b.settlementsSent ?? b.settledPaid ?? 0),
      settledReceived: Number(b.settlementsReceived ?? 0),
    }));
    const totalExpense = balances.reduce((sum, b) => sum + Number(b.totalShare || 0), 0);
    return {
      ...res,
      data: {
        groupId: Number(match[1]),
        totalExpense,
        balances,
      },
    };
  }

  // 6. Groups enrichment & normalization
  if (endpoint === "/groups" && method === "GET") {
    const res = await rawFetch("/groups", "GET");
    return { ...res, data: (res.data || []).map(mapGroupSummary) };
  }

  if (endpoint === "/groups" && method === "POST") {
    const res = await rawFetch("/groups", "POST", body);
    const g = res.data || {};
    return { ...res, data: { ...g, id: g.groupId, myBalance: 0, totalExpense: 0, invitations: [] } };
  }

  match = endpoint.match(/^\/groups\/(\d+)$/);
  if (match && method === "GET") {
    const groupId = Number(match[1]);
    const [grpRes, balRes, expRes] = await Promise.all([
      rawFetch(`/groups/${groupId}`, "GET"),
      rawFetch(`/groups/${groupId}/balances`, "GET"),
      rawFetch(`/groups/${groupId}/expenses`, "GET"),
    ]);

    const g = grpRes.data || {};
    const currentUserId = getUserId(getStoredUser());
    const myBalEntry = (balRes.data || []).find((b) => Number(b.userId) === currentUserId);
    const myBalance = Number(myBalEntry?.netBalance ?? 0);
    const totalExpense = (expRes.data || []).reduce((sum, e) => sum + Number(e.amount || 0), 0);

    let invitations = [];
    if (g.myRole === "ADMIN") {
      try {
        const invRes = await rawFetch(`/groups/${groupId}/invitations`, "GET");
        invitations = (invRes.data || []).map(mapInvitation);
      } catch {
        invitations = [];
      }
    }
    const pendingInvitationCount = invitations.filter((i) => i.status === "PENDING").length;

    return {
      ...grpRes,
      data: {
        ...g,
        id: g.groupId,
        myBalance,
        totalExpense,
        invitations,
        pendingInvitationCount,
      },
    };
  }

  // 7. Dashboard normalization
  if (endpoint === "/dashboard" && method === "GET") {
    const [dashRes, invRes] = await Promise.all([
      rawFetch("/dashboard", "GET"),
      rawFetch("/invitations/received", "GET").catch(() => ({ data: [] })),
    ]);

    const d = dashRes.data || {};
    const totalOwedToYou = Number(d.totalOwedToYou || 0);
    const totalYouOwe = Number(d.totalYouOwe || 0);
    const netBalance = totalOwedToYou - totalYouOwe;
    const totalShare = Number(d.totalPersonalShare || 0);
    const categoryBreakdown = (d.categoryBreakdown || []).map((c) => {
      const amount = Number(c.totalAmount ?? c.amount ?? 0);
      const percentage = totalShare > 0 ? Math.round((amount / totalShare) * 100) : 0;
      return {
        category: c.category,
        amount,
        percentage,
        expenseCount: c.expenseCount,
      };
    });

    const totalExpenses = (d.groupSummaries || []).reduce(
      (sum, g) => sum + Number(g.expenseCount || 0),
      0
    );

    const recentActivity = (d.recentActivities || []).map((a) => ({
      type: a.activityType,
      id: a.referenceId,
      groupId: a.groupId,
      groupName: a.groupName,
      title: a.title,
      actorName: String(a.description || "").replace(/^Paid by\s+/i, ""),
      paymentMethod: a.activityType === "SETTLEMENT" ? a.description : undefined,
      date: a.timestamp,
      amount: Number(a.amount || 0),
      status: a.status,
      category: a.category || "OTHER",
    }));

    const pendingInvitations = (invRes.data || [])
      .filter((inv) => inv.status === "PENDING")
      .map(mapInvitation);

    return {
      ...dashRes,
      data: {
        totalOwedToYou,
        totalYouOwe,
        netBalance,
        totalGroups: Number(d.activeGroupCount ?? 0),
        totalExpenses,
        pendingInvitationsCount: Number(d.pendingInvitationsCount ?? pendingInvitations.length),
        unreadNotificationsCount: Number(d.unreadNotificationsCount ?? 0),
        categoryBreakdown,
        groups: (d.groupSummaries || []).map(mapGroupSummary),
        recentActivity,
        pendingInvitations,
      },
    };
  }

  return rawFetch(endpoint, method, body);
}
