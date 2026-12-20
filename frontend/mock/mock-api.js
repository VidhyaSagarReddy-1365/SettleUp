import { CONFIG } from "../js/config.js";
import { getAuthToken, round2, todayIsoDate } from "../js/utils.js";

/**
 * Stateful Mock API Adapter
 * -------------------------
 * Simulates the Spring Boot REST backend entirely in the browser using initial
 * JSON fixtures persisted in `localStorage`. Activated only when
 * `CONFIG.USE_MOCK_API === true`.
 *
 * NOTE: Debt simplification lives STRICTLY inside this mock backend adapter to
 * emulate `GET /groups/{id}/simplify`. Frontend UI modules (e.g. `js/balances.js`)
 * never perform simplification math — they render API responses directly.
 */

let dbCache = null;

function makeResponse(status, success, message, data = null, errors = undefined) {
  const body = { success, message, data };
  if (errors !== undefined) body.errors = errors;
  return { status, body };
}

function ok(message, data = null, status = 200) {
  return makeResponse(status, true, message, data);
}

function fail(status, message, errors = null) {
  return makeResponse(status, false, message, null, errors || undefined);
}

async function fetchFixture(name) {
  const url = new URL(`./${name}`, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load mock fixture ${name}`);
  return res.json();
}

async function loadDb() {
  if (dbCache) return dbCache;
  try {
    const saved = localStorage.getItem(CONFIG.STORAGE_KEYS.MOCK_DB);
    if (saved) {
      dbCache = JSON.parse(saved);
      return dbCache;
    }
  } catch {
    // Ignore corrupt local storage and re-seed from JSON files
  }

  const [users, groups, invitations, expenses, settlements, notifications] =
    await Promise.all([
      fetchFixture("users.json"),
      fetchFixture("groups.json"),
      fetchFixture("invitations.json"),
      fetchFixture("expenses.json"),
      fetchFixture("settlements.json"),
      fetchFixture("notifications.json"),
    ]);

  dbCache = {
    users,
    groups,
    invitations,
    expenses,
    settlements,
    notifications,
    seq: {
      user: 10,
      group: 10,
      invitation: 20,
      expense: 200,
      settlement: 300,
      notification: 400,
    },
  };
  saveDb();
  return dbCache;
}

function saveDb() {
  if (!dbCache) return;
  try {
    localStorage.setItem(CONFIG.STORAGE_KEYS.MOCK_DB, JSON.stringify(dbCache));
  } catch {
    // Ignore quota errors in restricted browsing modes
  }
}

export function resetMockDatabase() {
  dbCache = null;
  localStorage.removeItem(CONFIG.STORAGE_KEYS.MOCK_DB);
}

function nextId(db, key) {
  db.seq[key] = (db.seq[key] || 1) + 1;
  return db.seq[key];
}

function delay(ms = 140) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function publicUser(u) {
  if (!u) return null;
  return { userId: u.userId, name: u.name, email: u.email };
}

function getUserById(db, userId) {
  return db.users.find((u) => Number(u.userId) === Number(userId)) || null;
}

function getCurrentUser(db) {
  const token = getAuthToken();
  if (!token || !token.startsWith("mock-jwt-")) return null;
  const parts = token.split("-");
  const uid = Number(parts[2]);
  if (!uid) return null;
  return getUserById(db, uid);
}

function pushNotification(db, userId, type, title, message, referenceId = null, groupId = null) {
  db.notifications.unshift({
    id: nextId(db, "notification"),
    userId: Number(userId),
    type,
    title,
    message,
    referenceId,
    groupId,
    read: false,
    createdAt: new Date().toISOString(),
  });
}

function computeGroupBalances(db, groupId) {
  const group = db.groups.find((g) => Number(g.id) === Number(groupId));
  if (!group) return null;

  const ledger = new Map();
  group.members
    .filter((m) => m.active)
    .forEach((m) => {
      const u = getUserById(db, m.userId);
      ledger.set(Number(m.userId), {
        userId: Number(m.userId),
        name: u?.name || "Member",
        email: u?.email || "",
        totalPaid: 0,
        totalShare: 0,
        settledPaid: 0,
        settledReceived: 0,
        netBalance: 0,
      });
    });

  const groupExpenses = db.expenses.filter((e) => Number(e.groupId) === Number(groupId));
  let totalExpense = 0;

  groupExpenses.forEach((exp) => {
    totalExpense = round2(totalExpense + Number(exp.amount));
    if (ledger.has(Number(exp.paidBy))) {
      const payer = ledger.get(Number(exp.paidBy));
      payer.totalPaid = round2(payer.totalPaid + Number(exp.amount));
    }
    (exp.splits || []).forEach((s) => {
      if (ledger.has(Number(s.userId))) {
        const member = ledger.get(Number(s.userId));
        member.totalShare = round2(member.totalShare + Number(s.shareAmount));
      }
    });
  });

  const confirmedSettlements = db.settlements.filter(
    (s) => Number(s.groupId) === Number(groupId) && s.status === "CONFIRMED"
  );
  confirmedSettlements.forEach((s) => {
    if (ledger.has(Number(s.senderId))) {
      const sender = ledger.get(Number(s.senderId));
      sender.settledPaid = round2(sender.settledPaid + Number(s.amount));
    }
    if (ledger.has(Number(s.receiverId))) {
      const receiver = ledger.get(Number(s.receiverId));
      receiver.settledReceived = round2(receiver.settledReceived + Number(s.amount));
    }
  });

  const balances = Array.from(ledger.values()).map((row) => ({
    ...row,
    // Positive = owed to this user; Negative = this user owes
    netBalance: round2(
      row.totalPaid - row.totalShare + row.settledPaid - row.settledReceived
    ),
  }));

  return { totalExpense, balances };
}

/**
 * Backend-emulated debt simplification algorithm (min-cash-flow greedy matching).
 * Only ever runs inside mock-api.js to simulate the Spring Boot endpoint.
 */
function computeSimplifiedTransactions(balances) {
  const debtors = balances
    .filter((b) => b.netBalance < -0.01)
    .map((b) => ({ userId: b.userId, name: b.name, amount: Math.abs(b.netBalance) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = balances
    .filter((b) => b.netBalance > 0.01)
    .map((b) => ({ userId: b.userId, name: b.name, amount: b.netBalance }))
    .sort((a, b) => b.amount - a.amount);

  const transactions = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmt = round2(Math.min(debtor.amount, creditor.amount));
    if (settleAmt > 0.01) {
      transactions.push({
        fromUserId: debtor.userId,
        fromUserName: debtor.name,
        toUserId: creditor.userId,
        toUserName: creditor.name,
        amount: settleAmt,
      });
    }
    debtor.amount = round2(debtor.amount - settleAmt);
    creditor.amount = round2(creditor.amount - settleAmt);
    if (debtor.amount <= 0.01) i += 1;
    if (creditor.amount <= 0.01) j += 1;
  }
  return transactions;
}

function hydrateExpense(db, exp) {
  const group = db.groups.find((g) => Number(g.id) === Number(exp.groupId));
  const payer = getUserById(db, exp.paidBy);
  return {
    ...exp,
    groupName: group?.name || "Group",
    paidByName: payer?.name || "Unknown",
    splits: (exp.splits || []).map((s) => {
      const u = getUserById(db, s.userId);
      return {
        userId: Number(s.userId),
        userName: u?.name || "Member",
        shareAmount: round2(s.shareAmount),
        percentage: s.percentage !== null && s.percentage !== undefined ? round2(s.percentage) : null,
      };
    }),
  };
}

function hydrateSettlement(db, s) {
  const group = db.groups.find((g) => Number(g.id) === Number(s.groupId));
  const sender = getUserById(db, s.senderId);
  const receiver = getUserById(db, s.receiverId);
  return {
    ...s,
    groupName: group?.name || "Group",
    senderName: sender?.name || "Member",
    receiverName: receiver?.name || "Member",
    amount: round2(s.amount),
  };
}

function hydrateInvitation(db, inv) {
  const group = db.groups.find((g) => Number(g.id) === Number(inv.groupId));
  const inviter = getUserById(db, inv.invitedBy);
  const invitee = getUserById(db, inv.invitedUserId);
  return {
    ...inv,
    groupName: group?.name || "Group",
    groupCategory: group?.category || "OTHER",
    invitedByName: inviter?.name || "Member",
    invitedUserName: invitee?.name || inv.invitedEmail,
    invitedEmail: invitee?.email || inv.invitedEmail,
  };
}

function hydrateGroupSummary(db, group, currentUserId) {
  const calc = computeGroupBalances(db, group.id);
  const myRow = calc.balances.find((b) => Number(b.userId) === Number(currentUserId));
  const membership = group.members.find((m) => Number(m.userId) === Number(currentUserId) && m.active);
  const expenseCount = db.expenses.filter((e) => Number(e.groupId) === Number(group.id)).length;
  const pendingInvites = db.invitations.filter(
    (inv) => Number(inv.groupId) === Number(group.id) && inv.status === "PENDING"
  ).length;
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    category: group.category,
    createdBy: group.createdBy,
    createdAt: group.createdAt,
    archived: group.archived,
    memberCount: group.members.filter((m) => m.active).length,
    pendingInvitationCount: pendingInvites,
    expenseCount,
    totalExpense: calc.totalExpense,
    myBalance: myRow ? myRow.netBalance : 0,
    myRole: membership?.role || "MEMBER",
  };
}

function normalizeSplits(amount, splitType, rawSplits) {
  const total = round2(amount);
  if (!Array.isArray(rawSplits) || rawSplits.length === 0) {
    return { error: "Select at least one participant" };
  }

  if (splitType === "EQUAL") {
    const count = rawSplits.length;
    const base = Math.floor((total / count) * 100) / 100;
    let remainder = round2(total - base * count);
    const splits = rawSplits.map((s) => {
      const extra = remainder > 0 ? 0.01 : 0;
      if (remainder > 0) remainder = round2(remainder - 0.01);
      return {
        userId: Number(s.userId),
        shareAmount: round2(base + extra),
        percentage: null,
      };
    });
    return { splits };
  }

  if (splitType === "EXACT") {
    let sum = 0;
    const splits = [];
    for (const s of rawSplits) {
      const amt = round2(s.amount ?? s.shareAmount);
      if (Number.isNaN(amt) || amt < 0) {
        return { error: "Exact split amounts must be zero or positive" };
      }
      sum = round2(sum + amt);
      splits.push({ userId: Number(s.userId), shareAmount: amt, percentage: null });
    }
    if (Math.abs(sum - total) > 0.01) {
      return { error: `Exact split amounts (${sum.toFixed(2)}) must equal total (${total.toFixed(2)})` };
    }
    return { splits };
  }

  if (splitType === "PERCENTAGE") {
    let pctSum = 0;
    let allocated = 0;
    const splits = [];
    rawSplits.forEach((s, idx) => {
      const pct = round2(s.percentage);
      pctSum = round2(pctSum + pct);
      let share = round2((total * pct) / 100);
      if (idx === rawSplits.length - 1) {
        share = round2(total - allocated);
      } else {
        allocated = round2(allocated + share);
      }
      splits.push({ userId: Number(s.userId), shareAmount: share, percentage: pct });
    });
    if (Math.abs(pctSum - 100) > 0.01) {
      return { error: `Percentages (${pctSum.toFixed(2)}%) must add up to 100%` };
    }
    return { splits };
  }

  return { error: "Invalid split type" };
}

function getUserGroups(db, userId) {
  return db.groups.filter(
    (g) => !g.archived && g.members.some((m) => Number(m.userId) === Number(userId) && m.active)
  );
}

function requireMembership(db, groupId, userId) {
  const group = db.groups.find((g) => Number(g.id) === Number(groupId) && !g.archived);
  if (!group) return { error: fail(404, "Group not found") };
  const member = group.members.find((m) => Number(m.userId) === Number(userId) && m.active);
  if (!member) return { error: fail(403, "You are not a member of this group") };
  return { group, member };
}

/**
 * Main mock request dispatcher matching the REST API contract.
 */
export async function mockRequest(endpoint, method = "GET", body = null) {
  await delay(110);
  const db = await loadDb();

  const [rawPath, rawQuery = ""] = endpoint.split("?");
  const path = rawPath.replace(/\/+$/, "") || "/";
  const query = new URLSearchParams(rawQuery);
  const verb = String(method || "GET").toUpperCase();

  // ---------------- AUTH (PUBLIC) ----------------
  if (verb === "POST" && path === "/auth/register") {
    const errors = {};
    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!name) errors.name = "Name is required";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Enter a valid email address";
    }
    if (password.length < 8) {
      errors.password = "Password must contain at least 8 characters";
    }
    if (Object.keys(errors).length > 0) {
      return fail(400, Object.values(errors)[0], errors);
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return fail(409, "An account with this email already exists", {
        email: "Email is already registered",
      });
    }

    const newUser = {
      userId: nextId(db, "user"),
      name,
      email,
      password,
    };
    db.users.push(newUser);
    saveDb();
    return ok("User registered successfully", publicUser(newUser), 201);
  }

  if (verb === "POST" && path === "/auth/login") {
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    if (!email || !password) {
      return fail(400, "Email and password are required", {
        email: !email ? "Email is required" : undefined,
        password: !password ? "Password is required" : undefined,
      });
    }
    const user = db.users.find(
      (u) => u.email.toLowerCase() === email && u.password === password
    );
    if (!user) {
      return fail(401, "Invalid email or password");
    }
    return ok("Login successful", {
      accessToken: `mock-jwt-${user.userId}-${Date.now()}`,
      tokenType: "Bearer",
      expiresInMs: 86400000,
      user: publicUser(user),
    });
  }

  // ---------------- AUTH REQUIRED BELOW ----------------
  const me = getCurrentUser(db);
  if (!me) {
    return fail(401, "Authentication required");
  }

  // ---------------- USERS / ME ----------------
  if (verb === "GET" && path === "/users/me") {
    return ok("Profile fetched successfully", publicUser(me));
  }

  if (verb === "PUT" && path === "/users/me") {
    const name = String(body?.name || "").trim();
    if (!name) return fail(400, "Name is required", { name: "Name is required" });
    if (name.length > 100) {
      return fail(400, "Name cannot exceed 100 characters", {
        name: "Name cannot exceed 100 characters",
      });
    }
    me.name = name;
    saveDb();
    return ok("Profile updated successfully", publicUser(me));
  }

  if (verb === "PUT" && path === "/users/me/password") {
    const currentPassword = String(body?.currentPassword || "");
    const newPassword = String(body?.newPassword || "");
    const errors = {};
    if (!currentPassword) errors.currentPassword = "Current password is required";
    else if (currentPassword !== me.password) {
      errors.currentPassword = "Current password is incorrect";
    }
    if (newPassword.length < 8) {
      errors.newPassword = "New password must contain at least 8 characters";
    }
    if (Object.keys(errors).length > 0) {
      return fail(400, Object.values(errors)[0], errors);
    }
    me.password = newPassword;
    saveDb();
    return ok("Password updated successfully", null);
  }

  // ---------------- DASHBOARD ----------------
  if (verb === "GET" && path === "/dashboard") {
    const myGroups = getUserGroups(db, me.userId);
    const groupIds = new Set(myGroups.map((g) => Number(g.id)));
    const groupSummaries = myGroups.map((g) => hydrateGroupSummary(db, g, me.userId));

    let totalOwedToYou = 0;
    let totalYouOwe = 0;
    groupSummaries.forEach((g) => {
      if (g.myBalance > 0) totalOwedToYou = round2(totalOwedToYou + g.myBalance);
      if (g.myBalance < 0) totalYouOwe = round2(totalYouOwe + Math.abs(g.myBalance));
    });

    const myExpenses = db.expenses.filter((e) => groupIds.has(Number(e.groupId)));
    const catTotals = new Map();
    let grandTotal = 0;
    myExpenses.forEach((e) => {
      const mySplit = (e.splits || []).find((s) => Number(s.userId) === Number(me.userId));
      const amt = mySplit ? Number(mySplit.shareAmount) : 0;
      if (amt > 0) {
        catTotals.set(e.category, round2((catTotals.get(e.category) || 0) + amt));
        grandTotal = round2(grandTotal + amt);
      }
    });

    const categoryBreakdown = CONFIG.ENUMS.EXPENSE_CATEGORIES.map((cat) => {
      const amount = round2(catTotals.get(cat) || 0);
      return {
        category: cat,
        amount,
        percentage: grandTotal > 0 ? round2((amount / grandTotal) * 100) : 0,
      };
    }).filter((c) => c.amount > 0);

    const recentExpenses = myExpenses.map((e) => ({
      id: `exp-${e.id}`,
      rawId: e.id,
      type: "EXPENSE",
      groupId: e.groupId,
      groupName: db.groups.find((g) => g.id === e.groupId)?.name || "Group",
      title: e.title,
      category: e.category,
      actorName: getUserById(db, e.paidBy)?.name || "Member",
      amount: round2(e.amount),
      date: e.expenseDate,
      createdAt: e.createdAt,
    }));

    const recentSettlements = db.settlements
      .filter((s) => groupIds.has(Number(s.groupId)))
      .map((s) => ({
        id: `set-${s.id}`,
        rawId: s.id,
        type: "SETTLEMENT",
        groupId: s.groupId,
        groupName: db.groups.find((g) => g.id === s.groupId)?.name || "Group",
        title: `${getUserById(db, s.senderId)?.name || "Member"} paid ${
          getUserById(db, s.receiverId)?.name || "Member"
        }`,
        category: "OTHER",
        status: s.status,
        paymentMethod: s.paymentMethod,
        actorName: getUserById(db, s.senderId)?.name || "Member",
        amount: round2(s.amount),
        date: s.createdAt.slice(0, 10),
        createdAt: s.createdAt,
      }));

    const recentActivity = [...recentExpenses, ...recentSettlements]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 6);

    const pendingInvitations = db.invitations
      .filter(
        (inv) =>
          (Number(inv.invitedUserId) === Number(me.userId) ||
            inv.invitedEmail?.toLowerCase() === me.email.toLowerCase()) &&
          inv.status === "PENDING"
      )
      .map((inv) => hydrateInvitation(db, inv));

    return ok("Dashboard loaded", {
      totalOwedToYou,
      totalYouOwe,
      netBalance: round2(totalOwedToYou - totalYouOwe),
      totalGroups: groupSummaries.length,
      totalExpenses: myExpenses.length,
      myTotalSpend: grandTotal,
      pendingInvitationsCount: pendingInvitations.length,
      categoryBreakdown,
      groups: groupSummaries,
      recentActivity,
      pendingInvitations,
    });
  }

  // ---------------- GROUPS ----------------
  if (verb === "GET" && path === "/groups") {
    const groups = getUserGroups(db, me.userId).map((g) =>
      hydrateGroupSummary(db, g, me.userId)
    );
    return ok("Groups fetched", groups);
  }

  if (verb === "POST" && path === "/groups") {
    const name = String(body?.name || "").trim();
    const description = String(body?.description || "").trim();
    const category = String(body?.category || "OTHER").toUpperCase();
    const errors = {};
    if (!name) errors.name = "Group name is required";
    if (!CONFIG.ENUMS.GROUP_CATEGORIES.includes(category)) {
      errors.category = "Select a valid group category";
    }
    if (Object.keys(errors).length > 0) {
      return fail(400, Object.values(errors)[0], errors);
    }

    const newGroup = {
      id: nextId(db, "group"),
      name,
      description,
      category,
      createdBy: me.userId,
      createdAt: new Date().toISOString(),
      archived: false,
      members: [
        { userId: me.userId, role: "ADMIN", joinedAt: new Date().toISOString(), active: true },
      ],
    };
    db.groups.unshift(newGroup);
    saveDb();
    return ok("Group created successfully", hydrateGroupSummary(db, newGroup, me.userId), 201);
  }

  const groupMatch = path.match(/^\/groups\/(\d+)$/);
  if (groupMatch) {
    const groupId = Number(groupMatch[1]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;
    const { group, member } = check;

    if (verb === "GET") {
      const summary = hydrateGroupSummary(db, group, me.userId);
      const members = group.members
        .filter((m) => m.active)
        .map((m) => ({
          ...publicUser(getUserById(db, m.userId)),
          role: m.role,
          joinedAt: m.joinedAt,
          active: m.active,
        }));
      const invitations = db.invitations
        .filter((inv) => Number(inv.groupId) === groupId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((inv) => hydrateInvitation(db, inv));
      return ok("Group details fetched", { ...summary, members, invitations });
    }

    if (verb === "PUT") {
      if (member.role !== "ADMIN") return fail(403, "Only group admins can update group details");
      const name = String(body?.name || group.name).trim();
      const description = String(body?.description ?? group.description).trim();
      const category = String(body?.category || group.category).toUpperCase();
      if (!name) return fail(400, "Group name is required", { name: "Group name is required" });
      if (!CONFIG.ENUMS.GROUP_CATEGORIES.includes(category)) {
        return fail(400, "Invalid category", { category: "Select a valid category" });
      }
      group.name = name;
      group.description = description;
      group.category = category;
      saveDb();
      return ok("Group updated", hydrateGroupSummary(db, group, me.userId));
    }

    if (verb === "DELETE") {
      if (member.role !== "ADMIN") return fail(403, "Only group admins can archive this group");
      group.archived = true;
      group.members.forEach((m) => {
        if (m.active && Number(m.userId) !== Number(me.userId)) {
          pushNotification(
            db,
            m.userId,
            "GROUP_ARCHIVED",
            `Group archived: ${group.name}`,
            `${me.name} archived ${group.name}.`,
            group.id,
            group.id
          );
        }
      });
      saveDb();
      return ok("Group archived successfully", null);
    }
  }

  // ---------------- MEMBERS ----------------
  const membersMatch = path.match(/^\/groups\/(\d+)\/members$/);
  if (verb === "GET" && membersMatch) {
    const groupId = Number(membersMatch[1]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;
    const members = check.group.members
      .filter((m) => m.active)
      .map((m) => ({
        ...publicUser(getUserById(db, m.userId)),
        role: m.role,
        joinedAt: m.joinedAt,
        active: m.active,
      }));
    return ok("Members fetched", members);
  }

  const removeMemberMatch = path.match(/^\/groups\/(\d+)\/members\/(\d+)$/);
  if (verb === "DELETE" && removeMemberMatch) {
    const groupId = Number(removeMemberMatch[1]);
    const targetUserId = Number(removeMemberMatch[2]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;
    if (check.member.role !== "ADMIN") {
      return fail(403, "Only admins can remove members");
    }
    const target = check.group.members.find(
      (m) => Number(m.userId) === targetUserId && m.active
    );
    if (!target) return fail(404, "Member not found in group");
    if (target.role === "ADMIN") return fail(400, "Cannot remove a group admin");
    const calc = computeGroupBalances(db, groupId);
    const targetBal = calc.balances.find((b) => Number(b.userId) === targetUserId);
    if (targetBal && Math.abs(targetBal.netBalance) > 0.01) {
      return fail(400, "Member must have a zero balance before removal");
    }
    target.active = false;
    pushNotification(
      db,
      targetUserId,
      "MEMBER_REMOVED",
      `Removed from ${check.group.name}`,
      `${me.name} removed you from ${check.group.name}.`,
      groupId,
      groupId
    );
    saveDb();
    return ok("Member removed from group", null);
  }

  // ---------------- INVITATIONS ----------------
  if (verb === "GET" && path === "/invitations") {
    const mine = db.invitations
      .filter(
        (inv) =>
          Number(inv.invitedUserId) === Number(me.userId) ||
          inv.invitedEmail?.toLowerCase() === me.email.toLowerCase()
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((inv) => hydrateInvitation(db, inv));
    return ok("Invitations fetched", mine);
  }

  const groupInvitesMatch = path.match(/^\/groups\/(\d+)\/invitations$/);
  if (groupInvitesMatch) {
    const groupId = Number(groupInvitesMatch[1]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;

    if (verb === "GET") {
      const list = db.invitations
        .filter((inv) => Number(inv.groupId) === groupId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((inv) => hydrateInvitation(db, inv));
      return ok("Group invitations fetched", list);
    }

    if (verb === "POST") {
      const email = String(body?.email || "").trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return fail(400, "Enter a valid email address", {
          email: "Enter a valid email address",
        });
      }
      const invitedUser = db.users.find((u) => u.email.toLowerCase() === email);
      if (!invitedUser) {
        return fail(
          404,
          "No registered SettleUp user found with that email (try meera@settleup.in or vikram@settleup.in)",
          { email: "User is not registered on SettleUp" }
        );
      }
      const alreadyMember = check.group.members.some(
        (m) => Number(m.userId) === Number(invitedUser.userId) && m.active
      );
      if (alreadyMember) {
        return fail(409, `${invitedUser.name} is already a member of this group`, {
          email: "Already an active member",
        });
      }
      const duplicatePending = db.invitations.some(
        (inv) =>
          Number(inv.groupId) === groupId &&
          Number(inv.invitedUserId) === Number(invitedUser.userId) &&
          inv.status === "PENDING"
      );
      if (duplicatePending) {
        return fail(409, `A pending invitation already exists for ${invitedUser.name}`, {
          email: "Invitation already pending",
        });
      }
      const invitation = {
        id: nextId(db, "invitation"),
        groupId,
        invitedBy: me.userId,
        invitedUserId: invitedUser.userId,
        invitedEmail: invitedUser.email,
        status: "PENDING",
        createdAt: new Date().toISOString(),
        respondedAt: null,
      };
      db.invitations.unshift(invitation);
      pushNotification(
        db,
        invitedUser.userId,
        "GROUP_INVITATION",
        `Invitation to ${check.group.name}`,
        `${me.name} invited you to join ${check.group.name}.`,
        invitation.id,
        groupId
      );
      saveDb();
      return ok(`Invitation sent to ${invitedUser.name}`, hydrateInvitation(db, invitation), 201);
    }
  }

  const invActionMatch = path.match(/^\/invitations\/(\d+)\/(accept|decline)$/);
  if (verb === "POST" && invActionMatch) {
    const invitationId = Number(invActionMatch[1]);
    const action = invActionMatch[2];
    const inv = db.invitations.find((i) => Number(i.id) === invitationId);
    if (!inv) return fail(404, "Invitation not found");
    if (
      Number(inv.invitedUserId) !== Number(me.userId) &&
      inv.invitedEmail?.toLowerCase() !== me.email.toLowerCase()
    ) {
      return fail(403, "You can only respond to your own invitations");
    }
    if (inv.status !== "PENDING") {
      return fail(400, `Invitation has already been ${inv.status.toLowerCase()}`);
    }
    const group = db.groups.find((g) => Number(g.id) === Number(inv.groupId));
    if (!group) return fail(404, "Associated group not found");

    inv.respondedAt = new Date().toISOString();
    if (action === "accept") {
      inv.status = "ACCEPTED";
      const existingMember = group.members.find((m) => Number(m.userId) === Number(me.userId));
      if (existingMember) {
        existingMember.active = true;
      } else {
        group.members.push({
          userId: me.userId,
          role: "MEMBER",
          joinedAt: new Date().toISOString(),
          active: true,
        });
      }
      pushNotification(
        db,
        inv.invitedBy,
        "INVITATION_ACCEPTED",
        "Invitation accepted",
        `${me.name} joined ${group.name}.`,
        inv.id,
        group.id
      );
      saveDb();
      return ok(`Joined ${group.name}`, hydrateInvitation(db, inv));
    }

    inv.status = "REJECTED";
    pushNotification(
      db,
      inv.invitedBy,
      "INVITATION_REJECTED",
      "Invitation declined",
      `${me.name} declined the invitation to ${group.name}.`,
      inv.id,
      group.id
    );
    saveDb();
    return ok("Invitation declined", hydrateInvitation(db, inv));
  }

  // ---------------- EXPENSES ----------------
  const groupExpensesMatch = path.match(/^\/groups\/(\d+)\/expenses$/);
  if (groupExpensesMatch) {
    const groupId = Number(groupExpensesMatch[1]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;

    if (verb === "GET") {
      const list = db.expenses
        .filter((e) => Number(e.groupId) === groupId)
        .sort((a, b) => {
          const cmp = String(b.expenseDate).localeCompare(String(a.expenseDate));
          return cmp !== 0 ? cmp : new Date(b.createdAt) - new Date(a.createdAt);
        })
        .map((e) => hydrateExpense(db, e));
      return ok("Expenses fetched", list);
    }

    if (verb === "POST") {
      const errors = {};
      const title = String(body?.title || "").trim();
      const description = String(body?.description || "").trim();
      const amount = round2(body?.amount);
      const category = String(body?.category || "OTHER").toUpperCase();
      const paidBy = Number(body?.paidBy || me.userId);
      const splitType = String(body?.splitType || "EQUAL").toUpperCase();
      const expenseDate = String(body?.expenseDate || todayIsoDate());

      if (!title) errors.title = "Expense title is required";
      if (!amount || amount <= 0) errors.amount = "Amount must be greater than ₹0";
      if (!CONFIG.ENUMS.EXPENSE_CATEGORIES.includes(category)) {
        errors.category = "Select a valid category";
      }
      if (!CONFIG.ENUMS.SPLIT_TYPES.includes(splitType)) {
        errors.splitType = "Select a valid split type";
      }
      if (Object.keys(errors).length > 0) {
        return fail(400, Object.values(errors)[0], errors);
      }

      const splitResult = normalizeSplits(amount, splitType, body?.splits);
      if (splitResult.error) {
        return fail(400, splitResult.error, { splits: splitResult.error });
      }

      const newExp = {
        id: nextId(db, "expense"),
        groupId,
        title,
        description,
        amount,
        category,
        paidBy,
        createdBy: me.userId,
        splitType,
        expenseDate,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        splits: splitResult.splits,
      };
      db.expenses.unshift(newExp);

      check.group.members.forEach((m) => {
        if (m.active && Number(m.userId) !== Number(me.userId)) {
          pushNotification(
            db,
            m.userId,
            "EXPENSE_ADDED",
            `New expense in ${check.group.name}`,
            `${me.name} added ${title} (₹${amount.toLocaleString("en-IN")}).`,
            newExp.id,
            groupId
          );
        }
      });

      saveDb();
      return ok("Expense added successfully", hydrateExpense(db, newExp), 201);
    }
  }

  const nestedExpenseMatch = path.match(/^\/groups\/(\d+)\/expenses\/(\d+)$/);
  const singleExpenseMatch = path.match(/^\/expenses\/(\d+)$/);
  if (nestedExpenseMatch || singleExpenseMatch) {
    const requestedGroupId = nestedExpenseMatch ? Number(nestedExpenseMatch[1]) : null;
    const expenseId = Number(nestedExpenseMatch ? nestedExpenseMatch[2] : singleExpenseMatch[1]);
    const idx = db.expenses.findIndex(
      (e) =>
        Number(e.id) === expenseId &&
        (requestedGroupId === null || Number(e.groupId) === requestedGroupId)
    );
    if (idx === -1) return fail(404, "Expense not found");
    const existing = db.expenses[idx];
    const check = requireMembership(db, existing.groupId, me.userId);
    if (check.error) return check.error;

    if (verb === "GET") {
      return ok("Expense fetched", hydrateExpense(db, existing));
    }

    if (verb === "PUT") {
      const title = String(body?.title ?? existing.title).trim();
      const description = String(body?.description ?? existing.description).trim();
      const amount = round2(body?.amount ?? existing.amount);
      const category = String(body?.category || existing.category).toUpperCase();
      const paidBy = Number(body?.paidBy || existing.paidBy);
      const splitType = String(body?.splitType || existing.splitType).toUpperCase();
      const expenseDate = String(body?.expenseDate || existing.expenseDate);

      if (!title) return fail(400, "Expense title is required", { title: "Expense title is required" });
      if (!amount || amount <= 0) return fail(400, "Amount must be greater than ₹0", { amount: "Amount must be greater than ₹0" });

      const splitResult = normalizeSplits(amount, splitType, body?.splits ?? existing.splits);
      if (splitResult.error) return fail(400, splitResult.error, { splits: splitResult.error });

      existing.title = title;
      existing.description = description;
      existing.amount = amount;
      existing.category = category;
      existing.paidBy = paidBy;
      existing.splitType = splitType;
      existing.expenseDate = expenseDate;
      existing.splits = splitResult.splits;
      existing.updatedAt = new Date().toISOString();

      check.group.members.forEach((m) => {
        if (m.active && Number(m.userId) !== Number(me.userId)) {
          pushNotification(
            db,
            m.userId,
            "EXPENSE_UPDATED",
            `Expense updated in ${check.group.name}`,
            `${me.name} updated ${title} (₹${amount.toLocaleString("en-IN")}).`,
            existing.id,
            existing.groupId
          );
        }
      });

      saveDb();
      return ok("Expense updated successfully", hydrateExpense(db, existing));
    }

    if (verb === "DELETE") {
      const removed = db.expenses.splice(idx, 1)[0];
      check.group.members.forEach((m) => {
        if (m.active && Number(m.userId) !== Number(me.userId)) {
          pushNotification(
            db,
            m.userId,
            "EXPENSE_DELETED",
            `Expense removed from ${check.group.name}`,
            `${me.name} deleted ${removed.title}.`,
            removed.id,
            removed.groupId
          );
        }
      });
      saveDb();
      return ok("Expense deleted successfully", null);
    }
  }

  // ---------------- BALANCES & SIMPLIFY ----------------
  const balancesMatch = path.match(/^\/groups\/(\d+)\/balances$/);
  if (verb === "GET" && balancesMatch) {
    const groupId = Number(balancesMatch[1]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;
    const calc = computeGroupBalances(db, groupId);
    const myRow = calc.balances.find((b) => Number(b.userId) === Number(me.userId));
    return ok("Balances fetched", {
      groupId,
      groupName: check.group.name,
      currency: "INR",
      totalExpense: calc.totalExpense,
      myBalance: myRow ? myRow.netBalance : 0,
      balances: calc.balances,
    });
  }

  const simplifyMatch = path.match(/^\/groups\/(\d+)\/simplify$/);
  if (verb === "GET" && simplifyMatch) {
    const groupId = Number(simplifyMatch[1]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;
    const calc = computeGroupBalances(db, groupId);
    const transactions = computeSimplifiedTransactions(calc.balances);
    return ok("Simplified settlements calculated", {
      groupId,
      transactions,
    });
  }

  // ---------------- SETTLEMENTS ----------------
  if (verb === "GET" && path === "/settlements") {
    const myGroups = getUserGroups(db, me.userId);
    const groupFilter = query.get("groupId") ? Number(query.get("groupId")) : null;
    const scopedGroups = groupFilter
      ? myGroups.filter((g) => Number(g.id) === groupFilter)
      : myGroups;
    const groupIds = new Set(scopedGroups.map((g) => Number(g.id)));

    const pendingToPay = [];
    scopedGroups.forEach((g) => {
      const calc = computeGroupBalances(db, g.id);
      const simplified = computeSimplifiedTransactions(calc.balances);
      simplified.forEach((tx) => {
        if (Number(tx.fromUserId) === Number(me.userId)) {
          const alreadyPending = db.settlements
            .filter(
              (s) =>
                Number(s.groupId) === Number(g.id) &&
                Number(s.senderId) === Number(me.userId) &&
                Number(s.receiverId) === Number(tx.toUserId) &&
                s.status === "PENDING"
            )
            .reduce((sum, s) => round2(sum + Number(s.amount)), 0);

          pendingToPay.push({
            groupId: g.id,
            groupName: g.name,
            fromUserId: tx.fromUserId,
            fromUserName: tx.fromUserName,
            toUserId: tx.toUserId,
            toUserName: tx.toUserName,
            amountDue: tx.amount,
            pendingRecordedAmount: alreadyPending,
            remainingAmount: round2(Math.max(0, tx.amount - alreadyPending)),
          });
        }
      });
    });

    const all = db.settlements
      .filter((s) => groupIds.has(Number(s.groupId)))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((s) => hydrateSettlement(db, s));

    const awaitingConfirmation = all.filter((s) => s.status === "PENDING");
    const history = all.filter((s) => s.status !== "PENDING");

    return ok("Settlements fetched", {
      pendingToPay,
      awaitingConfirmation,
      history,
      all,
    });
  }

  const groupSettlementsMatch = path.match(/^\/groups\/(\d+)\/settlements$/);
  if (groupSettlementsMatch) {
    const groupId = Number(groupSettlementsMatch[1]);
    const check = requireMembership(db, groupId, me.userId);
    if (check.error) return check.error;

    if (verb === "GET") {
      const list = db.settlements
        .filter((s) => Number(s.groupId) === groupId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map((s) => hydrateSettlement(db, s));
      return ok("Group settlements fetched", list);
    }

    if (verb === "POST") {
      const receiverId = Number(body?.receiverId);
      const amount = round2(body?.amount);
      const paymentMethod = String(body?.paymentMethod || "UPI").toUpperCase();
      const note = String(body?.note || "").trim();

      const errors = {};
      if (!receiverId || receiverId === Number(me.userId)) {
        errors.receiverId = "Select another group member to pay";
      }
      if (!amount || amount <= 0) {
        errors.amount = "Payment amount must be greater than ₹0";
      }
      if (!CONFIG.ENUMS.PAYMENT_METHODS.includes(paymentMethod)) {
        errors.paymentMethod = "Select a valid payment method";
      }
      if (Object.keys(errors).length > 0) {
        return fail(400, Object.values(errors)[0], errors);
      }

      const receiverActive = check.group.members.some(
        (m) => Number(m.userId) === receiverId && m.active
      );
      if (!receiverActive) {
        return fail(400, "Receiver must be an active member of this group");
      }

      const settlement = {
        id: nextId(db, "settlement"),
        groupId,
        senderId: me.userId,
        receiverId,
        amount,
        paymentMethod,
        status: "PENDING",
        note,
        createdAt: new Date().toISOString(),
        confirmedAt: null,
      };
      db.settlements.unshift(settlement);

      pushNotification(
        db,
        receiverId,
        "SETTLEMENT_REQUESTED",
        "Payment awaiting confirmation",
        `${me.name} recorded a ₹${amount.toLocaleString("en-IN")} ${paymentMethod} payment in ${check.group.name}.`,
        settlement.id,
        groupId
      );

      saveDb();
      return ok("Payment recorded — awaiting receiver confirmation", hydrateSettlement(db, settlement), 201);
    }
  }

  const settleActionMatch = path.match(/^\/settlements\/(\d+)\/(confirm|reject)$/);
  if (verb === "POST" && settleActionMatch) {
    const settlementId = Number(settleActionMatch[1]);
    const action = settleActionMatch[2];
    const settlement = db.settlements.find((s) => Number(s.id) === settlementId);
    if (!settlement) return fail(404, "Settlement not found");
    if (Number(settlement.receiverId) !== Number(me.userId)) {
      return fail(403, "Only the payment receiver can confirm or reject this settlement");
    }
    if (settlement.status !== "PENDING") {
      return fail(400, `Settlement is already ${settlement.status.toLowerCase()}`);
    }
    const group = db.groups.find((g) => Number(g.id) === Number(settlement.groupId));
    settlement.status = action === "confirm" ? "CONFIRMED" : "REJECTED";
    settlement.confirmedAt = new Date().toISOString();

    pushNotification(
      db,
      settlement.senderId,
      action === "confirm" ? "SETTLEMENT_CONFIRMED" : "SETTLEMENT_REJECTED",
      action === "confirm" ? "Payment confirmed" : "Payment rejected",
      `${me.name} ${action === "confirm" ? "confirmed" : "rejected"} your ₹${settlement.amount.toLocaleString(
        "en-IN"
      )} payment in ${group?.name || "the group"}.`,
      settlement.id,
      settlement.groupId
    );

    saveDb();
    return ok(
      action === "confirm" ? "Payment confirmed and balances updated" : "Payment marked as rejected",
      hydrateSettlement(db, settlement)
    );
  }

  // ---------------- NOTIFICATIONS ----------------
  if (verb === "GET" && path === "/notifications") {
    const items = db.notifications
      .filter((n) => Number(n.userId) === Number(me.userId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((n) => {
        // Attach live status hint for actionable notifications
        let resolvedStatus = null;
        if (n.type === "GROUP_INVITATION" && n.referenceId) {
          const inv = db.invitations.find((i) => Number(i.id) === Number(n.referenceId));
          resolvedStatus = inv?.status || null;
        }
        if (n.type === "SETTLEMENT_REQUESTED" && n.referenceId) {
          const set = db.settlements.find((s) => Number(s.id) === Number(n.referenceId));
          resolvedStatus = set?.status || null;
        }
        return {
          ...n,
          resolvedStatus,
          actionRequired:
            (n.type === "GROUP_INVITATION" || n.type === "SETTLEMENT_REQUESTED") &&
            resolvedStatus === "PENDING",
        };
      });
    const unreadCount = items.filter((n) => !n.read).length;
    return ok("Notifications fetched", { unreadCount, items });
  }

  const readNotifMatch = path.match(/^\/notifications\/(\d+)\/read$/);
  if (verb === "POST" && readNotifMatch) {
    const id = Number(readNotifMatch[1]);
    const notif = db.notifications.find(
      (n) => Number(n.id) === id && Number(n.userId) === Number(me.userId)
    );
    if (!notif) return fail(404, "Notification not found");
    notif.read = true;
    saveDb();
    return ok("Notification marked as read", notif);
  }

  if (verb === "POST" && path === "/notifications/read-all") {
    db.notifications.forEach((n) => {
      if (Number(n.userId) === Number(me.userId)) n.read = true;
    });
    saveDb();
    return ok("All notifications marked as read", { unreadCount: 0 });
  }

  // ---------------- HISTORY ----------------
  if (verb === "GET" && path === "/history") {
    const myGroupIds = new Set(getUserGroups(db, me.userId).map((g) => Number(g.id)));
    const groupFilter = query.get("groupId") ? Number(query.get("groupId")) : null;
    const typeFilter = (query.get("type") || "").toUpperCase();
    const catFilter = (query.get("category") || "").toUpperCase();
    const fromDate = query.get("fromDate") || "";
    const toDate = query.get("toDate") || "";

    const expItems = db.expenses
      .filter((e) => myGroupIds.has(Number(e.groupId)))
      .map((e) => {
        const h = hydrateExpense(db, e);
        const mySplit = (e.splits || []).find((s) => Number(s.userId) === Number(me.userId));
        return {
          id: `exp-${e.id}`,
          rawId: e.id,
          type: "EXPENSE",
          groupId: e.groupId,
          groupName: h.groupName,
          title: e.title,
          description: e.description,
          category: e.category,
          amount: round2(e.amount),
          myShare: mySplit ? round2(mySplit.shareAmount) : 0,
          paidByName: h.paidByName,
          splitType: e.splitType,
          date: e.expenseDate,
          timestamp: e.createdAt,
        };
      });

    const setItems = db.settlements
      .filter((s) => myGroupIds.has(Number(s.groupId)))
      .map((s) => {
        const h = hydrateSettlement(db, s);
        return {
          id: `set-${s.id}`,
          rawId: s.id,
          type: "SETTLEMENT",
          groupId: s.groupId,
          groupName: h.groupName,
          title: `${h.senderName} → ${h.receiverName}`,
          description: s.note || `Settled via ${s.paymentMethod}`,
          category: "OTHER",
          status: s.status,
          paymentMethod: s.paymentMethod,
          amount: round2(s.amount),
          date: s.createdAt.slice(0, 10),
          timestamp: s.createdAt,
        };
      });

    let items = [...expItems, ...setItems];
    if (groupFilter) items = items.filter((it) => Number(it.groupId) === groupFilter);
    if (typeFilter === "EXPENSE" || typeFilter === "SETTLEMENT") {
      items = items.filter((it) => it.type === typeFilter);
    }
    if (catFilter && catFilter !== "ALL") {
      items = items.filter((it) => it.type === "EXPENSE" && it.category === catFilter);
    }
    if (fromDate) items = items.filter((it) => it.date >= fromDate);
    if (toDate) items = items.filter((it) => it.date <= toDate);

    items.sort((a, b) => {
      const cmp = String(b.date).localeCompare(String(a.date));
      return cmp !== 0 ? cmp : new Date(b.timestamp) - new Date(a.timestamp);
    });

    return ok("History fetched", { items, totalCount: items.length });
  }

  return fail(404, `Mock endpoint not implemented: ${verb} ${path}`);
}
